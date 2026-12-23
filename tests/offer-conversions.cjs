// Playwright routes everything before opening the first page. Only the API
// response is simulated here. The tag scripts are external local fixtures.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const chat=require('./finance-chat.cjs');
const trace=require('./consent-trace.cjs');
const root=path.resolve(__dirname,'..'), tags=process.env.OFFLINE_TAG_DIR;
const origin='https://pracowniarachunkowosci.pl';
const channel=process.env.QUOTE_BROWSER_CHANNEL||'chrome';
const fixture=fs.readFileSync(path.join(tags,'gtm.js'),'utf8');
const conversion=fixture.match(/"vtp_conversionId":"(\d+)","vtp_conversionLabel":"([^"]+)"/);
assert.ok(conversion,'conversion in local tag');
const measurement=fs.readFileSync(path.join(root,'ksiegowosc-spolka-z-oo.html'),'utf8').match(/gtag\/js\?id=(G-[A-Z0-9]+)/)[1];
const report='Raport dla zarządu', quote='Wycena księgowości spółki';
const scenarios=['report','menu','quote','revokeDuringPost','reaccept','blocked','timeout','cit','manual','unknown','nonLeads'];
async function run(browser,mode) {
  const c=await browser.newContext({viewport:{width:390,height:705},isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});
  c.setDefaultTimeout(15000);
  await trace(c,(process.env.RUN_ID||channel)+'-'+mode);
  const errors=[],posts=[],leads=[],ads=[],others=[];
  let release, notify;
  const gotRequest=new Promise(resolve=>{notify=resolve;});
  const gate=new Promise(resolve=>{release=resolve;});
  await c.route('**/*',async r=>{
    const req=r.request(),url=new URL(req.url()),q=url.searchParams;
    if(url.origin===origin) {
      const file=path.resolve(root,'.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));
      if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()) return r.fulfill({path:file});
      return r.fulfill({status:404,body:''});
    }
    if(url.href==='https://api.web3forms.com/submit'&&req.method()==='POST') {
      posts.push(req.postDataJSON());
      notify();
      if(posts.length===1 && ['revokeDuringPost','timeout'].includes(mode)) await gate;
      return r.fulfill({status:200,json:{success:true}});
    }
    if(url.hostname==='www.googletagmanager.com'&&['/gtm.js','/gtag/js'].includes(url.pathname)) {
      if(mode==='blocked')return r.abort('blockedbyclient');
      return r.fulfill({path:path.join(tags,url.pathname==='/gtm.js'?'gtm.js':'ga.js')});
    }
    const body=req.postData()||'';
    if (/private_marker|example\.invalid|555123456/i.test(url.href+body))errors.push('field leak');
    if(url.pathname==='/g/collect'&&q.get('tid')===measurement) {
      for(const row of body.split('\n')) {
        const params=new URLSearchParams(url.search+'&'+row);
        if(params.get('en')==='generate_lead')leads.push({page:req.frame().page(),state:params.get('gcs')});
      }
    }
    if(q.get('en')==='conversion' && url.pathname.includes('/pagead/')) {
      const match=url.pathname.match(/^\/pagead\/(conversion|1p-conversion|viewthroughconversion)\/(\d+)\/?$/);
      if(!match || match[2]!==conversion[1] || q.get('label')!==conversion[2]) errors.push('Ads ID/label mismatch');
      else (match[1]==='viewthroughconversion'?others:ads).push({page:req.frame().page(),kind:match[1],host:url.hostname});
    }
    return r.fulfill({contentType:'application/javascript',body:url.pathname==='/lead-chat-ai.js'?'('+chat+')()':''});
  });
  const page=await c.newPage();
  const success=()=>page.evaluate(()=>(window.dataLayer||[]).filter(x=>x.event==='web3forms_success').map(x=>[x.form_id,x.inquiry_source]));
  const params='?utm_source=przyklad&gclid=DEMO_01&fbclid=DEMO_02&ignore=bad';
  const reports=['report','menu'].includes(mode);
  const landing=reports?'/raporty-zarzadcze-controlling.html':mode==='cit'?'/ksiegowosc-cit-estonski-online.html':'/';
  try {
    await page.goto(origin+landing+params+(mode==='unknown'?'&service=unknown#kontakt':''));
    await page.locator(mode==='reaccept'?'#acceptEssential':'#acceptAll').press('Enter');
    if(mode==='nonLeads') {
      // Exercise the existing handlers, without navigating to a service or
      // invoking a registered mail or telephone application.
      for(const selector of ['.js-track-calendly','a[href^="tel:"]','a[href^="mailto:"]']) {
        await page.locator(selector).first().evaluate(a=>{
          a.addEventListener('click',e=>e.preventDefault(),{once:true});
          a.click();
        });
      }
      assert.ok(await page.evaluate(()=>dataLayer.some(x=>x[0]==='event' && x[1]==='click_calendly')));
      await page.locator('#name').fill('Test');
      await page.waitForTimeout(3500);
      assert.deepEqual(await success(),[]);
      await page.goto(origin+'/ksiegowosc-spolka-z-oo.html#kalkulator-wyceny');
      await page.locator('[data-quote-calculator] input[name=documents]').fill('35');
      await page.waitForTimeout(3500);
      assert.deepEqual(await success(),[]);
      await page.goto(origin+'/thank-you.html');
      await page.waitForTimeout(3500);
      assert.deepEqual(await success(),[]);
      assert.equal(posts.length+ads.length+leads.length+others.length,0);
      assert.deepEqual(errors,[]);
      console.log('PASS booking click, phone, mail, form start, calculator, thank-you: 0 form conversions');
      return;
    }
    if (reports) {
      if(mode==='menu')await page.locator('.burger').tap();
      await page.locator(mode==='menu'?'header a.contact':'.hero a[href*="service=raport-zarzadu"]').first().tap();
      await page.waitForURL(u=>u.searchParams.get('service')==='raport-zarzadu'&&u.hash==='#kontakt');
      const final=new URL(page.url());
      assert.equal(final.searchParams.get('utm_source'),'przyklad');
      assert.equal(final.searchParams.get('gclid'),'DEMO_01');
      assert.ok(!final.searchParams.has('ignore'));
    } else if(mode==='cit') {
      await page.getByRole('link',{name:'Wyceń księgowość na estońskim CIT',exact:true}).first().tap();
      await page.waitForURL(origin+'/?service=estonski-cit#kontakt');
    } else if(mode==='quote') {
      await page.locator('a[href="#wycena-spolki"]').first().tap();
      await page.waitForURL(u=>u.hash==='#wycena-spolki');
    } else if(mode!=='unknown') await page.goto(origin+'/'+params+'#kontakt');
    await page.waitForLoadState();
    const f=page.locator('#leadForm');
    await page.waitForFunction(()=>{
      const r=document.querySelector('#name').getBoundingClientRect();
      return r.top>=document.querySelector('header').getBoundingClientRect().bottom-1 && r.bottom<=innerHeight;
    });
    const field=Math.round((await page.locator('#name').boundingBox()).y);
    const topic=f.locator('[name=topic]');
    const initial=reports?report:mode==='quote'?quote:mode==='cit'?'Estoński CIT':'Księgowość spółki z o.o.';
    assert.equal(await topic.inputValue(),initial);
    if(mode==='manual'||mode==='cit'){
      await topic.selectOption('Estoński CIT');
      assert.equal(await page.locator('.hp-contact__intro h2').innerText(),'Wyceń księgowość na estońskim CIT');
      assert.equal(await f.locator('[name=subject]').inputValue(),'Estoński CIT - nowe zapytanie');
      assert.ok(await f.locator('[name=documents]').isEnabled());
      await topic.selectOption(report);
      assert.ok(await f.locator('[name=documents]').isDisabled());
      if(mode==='cit')await topic.selectOption('Estoński CIT');
    }
    const expected=mode==='manual'?report:initial;
    const submit=()=>f.evaluate(el=>{el.requestSubmit();el.requestSubmit();});
    await submit();
    assert.equal(posts.length,0);
    assert.ok(await f.evaluate(el=>!el.checkValidity()));
    assert.deepEqual(await success(),[]);
    for (const [k,v] of Object.entries({name:'Test',email:'qa@example.invalid',phone:'555123456',message:'private_marker'}))await f.locator('[name='+k+']').fill(v);
    await f.locator('[name=consent]').check();
    let panel;
    const choose=async choice=>{
      if(!panel){panel=await c.newPage();await panel.goto(origin+'/polityka-prywatnosci.html#cookie-settings');}
      await panel.locator('[data-choice="'+choice+'"]').press('Enter');
      await page.waitForFunction(v=>localStorage.getItem('cookieConsent')===v,choice);
    };
    if(mode==='reaccept')await choose('all');
    assert.equal(ads.length+leads.length,0);
    await submit();
    await gotRequest;
    if(mode==='revokeDuringPost')await choose('essential');
    if(mode==='timeout'){
      await f.locator('[data-state=error]').waitFor({timeout:40000});
      assert.equal(await f.locator('[name=message]').inputValue(),'private_marker');
      assert.deepEqual(await success(),[]);
      assert.equal(ads.length+leads.length,0);
    }
    release();
    if(mode==='timeout')await submit();
    const status=f.locator('[data-state=success]');
    await status.waitFor();
    assert.match(await status.innerText(),/System przyjął/);
    const decision=await page.evaluate(()=>localStorage.getItem('cookieConsent'));
    const granted=mode!=='revokeDuringPost';
    assert.equal(decision,granted?'all':'essential');
    if(!granted)await choose('all'); // do not replay a previously accepted lead
    await page.waitForTimeout(3500);
    assert.equal(posts.length,mode==='timeout'?2:1);
    const post=posts.at(-1);
    assert.equal(post.topic,expected);
    assert.equal(post.inquiry_source,'strona-glowna');
    assert.equal(post.message,'private_marker');
    if(expected==='Estoński CIT')assert.equal(post.subject,'Estoński CIT - nowe zapytanie');
    if(expected===report)for(const key of ['utm_source','gclid','fbclid','documents'])assert.ok(!(key in post));
    const events=await success();
    const count=Number(granted&&mode!=='blocked');
    console.log(mode,expected,field,'valid POST',posts.length,'200 true',decision,'events',events.length,leads.length,ads.length,ads.map(x=>x.host+'/'+x.kind).join(','),'companion',others.length,'errors',errors);
    assert.deepEqual(events,granted?[['leadForm','strona-glowna']]:[]);
    assert.equal(leads.length,count);
    assert.ok(leads.every(x=>x.state==='G111'&&x.page===page));
    assert.equal(ads.length,count);
    assert.ok(ads.every(x=>x.page===page));
    assert.deepEqual(errors,[]);
  } finally {release();await c.close();}
}
(async()=>{
  const browser=await chromium.launch({channel});
  console.log(channel,browser.version());
  try {
    for(const mode of scenarios) {
      if(process.argv.includes('--non-leads') && mode!=='nonLeads')continue;
      try {await run(browser,mode);} catch(e){console.error(mode,e.message.slice(0,320),e.stack.split('\n').find(l=>l.includes('at run')));process.exitCode=1;}
    }
  } finally {await browser.close();}
})();
