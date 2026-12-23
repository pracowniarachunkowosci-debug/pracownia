// Optional, test-only observer. Only allowlisted metadata leaves the browser.
const fs = require('node:fs');
const path = require('node:path');
function instrument() {
  if (self !== top) return;
  const doc = performance.timeOrigin;
  const emit = (type, info={}) => console.debug('consent-trace '+JSON.stringify({
    ms:Date.now(),doc,visible:document.visibilityState,focus:document.hasFocus(),type,...info
  }));
  const decision = v => ['all','essential'].includes(v) ? v : null;
  const label = s => /^(?:gtm\.[a-zA-Z]+|local_check_(?:before|after|again)|web3forms_success|generate_lead|user_engagement|form_start|form_submit|page_view|scroll|click_calendly|conversion)$/.test(s) ? s : (s?'other':null);
  const fields = p => ({en:label(p.get('en')),gcs:p.get('gcs'),seq:p.get('_s'),update:p.get('gcu')});
  emit('document',{navigation:performance.getEntriesByType('navigation')[0]?.type});
  for (const t of ['storage','pageshow','pagehide','visibilitychange','focus','blur']) {
    addEventListener(t,e=>emit(t,{persisted:e.persisted,decision:decision(e.newValue)}));
  }
  const get=Storage.prototype.getItem;
  Storage.prototype.getItem=function(key) {
    const result=get.apply(this,arguments);
    if (key==='cookieConsent') emit('read',{decision:decision(result)});
    return result;
  };
  const layer=window.dataLayer=window.dataLayer||[], push=layer.push;
  layer.push=function(...args) {
    for (const x of args) {
      if (x?.[0]==='consent') emit('consent',{action:x[1],analytics:x[2]?.analytics_storage,ads:x[2]?.ad_storage});
      else if (x?.[0]==='config') emit('config',{target:String(x[1]).split('-')[0],auto:x[2]?.send_page_view!==false});
      else emit('layer',{en:label(x?.event || (x?.[0]==='event'?x[1]:x?.[0]))});
    }
    return push.apply(this,args);
  };
  let id=0;
  function observe(kind, input, body) {
    const url=new URL(input?.url||input,location.href);
    if (!['/g/collect','/submit'].includes(url.pathname) && !url.pathname.includes('/pagead/')) return;
    const call=++id;
    emit(kind,{call,path:url.pathname.replace(/\d{5,}/g,'id'),...fields(url.searchParams)});
    if (url.pathname==='/g/collect' && body) {
      Promise.resolve(body.text ? body.text() : String(body)).then(text=>{
        for (const row of text.split('\n')) emit('payload',{call,...fields(new URLSearchParams(row))});
      });
    }
    return call;
  }
  const send=navigator.sendBeacon;
  navigator.sendBeacon=function(url,data){
    observe('beacon',url,data);
    return send.apply(this,arguments);
  };
  const fetchNative=window.fetch;
  window.fetch=function(input,opts) {
    const call=observe('fetch',input,opts?.body);
    const result=fetchNative.apply(this,arguments);
    if (call) result.then(r=>emit('response',{call,status:r.status}),()=>emit('rejection',{call}));
    return result;
  };
  document.addEventListener('load',e=>{
    if (e.target?.tagName==='SCRIPT' && e.target.src) {
      const u=new URL(e.target.src);
      emit('script',{path:u.pathname,target:u.searchParams.get('id')?.split('-')[0]});
    }
  },true);
}
module.exports=async function trace(context,run) {
  const dir=process.env.CONSENT_TRACE;
  if (!dir) return;
  const log=fs.createWriteStream(path.join(dir,run+'.jsonl'),{flags:'wx'});
  let next=0;
  context.on('close',()=>log.end());
  context.on('page',page=>{
    const tab=++next;
    let nav=0,doc,visible,focus;
    const record=event=>log.write(JSON.stringify({run,tab,nav,doc,ms:Date.now(),visible,focus,...event})+'\n');
    page.on('framenavigated',frame=>{
      if (frame===page.mainFrame()) {nav++;record({type:'navigation',path:new URL(frame.url()).pathname});}
    });
    page.on('console',message=>{
      const s=message.text();
      if (!s.startsWith('consent-trace ')) return;
      const data=JSON.parse(s.slice(14));
      ({doc,visible,focus}=data);
      record(data);
    });
    const ids=new Map();
    page.on('request',req=>{
      const u=new URL(req.url());
      if (u.pathname==='/g/collect' || u.pathname==='/submit' || u.pathname.includes('/pagead/') || req.resourceType()==='script') {
        ids.set(req,ids.size+1);
        const p=u.searchParams;
        record({type:'request',id:ids.get(req),method:req.method(),kind:req.resourceType(),path:u.pathname.replace(/\d{5,}/g,'id'),
          en:p.get('en'),gcs:p.get('gcs'),seq:p.get('_s'),update:p.get('gcu'),bytes:req.postDataBuffer()?.length||0});
      }
    });
    page.on('requestfailed',req=>{if(ids.has(req))record({type:'failed',id:ids.get(req),error:req.failure()?.errorText});});
    page.on('requestfinished',req=>{if(ids.has(req))record({type:'finished',id:ids.get(req)});});
  });
  await context.addInitScript(instrument);
};
