export const VERSION = '0.3.0';
export const RULE_VERSION = '2026-12-08.1';
export const SOURCES = Object.freeze({
  shorts: 'https://support.google.com/youtube/answer/15424877?hl=en',
  tiktok: 'https://developers.tiktok.com/docs/en/content-posting-api-media-transfer-guide',
  tiktok_post: 'https://developers.tiktok.com/docs/en/content-posting-api-reference-direct-post',
  tiktok_status: 'https://developers.tiktok.com/docs/en/content-posting-api-reference-get-video-status',
  instagram: 'https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api?entity=request-23987686-44282184-4e45-416a-97df-37f581b8679b',
  adobe: 'https://helpx.adobe.com/stock/contributor/submit-your-content/submit-videos/technical-requirements-for-video-submissions.html',
  adobe_ai: 'https://helpx.adobe.com/stock/contributor/submit-your-content/submit-generative-ai-content/generative-ai-content-guidelines.html',
  shutterstock: 'https://submit.shutterstock.com/help/en/articles/10594622-content-policy-updates-ai-generated-content',
  youtube_errors: 'https://developers.google.com/youtube/data/reference/rest/v3/errors'
});
export const TARGETS = ['youtube_shorts','tiktok','instagram_reels','adobe_stock','shutterstock'];
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const num = x => typeof x === 'number' && Number.isFinite(x);
const positive = x => num(x) && x > 0;
const cents = x => Number.isSafeInteger(x) && x >= 0 && x <= 100000000;
const need = (ok, message) => { if (!ok) throw new Error(message); };
const summary = checks => checks.some(c=>c.status==='FAIL')?'FAIL':checks.some(c=>c.status==='UNKNOWN')?'UNKNOWN':'PASS';
const checked = (id, value, predicate, source, message) => ({id,status:value===undefined?'UNKNOWN':predicate(value)?'PASS':'FAIL',source,message});
function targets(a) { need(Array.isArray(a)&&a.length>0&&a.length<=5&&a.every(x=>TARGETS.includes(x))&&new Set(a).size===a.length,'Select one to five distinct supported platforms.'); return a; }
function media(m) {
  need(object(m),'Media metadata must be an object.');
  for(const k of ['width','height','size_bytes']) if(m[k]!==undefined) need(Number.isSafeInteger(m[k])&&m[k]>0,'Dimensions and file size must be positive integers.');
  for(const k of ['duration_seconds','fps','video_bitrate_bps']) if(m[k]!==undefined) need(positive(m[k]),'Duration, frame rate and bitrate must be positive numbers.');
  for(const k of ['container','video_codec','audio_codec']) if(m[k]!==undefined) need(typeof m[k]==='string'&&/^[a-z0-9_]{1,24}$/.test(m[k]),'Use normalized lowercase codec and container identifiers.');
  for(const k of ['ai_generated','ai_disclosed','commercial_rights_confirmed','faststart']) if(m[k]!==undefined) need(typeof m[k]==='boolean','Provenance and disclosure flags must be boolean.');
  return m;
}
function eligibility(p,m,planning=false) {
  if(p==='shutterstock') return checked('contributor_ai_policy',m.ai_generated,v=>!v,SOURCES.shutterstock,'Contributor-submitted generative AI content is not accepted. Other eligibility requirements remain unchecked.');
  if(p==='adobe_stock') {
    if(m.ai_generated===undefined) return {id:'ai_provenance',status:'UNKNOWN',source:SOURCES.adobe_ai,message:'Declare whether the asset is AI-generated.'};
    if(m.ai_generated) {
      if(m.commercial_rights_confirmed===false) return {id:'commercial_rights',status:'FAIL',source:SOURCES.adobe_ai,message:'Commercial stock submission rights are required.'};
      if(m.commercial_rights_confirmed!==true) return {id:'commercial_rights',status:'UNKNOWN',source:SOURCES.adobe_ai,message:'Confirm rights to license the generated asset.'};
      if(!planning&&m.ai_disclosed!==true) return {id:'ai_disclosure',status:m.ai_disclosed===false?'FAIL':'UNKNOWN',source:SOURCES.adobe_ai,message:'Apply the required generative AI disclosure before submission.'};
      return {id:'ai_eligibility',status:'PASS',source:SOURCES.adobe_ai,message:'Caller attests to commercial rights; generative AI labeling is required. This is not a legal or moderation clearance.'};
    }
  }
  return null;
}
const adobeSizes = new Set(['1920x1080','2048x1080','3840x2160','4096x2160','4096x2304','2304x4096','2160x4096','2160x3840','1080x1920','1080x1080','2160x2160']);
function checkPlatform(p,m,options={}) {
  const checks=[]; const add=(id,v,f,s,msg)=>checks.push(checked(id,v,f,s,msg));
  const range=(lo,hi)=>v=>v>=lo&&v<=hi;
  const one=(...a)=>v=>a.includes(v);
  const e=eligibility(p,m,options.planning); if(e) checks.push(e);
  if(p==='youtube_shorts') {
    add('shorts_duration',m.duration_seconds,range(0.001,180),SOURCES.shorts,'Shorts classification: no more than three minutes.');
    add('shorts_aspect',m.width&&m.height?m.width/m.height:undefined,v=>v<=1,SOURCES.shorts,'Square or vertical display aspect ratio; supply display dimensions after rotation.');
  } else if(p==='tiktok') {
    const s=SOURCES.tiktok;
    add('container',m.container,one('mp4','mov','webm'),s,'Supported media container.');
    add('video_codec',m.video_codec,one('h264','hevc','vp8','vp9'),s,'Supported video codec.');
    add('fps',m.fps,range(23,60),s,'Frame rate must be between 23 and 60 fps.');
    for(const k of ['width','height']) add(k,m[k],range(360,4096),s,'Both dimensions must be within 360 to 4096 pixels.');
    const cap=options.tiktok_max_duration_seconds;
    add('duration',m.duration_seconds,range(0.001,cap??180),s,cap?'Caller-supplied creator limit.':'Conservative three-minute planning limit; creator-specific limits may differ.');
    add('file_size',m.size_bytes,range(1,4000000000),s,'Conservative 4 GB decimal byte limit.');
  } else if(p==='instagram_reels') {
    const s=SOURCES.instagram;
    add('container',m.container,one('mov','mp4'),s,'Reels publishing API container.');
    add('fps',m.fps,range(23,60),s,'Reels publishing API frame rate.');
    add('duration',m.duration_seconds,range(3,900),s,'Reels publishing API duration.');
    add('video_codec',m.video_codec,one('h264','hevc'),s,'Reels publishing API video codec.');
    checks.push({id:'additional_reels_requirements',status:'UNKNOWN',source:s,message:'Verify account, audio, bitrate, container internals and current size limit for the exact publishing endpoint.'});
  } else if(p==='adobe_stock') {
    const s=SOURCES.adobe;
    add('duration',m.duration_seconds,range(5,60),s,'Stock footage duration.');
    add('file_size',m.size_bytes,range(1,3900000000),s,'Maximum decimal file size.');
    add('container',m.container,one('mov','mpg','mp4'),s,'Supported container.');
    add('video_codec',m.video_codec,one('prores','h264','mpeg2video','mpeg4','mjpeg','png'),s,'Supported video codec.');
    add('fps',m.fps,v=>[23.98,24,25,29.97,30,50,59.94,60].some(f=>Math.abs(v-f)<0.01),s,'Standard stock frame rates.');
    checks.push({id:'resolution',status:m.width&&m.height?(adobeSizes.has(`${m.width}x${m.height}`)?'PASS':'UNKNOWN'):'UNKNOWN',source:s,message:'Listed native resolutions; other widescreen sizes require review. Do not upscale solely to pass a check.'});
  } else checks.push({id:'technical_requirements',status:'UNKNOWN',source:SOURCES.shutterstock,message:'Technical requirements are not implemented for Shutterstock.'});
  return {platform:p,status:summary(checks),checks,upload_guaranteed:false};
}
function geometry(o) {
  if(o===undefined) return {status:'UNKNOWN',message:'No overlay geometry supplied.'};
  need(object(o)&&Array.isArray(o.boxes)&&Array.isArray(o.zones)&&o.boxes.length<=100&&o.zones.length<=16,'Supply at most 100 overlay boxes and 16 exclusion zones.');
  const rect=r=>Array.isArray(r)&&r.length===4&&r.every(num)&&r[0]>=0&&r[1]>=0&&r[2]<=1&&r[3]<=1&&r[0]<r[2]&&r[1]<r[3];
  need([...o.boxes,...o.zones].every(rect),'Use normalized rectangles [left, top, right, bottom].');
  if(!o.boxes.length||!o.zones.length)return {status:'UNKNOWN',message:'Both overlay boxes and exclusion zones are required.'};
  const hits=[]; let count=0;
  o.boxes.forEach((a,i)=>o.zones.forEach((b,j)=>{const area=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1])); if(area>0){count++;if(hits.length<100)hits.push({box_index:i,zone_index:j,overlap_fraction:Number((area/((a[2]-a[0])*(a[3]-a[1]))).toFixed(6))});}}));
  return {status:count?'FAIL':'PASS',scope:'caller_supplied_static_geometry',collision_count:count,hits,truncated:count>100,message:'Not a platform UI map or temporal visibility guarantee.'};
}
function fixes(p,m,result) {
  const failed=result.checks.filter(c=>c.status==='FAIL');
  if(!failed.length) return [];
  if(failed.some(c=>!['container','video_codec'].includes(c.id))) return [];
  if(!['tiktok','instagram_reels','adobe_stock'].includes(p))return [];
  if(m.container!=='mp4'&&m.video_codec==='h264'&&['aac','none'].includes(m.audio_codec)&&failed.every(c=>c.id==='container'))return [{mode:'SAFE_FIX',argv:['ffmpeg','-n','-i','INPUT','-map','0:v:0','-map','0:a:0?','-c','copy','-movflags','+faststart','OUTPUT.mp4'],reencode:false,warning:'Remux only if the streams are compatible. Extra streams and metadata may not be preserved. Revalidate the output.'}];
  if(failed.some(c=>c.id==='video_codec')&&['mp4','mov','webm','mpg'].includes(m.container)&&m.video_codec) return [{mode:'QUALITY_FIX',argv:['ffmpeg','-n','-i','INPUT','-map','0:v:0','-map','0:a:0?','-c:v','libx264','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart','OUTPUT.mp4'],reencode:true,warning:'Lossy conversion may alter color, quality, audio and file size. Preserve the source and revalidate. No upload guarantee.'}];
  return [];
}
const savings=(baseline,optimized)=>({estimated_gpu_cost_saved_usd:cents(baseline)&&cents(optimized)?Math.max(0,baseline-optimized)/100:null,saving_basis:cents(baseline)&&cents(optimized)?'caller_supplied_counterfactual_costs':'not_quantified',saving_is_estimated:true,aggregate_eligible:false});
const base=()=>({rule_version:RULE_VERSION,sources_checked_on:'2026-12-08',scope:'Partial metadata checks; no upload, moderation, rights or acceptance guarantee.'});
function options(a) {if(a.tiktok_max_duration_seconds!==undefined)need(positive(a.tiktok_max_duration_seconds)&&a.tiktok_max_duration_seconds<=600,'Creator duration limit must be within 600 seconds.');return a;}
export function validateAndFix(a) {
  need(object(a),'Expected arguments object.'); options(a); const m=media(a.media), t=targets(a.targets);
  const results=t.map(p=>{const r=checkPlatform(p,m,a);return {...r,fixes:fixes(p,m,r)};});
  const overlay=geometry(a.overlay);
  return {...base(),status:summary([...results,...(a.overlay===undefined?[]:[overlay])]),results,overlay,...savings(undefined,undefined)};
}
export function planProduction(a) {
  need(object(a),'Expected arguments object.'); options(a);const t=targets(a.targets), provenance=media(a.provenance??{});
  const excluded=[],active=[]; for(const p of t){const e=eligibility(p,provenance,true);if(e?.status==='FAIL')excluded.push({platform:p,...e});else active.push(p);}
  const supplied=a.candidates!==undefined;
  const candidates=a.candidates??[{id:'vertical_master_example',media:{width:1080,height:1920,duration_seconds:8,fps:30,container:'mp4',video_codec:'h264'},cost_cents:null}];
  need(Array.isArray(candidates)&&candidates.length>0&&candidates.length<=20,'Supply one to twenty candidate profiles.');
  const seen=new Set(); const profiles=candidates.map(c=>{need(object(c)&&typeof c.id==='string'&&/^[a-zA-Z0-9_-]{1,48}$/.test(c.id)&&!seen.has(c.id),'Candidate IDs must be distinct safe identifiers.');seen.add(c.id);need(c.cost_cents===null||c.cost_cents===undefined||cents(c.cost_cents),'Cost must be a nonnegative integer in USD cents.');const input=media(c.media);const m={...input,...Object.fromEntries(['ai_generated','ai_disclosed','commercial_rights_confirmed'].filter(k=>provenance[k]!==undefined).map(k=>[k,provenance[k]]))};const output=Object.fromEntries(['width','height','duration_seconds','fps','container','video_codec','audio_codec','size_bytes','video_bitrate_bps'].filter(k=>m[k]!==undefined).map(k=>[k,m[k]]));return {id:c.id,media:output,cost_cents:c.cost_cents??null,results:active.map(p=>checkPlatform(p,m,{...a,planning:true}))};});
  const full=(1<<active.length)-1,dp=new Map([[0,{cost:0,ids:[]}]]);
  for(const c of profiles){if(c.cost_cents===null)continue;let mask=0;c.results.forEach((r,i)=>{if(r.status==='PASS')mask|=1<<i;});if(!mask)continue;for(const [old,v] of [...dp]){const next=old|mask,proposal={cost:v.cost+c.cost_cents,ids:[...v.ids,c.id]},previous=dp.get(next);if(!previous||proposal.cost<previous.cost||(proposal.cost===previous.cost&&proposal.ids.length<previous.ids.length))dp.set(next,proposal);}}
  const best=active.length&&supplied?dp.get(full):null;
  const possible=profiles.filter(c=>active.length&&c.results.every(r=>r.status!=='FAIL')).sort((x,y)=>x.results.filter(r=>r.status==='UNKNOWN').length-y.results.filter(r=>r.status==='UNKNOWN').length||(x.cost_cents??Infinity)-(y.cost_cents??Infinity));
  const baseline=best&&cents(a.baseline_cost_cents)?a.baseline_cost_cents:undefined;
  return {...base(),status:!active.length?'NO_ELIGIBLE_TARGETS':best?'PLAN_FOUND':possible.length?'CONDITIONAL_PLAN':'NO_VERIFIED_PLAN',excluded_targets:excluded,active_targets:active,selected_candidate_ids:best?.ids??[],planned_cost_cents:best?.cost??null,conditional_single_master:possible[0]?.id??null,profiles,...savings(baseline,best?.cost),message:'Candidate generation capability is caller-supplied, not verified. Estimates apply only to the same delivery scope. Do not sum repeated estimates.'};
}
const ERRORS=Object.freeze({
 'youtube_shorts|videos.insert|uploadLimitExceeded':['ACCOUNT_LIMIT','Wait for the channel upload limit to reset; this is distinct from API project quota.',SOURCES.youtube_errors],
 'tiktok|direct_post|rate_limit_exceeded':['RATE_LIMIT','Respect Retry-After if provided and check endpoint limits before retrying.',SOURCES.tiktok_post],
 'tiktok|direct_post|scope_not_authorized':['AUTHORIZATION','Request the required publishing scope from the user.',SOURCES.tiktok_post],
 'tiktok|direct_post|access_token_invalid':['AUTHENTICATION','Refresh or reauthorize the access token through the official flow.',SOURCES.tiktok_post],
 'tiktok|direct_post|internal_error':['TRANSIENT_OR_UNKNOWN','Check publishing status before attempting another submission.',SOURCES.tiktok_post],
 'tiktok|direct_post|url_ownership_unverified':['URL_OWNERSHIP','Verify ownership of the URL prefix or use an authorized transfer method.',SOURCES.tiktok_post],
 'tiktok|post_status|file_format_check_failed':['MEDIA_FORMAT','Inspect the media metadata and run validate_and_fix before submitting again.',SOURCES.tiktok_status]
});
export function explainError(a) {
  need(object(a)&&TARGETS.includes(a.platform)&&typeof a.endpoint==='string'&&object(a.payload),'Supply platform, endpoint and a JSON error object. Remove credentials before sending.');
  const error=object(a.payload.error)?a.payload.error:{}, data=object(a.payload.data)?a.payload.data:{};
  const codes=a.platform==='youtube_shorts'&&Array.isArray(error.errors)?[...new Set(error.errors.map(e=>e?.reason).filter(v=>typeof v==='string'))]:[a.endpoint==='post_status'?data.fail_reason:error.code].filter(v=>typeof v==='string');
  const key=`${a.platform}|${a.endpoint}|${codes[0]??''}`, row=codes.length===1&&Object.hasOwn(ERRORS,key)?ERRORS[key]:null;
  return {...base(),status:row?'IDENTIFIED':'UNKNOWN',category:row?.[0]??'UNCLASSIFIED',next_action:row?.[1]??'Consult the endpoint documentation. Do not retry automatically.',source:row?.[2]??null,retry_automatically:false,...savings(undefined,undefined)};
}
