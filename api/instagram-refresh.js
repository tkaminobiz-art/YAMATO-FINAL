'use strict';
// Daily Vercel Cron Job: keep the Instagram long-lived token from expiring.
// Vercel sends `Authorization: Bearer $CRON_SECRET`; anything else is rejected.
const {createTokenStore, authorizedCron} = require('../lib/instagram-token.cjs');

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({error: 'method_not_allowed'}); }
  if (!authorizedCron(req.headers?.authorization, process.env.CRON_SECRET)) return res.status(401).json({error: 'unauthorized'});
  try {
    const result = await createTokenStore().refreshIfDue();
    console.info('instagram_token_refresh', JSON.stringify(result));
    return res.status(200).json({ok: true, ...result});
  } catch (error) {
    // Log only fixed stages and numeric codes; never the error object, message, URL or token.
    const stages = ['configuration', 'store_configuration', 'store_configuration_api_token', 'store_configuration_connection', 'store_read', 'store_read_network', 'store_read_response', 'store_write', 'store_write_network', 'refresh', 'refresh_network', 'refresh_response'];
    const detail = {stage: stages.includes(error?.stage) ? error.stage : 'unknown', code: Number.isSafeInteger(error?.code) ? error.code : null, status: Number.isSafeInteger(error?.status) ? error.status : null};
    console.error('instagram_token_refresh_failed', JSON.stringify(detail));
    return res.status(500).json({ok: false, ...detail});
  }
};
