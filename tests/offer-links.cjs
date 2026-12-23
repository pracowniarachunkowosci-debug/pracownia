// Run from the worktree root. No network passthrough, including redirects.
const {chromium}=require('playwright');
const {default:AxeBuilder}=require('@axe-core/playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const chat=require('./finance-chat.cjs');
const root=path.resolve(__dirname,'..');
const origin='http://127.0.0.1:8747';
const calc='/ksiegowosc-spolka-z-oo.html#kalkulator-wyceny';
const report='/raporty-zarzadcze-controlling.html';
const demo=report+'#przykladowy-raport';
const routes=[
  ['/blog/spolka-na-estonskim-cit-co-kontrolowac.html','#obsluga-miesieczna a','/ksiegowosc-cit-estonski-online.html'],
  ['/ksiegowosc-cit-estonski-online.html','.hero a[href*="service=estonski-cit"]','/?service=estonski-cit#kontakt','Estoński CIT'],
  ['/blog/zmiana-biura.html','.offer-jumps a[href="#dokumenty"]','#dokumenty'],
  ['/blog/zmiana-biura.html','.offer-jumps a[href="#proces"]','#proces'],
  ['/blog/zmiana-biura.html','a.offer-link','/zmiana-biura-rachunkowego.html'],
  ['/zmiana-biura-rachunkowego.html','main a[href*="service=zmiana-biura-2027"]','/?service=zmiana-biura-2027#kontakt','Zmiana biura rachunkowego'],
  ['/blog/ile-kosztuje-ksiegowosc-spolki-z-oo.html','a[href$="#kalkulator-wyceny"]',calc],
  ['/blog/controlling-kpi.html','a.offer-link',demo],
  ['/blog/raport-miesieczny-dla-zarzadu-spolki-z-oo.html','a.offer-link',demo],
  [report,'.offer-alternatives a:last-child',calc],
  ['/ksiegowosc-spolka-z-oo.html','a.btn[href="analizy-finansowe-raportowanie.html"]','/analizy-finansowe-raportowanie.html'],
  ['/blog/index.html','#mainMenu a[aria-current="page"]','/blog/']
];
async function run(browser,width,height,js) {
  const c=await browser.newContext({viewport:{width,height},javaScriptEnabled:js,
    hasTouch:width<900,isMobile:width<900,serviceWorkers:'block',reducedMotion:'reduce'});
  const errors=[];
  await c.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(r.request().method()==='POST')errors.push('unexpected post');
    if(u.origin===origin){
      const f=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
      if(f.startsWith(root+path.sep)&&fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});
      errors.push(u.pathname);
    }
    return r.fulfill({contentType:'application/javascript',body:u.pathname==='/lead-chat-ai.js'?'('+chat+')()':''});
  });
  const page=await c.newPage();
  page.setDefaultTimeout(11000);
  page.on('pageerror',e=>errors.push(e.name));
  if(js)await page.addInitScript(()=>localStorage.setItem('cookieConsent','essential'));
  let taps=0;
  try {
    for(const [from,selector,to,topic] of routes){
      await page.goto(origin+from);
      if(selector.startsWith('#mainMenu')&&js&&await page.locator('.burger').isVisible())await page.locator('.burger').click();
      const a=page.locator(selector).first();
      await a.waitFor();
      const url=new URL(to,origin+from).href;
      assert.equal(await a.evaluate(e=>e.href),url,from);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),from+' overflow '+width);
      if(from.includes('ile-kosztuje') && width<900){
        const title=await page.locator('h1').boundingBox();
        assert.ok(title.width>=width*0.8 && title.height<=210,'cost headline column');
        assert.ok((await a.boundingBox()).y<height,'cost calculator shortcut below first screen');
      }
      if(js && [390,1440].includes(width) && !selector.startsWith('#mainMenu')) {
        const audit=await new AxeBuilder({page}).include(selector)
          .withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
        assert.deepEqual(audit.violations.map(v=>v.id),[],from+' '+selector+' axe');
      }
      if(width<900 && js && !selector.startsWith('#mainMenu')){
        await a.evaluate(el=>{
          el.dataset.taps='0';
          el.onclick=e=>{e.preventDefault();el.dataset.taps=String(+el.dataset.taps+1);};
        });
        for(const y of [145,height-145]){
          await a.evaluate((el,y)=>scrollBy({top:el.getBoundingClientRect().top-y,behavior:'instant'}),y);
          await page.waitForTimeout(100);
          // Inline links can wrap. Use one real line box for both edges.
          const box=await a.evaluate(el=>Array.from(el.getClientRects()).find(r=>r.width>15).toJSON());
          for(const f of [.09,.91]){
            const x=box.x+box.width*f,top=box.y+box.height/2;
            assert.ok(await a.evaluate((el,[x,y])=>el.contains(document.elementFromPoint(x,y)),[x,top]),from+' obstruction at '+width+' '+y);
            await page.touchscreen.tap(x,top);taps++;
          }
        }
        assert.equal(await a.getAttribute('data-taps'),'4',from);
        await a.evaluate(el=>{el.onclick=null;});
      }
      await a.focus();
      assert.equal(await a.evaluate(el=>el===document.activeElement),true);
      await a.press('Enter');
      await page.waitForURL(url);
      await page.waitForLoadState();
      if(topic) {
        if(!js)await page.locator('#topic').selectOption(topic);
        assert.equal(await page.locator('#topic').inputValue(),topic);
        if(js)await page.waitForFunction(()=>{const b=document.querySelector('#name').getBoundingClientRect();return b.top>60&&b.bottom<=innerHeight});
      } else if(url.includes('#')) {
        const target=new URL(url).hash;
        const anchor=page.locator(target);
        let box;
        for(let i=0;i<100;i++){
          box=await anchor.boundingBox();
          if(box && box.y>=-1 && box.y<height-60)break;
          await page.waitForTimeout(100);
        }
        assert.ok(box && box.y>=-1 && box.y<height-60,from+' '+target+' '+JSON.stringify(box));
        if(to===demo&&js){
          const tabs=page.getByRole('tab');
          await tabs.first().press('ArrowRight');
          assert.equal(await tabs.nth(1).getAttribute('aria-selected'),'true');
          assert.equal(await page.locator('[role=tabpanel]:visible').count(),1);
        }
        if(to===calc&&js)await page.locator('[data-quote-calculator] input[name=documents]').fill('35');
      }
    }
    for (const old of ['promocja-ksiegowosc','promocja-ksiegowosc-30']){
      await page.goto(origin+'/'+old+'.html').catch(e=>{if(!e.message.includes('interrupted'))throw e;});
      await page.waitForURL(origin+calc);
      await page.locator('#kalkulator-wyceny').waitFor();
    }
    assert.deepEqual(errors,[]);
    console.log(width,height,'JS',js,'PASS',routes.length,'links, both promotions,',taps,'edge taps');
  } finally {await c.close();}
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.QUOTE_BROWSER_CHANNEL||undefined});
  try {
    for (const [w,h,js] of [[390,705,false],[390,705,true],[360,800,true],[768,1024,true],[1440,900,true]]){
      try {await run(browser,w,h,js);}catch(e){console.error(w,js,e.message.slice(0,250),e.stack.split('\n').find(x=>x.includes('at run')));process.exitCode=1;}
    }
  } finally {await browser.close();}
})();
