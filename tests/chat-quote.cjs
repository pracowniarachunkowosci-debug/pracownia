// Run from the worktree. CHAT_WIDGET_DIR may point to a local copy of
// public/lead-chat-ai.js and public/lead-chat.js. No network passthrough.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const pw = require('playwright');
const mock = require('./finance-chat.cjs');
const source = path.resolve(process.env.CHAT_SITE_ROOT || path.join(__dirname, '..'));
const widgets = process.env.CHAT_WIDGET_DIR;
const output = process.env.CHAT_OUTPUT;
const engine = process.env.CHAT_ENGINE || 'chrome';
const origin = 'http://127.0.0.1:8768';
const slug = '/ksiegowosc-spolka-z-oo.html';
const widths = [390,520,521,760,761,768,820,1024,1280,1440];
const settle = p => p.evaluate(() => new Promise(resolve =>
  requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))));

async function run(browser, width, legacy) {
  const height = width < 521 ? 800 : width < 1000 ? 1024 : 900;
  const variant = legacy ? 'fallback' : 'ai';
  const id = legacy ? 'growthos-lead-chat' : 'growthos-lead-chat-ai';
  const context = await browser.newContext({viewport:{width,height}, hasTouch:true,
    serviceWorkers:'block', reducedMotion:'reduce'});
  const faults = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  try {
    await context.addInitScript(() => localStorage.setItem('cookieConsent','essential'));
    await context.route('**/*', async route => {
      const req = route.request(), u = new URL(req.url());
      if (req.method() !== 'GET') {
        faults.push('unexpected '+req.method()+' '+u.pathname);
        return route.abort();
      }
      if (u.origin === origin) {
        const f = path.resolve(source,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
        if (f.startsWith(source+path.sep) && fs.existsSync(f) && fs.statSync(f).isFile())
          return route.fulfill({path:f});
        faults.push('missing '+u.pathname);
        return route.fulfill({status:404,body:''});
      }
      if (u.hostname === 'growthos-mu.vercel.app') {
        if (u.pathname === '/api/public/lead-chat/message')
          return route.fulfill({json:{enabled:!legacy},headers:{'access-control-allow-origin':'*'}});
        if (['/lead-chat-ai.js','/lead-chat.js'].includes(u.pathname)) {
          await gate;
          if (widgets) return route.fulfill({path:path.join(widgets,path.basename(u.pathname))});
          return route.fulfill({contentType:'application/javascript',body:'('+mock+')('+legacy+')'});
        }
      }
      return route.fulfill({contentType:'application/javascript',body:''});
    });
    const p = await context.newPage();
    p.setDefaultTimeout(7500);
    p.on('pageerror', e => faults.push(e.message));
    await p.goto(origin+slug+'#kalkulator-wyceny',{waitUntil:'commit'});
    await p.locator('[data-interactive]').waitFor();
    for (const [k,v] of Object.entries({documents:10,bankOperations:10,employees:0}))
      await p.locator('#quote-'+k).fill(''+v);
    assert.equal(await p.locator('[data-value=total]').innerText(),'900 zł');
    const cta = p.locator('[data-handoff]'), host = p.locator('#'+id);
    const bubble = host.locator('.bubble'), close = host.locator('.close');
    const align = async delta => {
      await cta.evaluate((el,d) => {
        const r = el.getBoundingClientRect();
        scrollBy({top:r.top+r.height/2-innerHeight+126+d,behavior:'instant'});
      },delta);
      await settle(p);
    };
    const probe = () => cta.evaluate(el => {
      const r = el.getBoundingClientRect(), y = r.top+r.height/2;
      const misses = [];
      for (let k=0;k<9;k++) {
        const x = r.left+r.width*(6+11*k)/100;
        const hit = document.elementFromPoint(x,y);
        if (!el.contains(hit)) misses.push([k,hit?.id || hit?.tagName]);
      }
      return {x:r.left+r.width/2,y,misses};
    });
    await align(0);
    assert.equal(await host.count(),0);
    release();
    await bubble.waitFor({state:'attached'});
    await p.waitForLoadState('load');
    await settle(p);
    const bounds = await bubble.evaluate(b=>b.getBoundingClientRect().toJSON());
    assert.ok(width<=520 ? bounds.left<20 : Math.abs(bounds.right-width+18)<2,JSON.stringify(bounds));
    const delays = [0,-15,15,-32,32], results = [];
    for (const delta of delays) {
      await align(delta);
      const sample = await probe();
      assert.ok(Math.abs(sample.y-height+126+delta)<2,'incorrect scroll position');
      results.push(sample.misses);
    }
    await align(0);
    if (output && [390,520,521,768,820,1024,1280,1440].includes(width)) {
      const name = [process.env.CHAT_STAGE || 'current',engine,variant,width].join('-')+'.png';
      await p.screenshot({path:path.join(output,name)});
    }
    const {x,y,misses} = await probe();
    await p.mouse.click(x,y);
    await settle(p);
    const summary = p.locator('[data-contact-quote]');
    const clicked = await summary.isVisible() && await summary.evaluate(e=>document.activeElement===e);
    console.log(JSON.stringify({width,variant,hits:45-results.flat().length,center:misses.find(m=>m[0]===4)?.[1]||'CTA',clicked,misses:results.map(r=>r.map(m=>m[0]))}));
    assert.deepEqual(results.flat(),[], 'chat or other overlay captured pointer');
    assert.ok(clicked,'coordinate click failed');
    async function checkField() {
      await p.waitForFunction(()=>{
        const name = document.querySelector('#name').getBoundingClientRect();
        const card = document.querySelector('[data-contact-quote]').getBoundingClientRect();
        const header = document.querySelector('header').getBoundingClientRect().bottom;
        return card.top>=header-1 && name.top>=header-1 && name.bottom<=innerHeight &&
          document.activeElement.matches('[data-contact-quote]');
      },null,{timeout:3500});
      assert.match(await summary.innerText(),/Start/);
      assert.match(await summary.innerText(),/900/);
    }
    await checkField();
    for (const method of ['touch','keyboard']) {
      await align(0);
      if (method==='touch') {
        const spot = await probe();
        await p.touchscreen.tap(spot.x,spot.y);
      } else {
        await cta.focus();
        await p.keyboard.press('Enter');
      }
      await checkField();
    }
    await align(0);
    for (let i=0;i<36 && !await bubble.isVisible();i++) {
      await p.evaluate(()=>scrollBy({top:-85,behavior:'instant'}));
      await settle(p);
    }
    await bubble.click();
    await close.waitFor();
    await align(0);
    await close.click();
    await bubble.waitFor({state:'attached'});
    await settle(p);
    assert.deepEqual((await probe()).misses,[], 'closed panel');
    if (width===768 || width===520) {
      await p.setViewportSize({width:height,height:width});
      await align(0);
      assert.deepEqual((await probe()).misses,[],'rotation');
      await p.setViewportSize({width,height});
      await align(0);
      await bubble.evaluate(b=>{b.style.width='245px';b.style.height='65px';});
      await settle(p);
      assert.deepEqual((await probe()).misses,[],'resized bubble');
      await p.goto(origin+'/oferta.html');
      await p.goBack();
      await bubble.waitFor({state:'attached'});
      await align(0);
      assert.deepEqual((await probe()).misses,[],'back');
    }
    assert.deepEqual(faults,[]);
    console.log('PASS',width,variant,'mouse touch keyboard focus price open close');
  } finally {release();await context.close();}
}
(async()=>{
  const browser = ['firefox','webkit'].includes(engine)
    ? await pw[engine].launch() : await pw.chromium.launch({channel:engine});
  console.log(engine,browser.version(),widgets?'local widgets':'mock');
  try {
    for (const width of widths) for (const legacy of [false,true]) {
      try {await run(browser,width,legacy);}
      catch(e) {console.error('FAIL',width,legacy,e.message.slice(0,240),e.stack.split('\n').find(l=>l.includes('at run')));process.exitCode=1;}
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e.message.slice(0,500));process.exitCode=1;});
