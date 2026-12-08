// Use a dedicated, unused beta key. This test consumes its entire daily quota.
import assert from 'node:assert/strict';
const base = process.env.BASE_URL;
const key = process.env.BETA_KEY;
if (!base || !key) throw new Error('Set BASE_URL and BETA_KEY first. Use a fresh test key.');
const url = new URL(base);
assert.equal(url.protocol, 'https:', 'HTTPS is required.');
assert.ok(!url.username && !url.password && !url.search && !url.hash && url.pathname === '/', 'Provide the HTTPS origin only.');
const request = (path, body, authenticated = true) => fetch(new URL(path, url), {
  method: body === undefined ? 'GET' : 'POST',
  redirect: 'error',
  headers: { ...(body === undefined ? {} : {'Content-Type':'application/json'}), ...(authenticated ? {Authorization:`Bearer ${key}`} : {}) },
  ...(body === undefined ? {} : {body:JSON.stringify(body)}),
  signal: AbortSignal.timeout(15000)
});
const health = await request('/health', undefined, false);
assert.equal(health.status, 200);
assert.equal((await health.json()).billing_enabled, false);
const body = {targets:['youtube_shorts'],media:{width:1080,height:1920,duration_seconds:8}};
const path = '/v1/tools/validate_and_fix';
assert.equal((await request(path, body, false)).status, 401);
const list = await request('/mcp',{jsonrpc:'2.0',id:1,method:'tools/list'});
assert.equal(list.status, 200);
assert.deepEqual((await list.json()).result.tools.map(t=>t.name).sort(), ['explain_error','plan_production','validate_and_fix']);
for (let i=1;i<=50;i++) {
  const response = await request(path,body);
  assert.equal(response.status,200,`REST call ${i} failed. Use a fresh key and check the D1 binding.`);
  const result = await response.json();
  assert.equal(result.beta.remaining_requests,50-i);
  assert.equal(result.beta.billing_enabled,false);
}
const blocked = await request(path,body);
assert.equal(blocked.status,429);
assert.equal((await blocked.json()).beta.remaining_requests,0);
const mcpBlocked = await request('/mcp',{jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'validate_and_fix',arguments:body}});
assert.equal(mcpBlocked.status,200);
assert.equal((await mcpBlocked.json()).result.isError,true);
console.log('PASS: health, unauthorized access, tool discovery, 50 REST calls, REST 429, MCP quota error.');
