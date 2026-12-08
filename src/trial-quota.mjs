// Public trial quota storage is deliberately independent of D1.
export const TRIAL_DAILY=10;
export const TRIAL_FULL=2;
export const TRIAL_GLOBAL=1000;
export function trialReady(env){
 return env.PUBLIC_TRIAL_ENABLED==='true'&&typeof env.TRIAL_IP_SECRET==='string'&&env.TRIAL_IP_SECRET.length>=32&&typeof env.TRIAL_EDGE?.limit==='function'&&typeof env.TRIAL_DISCOVERY_EDGE?.limit==='function'&&typeof env.TRIAL_QUOTA?.idFromName==='function'&&typeof env.TRIAL_QUOTA?.get==='function';
}
export async function trialIdentity(request,env){
 const ip=request.headers.get('cf-connecting-ip');
 if(!ip||ip.length>64||!/^[a-fA-F0-9:.]+$/.test(ip))return null;
 const day=new Date().toISOString().slice(0,10);
 const secret=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.TRIAL_IP_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const signature=await crypto.subtle.sign('HMAC',secret,new TextEncoder().encode(day+'|'+ip.toLowerCase()));
 return {day,hash:Array.from(new Uint8Array(signature),x=>x.toString(16).padStart(2,'0')).join('')};
}
export async function reserveTrial(env,identity){
 const stub=env.TRIAL_QUOTA.get(env.TRIAL_QUOTA.idFromName('global-v1'));
 const response=await stub.fetch('https://quota.internal/reserve',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(identity)});
 const data=await response.json();
 if(response.status===429&&['ip_daily_limit','global_daily_limit'].includes(data.reason))return {denied:data.reason};
 if(!response.ok||!Number.isInteger(data.count)||data.count<1||data.count>TRIAL_DAILY)throw new Error('Invalid quota response.');
 return {count:data.count};
}
// One object coordinates global and per-IP counters in one SQLite transaction.
export class TrialQuota {
 constructor(ctx){
  this.storage=ctx.storage;
  this.sql=ctx.storage.sql;
  this.sql.exec('CREATE TABLE IF NOT EXISTS trial_day (id INTEGER PRIMARY KEY CHECK(id=1), day TEXT NOT NULL, total INTEGER NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS trial_ip (hash TEXT PRIMARY KEY, count INTEGER NOT NULL)');
 }
 reserve(day,hash){
  return this.storage.transactionSync(()=>{
   const current=this.sql.exec('SELECT day,total FROM trial_day WHERE id=1').toArray()[0];
   if(!current||current.day!==day){
    this.sql.exec('DELETE FROM trial_ip');
    this.sql.exec('INSERT INTO trial_day(id,day,total) VALUES(1,?,0) ON CONFLICT(id) DO UPDATE SET day=excluded.day,total=0',day);
   }
   const total=current?.day===day?current.total:0;
   if(total>=TRIAL_GLOBAL)return {denied:'global_daily_limit'};
   const count=this.sql.exec('SELECT count FROM trial_ip WHERE hash=?',hash).toArray()[0]?.count??0;
   if(count>=TRIAL_DAILY)return {denied:'ip_daily_limit'};
   this.sql.exec('INSERT INTO trial_ip(hash,count) VALUES(?,1) ON CONFLICT(hash) DO UPDATE SET count=count+1',hash);
   this.sql.exec('UPDATE trial_day SET total=total+1 WHERE id=1');
   return {count:count+1};
  });
 }
 async fetch(request){
  if(request.method!=='POST'||new URL(request.url).pathname!=='/reserve')return new Response(null,{status:404});
  const body=await request.json();
  const day=new Date().toISOString().slice(0,10);
  if(body?.day!==day||typeof body.hash!=='string'||!/^[a-f0-9]{64}$/.test(body.hash))return Response.json({error:'Invalid quota identity.'},{status:400});
  const result=this.reserve(day,body.hash);
  return result.denied?Response.json({reason:result.denied},{status:429}):Response.json(result);
 }
}
