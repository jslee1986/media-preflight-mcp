import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import worker from '../src/worker.mjs';
import {TrialQuota,trialIdentity} from '../src/trial-quota.mjs';
const media={width:1080,height:1920,duration_seconds:8,fps:30,container:'mp4',video_codec:'h264',audio_codec:'aac',size_bytes:10000000};
const args={targets:['youtube_shorts'],media};
const day=new Date().toISOString().slice(0,10);
const hash=i=>i.toString(16).padStart(64,'0');
function fixture(){
 const db=new DatabaseSync(':memory:');
 const quota=new TrialQuota({storage:{sql:{exec(sql,...p){const stmt=db.prepare(sql);if(/^SELECT/i.test(sql)){const rows=stmt.all(...p);return {toArray:()=>rows};}stmt.run(...p);return {toArray:()=>[]};}},transactionSync(fn){db.exec('BEGIN');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}}});
 const stats={edge:0,discovery:0,do:0};
 const env={PUBLIC_TRIAL_ENABLED:'true',TRIAL_IP_SECRET:'test-only-012345678901234567890123456789',TRIAL_EDGE:{async limit(){stats.edge++;return {success:true};}},TRIAL_DISCOVERY_EDGE:{async limit(){stats.discovery++;return {success:true};}},TRIAL_QUOTA:{idFromName:x=>x,get:()=>({fetch:(url,opts)=>{stats.do++;return quota.fetch(new Request(url,opts));}})}};
 Object.defineProperty(env,'DB',{get(){throw Error('Trial must not access D1');}});
 return {env,quota,stats};
}
function request(path,body,ip='192.0.2.1'){
 return new Request('https://local.invalid'+path,{method:'POST',headers:{'content-type':'application/json',...(ip?{'cf-connecting-ip':ip}:{})},body:JSON.stringify(body)});
}
const run=(env,name='validate_and_fix',body=args,ip)=>worker.fetch(request('/trial/v1/tools/'+name,body,ip),env);
test('trial disabled by default, including when bindings are missing',async()=>{
 assert.equal((await run({})).status,503);const {env}=fixture();env.PUBLIC_TRIAL_ENABLED='false';assert.equal((await run(env)).status,503);
});
test('trusted IP and secret are required, identities are pseudonymous',async()=>{
 const {env,stats}=fixture();assert.equal((await run(env,'validate_and_fix',args,null)).status,403);assert.equal(stats.do,0);
 const a=await trialIdentity(request('/trial/mcp',{}),env);assert.match(a.hash,/^[a-f0-9]{64}$/);assert.notEqual(a.hash,await trialIdentity(request('/trial/mcp',{},'192.0.2.2'),env).then(v=>v.hash));
 delete env.TRIAL_IP_SECRET;assert.equal((await run(env)).status,503);
});
test('edge denial happens before Durable Object and D1 access',async()=>{
 const {env,stats}=fixture();env.TRIAL_EDGE.limit=async()=>({success:false});
 const r=await run(env);assert.equal(r.status,429);assert.equal(stats.do,0);assert.equal((await r.json()).limit_reason,'edge_rate_limit');
});
test('first two calls expose planning and fixes; third strips fix arguments',async()=>{
 const {env}=fixture();
 const p=await run(env,'plan_production',{targets:['youtube_shorts','tiktok'],candidates:[{id:'master',media,cost_cents:320}],baseline_cost_cents:960});
 assert.equal(p.status,200);const j=await p.json();assert.equal(j.beta.feature_scope,'full');assert.equal(j.estimated_gpu_cost_saved_usd,6.4);
 const fix={targets:['tiktok'],media:{...media,container:'mkv'}};
 const second=await (await run(env,'validate_and_fix',fix)).json();assert.ok(second.results[0].fixes[0].argv.includes('ffmpeg'));
 const third=await (await run(env,'validate_and_fix',fix)).json();assert.equal(third.beta.feature_scope,'basic');assert.deepEqual(third.results[0].fixes,[]);assert.equal(third.fix_suggestions_withheld,true);
});
test('restricted advanced requests do not expose results and consume an admitted slot',async()=>{
 const {env}=fixture();await run(env);await run(env);
 const r=await run(env,'plan_production',{targets:['youtube_shorts','tiktok']});assert.equal(r.status,403);const j=await r.json();assert.equal(j.beta.remaining_requests,7);assert.equal(j.profiles,undefined);
});
test('per-IP daily quota is shared across REST and MCP and isolates different IPs',async()=>{
 const {env}=fixture();for(let i=0;i<9;i++)assert.equal((await run(env)).status,200);
 const r=await worker.fetch(request('/trial/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'validate_and_fix',arguments:args}}),env);
 assert.equal((await r.json()).result.structuredContent.beta.remaining_requests,0);
 assert.equal((await run(env)).status,429);assert.equal((await run(env,'validate_and_fix',args,'192.0.2.2')).status,200);
});
test('global daily cap and day rollover in real SQLite',()=>{
 const {quota}=fixture();for(let i=0;i<100;i++)for(let j=0;j<10;j++)assert.equal(quota.reserve(day,hash(i)).count,j+1);
 assert.equal(quota.reserve(day,hash(101)).denied,'global_daily_limit');assert.equal(quota.reserve('2099-01-01',hash(101)).count,1);
});
test('concurrent requests cannot overrun the per-IP daily cap',async()=>{
 const {env}=fixture();const responses=await Promise.all(Array.from({length:15},()=>run(env)));
 assert.equal(responses.filter(r=>r.status===200).length,10);assert.equal(responses.filter(r=>r.status===429).length,5);
});
test('discovery is separately limited and consumes no daily quota',async()=>{
 const {env,stats}=fixture();const r=await worker.fetch(request('/trial/mcp',{jsonrpc:'2.0',id:1,method:'tools/list'}),env);
 assert.equal((await r.json()).result.tools.length,3);assert.equal(stats.discovery,1);assert.equal(stats.do,0);
});
test('quota backend failure fails closed',async()=>{
 const {env}=fixture();env.TRIAL_QUOTA.get=()=>({fetch:async()=>{throw Error('unavailable');}});
 assert.equal((await run(env)).status,503);
});
