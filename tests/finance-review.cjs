// Playwright intercepts every URL, including native form navigation without JS.
// node tests/finance-review.cjs [--tags] (requires OFFLINE_TAG_DIR for --tags).
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const adsRequest = require('./ads-request.cjs');
const path = require('node:path');
const chat = require('./finance-chat.cjs');
const root = path.resolve(__dirname, '..');
const origin = 'https://pracowniarachunkowosci.pl';
const tags = process.argv.includes('--tags');
const channel = process.env.QUOTE_BROWSER_CHANNEL || undefined;
const measurement = fs.readFileSync(path.join(root,'ksiegowosc-spolka-z-oo.html'),'utf8').match(/gtag\/js\?id=(G-[A-Z0-9]+)/)[1];
const services = {
  'raport-zarzadu':'Raport dla zarządu',
  'plynnosc-finansowa':'Prognoza płynności finansowej',
  'partner-finansowy':'Partner finansowy dla zarządu',
  'automatyzacja-finansow':'Automatyzacja finansów i księgowości',
  'zewnetrzny-dzial-finansowy':'Zewnętrzny dział finansowy',
  'analiza-finansowa':'Jednorazowa analiza finansowa'
};
const quote = 'Wycena księgowości spółki';
const alias = 'Controlling i raporty zarządcze';
const campaign = {utm_source:'przyklad',utm_medium:'demo',utm_campaign:'test',utm_content:'abc',utm_term:'def',gclid:'DEMO_01',fbclid:'DEMO_02'};
const contact = key => origin+'/?'+new URLSearchParams({...campaign,unknown:'ignore',...(key ? {service:key} : {})})+'#kontakt';
const message = 'private_marker';
const errors = [];
async function setup(browser, width=390, height=705, js=true) {
  const context = await browser.newContext({viewport:{width,height}, javaScriptEnabled:js,
    isMobile:width<900,hasTouch:width<900,serviceWorkers:'block',reducedMotion:'reduce'});
  const state = {posts:[],accept:true,ga:0,ads:0,requests:[],fixtures:new Set(),blocked:new Set()};
  context.setDefaultTimeout(12000);
  context.on('requestfailed', r=>{
    if (r.failure()?.errorText.includes('BLOCKED')) state.blocked.add(new URL(r.url()).hostname);
  });
  context.on('page',p=>p.on('pageerror',e=>errors.push(e.name)));
  await context.route('**/*',route=>{
    const req=route.request(), url=new URL(req.url());
    if (url.origin===origin) {
      const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if (file.startsWith(root+path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({path:file});
      return route.fulfill({status:404,body:''});
    }
    if (url.href==='https://api.web3forms.com/submit' && req.method()==='POST') {
      state.posts.push(req.postDataJSON());
      return route.fulfill({status:state.accept?200:500,json:{success:state.accept}});
    }
    if (tags && url.hostname==='www.googletagmanager.com' && ['/gtm.js','/gtag/js'].includes(url.pathname)) {
      const file=url.pathname==='/gtm.js'?'gtm.js':'ga.js';
      state.fixtures.add(file);
      return route.fulfill({path:path.join(process.env.OFFLINE_TAG_DIR,file)});
    }
    const body=req.postData()||'';
    if (/private_marker|example\.invalid|555123456/i.test(url.href+body)) errors.push('field leak');
    if (url.pathname==='/g/collect' && url.searchParams.get('tid')===measurement) {
      for (const line of body.split('\n')) if (new URLSearchParams(url.search+'&'+line).get('en')==='generate_lead') state.ga++;
    }
    const ads=adsRequest(url);
    if (ads) state.requests.push(ads);
    if (ads==='conversion' || ads==='1p-conversion') state.ads++;
    if (url.pathname.includes('/pagead/') && url.searchParams.get('en')==='conversion' && !ads) errors.push('Unknown Ads transport');
    return route.fulfill({contentType:'application/javascript',body:url.pathname==='/lead-chat-ai.js'?'('+chat+')()':''});
  });
  const page=await context.newPage();
  const form=page.locator('#leadForm');
  async function fill() {
    for (const [name,text] of Object.entries({name:'Test',email:'qa@example.invalid',phone:'555123456',message}))
      await form.locator('[name='+name+']').fill(text);
    await form.locator('[name=consent]').press('Space');
  }
  return {context,page,state,form,fill};
}
function verify(post,allowed=false,documents) {
  assert.equal(post.message,message);
  assert.equal(post.documents,documents);
  assert.ok(!('unknown' in post));
  for (const [key,value] of Object.entries(campaign)) assert.equal(post[key],allowed?value:undefined,key);
}
async function navigation(browser,width,height) {
  const {context,page}=await setup(browser,width,height);
  await page.goto(origin+'/');
  await page.locator('#acceptEssential').click();
  const positions=[];
  const topic=page.locator('#topic');
  const docs=page.locator('#documents');
  async function inspect(label) {
    await page.waitForLoadState();
    await page.waitForTimeout(450);
    assert.equal(await topic.inputValue(),label);
    const field=await page.locator('#name').boundingBox();
    const header=await page.locator('header').first().boundingBox();
    positions.push(Math.round(field.y));
    assert.ok(field.y>=header.y+header.height-1 && field.y+field.height<=height,[width,label,field.y].join(' '));
    assert.ok(await page.locator('.fin-phone[href^="tel:"]').isVisible());
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  }
  await page.goto(origin+'/raporty-zarzadcze-controlling.html');
  if (await page.locator('.burger').isVisible()) await page.locator('.burger').tap();
  await page.locator('header a.contact').press('Enter');
  await page.waitForURL(origin+'/?service=raport-zarzadu#kontakt');
  await inspect(services['raport-zarzadu']);
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'name');
  await page.keyboard.press('Shift+Tab');
  assert.ok(await page.locator('.fin-phone:focus').count());
  for (let i=0;i<2;i++) {
    await page.goto(origin+'/oferta.html');
    const links=page.getByRole('link',{name:'Poproś o wstępną wycenę',exact:true});
    assert.equal(await links.count(),2);
    await links.nth(i).press('Enter');
    await page.waitForURL(origin+'/?service=wycena-spolki#kontakt');
    await inspect(quote);
  }
  await page.goto(origin+'/#wycena-spolki');
  await inspect(quote);
  await page.goto(origin+'/oferta.html');
  await page.goto(origin+'/#kontakt');
  await inspect('Księgowość spółki z o.o.');
  assert.equal(await docs.inputValue(),'');
  const copy=()=>page.evaluate(()=>[
    document.querySelector('.hp-contact__intro h2').textContent,
    document.querySelector('.hp-contact__intro .hp-copy').textContent,
    document.querySelector('.hp-form-note').textContent,
    document.querySelector('#leadForm [name=message]').placeholder,
    document.querySelector('#leadForm [name=subject]').value
  ]);
  const ordinary=await copy();
  for (const [key,label] of Object.entries(services)) {
    await page.goto(contact(key));
    await inspect(label);
    const direct=await copy();
    assert.ok(direct.every((s,i)=>s.trim() && s!==ordinary[i]));
    await topic.selectOption(quote);
    assert.ok(await docs.isVisible());
    await docs.selectOption('nie wiem');
    await topic.selectOption(label);
    assert.ok(await docs.isDisabled() && !await docs.isVisible());
    assert.deepEqual(await copy(),direct);
    if (key==='raport-zarzadu') {
      await topic.selectOption(alias);
      assert.deepEqual(await copy(),direct);
    }
    await topic.selectOption(quote);
    assert.equal(await docs.inputValue(),'nie wiem');
  }
  if (width<900) {
    // Test the three links changed in this review at first exposure and after scrolling.
    await page.goto(origin+'/oferta.html');
    const shortcut=page.locator('.fin-shortcut');
    const quotes=page.getByRole('link',{name:'Poproś o wstępną wycenę',exact:true});
    assert.equal(await shortcut.getAttribute('href'),'#raporty');
    const first=await shortcut.boundingBox();
    assert.ok(first.y>0 && first.y+first.height<height);
    for (const link of [shortcut,quotes.first(),quotes.last()]) {
      await link.evaluate(a=>{
        a.dataset.taps='0';
        a.addEventListener('click',e=>{ e.preventDefault(); a.dataset.taps=String(+a.dataset.taps+1); });
      });
      for (const scrolled of [false,true]) {
        if (link!==shortcut || scrolled) await link.evaluate((a,y)=>{
          scrollBy({top:a.getBoundingClientRect().top-y,behavior:'instant'});
        },link===shortcut?120:(scrolled?height-145:150));
        await page.waitForTimeout(120);
        const box=await link.boundingBox();
        for (const f of [.09,.5,.91]) await page.touchscreen.tap(box.x+box.width*f,box.y+box.height/2);
      }
      assert.equal(await link.getAttribute('data-taps'),'6');
    }
    console.log(width,'18 additional taps PASS');
    for (const [url,selector] of [['oferta','.hero .lead'],['oferta','#raporty p'],['zewnetrzny-dzial-finansowy','.hero .lead'],['index','.hp-contact-card h3']]) {
      await page.goto(origin+'/'+url+'.html');
      const target=page.locator(selector).first();
      // Allow the short hero to cross the launcher's vertical band even on a tall tablet.
      await page.locator('main').evaluate(el=>{el.style.paddingTop='1100px';});
      await target.evaluate(el=>scrollBy({top:el.getBoundingClientRect().top-innerHeight+132,behavior:'instant'}));
      await page.waitForTimeout(150);
      let box=await target.boundingBox();
      const bubble=await page.locator('#launcher').evaluate(el=>el.getBoundingClientRect().toJSON());
      if (box.x+box.width<=bubble.left || box.x>=bubble.right) {
        await target.evaluate((el,x)=>{el.style.translate=x+'px 0';},bubble.x+5-box.x-box.width);
        await page.evaluate(()=>window.dispatchEvent(new Event('resize')));
        await page.waitForTimeout(120);
        box=await target.boundingBox();
      }
      assert.ok(box.y<bubble.bottom && box.y+box.height>bubble.top && box.x<bubble.right &&
        box.x+box.width>bubble.left,selector+' forced collision');
      assert.ok(!await page.locator('#launcher').isVisible(),selector);
    }
  }
  console.log(width,'navigation PASS, first field y',positions.join(','));
  await context.close();
}

async function native(browser) {
  const {context,page,state,form,fill}=await setup(browser,390,705,false);
  await page.goto(origin+'/raporty-zarzadcze-controlling.html');
  await page.locator('header a.contact').tap();
  await page.waitForURL(origin+'/?service=raport-zarzadu#kontakt');
  await page.waitForTimeout(500);
  const box=await page.locator('#name').boundingBox();
  assert.ok(box.y>0 && box.y+box.height<705, 'no-JS first field '+box.y);
  for (const choice of ['',services['plynnosc-finansowa'],'nie wiem']) {
    await page.goto(contact(''));
    if (choice==='nie wiem') await page.locator('#documents').selectOption(choice);
    else if (choice) await page.locator('#topic').selectOption(choice);
    await fill();
    await form.locator('button[type=submit]').tap();
    await page.waitForURL('https://api.web3forms.com/submit');
    verify(state.posts.at(-1),false,choice==='nie wiem'?choice:undefined);
    if (choice===services['plynnosc-finansowa']) assert.equal(state.posts.at(-1).topic,choice);
  }
  assert.equal(state.posts.length,3);
  console.log('No JS PASS: mobile menu, manual topic, 3 native POSTs, first field y',Math.round(box.y));
  await context.close();
}
async function submit(browser,key,consent,manual) {
  const {context,page,state,form,fill}=await setup(browser);
  try {
    await page.goto(contact(key));
    if (consent!=='undecided') await page.locator(consent==='essential'?'#acceptEssential':'#acceptAll').press('Enter');
    const topic=page.locator('#topic'), docs=page.locator('#documents');
    await fill();
    if (manual) {
      await topic.selectOption(quote);
      await docs.selectOption('100–250');
      await topic.selectOption(manual===quote?alias:manual);
      if (manual===quote) {
        await topic.selectOption(quote);
        assert.equal(await docs.inputValue(),'100–250');
      }
    }
    const selected=manual||services[key];
    const financial=!!selected && selected!==quote;
    const label=selected===alias?services['raport-zarzadu']:selected;
    const success=()=>page.evaluate(()=>(window.dataLayer||[]).filter(x=>x.event==='web3forms_success').length);
    const double=()=>form.evaluate(el=>{el.requestSubmit();el.requestSubmit();});
    assert.equal(await success(),0);
    for (const ok of [false,true]) {
      state.accept=ok;
      if (ok && consent==='revoke') {
        const panel=await context.newPage();
        await panel.goto(origin+'/polityka-prywatnosci.html#cookie-settings');
        await panel.locator('[data-choice="essential"]').press('Enter');
        await page.bringToFront();
        await page.waitForFunction(()=>localStorage.getItem('cookieConsent')==='essential');
      }
      await double();
      await form.locator('[data-state='+(ok?'success':'error')+']').waitFor();
      assert.equal(state.posts.length,ok?2:1);
      const post=state.posts.at(-1);
      verify(post,!financial && (consent==='all'||(!ok && consent==='revoke')),manual===quote?'100–250':undefined);
      if (label) {
        assert.equal(post.subject,label+' - nowe zapytanie');
        assert.equal(post.topic,selected);
      }
      assert.equal(post.inquiry_source,key==='zewnetrzny-dzial-finansowy'?key:'strona-glowna');
      if (!ok) {
        assert.equal(await form.locator('[name=message]').inputValue(),message);
        assert.deepEqual([await success(),state.ga,state.requests.length],[0,0,0]);
      }
    }
    await double();
    if (tags) await page.waitForTimeout(3500);
    assert.equal(state.posts.length,2);
    const expected=Number(consent==='all');
    const result=[await success(),state.ga,state.ads];
    console.log(channel,key||'general',manual?'manual':'direct',consent,'HTTP 500 -> 200, fields PASS, web3forms_success / generate_lead / Ads',result.join('/'),
      ...(tags?['routes',state.requests.join(',')||'-','fixtures',Array.from(state.fixtures).join(','),'blocked',Array.from(state.blocked).join(',')||'-']:[]));
    assert.equal(result[0],expected);
    if (tags && (!expected || state.requests.includes('1p-conversion'))) {
      assert.deepEqual(state.requests.slice().sort(),expected?['1p-conversion','companion']:[]);
    }
    if (tags && (state.ga!==expected || state.ads!==expected)) errors.push((key||'general')+' '+consent+' measurement '+result.join('/'));
  } finally { await context.close(); }
}

(async()=>{
  if (tags) for (const name of ['gtm.js','ga.js']) fs.accessSync(path.join(process.env.OFFLINE_TAG_DIR,name));
  const browser=await chromium.launch({channel});
  console.log(channel,browser.version());
  try {
    if (!tags) {
      for (const [w,h] of [[390,705],[360,800],[768,1024],[1440,900]]) await navigation(browser,w,h);
      await native(browser);
    }
    for (const key of Object.keys(services)) await submit(browser,key,'all');
    for (const consent of ['essential','undecided','revoke','all']) {
      await submit(browser,'',consent,services['plynnosc-finansowa']);
      await submit(browser,'',consent);
      if (!tags) {
        await submit(browser,'partner-finansowy',consent,quote);
        await submit(browser,'',consent,alias);
      }
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
