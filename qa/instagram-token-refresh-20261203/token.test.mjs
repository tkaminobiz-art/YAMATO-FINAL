import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {createTokenStore,chooseToken,parseEdgeConfig,seedOf,authorizedCron,REFRESH_WHEN_REMAINING_MS}=require('../../lib/instagram-token.cjs');
const DAY=86400000;
const seedToken='unit-test-seed-token-not-a-credential';
const storedToken='unit-test-stored-token-not-a-credential';
const newToken='unit-test-refreshed-token-not-a-credential';
const EDGE='https://edge-config.vercel.com/ecfg_abc123?token=read-token-test';
const T0=Date.parse('2026-12-03T00:00:00Z');
const json=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data});
const record=(over={})=>({token:storedToken,expiresAt:new Date(T0+40*DAY).toISOString(),refreshedAt:new Date(T0-20*DAY).toISOString(),seed:seedOf(seedToken),...over});

test('edge config connection string is parsed strictly',()=>{
  assert.deepEqual(parseEdgeConfig(EDGE),{id:'ecfg_abc123',token:'read-token-test',host:'edge-config.vercel.com'});
  assert.deepEqual(parseEdgeConfig('https://global-config.vercel.com/ecfg_abc123?token=t'),{id:'ecfg_abc123',token:'t',host:'global-config.vercel.com'});
  for(const bad of ['', 'http://edge-config.vercel.com/ecfg_a?token=x','https://evil.test/ecfg_a?token=x','https://edge-config.vercel.com/ecfg_a','https://edge-config.vercel.com/../x?token=x'])assert.equal(parseEdgeConfig(bad),null);
});
test('stored token wins only for the current seed and before expiry',()=>{
  assert.equal(chooseToken({envToken:seedToken,record:record(),now:T0}).source,'store');
  assert.equal(chooseToken({envToken:'a-newly-issued-token-by-staff',record:record(),now:T0}).token,'a-newly-issued-token-by-staff');
  assert.equal(chooseToken({envToken:seedToken,record:record({expiresAt:new Date(T0-1).toISOString()}),now:T0}).source,'env');
  assert.equal(chooseToken({envToken:'',record:record(),now:T0}).source,'store');
  assert.equal(chooseToken({envToken:'',record:null,now:T0}),null);
});
test('cron secret check is exact',()=>{
  assert.ok(authorizedCron('Bearer 0123456789abcdef','0123456789abcdef'));
  assert.ok(!authorizedCron('Bearer 0123456789abcdeX','0123456789abcdef'));
  assert.ok(!authorizedCron(undefined,'0123456789abcdef'));
  assert.ok(!authorizedCron('Bearer short','short'));
});
function harness({stored=null,refresh=json({access_token:newToken,token_type:'bearer',expires_in:5184000}),env={}}={}){
  const calls=[];
  const fetchImpl=async(url,options={})=>{
    calls.push({url,options});
    const u=new URL(url);
    if(['edge-config.vercel.com','global-config.vercel.com'].includes(u.hostname))return stored?json(stored):json({error:{code:'not_found'}},404);
    if(u.hostname==='graph.instagram.com')return refresh;
    if(u.hostname==='api.vercel.com'){stored=JSON.parse(options.body).items[0].value;return json({status:'ok'});}
    throw Error('unexpected host');
  };
  const store=createTokenStore({fetchImpl,now:()=>T0,env:{EDGE_CONFIG:EDGE,VERCEL_API_TOKEN:'vercel-api-test',VERCEL_TEAM_ID:'team_test1',INSTAGRAM_ACCESS_TOKEN:seedToken,...env}});
  return {store,calls,get stored(){return stored;}};
}
test('first run refreshes the seed and stores the new token with its expiry',async()=>{
  const h=harness();
  const result=await h.store.refreshIfDue();
  assert.equal(result.refreshed,true);assert.equal(result.source,'env');
  assert.equal(h.stored.token,newToken);assert.equal(h.stored.seed,seedOf(seedToken));
  assert.equal(Date.parse(h.stored.expiresAt),T0+60*DAY);
  const refreshCall=h.calls.find(c=>c.url.includes('graph.instagram.com'));
  assert.equal(new URL(refreshCall.url).pathname,'/refresh_access_token');
  assert.equal(new URL(refreshCall.url).searchParams.get('grant_type'),'ig_refresh_token');
  const write=h.calls.find(c=>c.url.includes('api.vercel.com'));
  assert.equal(write.options.method,'PATCH');assert.equal(new URL(write.url).searchParams.get('teamId'),'team_test1');
  assert.ok(!JSON.stringify(result).includes('token-not-a-credential'));
  assert.equal(await h.store.currentToken(),newToken);
});
test('a fresh stored token is left alone; a token near expiry is refreshed from the store',async()=>{
  const fresh=harness({stored:record({expiresAt:new Date(T0+REFRESH_WHEN_REMAINING_MS+DAY).toISOString()})});
  assert.equal((await fresh.store.refreshIfDue()).refreshed,false);
  assert.ok(!fresh.calls.some(c=>c.url.includes('graph.instagram.com')));
  const due=harness({stored:record()});
  const result=await due.store.refreshIfDue();
  assert.equal(result.source,'store');
  const refreshCall=due.calls.find(c=>c.url.includes('graph.instagram.com'));
  assert.equal(new URL(refreshCall.url).searchParams.get('access_token'),storedToken);
});
test('replacing the seed env var overrides an old stored token',async()=>{
  const h=harness({stored:record(),env:{INSTAGRAM_ACCESS_TOKEN:'brand-new-token-issued-by-staff'}});
  assert.equal(await h.store.currentToken(),'brand-new-token-issued-by-staff');
  await h.store.refreshIfDue();
  assert.equal(new URL(h.calls.find(c=>c.url.includes('graph.instagram.com')).url).searchParams.get('access_token'),'brand-new-token-issued-by-staff');
  assert.equal(h.stored.seed,seedOf('brand-new-token-issued-by-staff'));
});
test('refresh failure keeps the old record and exposes only codes',async()=>{
  const h=harness({stored:record(),refresh:json({error:{code:190,message:storedToken}},400)});
  await assert.rejects(h.store.refreshIfDue(),e=>{assert.equal(e.stage,'refresh');assert.equal(e.code,190);assert.ok(!JSON.stringify(e).includes(storedToken));assert.ok(!e.message.includes(storedToken));return true;});
  assert.equal(h.stored.token,storedToken);
});
test('store outage falls back to the env token for the public feed',async()=>{
  const store=createTokenStore({fetchImpl:async()=>{throw Error('down');},now:()=>T0,env:{EDGE_CONFIG:EDGE,INSTAGRAM_ACCESS_TOKEN:seedToken}});
  assert.equal(await store.currentToken(),seedToken);
  const none=createTokenStore({fetchImpl:async()=>{throw Error('unused');},env:{INSTAGRAM_ACCESS_TOKEN:seedToken}});
  assert.equal(await none.currentToken(),seedToken);
});
test('refresh handler rejects missing or wrong cron secret without touching upstream',async()=>{
  const saved={...process.env};process.env.CRON_SECRET='0123456789abcdef0123';
  try{
    const handler=require('../../api/instagram-refresh.js');
    const call=async(req)=>{let status,body;const res={setHeader(){},status:n=>(status=n,res),json:v=>(body=v,res)};await handler(req,res);return{status,body};};
    assert.equal((await call({method:'POST',headers:{}})).status,405);
    assert.equal((await call({method:'GET',headers:{}})).status,401);
    assert.equal((await call({method:'GET',headers:{authorization:'Bearer wrong'}})).status,401);
  }finally{process.env=saved;}
});
test('missing write configuration fails before spending a refresh',async()=>{
  for(const env of [{VERCEL_API_TOKEN:''},{EDGE_CONFIG:''}]){
    const h=harness({env});
    await assert.rejects(h.store.refreshIfDue(),e=>e.stage.startsWith('store_configuration_'));
    assert.ok(!h.calls.some(c=>c.url.includes('graph.instagram.com')));
  }
});
test('global-config connection string is read from its own host',async()=>{
  const h=harness({env:{EDGE_CONFIG:'https://global-config.vercel.com/ecfg_abc123?token=t'}});
  await h.store.refreshIfDue();
  assert.ok(h.calls.some(c=>new URL(c.url).hostname==='global-config.vercel.com'));
  assert.equal(h.stored.token,newToken);
});
