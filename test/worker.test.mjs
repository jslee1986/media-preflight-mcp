import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker,{hashKey} from '../src/worker.mjs';
const key='test_only_012345678901234567890123456789';
async function fixture(){const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));db.prepare('INSERT INTO beta_keys(key_hash) VALUES (?)').run(await hashKey(key));return {DB:{prepare(sql){return {bind(...args){return {async first(){return db.prepare(sql).get(...args)??null;}};}};}}};}
const request=(path,body,auth=key,extra={})=>new Request('https://local.invalid'+path,{method:'POST',headers:{'content-type':'application/json','authorization':`Bearer ${auth}`,...extra},body:JSON.stringify(body)});
const call=(env,name,args)=>worker.fetch(request('/v1/tools/'+name,args),env);
const args={targets:['youtube_shorts'],media:{width:1080,height:1920,duration_seconds:8}};
test('health endpoint is public and billing disabled',async()=>{const r=await worker.fetch(new Request('https://local.invalid/health'),{});assert.equal((await r.json()).billing_enabled,false);});
test('missing database fails closed',async()=>assert.equal((await call({},'validate_and_fix',args)).status,503));
test('unknown beta key rejected',async()=>assert.equal((await worker.fetch(request('/v1/tools/validate_and_fix',args,'invalid'),await fixture())).status,401));
test('daily quota enforces exactly 50 calls with real SQLite statements',async()=>{const env=await fixture();for(let i=0;i<50;i++){const r=await call(env,'validate_and_fix',args);assert.equal(r.status,200);const j=await r.json();assert.equal(j.beta.remaining_requests,49-i);}const r=await call(env,'validate_and_fix',args);assert.equal(r.status,429);assert.equal((await r.json()).beta.remaining_requests,0);});
test('legacy MCP initialize and three tool discovery',async()=>{const env=await fixture();const run=async body=>(await worker.fetch(request('/mcp',body),env)).json();let r=await run({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25'}});assert.equal(r.result.protocolVersion,'2025-11-25');r=await run({jsonrpc:'2.0',id:2,method:'tools/list'});assert.deepEqual(r.result.tools.map(t=>t.name),['plan_production','validate_and_fix','explain_error']);});
test('MCP call returns structured result and beta quota',async()=>{const r=await worker.fetch(request('/mcp',{jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'validate_and_fix',arguments:args}}),await fixture());const j=await r.json();assert.equal(j.result.structuredContent.status,'PASS');assert.equal(j.result.structuredContent.beta.remaining_requests,49);});
test('modern request missing metadata rejected explicitly',async()=>assert.equal((await worker.fetch(request('/mcp',{jsonrpc:'2.0',id:1,method:'tools/list'},key,{'mcp-protocol-version':'2026-07-28'}),await fixture())).status,400));
test('extra fields rejected and raw media not accepted',async()=>{const r=await call(await fixture(),'validate_and_fix',{...args,video:'base64'});assert.equal(r.status,400);});
test('oversized request rejected',async()=>{const r=await call(await fixture(),'explain_error',{platform:'tiktok',endpoint:'direct_post',payload:{message:'x'.repeat(40000)}});assert.equal(r.status,400);});
test('browser origins rejected',async()=>assert.equal((await worker.fetch(request('/mcp',{jsonrpc:'2.0',id:1,method:'tools/list'},key,{origin:'https://foreign.invalid'}),await fixture())).status,403));

const modernVersion='2026-07-28';
const modernMeta={'io.modelcontextprotocol/protocolVersion':modernVersion,'io.modelcontextprotocol/clientCapabilities':{},'io.modelcontextprotocol/clientInfo':{name:'test-client',version:'1'}};
function modernRequest(method,params={},options={}){
 const version=options.version??modernVersion;
 const meta=options.meta??{...modernMeta,'io.modelcontextprotocol/protocolVersion':version};
 return request('/mcp',{jsonrpc:'2.0',id:7,method,params:{...params,_meta:meta}},key,{'mcp-protocol-version':version,'mcp-method':method,accept:'application/json, text/event-stream',...(params.name?{'mcp-name':params.name}:{}),...options.headers});
}
test('modern discovery advertises both eras',async()=>{
 const r=await worker.fetch(modernRequest('server/discover'),await fixture());assert.equal(r.status,200);const j=await r.json();
 assert.equal(j.result.resultType,'complete');assert.ok(j.result.supportedVersions.includes(modernVersion));assert.ok(j.result.supportedVersions.includes('2025-11-25'));assert.deepEqual(j.result.capabilities.tools,{});
});
test('modern list returns three tools without initialization',async()=>{
 const r=await worker.fetch(modernRequest('tools/list'),await fixture());assert.equal(r.status,200);const j=await r.json();assert.equal(j.result.resultType,'complete');assert.equal(j.result.tools.length,3);
});
test('all modern tools execute without initialization and share the legacy quota',async()=>{
 const env=await fixture();
 const cases=[['plan_production',{targets:['youtube_shorts']}],['validate_and_fix',args],['explain_error',{platform:'youtube_shorts',endpoint:'videos.insert',payload:{error:{errors:[{reason:'uploadLimitExceeded'}]}}}]];
 for(let i=0;i<cases.length;i++){const [name,arguments_]=cases[i];const r=await worker.fetch(modernRequest('tools/call',{name,arguments:arguments_}),env);assert.equal(r.status,200);const j=await r.json();assert.equal(j.result.resultType,'complete');assert.equal(j.result.isError,false);assert.equal(j.result.structuredContent.beta.remaining_requests,49-i);}
 const r=await call(env,'validate_and_fix',args);assert.equal((await r.json()).beta.remaining_requests,46);
});
test('modern header mismatch is rejected without charging quota',async()=>{
 const env=await fixture();const r=await worker.fetch(modernRequest('tools/call',{name:'validate_and_fix',arguments:args},{headers:{'mcp-name':'explain_error'}}),env);
 assert.equal(r.status,400);assert.equal((await r.json()).error.code,-32020);assert.equal((await (await call(env,'validate_and_fix',args)).json()).beta.remaining_requests,49);
});
test('modern version mismatch returns header mismatch',async()=>{
 const r=await worker.fetch(modernRequest('tools/list',{},{headers:{'mcp-protocol-version':'2025-11-25'}}),await fixture());assert.equal(r.status,400);assert.equal((await r.json()).error.code,-32020);
});
test('unsupported revision advertises supported revisions',async()=>{
 const r=await worker.fetch(modernRequest('server/discover',{},{version:'2099-01-01'}),await fixture());assert.equal(r.status,400);const j=await r.json();assert.equal(j.error.code,-32022);assert.ok(j.error.data.supported.includes(modernVersion));
});
test('missing modern capabilities is invalid params',async()=>{
 const r=await worker.fetch(modernRequest('tools/list',{},{meta:{'io.modelcontextprotocol/protocolVersion':modernVersion}}),await fixture());assert.equal(r.status,400);assert.equal((await r.json()).error.code,-32602);
});
test('modern unknown methods and legacy ping return method not found',async()=>{
 for(const method of ['ping','initialize','unknown/method']){const r=await worker.fetch(modernRequest(method),await fixture());assert.equal(r.status,404);assert.equal((await r.json()).error.code,-32601);}
});
test('modern encoded tool name is decoded before comparison',async()=>{
 const r=await worker.fetch(modernRequest('tools/call',{name:'validate_and_fix',arguments:args},{headers:{'mcp-name':'=?base64?'+btoa('validate_and_fix')+'?='}}),await fixture());assert.equal(r.status,200);assert.equal((await r.json()).result.isError,false);
});
test('modern quota exhaustion produces a complete tool error',async()=>{
 const env=await fixture();for(let i=0;i<50;i++)assert.equal((await call(env,'validate_and_fix',args)).status,200);
 const r=await worker.fetch(modernRequest('tools/call',{name:'validate_and_fix',arguments:args}),env);assert.equal(r.status,200);const j=await r.json();assert.equal(j.result.resultType,'complete');assert.equal(j.result.isError,true);assert.equal(j.result.structuredContent.beta.remaining_requests,0);
});

test('modern discovery and tool list include mandatory private cache hints',async()=>{
 const env=await fixture();
 for(const method of ['server/discover','tools/list']){
  const r=await worker.fetch(modernRequest(method),env);assert.equal(r.status,200);const j=await r.json();
  assert.equal(j.result.ttlMs,0);assert.equal(j.result.cacheScope,'private');
 }
 const legacy=await (await worker.fetch(request('/mcp',{jsonrpc:'2.0',id:1,method:'tools/list'}),env)).json();
 assert.equal(legacy.result.ttlMs,undefined);assert.equal(legacy.result.cacheScope,undefined);
});
