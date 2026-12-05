/* Local-only browser verification. Third-party scripts and form delivery are mocked. */
const {chromium} = require('playwright');
const {default:AxeBuilder} = require('@axe-core/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const base = process.env.QUOTE_TEST_URL || 'http://127.0.0.1:8766';
const output = process.env.QUOTE_TEST_OUTPUT || path.resolve('test-results');
const siteRoot = path.resolve(__dirname,'..');
async function localFile(route) {
  const url = new URL(route.request().url());
  const file = path.resolve(siteRoot, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
  if (!file.startsWith(siteRoot + path.sep)) return route.fulfill({status:403,body:''});
  try {
    const body=await fs.readFile(file);
    const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
    return route.fulfill({status:200,body,contentType:types[path.extname(file)]||'application/octet-stream'});
  } catch {return route.fulfill({status:404,body:'Not found'});}
}

(async () => {
  await fs.mkdir(output,{recursive:true});
  const browser = await chromium.launch({headless:true, ...(process.env.QUOTE_BROWSER_CHANNEL ? {channel:process.env.QUOTE_BROWSER_CHANNEL} : {})});
  const report = [];
  try {
    for (const width of [390,1440]) {
      const context = await browser.newContext({viewport:{width,height:1000}});
      await context.addInitScript(()=>{try{localStorage.setItem('cookieConsent','essential');}catch{/* about:blank has no storage */}});
      const requests = [], errors = [], posts = [];
      let formMode = 'success';
      await context.route('**/*',async route => {
        const request=route.request(), url=request.url();
        if (url.startsWith(base)) return localFile(route);
        requests.push({url,method:request.method()});
        if (url === 'https://api.web3forms.com/submit') {
          posts.push(request.postDataJSON());
          if (formMode === 'success') return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true})});
          return route.fulfill({status:400,contentType:'application/json',body:JSON.stringify({success:false})});
        }
        // Keep real production analytics, chat and external integrations isolated.
        return route.fulfill({status:200,body:'',contentType:request.resourceType()==='script'?'application/javascript':'text/plain'});
      });
      const page = await context.newPage();
      page.on('pageerror',error=>errors.push(String(error)));
      page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
      const quote=page.locator('[data-quote-calculator]');
      async function start(tax='cit9',model='services',industry='services',legal='zoo') {
        await page.goto('about:blank');
        await page.goto(base+'/ksiegowosc-spolka-z-oo.html#kalkulator-wyceny');
        await quote.locator('form').waitFor({state:'visible'});
        for(const [name,value] of Object.entries({legal,tax,model,industry,foreign:'no'})) await quote.locator(`[name="${name}"]`).selectOption(value);
      }
      async function next() {await quote.locator('[data-next]').click();}
      async function scale() {
        for(const [name,value] of Object.entries({purchases:'40',statements:'3',civil:'2',employment:'3',accounts:'2'})) await quote.locator(`[name="${name}"]`).fill(value);
      }
      async function inspect(label) {
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow ${width} ${label}`);
        const scan=await new AxeBuilder({page}).include('[data-quote-calculator]').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
        assert.deepEqual(scan.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[],`a11y ${width} ${label}`);
        await quote.screenshot({path:path.join(output,`${width}-${label}.png`)});
      }
      await start();
      await inspect('step1');
      await next();
      await next();
      assert.equal(await quote.locator('[data-step="2"]').isVisible(),true);
      assert.ok(await quote.locator('[aria-invalid]').count()>0);
      await scale();
      await quote.locator('[name="statements"]').fill('-1');
      await next();
      assert.equal(await quote.locator('[data-step="2"]').isVisible(),true);
      await quote.locator('[name="statements"]').fill('3');
      await inspect('step2');
      await next();
      await quote.locator('[name="package"][value="start"]').check();
      await inspect('step3');
      await next();
      await quote.locator('[name="payroll"]').check();
      await quote.locator('[name="transfers"]').check();
      await quote.locator('[name="krs"]').check();
      await quote.locator('[name="decemberPackage"]').selectOption('strategia');
      await quote.locator('[name="other"]').fill('<img src=x onerror=alert(1)> dodatkowy raport');
      await inspect('step4');
      await next();
      const result=quote.locator('[data-result]');
      assert.match(await result.innerText(),/1\s?275 zł netto/);
      assert.match(await result.innerText(),/2\s?500 zł netto przy pakiecie Strategia w grudniu/);
      assert.match(await result.innerText(),/Pełny miesięczny koszt wymaga indywidualnej wyceny/);
      assert.equal(await result.locator('img').count(),0);
      await inspect('result');
      const message=page.locator('form[data-contact-form="spolka"] [name="message"]');
      await message.fill('Moja wcześniejsza wiadomość.');
      await result.getByRole('button',{name:'Przenieś podsumowanie do formularza'}).click();
      let messageText=await message.inputValue();
      assert.match(messageText,/Moja wcześniejsza wiadomość/);
      assert.match(messageText,/Wyciągi bankowe \/ miesiąc: 3/);
      assert.match(messageText,/Rachunki bankowe: 2/);
      assert.match(messageText,/<img src=x/);
      await result.getByRole('button',{name:'Przenieś podsumowanie do formularza'}).click();
      assert.equal(await message.inputValue(),messageText);
      assert.equal(posts.length,0,'calculator must never send a form');
      // Changing December after result preserves user text and replaces old summary once.
      await quote.locator('[data-back]').click();
      await quote.locator('[name="decemberPackage"]').selectOption('rozwoj');
      await next();
      await result.getByRole('button',{name:'Przenieś podsumowanie do formularza'}).click();
      messageText=await message.inputValue();
      assert.match(messageText,/Opłata roczna: 1\s?400 zł/);
      assert.equal((messageText.match(/Orientacyjne podsumowanie zapytania/g)||[]).length,1);
      // Existing contact form uses its original endpoint and fields, intercepted locally.
      const contact=page.locator('form[data-contact-form="spolka"]');
      await contact.locator('[name="name"]').fill('Test lokalny');
      await contact.locator('[name="company"]').fill('Test Sp. z o.o.');
      await contact.locator('[name="email"]').fill('qa@example.invalid');
      await contact.locator('[name="phone"]').fill('500000000');
      await contact.locator('[type="submit"]').click();
      assert.equal(posts.length,0,'consent validation');
      await contact.locator('[name="consent"]').check();
      await contact.locator('[type="submit"]').click();
      await page.waitForFunction(()=>document.querySelector('[data-form-status]').dataset.state==='success');
      assert.equal(posts.length,1);
      assert.equal(posts[0].message,messageText);
      assert.equal(posts[0].inquiry_source,'ksiegowosc-spolka-z-oo');
      await start('estonian'); await next(); await scale(); await next();
      assert.equal(await quote.locator('[name="package"][value="start"]').isDisabled(),true);
      await quote.locator('[name="package"][value="rozwoj"]').check(); await next(); await next();
      assert.match(await result.innerText(),/1\s?400 zł netto/);
      assert.match(await result.innerText(),/Bieżąca obsługa estońskiego CIT jest w pakiecie/);
      await start('planned'); await next(); await scale(); await next();
      assert.equal(await quote.locator('[data-planned-note]').isVisible(),true);
      await quote.locator('[name="package"][value="strategia"]').check(); await next(); await next();
      assert.match(await result.innerText(),/Analiza przejścia i wdrożenie estońskiego CIT/);
      // Changing legal form after a calculated result must also remove old prices from the handoff.
      await result.getByRole('button',{name:'Przenieś podsumowanie do formularza'}).click();
      assert.match(await message.inputValue(),/2\s?500 zł/);
      for(let i=0;i<4;i++) await quote.locator('[data-back]').click();
      await quote.locator('[name="legal"]').selectOption('sa');
      await next();
      assert.match(await result.innerText(),/Dla tej formy prawnej/);
      assert.doesNotMatch(await result.innerText(),/zł|Pakiet|Opłata roczna/);
      await result.getByRole('button',{name:'Przenieś podsumowanie do formularza'}).click();
      assert.match(await message.inputValue(),/Forma prawna: Spółka akcyjna/);
      assert.doesNotMatch(await message.inputValue(),/zł|Pakiet|Opłata roczna/);
      // Exercise every option in the actual legal-form selector at both viewport widths.
      await start();
      const legalForms = await quote.locator('[name="legal"] option').evaluateAll(options=>options.filter(option=>option.value).map(option=>({value:option.value,label:option.textContent})));
      assert.deepEqual(legalForms.map(form=>form.value),['zoo','sa','psa','komandytowa','jawna','other']);
      for(const legal of legalForms) {
        await start('cit9','services','services',legal.value);
        await next();
        if(legal.value==='zoo') {
          assert.equal(await quote.locator('[data-step="2"]').isVisible(),true);
        } else {
          assert.match(await result.innerText(),/Dla tej formy prawnej/);
          assert.doesNotMatch(await result.innerText(),/zł|Pakiet|Opłata roczna/);
          for(const step of [2,3,4]) assert.equal(await quote.locator(`[data-step="${step}"]`).isVisible(),false);
          await result.getByRole('button',{name:'Przenieś podsumowanie do formularza'}).click();
          assert.ok((await message.inputValue()).includes(legal.label));
          assert.doesNotMatch(await message.inputValue(),/zł|Pakiet|Opłata roczna/);
          await quote.locator('[data-back]').click();
          await quote.locator('[name="legal"]').selectOption('zoo');
          await next();
          assert.equal(await quote.locator('[data-step="2"]').isVisible(),true);
        }
      }
      await start('unknown'); await next();
      assert.match(await result.innerText(),/konsultacji/);
      assert.doesNotMatch(await result.innerText(),/zł/);
      await start('cit9','mixed'); await next();
      assert.doesNotMatch(await result.innerText(),/zł/);
      await result.getByRole('link',{name:'Poproś o indywidualną wycenę e-commerce'}).click();
      await page.waitForURL('**/ksiegowosc-ecommerce.html#indywidualna-wycena');
      const brief=page.locator('#indywidualna-wycena');
      assert.equal(await brief.locator('details').count(),7);
      for (const summary of await brief.locator('summary').all()) await summary.click();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`ecommerce overflow ${width}`);
      const briefScan=await new AxeBuilder({page}).include('#indywidualna-wycena').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
      assert.deepEqual(briefScan.violations.map(v=>v.id),[]);
      assert.equal(await page.locator('input[type="file"]').count(),0);
      await brief.screenshot({path:path.join(output,`${width}-ecommerce.png`)});
      await brief.getByRole('link',{name:'Poproś o indywidualną wycenę e-commerce'}).first().click();
      const ecommerce=page.locator('form[data-contact-form="ecommerce"]');
      for(const [key,value] of Object.entries({name:'Test lokalny',company:'Test',email:'qa@example.invalid',phone:'500000000',message:'Zanonimizowany opis do testu lokalnego'})) await ecommerce.locator(`[name="${key}"]`).fill(value);
      await ecommerce.locator('[name="consent"]').check();
      formMode='error';
      await ecommerce.locator('[type="submit"]').click();
      await page.waitForFunction(()=>document.querySelector('[data-form-status]').dataset.state==='error');
      assert.equal(await ecommerce.locator('[name="message"]').inputValue(),'Zanonimizowany opis do testu lokalnego');
      assert.equal(posts.at(-1).inquiry_source,'ksiegowosc-ecommerce');
      formMode='success';
      await ecommerce.locator('[type="submit"]').click();
      await page.waitForFunction(()=>document.querySelector('[data-form-status]').dataset.state==='success');
      // The mocked 400 is an expected console network error, not a JS exception.
      assert.deepEqual(errors.filter(x=>!x.includes('400 (Bad Request)')),[]);
      report.push({width,passed:true,legalForms:legalForms.map(form=>form.value),onlyZooReceivesPackageEstimate:true,stalePricesRemovedOnLegalChange:true,consoleErrors:errors.filter(x=>!x.includes('400 (Bad Request)')),mockedPosts:posts.length,externalIntegrationsIsolated:true});
      await context.close();
    }
    const noJS=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
    await noJS.route('**/*',route=>route.request().url().startsWith(base)?localFile(route):route.fulfill({status:200,body:''}));
    const page=await noJS.newPage();
    await page.goto(base+'/ksiegowosc-spolka-z-oo.html#kalkulator-wyceny');
    assert.equal(await page.locator('[data-loading]').isVisible(),true);
    assert.equal(await page.locator('#quote-form').isVisible(),false);
    assert.equal(await page.locator('[data-loading] a').getAttribute('href'),'#kontakt');
    await noJS.close();
    await fs.writeFile(path.join(output,'browser-report.json'),JSON.stringify({report,noJS:true},null,2));
    console.log(JSON.stringify({report,noJS:true},null,2));
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
