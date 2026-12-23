// Playwright routes every request locally. OFFLINE_TAG_DIR optionally supplies gtm.js and ga.js.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const adsRequest = require('./ads-request.cjs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const tags = process.env.OFFLINE_TAG_DIR;
const origin = 'https://pracowniarachunkowosci.pl';
const measurement = fs.readFileSync(path.join(root, 'ksiegowosc-spolka-z-oo.html'), 'utf8').match(/gtag\/js\?id=(G-[A-Z0-9]+)/)[1];
const fields = ['analytics_storage', 'ad_storage', 'ad_user_data', 'ad_personalization'];
const pages = ['/', '/raporty-zarzadcze-controlling.html', '/doswiadczenie.html',
  '/ksiegowosc-spolka-z-oo.html', '/blog/marza-cash-flow-ecommerce.html',
  '/zewnetrzny-dzial-finansowy.html', '/asystent-ksiegowy-ai.html'];
pages.push('/ksiegowosc-firm-produkcyjnych.html', '/przeglad-ksiag-spolki.html');
const financePages = ['/', '/ksiegowosc-spolka-z-oo.html', '/oferta.html', '/analizy-finansowe-raportowanie.html', '/zarzadzanie-plynnoscia-finansowa.html',
  '/partner-finansowy-dla-firm.html', '/automatyzacja-finansow-i-ksiegowosci.html'];
const privacy = '/polityka-prywatnosci.html#cookie-settings';
const snapshot = page => page.evaluate(() => {
  const commands = window.dataLayer.filter(x => x[0] === 'consent');
  const pixel = Array.from(window.fbq?.queue || [], args => Array.from(args));
  return {
    saved: localStorage.getItem('cookieConsent'), last: commands.at(-1)?.[2], updates: commands.length,
    meta: pixel.filter(x => x[0] === 'consent').at(-1)?.[1],
    views: pixel.filter(x => x[1] === 'PageView').length,
    containers: window.dataLayer.filter(x => x.event === 'gtm.js').length
  };
});

async function run(browser, width, group) {
  const context = await browser.newContext({viewport: {width, height: 844}, serviceWorkers: 'block'});
  if (process.env.CONSENT_TRACE) {
    await require('./consent-trace.cjs')(context, (process.env.RUN_ID || 'tabs')+'-'+width+'-'+(group.length+1));
  }
  const tabs = new Map(), hits = [], errors = [];
  let posts = 0, ads = 0;
  context.setDefaultTimeout(10000);
  context.on('page', page => page.on('pageerror', e => errors.push(e.message)));
  await context.route('**/*', route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin === origin) {
      const file = path.resolve(root, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
      if (file.startsWith(root + path.sep) && fs.existsSync(file)) return route.fulfill({path: file});
    }
    if (url.href === 'https://api.web3forms.com/submit') {
      posts++;
      return route.fulfill({json: {success: true}});
    }
    if (tags && url.hostname === 'www.googletagmanager.com' && ['/gtm.js','/gtag/js'].includes(url.pathname)) {
      return route.fulfill({path: path.join(tags, url.pathname === '/gtm.js' ? 'gtm.js' : 'ga.js')});
    }
    const body = req.postData() || '';
    if (/private_marker|example\.invalid|555123456/i.test(url.href + body)) errors.push('form field leak');
    if (url.pathname === '/g/collect' && url.searchParams.get('tid') === measurement) {
      for (const line of body.split('\n')) {
        const pars = new URLSearchParams(url.search + '&' + line);
        hits.push({event: pars.get('en'), state: pars.get('gcs'), page: req.frame().page()});
      }
    }
    if (['conversion','1p-conversion'].includes(adsRequest(url))) {
      ads++;
    }
    return route.fulfill({body: '', contentType: 'application/javascript'});
  });
  async function open(file) {
    const page = await context.newPage();
    tabs.set(file, page);
    await page.goto(origin + file);
    return page;
  }
  const home = await open('/');
  await home.bringToFront();
  await home.waitForLoadState('networkidle');
  await home.locator('#cookie-banner').waitFor({state:'visible'});
  await home.locator('#acceptAll').focus();
  await home.locator('#acceptAll').press('Enter');
  await home.locator('#cookie-banner').waitFor({state:'hidden'});
  assert.equal((await snapshot(home)).saved,'all','initial consent must precede opening the other tabs');
  await Promise.all(group.slice(1).map(open));
  const panel = await open(privacy);
  async function choose(value) {
    await panel.bringToFront();
    const option = panel.locator('[data-choice="' + value + '"]');
    await option.focus();
    await option.press('Enter');
    assert.equal((await snapshot(panel)).saved,value,'consent choice in settings');
  }
  const message = home.locator('#leadForm [name=message]');
  await message.fill('private_marker message');
  const quote = tabs.get('/ksiegowosc-spolka-z-oo.html');
  const documents = quote.locator('[data-quote-calculator] [name=documents]');
  await documents.fill('123');
  const price = quote.locator('[data-value=total]');
  const total = await price.innerText();

  async function check(choice, probe) {
    const granted = choice === 'all';
    if (probe && tags) {
      const event = 'local_check_' + probe;
      // Storage events and the tag queue run asynchronously in each renderer.
      // Wait for that tab's update before sending its single diagnostic event.
      for (const [file,page] of tabs) {
        const expected = granted ? 'granted' : 'denied';
        for (let i=0; i<100 && (await snapshot(page)).last?.analytics_storage !== expected; i++) {
          await home.waitForTimeout(100);
        }
        assert.equal((await snapshot(page)).last?.analytics_storage, expected, file+' '+probe);
      }
      // On re-grant, let the offline tag finish switching out of cookieless
      // mode before testing delivery. Do not retry or discard any events.
      if (probe === 'again') await home.waitForTimeout(2000);
      const dispatch = page => page.evaluate(([event, measurement]) => {
        function gtag() { window.dataLayer.push(arguments); }
        gtag('event', event, {send_to: measurement});
      }, [event, measurement]);
      if (process.argv.includes('--sequential')) {
        // Diagnostic comparison only. The default suite remains concurrent.
        for (const page of tabs.values()) {
          await page.bringToFront();
          await dispatch(page);
        }
      } else {
        await Promise.all([...tabs.values()].map(dispatch));
      }
      for (let i = 0; i < 140 && ![...tabs.values()].every(page => hits.some(x => x.event === event && x.page === page)); i++) {
        await home.waitForTimeout(100);
      }
    }
    const failures = [];
    for (const [file, page] of tabs) {
      const {saved, last, views, meta, containers} = await snapshot(page);
      const signals = hits.filter(x => x.page === page && x.event === 'local_check_' + probe).map(x => x.state);
      const expected = granted ? 'granted' : 'denied';
      if (saved !== choice || fields.some(key => last?.[key] !== expected) ||
          (views && !granted && meta !== 'revoke') || views > 1 || containers > 1 ||
          (probe && tags && (signals.length !== 1 || signals[0] !== (granted ? 'G111' : 'G100')))) {
        const observed=hits.filter(hit=>hit.page===page).map(hit=>[hit.event,hit.state]);
        failures.push({file, saved, analytics: last?.analytics_storage, signals, meta, views, containers, observed});
      }
    }
    assert.deepEqual(failures, [], String(choice) + ' ' + (probe || 'sync') + ' ' + JSON.stringify(failures));
  }
  if (tags) {
    for (let i = 0; i < 100 && ![...tabs.values()].every(page => hits.some(x => x.event === 'page_view' && x.page === page)); i++) {
      await home.waitForTimeout(100);
    }
  }
  const initial = await check('all', 'before').catch(error => error);
  if (initial) console.log(width, initial.message.split('\n')[0]);
  await choose('essential');
  await home.bringToFront();
  await check('essential', 'after');
  if (initial) throw initial;
  assert.equal(await message.inputValue(), 'private_marker message');
  assert.equal(await documents.inputValue(), '123');
  assert.equal(await price.innerText(), total);

  const form = home.locator('#leadForm');
  for (const [name, value] of Object.entries({name:'private_marker', email:'private_marker@example.invalid', phone:'555123456'})) {
    await form.locator('[name=' + name + ']').fill(value);
  }
  await form.locator('[name=consent]').check();
  await form.evaluate(el => { el.requestSubmit(); el.requestSubmit(); });
  await form.locator('[data-form-status][data-state=success]').waitFor();
  assert.equal(posts, 1);
  assert.equal(await home.evaluate(() => dataLayer.some(x => x.event === 'web3forms_success')), false);
  await choose('all');
  await check('all', 'again');
  assert.equal((await snapshot(home)).meta, 'grant');
  assert.equal(ads, 0);
  assert.equal(hits.filter(x => x.event === 'generate_lead').length, 0);
  const count = (await snapshot(home)).updates;
  await choose('all');
  await home.evaluate(() => window.dispatchEvent(new Event('focus')));
  assert.equal((await snapshot(home)).updates, count);
  for (const clear of [false, true]) {
    await panel.evaluate(clear => clear ? localStorage.clear() : localStorage.removeItem('cookieConsent'), clear);
    await panel.evaluate(() => window.dispatchEvent(new Event('focus')));
    await home.waitForTimeout(100);
    await check(null);
    await choose('all');
    await home.waitForTimeout(100);
    await check('all');
  }
  // A different form submitted after re-grant still emits exactly one successful lead.
  await quote.bringToFront();
  const company = quote.locator('form[data-contact-form]');
  for (const [name, value] of Object.entries({name:'private_marker', company:'Test', email:'private_marker@example.invalid',
                                               phone:'555123456', message:'private_marker message'})) {
    await company.locator('[name=' + name + ']').fill(value);
  }
  await company.locator('[name=consent]').check();
  await company.evaluate(el => { el.requestSubmit(); el.requestSubmit(); });
  await company.locator('[data-form-status][data-state=success]').waitFor();
  assert.equal(posts, 2);
  assert.equal(await quote.evaluate(() => dataLayer.filter(x => x.event === 'web3forms_success').length), 1);

  await home.evaluate(() => {
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = () => { throw new Error('Access denied'); };
    try { window.dispatchEvent(new Event('focus')); } finally { Storage.prototype.getItem = read; }
  });
  assert.equal((await snapshot(home)).last.analytics_storage, 'denied');
  if (tags) {
    await home.waitForTimeout(2500);
    for (let i=0; i<100 && (!ads || !hits.some(hit=>hit.event==='generate_lead')); i++) {
      await home.waitForTimeout(100);
    }
    for (const [file, page] of tabs) {
      assert.equal(hits.filter(x => x.page === page && x.event === 'page_view').length, 1, file + ' page_view ' + hits.filter(x => x.page === page && x.event === 'page_view').map(x => x.state));
    }
    const leads = hits.filter(x => x.event === 'generate_lead');
    assert.equal(leads.length, 1);
    assert.ok(leads[0].page === quote);
    assert.equal(ads, 1);
  }
  // The tag can emit its own page_view for persisted pageshow. This is a
  // separate lifecycle event, so do not mix it into the one-view-per-load
  // assertion above. Keep the consent checks and observe any extra hits.
  await home.evaluate(()=>window.dispatchEvent(new Event('focus')));
  assert.equal((await snapshot(home)).last.analytics_storage,'granted');
  const boundary = hits.length;
  // Simulate resuming a frozen page which missed storage events, after measuring ordinary navigations.
  await home.evaluate(() => {
    localStorage.setItem('cookieConsent', 'essential');
    window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted:true}));
  });
  assert.equal((await snapshot(home)).last.analytics_storage, 'denied');
  await choose('all');
  await home.waitForTimeout(100);
  await check('all');
  if (tags) {
    const restored = hits.slice(boundary).filter(x=>x.event==='page_view');
    console.log(width, tabs.size, 'synthetic pageshow views',restored.map(x=>x.state));
    assert.ok(restored.every(hit=>hit.page===home));
    assert.ok(restored.length<=1);
    assert.equal(hits.filter(x=>x.event==='generate_lead').length,1);
    assert.equal(ads,1);
  }
  assert.equal(posts,2);
  assert.deepEqual(errors, []);
  console.log(width, tabs.size, 'tabs PASS', tags ? 'G111 -> G100 -> G111' : 'dataLayer');
  await context.close();
}

(async () => {
  const browser = await chromium.launch({channel: process.env.QUOTE_BROWSER_CHANNEL || undefined});
  try {
    for (const width of [390, 1440]) {
      // Keep the original suite intact and repeat every assertion for the finance pages.
      for (const group of [pages, financePages]) {
        try { await run(browser, width, group); } catch (error) {
          console.error(width, error);
          process.exitCode = 1;
        }
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
