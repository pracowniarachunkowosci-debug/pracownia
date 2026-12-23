// Route before creating any tabs. No network fallback, no production submissions.
const fs=require('node:fs'),path=require('node:path');
const chat=require('./finance-chat.cjs');
const root=path.resolve(__dirname,'..'),origin='http://127.0.0.1:8757';
const channel=process.env.QUOTE_BROWSER_CHANNEL||'chrome';
const before=process.argv.includes('--before');
async function launch(){
  const {webkit,chromium}=require('playwright');
  return channel==='webkit'?webkit.launch():chromium.launch({channel});
}
async function setup(browser,width,height){
  const c=await browser.newContext({viewport:{width,height},hasTouch:width<900,isMobile:width<900,
    serviceWorkers:'block',reducedMotion:'reduce'});
  const api={posts:[],fail:false,errors:[]};
  c.setDefaultTimeout(6000);
  c.on('page',p=>p.on('pageerror',e=>api.errors.push(e.message)));
  await c.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(req.method()==='POST'&&u.href==='https://api.web3forms.com/submit'){
      const {topic,message,subject,documents,inquiry_source,utm_source,gclid}=req.postDataJSON();
      api.posts.push({topic,message,subject,documents,inquiry_source,utm_source,gclid});
      return r.fulfill({status:api.fail?500:200,json:{success:!api.fail}});
    }
    if(u.origin===origin&&req.method()==='GET'){
      const file=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
      if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return r.fulfill({path:file});
    }
    return r.fulfill({contentType:'application/javascript',body:u.pathname==='/lead-chat-ai.js'?'('+chat+')()':''});
  });
  return {c,api,page:await c.newPage()};
}
module.exports={setup,launch,origin,root,channel,before};
