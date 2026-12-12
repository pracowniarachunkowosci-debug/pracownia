// Run from the repository root. No requests leave the browser.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const origin = 'http://127.0.0.1:8766';

(async () => {
  const browser = await chromium.launch({channel: process.env.QUOTE_BROWSER_CHANNEL || undefined});
  try {
    for (const width of [390, 1440]) {
      for (const file of ['polityka-prywatnosci.html', 'autor/lukasz-soltys.html', 'doswiadczenie.html',
                          'blog/nowa-spolka-z-oo-obowiazki-po-rejestracji.html', 'przeksztalcenia-spzoo.html']) {
        const page = await browser.newPage({viewport: {width, height: 844}});
        let loads = 0;
        await page.route('**/*', route => {
          const url = new URL(route.request().url());
          const local = path.resolve('.' + url.pathname);
          if (url.origin === origin && local.startsWith(process.cwd() + path.sep) && fs.existsSync(local)) {
            return route.fulfill({path: local});
          }
          if (url.pathname === '/gtm.js') loads++;
          return route.fulfill({body: '', contentType: 'application/javascript'});
        });
        const state = () => page.evaluate(() => window.dataLayer.filter(x => x[0] === 'consent').at(-1)[2]);
        const choose = async value => {
          await page.locator('[data-choice="' + value + '"]').press('Enter');
          const expected = value === 'all' ? 'granted' : 'denied';
          for (const key of ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization']) {
            assert.equal((await state())[key], expected, file);
          }
        };
        await page.goto(origin + '/' + file);
        const existing = file === 'przeksztalcenia-spzoo.html';
        assert.equal((await state()).analytics_storage, 'denied');
        assert.equal(loads, existing ? 1 : 0);
        await choose('essential');
        await page.reload();
        assert.equal((await state()).analytics_storage, 'denied');
        assert.equal(loads, existing ? 2 : 0);
        await choose('all');
        await choose('all');
        await page.reload();
        assert.equal((await state()).analytics_storage, 'granted');
        assert.equal(loads, existing ? 3 : 2);
        await choose('essential');
        await page.reload();
        assert.equal((await state()).analytics_storage, 'denied');
        assert.equal(loads, existing ? 4 : 2);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), file);
        await page.close();
      }
      console.log(width, 'consent settings PASS');
    }
    // Test a touch viewport, including the comparison table and unavailable storage.
    for (const [file, blocked] of [
      ['blog/jak-wybrac-biuro-rachunkowe-dla-spolki-z-oo.html', false],
      ['index.html', true]
    ]) {
      const page = await browser.newPage({viewport: {width: 390, height: 844},
        isMobile: true, hasTouch: true, serviceWorkers: 'block'});
      page.setDefaultTimeout(5000);
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        const local = path.resolve('.' + url.pathname);
        if (url.origin === origin && local.startsWith(process.cwd() + path.sep) &&
            fs.existsSync(local) && fs.statSync(local).isFile()) return route.fulfill({path: local});
        return route.fulfill({body: '', contentType: 'application/javascript'});
      });
      if (blocked) await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {
          get() { throw new DOMException('Blocked for test', 'SecurityError'); }
        });
      });
      await page.goto(origin + '/' + file);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 391), file);
      const banner = page.locator('#cookie-banner');
      await banner.waitFor({state: 'visible'});
      if (!blocked) assert.ok(await page.locator('.table-wrap').evaluate(
        el => el.scrollWidth > el.clientWidth && getComputedStyle(el).overflowX === 'auto'));
      for (const id of blocked ? ['acceptEssential', 'acceptAll'] : ['acceptEssential']) {
        await page.locator('#' + id).tap();
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
        await banner.waitFor({state: 'hidden'});
        const latest = await page.evaluate(() => window.dataLayer.filter(x => x[0] === 'consent').at(-1)[2]);
        for (const k of ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization']) {
          assert.equal(latest[k], 'denied', file + ' ' + k);
        }
        if (blocked) {
          assert.equal(await page.evaluate(() => typeof window.fbq), 'undefined');
          await page.evaluate(() => window.resetCookieConsent());
          await banner.waitFor({state: 'visible'});
        } else {
          assert.equal(await page.evaluate(() => localStorage.getItem('cookieConsent')), 'essential');
        }
      }
      console.log('390 touch PASS', file);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
