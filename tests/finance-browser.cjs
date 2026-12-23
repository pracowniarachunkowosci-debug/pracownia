// Run from the repository root. No actual server or third-party access required.
const {chromium} = require('playwright');
const {default:AxeBuilder} = require('@axe-core/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const chatMock = require('./finance-chat.cjs');
const root = path.resolve(__dirname, '..');
const out = process.env.FINANCE_OUTPUT;
const origin = 'http://127.0.0.1:8727';
const services = [
  ['zarzadzanie-plynnoscia-finansowa','plynnosc-finansowa','Prognoza płynności finansowej'],
  ['partner-finansowy-dla-firm','partner-finansowy','Partner finansowy dla zarządu'],
  ['automatyzacja-finansow-i-ksiegowosci','automatyzacja-finansow','Automatyzacja finansów i księgowości'],
  ['analizy-finansowe-raportowanie','analiza-finansowa','Jednorazowa analiza finansowa'],
  ['raporty-zarzadcze-controlling','raport-zarzadu','Raport dla zarządu'],
  ['zewnetrzny-dzial-finansowy','zewnetrzny-dzial-finansowy','Zewnętrzny dział finansowy']
];
const pages = [...services, ['oferta'], ['index'], ['doswiadczenie']];
const errors = [], violations = [];
let taps = 0;
async function setup(browser, width, height, js = true) {
  const context = await browser.newContext({viewport:{width,height}, hasTouch:width<900,
    isMobile:width<900, javaScriptEnabled:js, serviceWorkers:'block', reducedMotion:'reduce'});
  context.setDefaultTimeout(6000);
  const posts = [];
  await context.route('**/*', route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin === origin) {
      const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
      if (file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({path:file});
      return route.fulfill({status:404,body:''});
    }
    if (url.href === 'https://api.web3forms.com/submit') {
      posts.push(req.postDataJSON());
      return route.fulfill({json:{success:true}});
    }
    if (url.pathname === '/lead-chat-ai.js') return route.fulfill({contentType:'application/javascript',body:'('+chatMock+')()'});
    return route.fulfill({contentType:'application/javascript',body:''});
  });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin+'/');
  if (js) await page.evaluate(() => localStorage.setItem('cookieConsent','essential'));
  return {context, page, posts};
}
const settle = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
async function showAt(page, element, y) {
  await element.evaluate((el,y) => window.scrollBy({top:el.getBoundingClientRect().top-y,behavior:'instant'}), y);
  await settle(page);
}
async function shot(page, name, fullPage=false) {
  if (out && [390,1440].includes(page.viewportSize().width)) {
    fs.mkdirSync(out,{recursive:true});
    await page.screenshot({path:path.join(out,page.viewportSize().width+'-'+name+'.png'),fullPage,animations:'disabled'});
  }
}
async function layout(browser, width, height) {
  const {context,page} = await setup(browser,width,height);
  for (const [slug,key,topic] of pages) {
    await page.goto(origin+'/'+slug+'.html');
    await settle(page);
    const check = () => page.evaluate(() => document.documentElement.scrollWidth-innerWidth);
    assert.ok(await check() <= 1, slug+' overflow '+width+' '+await check());
    const main = page.locator('main');
    const section = ({oferta:'#raporty',index:'#zewnetrzny-dzial-finansowy',doswiadczenie:'#przyklady'})[slug];
    if (section) await showAt(page,page.locator(section),86);
    await shot(page,slug);
    await shot(page,slug+'-full',true);
    {
      const audit = await new AxeBuilder({page}).include(section || 'main').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
      for (const v of audit.violations) {
        const issue = [slug,width,v.id,v.nodes.map(n => n.target.join(' ')),v.nodes[0].failureSummary];
        console.log('axe',JSON.stringify(issue));
        violations.push(issue);
      }
    }
    if (slug==='doswiadczenie') continue;
    const cta = key ? main.locator('a[href="/?service='+key+'#kontakt"]').first()
      : main.locator(slug==='index'?'a[href="#wycena-spolki"]':'#raporty a[href="#pakiety"]');
    const launcher = page.locator('#launcher');
    if (width <= 768) {
      await page.evaluate(() => { window.clicks = 0; });
      await cta.evaluate(a => a.addEventListener('click', e => { e.preventDefault(); window.clicks++; }));
      // Test first exposure and then the original collision band.
      const firstTop = (await cta.boundingBox()).y;
      const firstY = firstTop >= 85 && firstTop < height-80 ? firstTop : 150;
      for (const y of [firstY,height-142]) {
        // A short hero cannot scroll downwards past the top of the document.
        // Add space above it only for the forced collision after the natural tap test.
        if (y === height-142 && firstTop < y) {
          await main.evaluate(el => { el.style.paddingTop = '900px'; });
        }
        await showAt(page,cta,y);
        let box = await cta.boundingBox();
        if (y === height-142) {
          const bubble=await launcher.boundingBox() || await launcher.evaluate(el=>el.getBoundingClientRect().toJSON());
          assert.ok(box.y < bubble.y+bubble.height && box.y+box.height > bubble.y,JSON.stringify([slug,width,box,bubble]));
          // On tablets a left-aligned CTA may legitimately miss the right launcher.
          // Exercise a real two-axis collision after testing its natural position.
          if (box.x+box.width<=bubble.x || box.x>=bubble.x+bubble.width) {
            await cta.evaluate((el,x)=>{el.style.transition='none'; el.style.translate=x+'px 0';},
              bubble.x+40-box.x-box.width);
            await page.evaluate(()=>window.dispatchEvent(new Event('resize')));
            await settle(page);
            box=await cta.boundingBox();
          }
          assert.ok(box.x<bubble.x+bubble.width && box.x+box.width>bubble.x,slug+' horizontal collision');
          await launcher.waitFor({state:'hidden',timeout:1200});
          assert.equal(await launcher.isVisible(),false,slug+' launcher covers button');
        }
        for (const fraction of [.09,.5,.91]) {
          const x=box.x+box.width*fraction, top=box.y+box.height/2;
          assert.ok(await cta.evaluate((a,[x,y])=>a.contains(document.elementFromPoint(x,y)),[x,top]),slug+' obstructed '+width);
          await page.touchscreen.tap(x,top);
          taps++;
        }
      }
      assert.equal(await page.evaluate(()=>window.clicks),6,slug+' taps');
      if (slug==='raporty-zarzadcze-controlling') {
        await showAt(page,cta,height-20);
        for (let i=0;i<24 && !await launcher.isVisible();i++) {
          await page.evaluate(()=>scrollBy({top:60,behavior:'instant'}));
          await settle(page);
        }
        await launcher.tap();
        await showAt(page,cta,height-142);
        await page.getByRole('button',{name:'Zamknij czat'}).tap();
        await settle(page);
        assert.equal(await launcher.isVisible(),false);
        assert.equal(await page.getByRole('dialog',{name:'Czat lokalny'}).isVisible(),false);
      }
      await page.goto(origin+'/'+slug+'.html');
    }
    if (!key) continue;
    if (slug==='raporty-zarzadcze-controlling') {
      const tabs=page.getByRole('tab');
      await tabs.first().press('ArrowRight');
      assert.equal(await tabs.nth(1).getAttribute('aria-selected'),'true');
      await tabs.nth(1).press('End');
      assert.equal(await tabs.last().getAttribute('aria-selected'),'true');
      await tabs.last().press('Home');
      assert.equal(await page.locator('[role=tabpanel]:visible').count(),1);
      await showAt(page,page.locator('#przykladowy-raport'),86);
      await shot(page,slug+'-demo');
    } else if (slug===services[0][0]) {
      await page.locator('[value=plan]').press('ArrowRight');
      assert.ok(await page.locator('[data-scenario=delay]').isVisible());
      assert.equal(await page.locator('[data-scenario=plan]').isVisible(),false);
      const table=page.locator('[data-scenario=delay]');
      await table.focus();
      await table.press('ArrowRight');
      await showAt(page,page.locator('.fin-switch'),90);
      await shot(page,slug+'-demo');
      await shot(page,slug+'-delay-full',true);
      assert.ok(await check()<=1);
    } else if (slug!==services[5][0]) {
      const summary=page.locator('#przyklad summary').first();
      if (await summary.count()) {
        await summary.press('Enter');
        assert.equal(await summary.evaluate(el=>el.parentElement.open),true);
      }
      await showAt(page,page.locator('#przyklad'),85);
      await shot(page,slug+'-demo');
    } else {
      await showAt(page,page.locator('#porownanie'),85);
      await shot(page,slug+'-demo');
    }
    await showAt(page,cta,145);
    if (width<900) await cta.tap(); else await cta.press('Enter');
    await page.waitForURL(origin+'/?service='+key+'#kontakt');
    await page.waitForLoadState();
    await settle(page);
    const name=page.locator('#name');
    const box=await name.boundingBox(), header=await page.locator('header').boundingBox();
    assert.ok(box.y>=header.y+header.height && box.y+box.height<=height,JSON.stringify([slug,width,box,header]));
    assert.equal(await page.locator('[name=topic]').inputValue(),topic);
    assert.equal(await page.locator('.hp-form-note').evaluate(el=>el===document.activeElement),true);
    assert.ok(await check()<=1);
    if (key==='plynnosc-finansowa') await shot(page,'kontakt');
    assert.equal(await page.evaluate(()=>dataLayer.some(e=>e.event==='web3forms_success')),false);
  }
  await context.close();
  console.log(width,height,'layout, keyboard, contact and taps PASS');
}
async function routing(browser) {
  const {context,page,posts}=await setup(browser,390,705);
  const privacy=await context.newPage();
  await privacy.goto(origin+'/polityka-prywatnosci.html#cookie-settings');
  const choose = value => privacy.locator('[data-choice="'+value+'"]').press('Enter');
  for (const [slug,key,topic] of services.slice(0,4)) {
    for (const revoke of [false,true]) {
      await choose(revoke?'all':'essential');
      await page.goto(origin+'/'+slug+'.html?utm_source=local&gclid=123&bogus=secret');
      const link=page.locator('main a[href*="service='+key+'"]').first();
      assert.equal((await link.getAttribute('href')).includes('utm_source=local'),revoke);
      assert.equal(await page.locator('a[href^="https:"][href*="utm_source=local"]').count(),0);
      await link.press('Enter');
      await page.waitForURL(u=>u.pathname==='/' && u.hash==='#kontakt');
      assert.equal(new URL(page.url()).searchParams.has('bogus'),false);
      assert.equal(new URL(page.url()).searchParams.has('gclid'),revoke);
      const form=page.locator('#leadForm');
      for (const [name,text] of Object.entries({name:'Test',email:'a@example.invalid',phone:'555123456',message:'Zachowaj tekst'})) {
        await form.locator('[name='+name+']').fill(text);
      }
      await form.locator('[name=consent]').check();
      if (revoke) await choose('essential');
      const last=posts.length;
      await form.evaluate(el=>{el.requestSubmit(); el.requestSubmit();});
      await form.locator('[data-state=success]').waitFor();
      assert.equal(posts.length,last+1);
      assert.equal(posts.at(-1).message,'Zachowaj tekst');
      assert.equal(posts.at(-1).utm_source,undefined);
      assert.equal(posts.at(-1).gclid,undefined);
      assert.equal(posts.at(-1).topic,topic);
      assert.equal(await page.evaluate(()=>dataLayer.some(e=>e.event==='web3forms_success')),false);
    }
  }
  await page.goto(origin+'/?service=analiza-finansowa#kontakt');
  await page.locator('[name=message]').fill('Tekst bez zmian');
  await page.locator('[name=topic]').selectOption({label:services[0][2]});
  await page.evaluate(()=>location.hash='wycena-spolki');
  assert.equal(await page.locator('[name=subject]').inputValue(),services[0][2]+' - nowe zapytanie');
  assert.equal(await page.locator('[name=message]').inputValue(),'Tekst bez zmian');
  await page.locator('[name=topic]').selectOption({label:'Inne'});
  assert.equal(await page.locator('[name=subject]').inputValue(),'Strona główna - nowe zapytanie');
  await context.close();
  const fallback=await setup(browser,360,800,false);
  for (const [slug,key,topic] of services) {
    const p=fallback.page;
    await p.goto(origin+'/'+slug+'.html');
    if (slug===services[0][0]) assert.equal(await p.locator('[data-scenario]:visible tbody tr').count(),26);
    if (slug===services[4][0]) assert.equal(await p.locator('[data-report-panel]:visible').count(),3);
    await p.locator('main a[href="/?service='+key+'#kontakt"]').first().press('Enter');
    await p.waitForURL(origin+'/?service='+key+'#kontakt');
    await p.locator('[name=topic]').selectOption({label:topic});
    assert.equal(await p.locator('[name=topic]').inputValue(),topic);
  }
  await fallback.context.close();
  console.log('Consent refusal, revocation, campaign, manual selection and no JS PASS');
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.QUOTE_BROWSER_CHANNEL || undefined});
  try {
    for (const [width,height] of [[390,705],[360,800],[768,1024],[1440,900]]) await layout(browser,width,height);
    await routing(browser);
    assert.deepEqual(errors,[]);
    assert.equal(violations.length,0);
    console.log(taps,'taps PASS, no page errors or accessibility violations in tested regions');
  } finally { await browser.close(); }
})().catch(err=>{console.error(err); process.exitCode=1;});
