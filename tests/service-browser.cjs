// Local files and stubbed requests only. Optional offline tag fixtures stay outside this repository.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const adsRequest = require('./ads-request.cjs');
const path = require('node:path');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
const origin = 'https://pracowniarachunkowosci.pl';
const tags = process.env.OFFLINE_TAG_DIR;
const measurement = fs.readFileSync(path.join(root, 'ksiegowosc-spolka-z-oo.html'), 'utf8').match(/gtag\/js\?id=(G-[A-Z0-9]+)/)[1];
const finance = ['analiza-finansowa', 'plynnosc-finansowa', 'partner-finansowy', 'automatyzacja-finansow'];
const cases = [
  ['produkcja', 'Księgowość firmy produkcyjnej', 'ksiegowosc-firm-produkcyjnych', 'Zapytaj o księgowość firmy produkcyjnej'],
  ['przeglad-ksiag', 'Przegląd ksiąg spółki', 'przeglad-ksiag-spolki', 'Zapytaj o przegląd ksiąg'],
  ['raport-zarzadu', 'Raport dla zarządu', 'raporty-zarzadcze-controlling', 'Zapytaj o raport dla zarządu'],
  ['analiza-finansowa', 'Jednorazowa analiza finansowa', 'analizy-finansowe-raportowanie', 'Zapytaj o jednorazową analizę'],
  ['plynnosc-finansowa', 'Prognoza płynności finansowej', 'zarzadzanie-plynnoscia-finansowa', 'Porozmawiajmy o płynności spółki'],
  ['partner-finansowy', 'Partner finansowy dla zarządu', 'partner-finansowy-dla-firm', 'Omówmy wsparcie dla zarządu'],
  ['automatyzacja-finansow', 'Automatyzacja finansów i księgowości', 'automatyzacja-finansow-i-ksiegowosci', 'Opowiedz o procesie do usprawnienia'],
  ['zmiana-biura-2027', 'Zmiana biura rachunkowego od stycznia 2027'],
  ['uslugi-b2b', 'Księgowość firmy usługowej'],
  ['constructor', 'Strona główna'],
  ['nieznany', 'Strona główna']
];

(async () => {
  const browser = await chromium.launch({channel: process.env.QUOTE_BROWSER_CHANNEL || undefined});
  try {
    for (const width of [390, 1440]) {
      const page = await browser.newPage({viewport: {width, height: 844}, isMobile: width === 390,
        hasTouch: width === 390, serviceWorkers: 'block'});
      page.setDefaultTimeout(7500);
      const posts = [], errors = [], events = [];
      let mode;
      page.on('pageerror', e => errors.push(e.message));
      await page.route('**/*', route => {
        const request = route.request(), url = new URL(request.url());
        if (url.origin === origin) {
          const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
          if (file.startsWith(root + path.sep) && fs.existsSync(file)) return route.fulfill({path: file});
        }
        if (url.href === 'https://api.web3forms.com/submit') {
          posts.push(request.postDataJSON());
          if (mode === 'offline') return route.abort();
          return route.fulfill({status: mode === 'http' ? 500 : 200, contentType: 'application/json',
            body: mode === 'invalid' ? 'bad' : JSON.stringify({success: mode === 'false' ? false : mode === 'string' ? 'true' : true})});
        }
        if (tags && url.hostname === 'www.googletagmanager.com' && ['/gtm.js','/gtag/js'].includes(url.pathname)) {
          return route.fulfill({path: path.join(tags, url.pathname === '/gtm.js' ? 'gtm.js' : 'ga.js')});
        }
        const payload = request.postData() || '';
        if (/private_marker|example\.invalid|555123456/i.test((url.href + payload))) errors.push('form field leak');
        if (url.pathname === '/g/collect' && url.searchParams.get('tid') === measurement) {
          for (const line of payload.split('\n')) {
            if (new URLSearchParams(url.search + '&' + line).get('en') === 'generate_lead') events.push('GA4');
          }
        }
        if (['conversion','1p-conversion'].includes(adsRequest(url))) events.push('Ads');
        return route.fulfill({body: '', contentType: 'application/javascript'});
      });
      const leads = () => page.evaluate(() => (window.dataLayer || []).filter(x => x.event === 'web3forms_success'));
      const consent = value => page.evaluate(v => localStorage.setItem('cookieConsent', v), value);
      const form = page.locator('#leadForm');
      const doubleSubmit = () => form.evaluate(el => { el.requestSubmit(); el.requestSubmit(); });
      await page.goto(origin + '/');
      await page.locator('#acceptEssential').press('Enter');
      for (const [service, subject, slug, label] of cases) {
        const granted = [...finance, 'produkcja','przeglad-ksiag','raport-zarzadu','zmiana-biura-2027'].includes(service);
        await consent(granted ? 'all' : 'essential');
        posts.length = events.length = 0;
        const dest = '/?service=' + service + '#kontakt';
        if (slug) {
          await page.goto(origin + '/oferta.html#pakiety');
          const section = finance.includes(service) ? '#raporty' : '#pakiety';
          await page.locator(section + ' a[href="/' + slug + '.html"]').press('Enter');
          await page.waitForURL(origin + '/' + slug + '.html');
          await page.getByRole('link', {name: label, exact: true}).first().press('Enter');
          await page.waitForURL(origin + dest);
        } else await page.goto(origin + dest);
        await form.waitFor();
        assert.equal(await form.locator('[name=subject]').inputValue(), subject + ' - nowe zapytanie');
        if (slug) assert.equal(await form.locator('[name=topic]').inputValue(), subject);
        await form.locator('[name=name]').fill('private_marker');
        await form.locator('[name=email]').fill('private_marker@example.invalid');
        await form.locator('[name=phone]').fill('555123456');
        await form.locator('[name=message]').fill('private_marker message');
        await form.locator('[name=consent]').check();
        if (service === 'produkcja' || finance.includes(service)) {
          for (mode of ['http', 'false', 'string', 'invalid', 'offline']) {
            const count = posts.length;
            await doubleSubmit();
            await form.locator('[data-form-status][data-state=error]').waitFor();
            assert.equal(posts.length, count + 1);
            assert.equal(await form.locator('[name=message]').inputValue(), 'private_marker message');
            assert.deepEqual(await leads(), []);
            assert.deepEqual(events, []);
          }
        }
        mode = 'ok';
        const count = posts.length;
        await doubleSubmit();
        await form.locator('[data-form-status][data-state=success]').waitFor();
        await doubleSubmit();
        assert.equal(posts.length, count + 1);
        assert.equal(posts.at(-1).message, 'private_marker message');
        assert.equal(posts.at(-1).subject, subject + ' - nowe zapytanie');
        const source = service === 'zmiana-biura-2027' ? service : 'strona-glowna';
        assert.equal(posts.at(-1).inquiry_source, source);
        const sent = await leads();
        assert.equal(sent.length, granted ? 1 : 0);
        if (granted) {
          assert.equal(sent[0].form_id, 'leadForm');
          assert.equal(sent[0].inquiry_source, source);
          assert.deepEqual(Object.keys(sent[0]).filter(k => !k.startsWith('gtm.')).sort(),
            ['event', 'event_category', 'event_label', 'form_id', 'inquiry_source']);
        }
        if (tags) {
          await page.waitForTimeout(3000);
          assert.deepEqual(events.sort(), granted ? ['Ads','GA4'] : [], service + ' ' + events);
        }
        assert.deepEqual(errors, []);
        console.log(width, service, granted ? 'consent' : 'essential', 'PASS', events.join(' '));
      }
      await consent('all');
      events.length = 0;
      await page.goto(origin + '/');
      await page.locator('a[href="#kontakt"]').first().press('Enter');
      assert.deepEqual(await leads(), []);
      await page.goto(origin + '/thank-you.html');
      await page.reload();
      assert.deepEqual(await leads(), []);
      assert.deepEqual(events, []);
      for (const [file, formId, source] of [
        ['ksiegowosc-spolka-z-oo', 'spolkaForm', 'ksiegowosc-spolka-z-oo'],
        ['ksiegowosc-ecommerce', 'ecommerceForm', 'ksiegowosc-ecommerce']
      ]) {
        events.length = posts.length = 0;
        await page.goto(origin + '/' + file + '.html?service=produkcja');
        const other = page.locator('form[data-contact-form]');
        for (const [name, value] of Object.entries({name: 'private_marker', company: 'Test',
          phone: '555123456', email: 'private_marker@example.invalid', message: 'private_marker message'})) {
          await other.locator('[name=' + name + ']').fill(value);
        }
        await other.locator('[name=consent]').check();
        await other.evaluate(el => { el.requestSubmit(); el.requestSubmit(); });
        await other.locator('[data-form-status][data-state=success]').waitFor();
        const sent = await leads();
        assert.equal(posts.length, 1);
        assert.equal(sent.length, 1);
        assert.equal(sent[0].form_id, formId);
        assert.equal(sent[0].inquiry_source, source);
        if (tags) {
          await page.waitForTimeout(3000);
          assert.deepEqual(events.sort(), ['Ads','GA4']);
        }
        assert.deepEqual(errors, []);
        console.log(width, formId, 'PASS', events.join(' '));
      }
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
