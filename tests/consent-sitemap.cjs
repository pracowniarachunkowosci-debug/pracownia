// Offline, same-origin audit of every sitemap entry including directory indexes.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const tags = process.env.OFFLINE_TAG_DIR;
const origin = 'https://pracowniarachunkowosci.pl';
const referrer = 'https://www.google.com/';
const measurement = fs.readFileSync(path.join(root, 'ksiegowosc-spolka-z-oo.html'), 'utf8').match(/gtag\/js\?id=(G-[A-Z0-9]+)/)[1];
const urls = [...fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);

async function audit(browser, url) {
  const page = await browser.newPage({serviceWorkers:'block'});
  const views = [], errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const req = route.request(), u = new URL(req.url());
    if (u.origin === origin) {
      const file = path.resolve(root, '.' + u.pathname + (u.pathname.endsWith('/') ? 'index.html' : ''));
      if (file.startsWith(root + path.sep) && fs.existsSync(file)) return route.fulfill({path:file});
    }
    if (u.hostname === 'www.googletagmanager.com') {
      if (u.pathname === '/gtm.js') return route.fulfill({path:path.join(tags, 'gtm.js')});
      if (u.pathname === '/gtag/js' && u.searchParams.get('id') === measurement) {
        return route.fulfill({path:path.join(tags, 'ga.js')});
      }
    }
    if (u.pathname === '/g/collect' && u.searchParams.get('tid') === measurement) {
      for (const body of (req.postData() || '').split('\n')) {
        const params = new URLSearchParams(u.search + '&' + body);
        if (params.get('en') === 'page_view') views.push([params.get('gcs'), params.get('dr'), params.get('dl')]);
      }
    }
    return route.fulfill({body:'', contentType:'application/javascript'});
  });
  await page.addInitScript(() => localStorage.setItem('cookieConsent','all'));
  await page.goto(url, {referer:referrer});
  await page.waitForTimeout(3300);
  const scripts = await page.locator('script[src="/assets/js/cookie-settings.js?v=9c72a2ba"]').count();
  await page.close();
  assert.equal(scripts, 1, url);
  assert.deepEqual(errors, [], url);
  assert.deepEqual(views, [['G111', referrer, url]], url + ' ' + JSON.stringify(views));
}

(async () => {
  assert.ok(tags, 'Set OFFLINE_TAG_DIR to a local folder containing gtm.js and ga.js');
  assert.ok(urls.includes(origin + '/blog/'));
  assert.equal(new Set(urls).size, urls.length);
  const browser = await chromium.launch({channel: process.env.QUOTE_BROWSER_CHANNEL || undefined});
  try {
    for (let i = 0; i < urls.length; i += 4) {
      await Promise.all(urls.slice(i,i+4).map(url => audit(browser, url)));
    }
    console.log(urls.length, 'sitemap pages PASS including /blog/ (one page_view, consent, page URL and referrer)');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
