import { VERSION, TARGETS, planProduction, validateAndFix, explainError } from './engine.mjs';
import {trialReady,trialIdentity,reserveTrial,TRIAL_DAILY,TRIAL_FULL} from './trial-quota.mjs';
export {TrialQuota} from './trial-quota.mjs';
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const platform={type:'string',enum:TARGETS};
const platforms={type:'array',items:platform,minItems:1,maxItems:5,uniqueItems:true};
const metadata={type:'object',properties:{width:{type:'integer',minimum:1},height:{type:'integer',minimum:1},duration_seconds:{type:'number',exclusiveMinimum:0},fps:{type:'number',exclusiveMinimum:0},size_bytes:{type:'integer',minimum:1},container:{type:'string'},video_codec:{type:'string'},audio_codec:{type:'string'},video_bitrate_bps:{type:'number',exclusiveMinimum:0},ai_generated:{type:'boolean'},ai_disclosed:{type:'boolean'},commercial_rights_confirmed:{type:'boolean'}},additionalProperties:false};
const durationLimit={type:'number',exclusiveMinimum:0,maximum:600};
const rectangle={type:'array',items:{type:'number',minimum:0,maximum:1},minItems:4,maxItems:4};
export const TOOLS=[
 {name:'plan_production',description:'Compare candidate media production profiles before spending rendering credits. Excludes known ineligible commercial destinations, identifies compatible delivery profiles, and estimates savings from caller-provided costs. Unknown requirements remain explicit.',inputSchema:{type:'object',properties:{targets:platforms,provenance:metadata,tiktok_max_duration_seconds:durationLimit,candidates:{type:'array',minItems:1,maxItems:20,items:{type:'object',properties:{id:{type:'string'},media:metadata,cost_cents:{type:['integer','null'],minimum:0}},required:['id','media'],additionalProperties:false}},baseline_cost_cents:{type:'integer',minimum:0}},required:['targets'],additionalProperties:false}},
 {name:'validate_and_fix',description:'Check submitted video metadata against documented platform constraints and caller-supplied overlay geometry. Returns scoped findings and safe, non-executed FFmpeg argument arrays when applicable. Does not inspect or upload media.',inputSchema:{type:'object',properties:{targets:platforms,media:metadata,tiktok_max_duration_seconds:durationLimit,overlay:{type:'object',properties:{boxes:{type:'array',items:rectangle,maxItems:100},zones:{type:'array',items:rectangle,maxItems:16}},required:['boxes','zones'],additionalProperties:false}},required:['targets','media'],additionalProperties:false}},
 {name:'explain_error',description:'Classify documented upload API errors for supported endpoints. Returns the next recovery action without retrying, echoing credentials, or storing the payload. Remove credentials before submission.',inputSchema:{type:'object',properties:{platform,endpoint:{type:'string',enum:['videos.insert','direct_post','post_status']},payload:{type:'object',description:'Sanitized API error response. Do not include credentials or signed URLs.'}},required:['platform','endpoint','payload'],additionalProperties:false}}
];
const handlers={plan_production:planProduction,validate_and_fix:validateAndFix,explain_error:explainError};
const LEGACY=['2025-11-25','2025-06-18','2025-03-26'];
const MODERN='2026-07-28';
const SUPPORTED=[MODERN,...LEGACY];
const META_PREFIX='io.modelcontextprotocol/';
const serverInfo={name:'media-preflight-beta',version:VERSION};
function modernResult(result){return {resultType:'complete',...result,_meta:{[META_PREFIX+'serverInfo']:serverInfo}};}
function modernError(id,code,message,data){return json({jsonrpc:'2.0',id,error:{code,message,...(data?{data}:{})}},code===-32601?404:400);}
function decodeName(value){
 if(typeof value!=='string')return null;
 if(!value.startsWith('=?base64?'))return value;
 if(!value.endsWith('?='))return null;
 try{return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(value.slice(9,-2)),c=>c.charCodeAt(0)));}catch{return null;}
}
function checkModern(request,body,id){
 const version=request.headers.get('mcp-protocol-version');
 const meta=body.params?._meta;
 const declared=meta?.[META_PREFIX+'protocolVersion'];
 if(typeof declared!=='string')return modernError(id,-32602,'Missing protocol version metadata.');
 if(version!==declared||request.headers.get('mcp-method')!==body.method)return modernError(id,-32020,'Missing or mismatched routing headers.');
 if(!SUPPORTED.includes(declared))return modernError(id,-32022,'Unsupported protocol version',{supported:SUPPORTED,requested:declared});
 if(declared!==MODERN)return modernError(id,-32602,'Use legacy request semantics for this revision.');
 if(!object(meta[META_PREFIX+'clientCapabilities']))return modernError(id,-32602,'Missing or invalid client capabilities.');
 const info=meta[META_PREFIX+'clientInfo'];
 if(info!==undefined&&(!object(info)||typeof info.name!=='string'||typeof info.version!=='string'))return modernError(id,-32602,'Invalid client identity.');
 if(['tools/call','resources/read','prompts/get'].includes(body.method)){
 const name=body.method==='resources/read'?body.params?.uri:body.params?.name;
 if(typeof name!=='string')return modernError(id,-32602,'Missing method target.');
 if(decodeName(request.headers.get('mcp-name'))!==name)return modernError(id,-32020,'Missing or mismatched target header.');
 }
 if(id===null)return modernError(id,-32600,'A request ID is required.');
 return null;
}
const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};
const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{...headers,...extra}});
const rpc=(id,result)=>({jsonrpc:'2.0',id,result});
const err=(id,code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
const MAX_BODY=32768;
async function readBody(request){
 if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))throw new Error('Expected application/json.');
 if(Number(request.headers.get('content-length'))>MAX_BODY)throw new Error('Request body exceeds 32 KiB.');
 const reader=request.body?.getReader();if(!reader)throw new Error('Request body is required.');
 const parts=[];let length=0;try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>MAX_BODY){await reader.cancel();throw new Error('Request body exceeds 32 KiB.');}parts.push(value);}}finally{reader.releaseLock();}
 const all=new Uint8Array(length);let pos=0;for(const p of parts){all.set(p,pos);pos+=p.byteLength;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(all));
}
export async function hashKey(key){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))),b=>b.toString(16).padStart(2,'0')).join('');}
const quotaMeta=remaining=>({tier:'free_beta',daily_limit:50,remaining_requests:remaining,billing_enabled:false,reset_timezone:'UTC'});
async function authorize(request,env){
 const auth=request.headers.get('authorization')??'';
 if(!/^Bearer [a-zA-Z0-9_-]{32,128}$/.test(auth))return null;
 if(!env.DB)return null;
 const hash=await hashKey(auth.slice(7));
 const row=await env.DB.prepare('SELECT key_hash FROM beta_keys WHERE key_hash = ? AND enabled = 1').bind(hash).first();
 return row?hash:null;
}
async function consume(env,hash){
 const day=new Date().toISOString().slice(0,10);
 const row=await env.DB.prepare('INSERT INTO daily_usage (key_hash, day, count) VALUES (?, ?, 1) ON CONFLICT(key_hash, day) DO UPDATE SET count = count + 1 WHERE count < 50 RETURNING count').bind(hash,day).first();
 return row?50-row.count:null;
}
function validateSchema(value,schema){
 const types=Array.isArray(schema.type)?schema.type:[schema.type];
 const match=t=>t==='null'?value===null:t==='object'?object(value):t==='array'?Array.isArray(value):t==='integer'?Number.isSafeInteger(value):t==='number'?typeof value==='number'&&Number.isFinite(value):typeof value===t;
 if(!types.some(match))return false;
 if(schema.enum&&!schema.enum.includes(value))return false;
 if(typeof value==='number'&&((schema.minimum!==undefined&&value<schema.minimum)||(schema.maximum!==undefined&&value>schema.maximum)||(schema.exclusiveMinimum!==undefined&&value<=schema.exclusiveMinimum)))return false;
 if(Array.isArray(value)){if(value.length<(schema.minItems??0)||value.length>(schema.maxItems??Infinity))return false;if(schema.uniqueItems&&new Set(value.map(v=>JSON.stringify(v))).size!==value.length)return false;if(schema.items&&!value.every(v=>validateSchema(v,schema.items)))return false;}
 if(object(value)){if((schema.required??[]).some(k=>!Object.hasOwn(value,k)))return false;for(const k of Object.keys(value)){const child=schema.properties&&Object.hasOwn(schema.properties,k)?schema.properties[k]:undefined;if(child&&!validateSchema(value[k],child))return false;if(!child&&schema.additionalProperties===false)return false;}}
 return true;
}
function trialMeta(count,env){
 const application=typeof env.BETA_APPLICATION_URL==='string'&&env.BETA_APPLICATION_URL.startsWith('https://')?env.BETA_APPLICATION_URL:null;
 return {tier:'public_trial',daily_limit:TRIAL_DAILY,remaining_requests:TRIAL_DAILY-count,full_feature_requests_remaining:Math.max(0,TRIAL_FULL-count),feature_scope:count<=TRIAL_FULL?'full':'basic',billing_enabled:false,reset_timezone:'UTC',beta_application_url:application,beta_access:'Invitation-only beta: 50 calls per day with full features.'};
}
async function invoke(name,args,env,key,trial=null){
 if(!Object.hasOwn(handlers,name))return {error:'Unknown tool.',status:404};
 const tool=TOOLS.find(t=>t.name===name);if(!validateSchema(args,tool.inputSchema))return {error:'Invalid tool arguments. See the input schema.',status:400};
 if(trial){
  const reservation=await reserveTrial(env,trial);
  if(reservation.denied)return {error:reservation.denied==='ip_daily_limit'?'Daily public trial limit exhausted. Retry after midnight UTC.':'Public trial capacity exhausted. Retry after midnight UTC.',status:429,quota:{...trialMeta(TRIAL_DAILY,env),limit_reason:reservation.denied}};
  const count=reservation.count,quota=trialMeta(count,env);
  if(count>TRIAL_FULL&&(args.targets?.length>1||(name==='plan_production'&&(Object.hasOwn(args,'candidates')||Object.hasOwn(args,'baseline_cost_cents')))))return {error:'Basic trial permits single-platform checks only. Request beta access for advanced planning.',status:403,quota};
  try{
   let data=handlers[name](args);
   if(count>TRIAL_FULL&&name==='validate_and_fix')data={...data,results:data.results.map(({fixes,...rest})=>({...rest,fixes:[]})),fix_suggestions_withheld:true};
   return {data:{...data,beta:quota},status:200};
  }catch{return {error:'Invalid or unsupported input. See the tool schema and README.',status:400,quota};}
 }
 const remaining=await consume(env,key);if(remaining===null)return {error:'Daily beta quota exhausted. Retry after midnight UTC.',status:429,quota:quotaMeta(0)};
 try{return {data:{...handlers[name](args),beta:quotaMeta(remaining)},status:200};}catch{return {error:'Invalid or unsupported input. See the tool schema and README.',status:400,quota:quotaMeta(remaining)};}
}
export default {async fetch(request,env){
 const rawPath=new URL(request.url).pathname;
 const publicTrial=rawPath==='/trial/mcp'||rawPath.startsWith('/trial/v1/tools/');
 const path=publicTrial?rawPath.slice('/trial'.length):rawPath;
 if(request.method==='GET'&&path==='/health')return json({status:'ok',version:VERSION,billing_enabled:false,protocol_versions:SUPPORTED,public_trial_enabled:trialReady(env)});
 if(request.method==='GET'&&path==='/')return json({name:'Media Preflight Beta',version:VERSION,tools:TOOLS.map(t=>t.name),mcp:'/mcp',rest:'/v1/tools/{name}',access:'Invitation-only beta. Bearer key required.',public_trial:{enabled:trialReady(env),mcp:'/trial/mcp',rest:'/trial/v1/tools/{name}'}});
 if(path!=='/mcp'&&!path.startsWith('/v1/tools/'))return json({error:'Not found.'},404);
 if(request.headers.has('origin'))return json({error:'Browser-origin requests are not enabled.'},403);
 if(request.method!=='POST')return json({error:'Only POST is supported.'},405,{'allow':'POST'});
 if(!publicTrial&&!env.DB)return json({error:'Beta access database is not configured.'},503);
 if(publicTrial&&!trialReady(env))return json({error:'Public trial is not available.'},503);
 try{
 let key=null,trial=null;
 if(publicTrial){
  trial=await trialIdentity(request,env);
  if(!trial)return json({error:'Trusted client identity unavailable.'},403);
 }else{
  key=await authorize(request,env);if(!key)return json({error:'A valid beta bearer key is required.'},401,{'www-authenticate':'Bearer'});
 }
 let body;try{body=await readBody(request);}catch{return json({error:'Invalid JSON or request exceeds 32 KiB.'},400);}
 if(publicTrial){
  const limiter=path!=='/mcp'||body?.method==='tools/call'?env.TRIAL_EDGE:env.TRIAL_DISCOVERY_EDGE;
  const edge=await limiter.limit({key:trial.hash});
  if(edge?.success!==true)return json({error:'Public trial minute limit exceeded. Retry later.',limit_reason:'edge_rate_limit'},429,{'retry-after':'60'});
 }
 if(path!=='/mcp'){
 const result=await invoke(path.slice('/v1/tools/'.length),body,env,key,trial);return json(result.data??{error:result.error,beta:result.quota},result.status);
 }
 const id=object(body)&&['string','number'].includes(typeof body.id)?body.id:null;
 const version=request.headers.get('mcp-protocol-version');
 if(!object(body)||body.jsonrpc!=='2.0'||typeof body.method!=='string')return json(err(id,-32600,'Invalid JSON-RPC request.'),400);
 const modern=version===MODERN||body.method==='server/discover'||body.params?._meta?.[META_PREFIX+'protocolVersion']!==undefined||Boolean(version&&!LEGACY.includes(version));
 if(modern){
  const failure=checkModern(request,body,id);if(failure)return failure;
  if(body.method==='server/discover')return json(rpc(id,modernResult({ttlMs:0,cacheScope:'private',supportedVersions:SUPPORTED,capabilities:{tools:{}},instructions:'Metadata-only production planning, validation and recovery. Review unknown checks before delivery.'})));
  if(body.method==='tools/list')return json(rpc(id,modernResult({tools:TOOLS,ttlMs:0,cacheScope:'private'})));
  if(body.method==='tools/call'){
   if(!Object.hasOwn(handlers,body.params?.name))return modernError(id,-32602,'Unknown tool.');
   const result=await invoke(body.params.name,body.params.arguments??{},env,key,trial);
   const data=result.data??{error:result.error,beta:result.quota};
   return json(rpc(id,modernResult({content:[{type:'text',text:JSON.stringify(data)}],structuredContent:data,isError:result.status!==200})));
  }
  return modernError(id,-32601,'Method not found.');
 }
 if(!Object.hasOwn(body,'id'))return new Response(null,{status:202});
 if(id===null)return json(err(null,-32600,'Invalid request ID.'),400);
 if(body.method==='initialize')return json(rpc(id,{protocolVersion:LEGACY.includes(body.params?.protocolVersion)?body.params.protocolVersion:LEGACY[0],capabilities:{tools:{listChanged:false}},serverInfo:{name:'media-preflight-beta',version:VERSION}}));
 if(body.method==='ping')return json(rpc(id,{}));
 if(body.method==='tools/list')return json(rpc(id,{tools:TOOLS}));
 if(body.method==='tools/call'){
 const result=await invoke(body.params?.name,body.params?.arguments??{},env,key,trial);
 const data=result.data??{error:result.error,beta:result.quota};
 return json(rpc(id,{content:[{type:'text',text:JSON.stringify(data)}],structuredContent:data,...(result.status!==200?{isError:true}:{})}));
 }
 return json(err(id,-32601,'Method not found.'));
 }catch{return json({error:'Service temporarily unavailable.'},503);}
}};
