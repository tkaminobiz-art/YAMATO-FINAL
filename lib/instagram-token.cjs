'use strict';
/*
 * Instagram long-lived token store and refresher.
 *
 * Long-lived tokens from "Instagram API with Instagram Login" expire after 60 days and can be
 * refreshed (while still valid and at least 24 hours old) for another 60 days. Environment
 * variables cannot be rewritten at runtime, so each refreshed token is stored in Vercel Edge
 * Config (Global Config). INSTAGRAM_ACCESS_TOKEN stays the seed: when someone replaces it with a
 * newly issued token, the stored token derived from the old seed is ignored automatically.
 *
 * Never log or serialize a token, a token-bearing URL or an upstream error message.
 */
const {createHash, timingSafeEqual} = require('node:crypto');

const ITEM_KEY = 'instagram_token';
const DAY_MS = 24 * 60 * 60 * 1000;
// Refresh once fewer than this many days remain. A daily schedule then refreshes about every
// ten days and has fifty daily retries before the token could lapse.
const REFRESH_WHEN_REMAINING_MS = 50 * DAY_MS;
const STORE_CACHE_MS = 5 * 60 * 1000;

function failure(stage, code, status) {
  const error = new Error('instagram_token_unavailable');
  error.stage = stage;
  if (Number.isSafeInteger(code)) error.code = code;
  if (Number.isSafeInteger(status)) error.status = status;
  return error;
}

function seedOf(token) {
  return typeof token === 'string' && token.trim() ? createHash('sha256').update(token.trim()).digest('hex').slice(0, 16) : '';
}

// EDGE_CONFIG / GLOBAL_CONFIG is the connection string Vercel adds when a store is connected:
// https://global-config.vercel.com/ecfg_xxx?token=yyy (older stores: edge-config.vercel.com)
const STORE_HOSTS = ['global-config.vercel.com', 'edge-config.vercel.com'];
function parseEdgeConfig(value) {
  try {
    const url = new URL(value);
    const id = url.pathname.replace(/^\/+|\/+$/g, '');
    const token = url.searchParams.get('token');
    if (url.protocol !== 'https:' || !STORE_HOSTS.includes(url.hostname) || !/^[a-z]+_[A-Za-z0-9]+$/.test(id) || !token) return null;
    return {id, token, host: url.hostname};
  } catch { return null; }
}

function validRecord(value) {
  return value && typeof value === 'object' && typeof value.token === 'string' && value.token.length > 20 &&
    typeof value.seed === 'string' && Number.isFinite(Date.parse(value.expiresAt)) ? value : null;
}

// Pick the token to use: the stored, refreshed one if it still belongs to the current seed and has
// not expired; otherwise the seed itself.
function chooseToken({envToken, record, now = Date.now()}) {
  const env = typeof envToken === 'string' ? envToken.trim() : '';
  const stored = validRecord(record);
  if (stored && Date.parse(stored.expiresAt) > now && (!env || stored.seed === seedOf(env))) return {token: stored.token, source: 'store', record: stored};
  return env ? {token: env, source: 'env', record: null} : null;
}

function createTokenStore({fetchImpl = fetch, now = Date.now, env = process.env} = {}) {
  let cached = null;
  const config = () => parseEdgeConfig(env.EDGE_CONFIG || '') || parseEdgeConfig(env.GLOBAL_CONFIG || '');
  const writable = () => Boolean(config() && (env.VERCEL_API_TOKEN || '').trim());

  async function readRecord({fresh = false} = {}) {
    const edge = config();
    if (!edge) return null;
    if (!fresh && cached && now() - cached.time < STORE_CACHE_MS) return cached.value;
    let response;
    try {
      response = await fetchImpl(`https://${edge.host}/${edge.id}/item/${ITEM_KEY}`, {
        headers: {Authorization: `Bearer ${edge.token}`, Accept: 'application/json'},
        signal: AbortSignal.timeout(3000), redirect: 'error',
      });
    } catch { throw failure('store_read_network'); }
    let value = null;
    if (response.status !== 404) {
      if (!response.ok) throw failure('store_read', undefined, response.status);
      try { value = validRecord(await response.json()); } catch { throw failure('store_read_response', undefined, response.status); }
    }
    cached = {value, time: now()};
    return value;
  }

  async function writeRecord(record) {
    const edge = config();
    const apiToken = (env.VERCEL_API_TOKEN || '').trim();
    if (!edge || !apiToken) throw failure('store_configuration');
    const url = new URL(`https://api.vercel.com/v1/edge-config/${edge.id}/items`);
    if (/^team_[A-Za-z0-9]+$/.test(env.VERCEL_TEAM_ID || '')) url.searchParams.set('teamId', env.VERCEL_TEAM_ID);
    let response;
    try {
      response = await fetchImpl(url.href, {
        method: 'PATCH',
        headers: {Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json'},
        body: JSON.stringify({items: [{operation: 'upsert', key: ITEM_KEY, value: record}]}),
        signal: AbortSignal.timeout(8000), redirect: 'error',
      });
    } catch { throw failure('store_write_network'); }
    if (!response.ok) throw failure('store_write', undefined, response.status);
    cached = {value: record, time: now()};
  }

  // Token for the public feed. A store outage falls back to the seed rather than failing.
  async function currentToken() {
    let record = null;
    try { record = await readRecord(); } catch { record = null; }
    return chooseToken({envToken: env.INSTAGRAM_ACCESS_TOKEN, record, now: now()})?.token || '';
  }

  async function refreshInstagram(token) {
    // This endpoint only accepts the token as a query parameter. The URL is never logged.
    const url = new URL('https://graph.instagram.com/refresh_access_token');
    url.searchParams.set('grant_type', 'ig_refresh_token');
    url.searchParams.set('access_token', token);
    let response, data;
    try { response = await fetchImpl(url.href, {headers: {Accept: 'application/json'}, signal: AbortSignal.timeout(8000), redirect: 'error'}); }
    catch { throw failure('refresh_network'); }
    try { data = await response.json(); } catch { throw failure('refresh_response', undefined, response.status); }
    if (!response.ok || data.error) throw failure('refresh', data?.error?.code, response.status);
    const expiresIn = Number(data.expires_in);
    if (typeof data.access_token !== 'string' || data.access_token.length < 20 || !Number.isFinite(expiresIn) || expiresIn <= 0) throw failure('refresh_response', undefined, response.status);
    return {token: data.access_token, expiresAt: new Date(now() + expiresIn * 1000).toISOString()};
  }

  // Called by the daily schedule. Returns only non-secret status.
  async function refreshIfDue({force = false} = {}) {
    const envToken = (env.INSTAGRAM_ACCESS_TOKEN || '').trim();
    // Never spend a refresh whose result cannot be saved.
    if (!writable()) throw failure(config() ? 'store_configuration_api_token' : 'store_configuration_connection');
    const record = await readRecord({fresh: true});
    const chosen = chooseToken({envToken, record, now: now()});
    if (!chosen) throw failure('configuration');
    if (!force && chosen.source === 'store' && Date.parse(chosen.record.expiresAt) - now() > REFRESH_WHEN_REMAINING_MS)
      return {refreshed: false, source: 'store', expiresAt: chosen.record.expiresAt};
    const next = await refreshInstagram(chosen.token);
    // An empty seed keeps the existing seed so the stored token is not orphaned.
    const seed = envToken ? seedOf(envToken) : (chosen.record?.seed || '');
    await writeRecord({token: next.token, expiresAt: next.expiresAt, refreshedAt: new Date(now()).toISOString(), seed});
    return {refreshed: true, source: chosen.source, expiresAt: next.expiresAt};
  }

  return {currentToken, refreshIfDue, readRecord};
}

function authorizedCron(header, secret) {
  if (typeof secret !== 'string' || secret.length < 16 || typeof header !== 'string') return false;
  const a = Buffer.from(header), b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

module.exports = {createTokenStore, chooseToken, parseEdgeConfig, seedOf, authorizedCron, ITEM_KEY, REFRESH_WHEN_REMAINING_MS};
