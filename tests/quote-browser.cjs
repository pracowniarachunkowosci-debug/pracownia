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
      console.log(`Checking ${width}px: live pricing, accessibility and contact handoff`);
      const context = await browser.newContext({viewport:{width,height:width===390?844:1000},isMobile:width===390,hasTouch:width===390});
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
      const value=key=>quote.locator(`[data-value="${key}"]`);
      const number=key=>quote.locator(`[name="${key}"]`);
      const numeric=async key=>Number((await value(key).innerText()).replace(/[^\d,]/g,'').replace(',','.'));
      const countKeys=['documents','bankOperations','employees'];
      async function fillCounts(changes={}) {
        for (const key of countKeys) await number(key).fill(String(changes[key]??0));
      }
      async function start() {
        await page.goto(base+'/ksiegowosc-spolka-z-oo.html#kalkulator-wyceny');
        await quote.locator('[data-interactive]').waitFor({state:'visible'});
      }
      async function inspect(label) {
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow ${width} ${label}`);
        const scan=await new AxeBuilder({page}).include('[data-quote-calculator]').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
        assert.deepEqual(scan.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[],`a11y ${width} ${label}`);
      }
      await start();
      const promo=quote.locator('[data-ecommerce-promo]');
      const ecommerceCTA=promo.getByRole('link',{name:'Poproś o indywidualną wycenę e-commerce',exact:true});
      assert.equal(await promo.isVisible(),true,'ecommerce panel is visible');
      assert.equal(await ecommerceCTA.isVisible(),true,'ecommerce CTA is visible');
      assert.equal(await ecommerceCTA.getAttribute('href'),'ksiegowosc-ecommerce.html#indywidualna-wycena');
      assert.equal(await promo.getByRole('heading',{name:'Sprzedajesz online? Porozmawiajmy o księgowości Twojego sklepu.',exact:true}).isVisible(),true);
      assert.equal(await promo.locator('.quote-ecommerce-label').innerText(),'E-COMMERCE / MARKETPLACE');
      assert.match(await promo.innerText(),/Nie stosujemy sztywnego cennika za zamówienie/);
      // One layout snapshot avoids comparing coordinates from different frames during hash scrolling.
      const {panelBox,copyBox,ctaBox,formBox}=await promo.evaluate(node=>({
        panelBox:node.getBoundingClientRect().toJSON(),
        copyBox:node.querySelector('.quote-ecommerce-copy').getBoundingClientRect().toJSON(),
        ctaBox:node.querySelector('a').getBoundingClientRect().toJSON(),
        formBox:node.closest('[data-quote-calculator]').querySelector('form').getBoundingClientRect().toJSON()
      }));
      assert.ok(panelBox.y+panelBox.height<=formBox.y,'panel is above the calculator controls');
      if(width===390) {
        assert.ok(ctaBox.y>=copyBox.y+copyBox.height,'mobile CTA is below the copy');
        assert.ok(Math.abs(ctaBox.x-copyBox.x)<1 && Math.abs(ctaBox.width-copyBox.width)<1,'mobile CTA spans the content width');
      } else {
        assert.ok(ctaBox.x>=copyBox.x+copyBox.width,'desktop CTA is to the right of the copy');
        assert.ok(ctaBox.y<copyBox.y+copyBox.height && ctaBox.y+ctaBox.height>copyBox.y,'desktop copy and CTA share a row');
      }
      await ecommerceCTA.focus();
      assert.equal(await ecommerceCTA.evaluate(node=>document.activeElement===node),true,'ecommerce CTA supports keyboard focus');
      assert.equal(await quote.locator('[data-step],[data-progress],[data-next],[data-back]').count(),0);
      assert.equal(await quote.locator('input').count(),3,'exactly three calculator inputs');
      assert.equal(await quote.locator('input[type="number"]').count(),3);
      assert.equal(await quote.locator('input[type="range"],input[type="radio"],select,table,dl,[data-mobile-total]').count(),0);
      for (const [key,label] of Object.entries({documents:'Liczba dokumentów miesięcznie',bankOperations:'Liczba operacji bankowych miesięcznie',employees:'Liczba pracowników'})) {
        assert.equal(await quote.getByRole('spinbutton',{name:label,exact:true}).getAttribute('name'),key);
        assert.equal(await number(key).getAttribute('max'),null);
      }
      assert.equal(await quote.getByRole('button').count(),1);
      assert.equal(await quote.locator('[data-value]').count(),1,'one displayed price');
      assert.match(await quote.locator('#quote-help-documents').innerText(),/krajowe i zagraniczne razem, bez operacji bankowych/);
      assert.equal(await numeric('total'),900);
      assert.equal((await quote.locator('.quote-total').innerText()).replace(/\s+/g,' '),'Szacunkowy koszt od 900 zł netto miesięcznie');
      assert.equal((await quote.locator('[data-annual-notice]').innerText()).split('.').filter(Boolean).length,1);
      await inspect('initial');
      await page.evaluate(()=>{window.quoteLiveSentinel='same document';});

      // Each of the only three fields changes the price on input, without blur/reload.
      await number('documents').fill('21');
      assert.equal(await numeric('total'),1300);
      await number('bankOperations').fill('60');
      assert.equal(await numeric('total'),1700);
      await number('employees').fill('1');
      assert.equal(await numeric('total'),1775);
      await fillCounts();
      const payrollCases=[];
      for (const people of [0,1,2,5,30]) {
        await number('employees').fill(String(people));
        assert.equal(await numeric('total'),900+people*75);
        payrollCases.push({people,total:900+people*75});
      }
      await fillCounts();
      const tiers=[[20,900],[50,1300],[100,1700],[150,2200],[200,2700],[250,3200],[300,3700],[350,4200],[400,4700]];
      let boundaryChecks=0;
      for (const [i,[boundary,price]] of tiers.entries()) {
        await number('documents').fill(String(boundary));
        for (const extra of [0,0.5,1]) {
          await number('bankOperations').fill(String(extra*2));
          const expected=extra===0 ? price : i<8 ? tiers[i+1][1] : price+extra*6.2;
          assert.equal(await numeric('total'),expected,'boundary '+(boundary+extra));
          boundaryChecks++;
        }
      }
      await fillCounts({documents:500,bankOperations:1000,employees:5});
      assert.equal(await numeric('total'),8795);
      await fillCounts({documents:5001,bankOperations:10001,employees:51});
      assert.equal(await numeric('total'),68054.3);
      await inspect('large-values');
      await fillCounts();

      for (const key of countKeys) {
        await number(key).fill('');
        assert.equal(await numeric('total'),900);
        assert.equal(await quote.locator('[data-handoff]').isEnabled(),true);
        await number(key).press('Tab');
        assert.equal(await number(key).inputValue(),'0');
        for (const invalid of ['-1','1.5','1e3','9007199254740992']) {
          await number(key).fill(invalid);
          assert.equal(await quote.locator('[data-result]').isVisible(),false);
          assert.equal(await quote.locator('[data-handoff]').isDisabled(),true);
          assert.equal(await number(key).getAttribute('aria-invalid'),'true');
        }
        await number(key).fill('');
        await number(key).press('e');
        assert.equal(await number(key).evaluate(node=>node.validity.badInput),true);
        assert.equal(await quote.locator('[data-handoff]').isDisabled(),true);
        await number(key).fill('0');
      }
      await number('employees').fill('9007199254740991');
      await inspect('invalid');
      await fillCounts({documents:35,bankOperations:40,employees:5});
      assert.equal(await numeric('total'),2075);
      await number('employees').focus();
      await page.keyboard.press('ArrowUp');
      assert.equal(await numeric('total'),2150,'number input keyboard update');
      await page.keyboard.press('ArrowDown');
      assert.equal(await numeric('total'),2075);
      assert.equal(await page.evaluate(()=>window.quoteLiveSentinel),'same document');
      await inspect('final');
      await page.locator('#wycena-spolki').screenshot({path:path.join(output,width+'-section.png'),style:'header {visibility:hidden!important}'});
      await quote.locator('.quote-layout').screenshot({path:path.join(output,width+'-calculator.png'),style:'header {visibility:hidden!important}'});

      const contact=page.locator('form[data-contact-form="spolka"]');
      const message=contact.locator('[name="message"]');
      const attachment=page.locator('[data-contact-quote]');
      const includeQuote=attachment.getByRole('checkbox');
      const outgoingMessage=()=>contact.evaluate(form=>new FormData(form).get('message'));
      const notes='Moja wcześniejsza wiadomość. <img src=x onerror=alert(1)>\nDokumenty krajowe i zagraniczne razem.';
      await message.fill(notes);
      assert.equal(await attachment.isVisible(),false);
      assert.equal(await outgoingMessage(),notes);
      await quote.locator('[data-handoff]').click();
      assert.equal(await includeQuote.isChecked(),true);
      let messageText=await outgoingMessage();
      assert.match(messageText,/Liczba dokumentów miesięcznie: 35/);
      assert.match(messageText,/Liczba operacji bankowych miesięcznie: 40/);
      assert.match(messageText,/Liczba pracowników: 5/);
      assert.match(messageText,/Szacunkowy koszt od 2\s?075 zł netto miesięcznie/);
      assert.doesNotMatch(messageText,/przeliczeniow|×| = |CIT/);
      assert.equal(await message.isEditable(),true);
      await quote.locator('[data-handoff]').click();
      assert.equal(await outgoingMessage(),messageText,'repeat handoff cannot duplicate the quote');
      const handoffCases=[];
      for (const [key,count,total] of [['documents',101,2575],['bankOperations',200,3575],['employees',2,3350]]) {
        await number(key).fill(String(count));
        assert.equal(await numeric('total'),total);
        messageText=await outgoingMessage();
        const current='Szacunkowy koszt od '+new Intl.NumberFormat('pl-PL').format(total)+' zł netto miesięcznie';
        assert.ok(messageText.includes(current),'attached quote follows '+key+' immediately');
        assert.equal(await attachment.locator('[data-quote-caption]').innerText(),current);
        assert.equal((messageText.match(/Szacunkowy koszt od/g)||[]).length,1);
        assert.equal(await message.inputValue(),notes);
        handoffCases.push({field:key,count,total});
      }
      assert.doesNotMatch(messageText,/2\s?075 zł|2\s?575 zł|3\s?575 zł/);
      await includeQuote.uncheck();
      assert.equal(await outgoingMessage(),notes);
      await quote.locator('[data-handoff]').click();
      await number('employees').fill('-1');
      assert.equal(await outgoingMessage(),notes,'invalid input drops the previous quote');
      await number('employees').fill('2');
      await quote.locator('[data-handoff]').click();
      messageText=await outgoingMessage();
      assert.equal(messageText,notes+'\n\n'+await attachment.locator('[data-quote-text]').textContent());
      assert.equal((messageText.match(/Orientacyjne podsumowanie zapytania/g)||[]).length,1);
      assert.equal(posts.length,0);
      assert.equal(requests.filter(r=>r.method!=='GET').length,0);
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
      assert.equal(await attachment.isVisible(),false);
      assert.equal(await outgoingMessage(),'');
      await ecommerceCTA.click();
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
      report.push({width,passed:true,threeNumbersOnly:true,singlePrice:true,boundaryChecks,payrollCases,handoffCases,eachInputUpdatesPrice:true,eachInputUpdatesAttachedQuote:true,notesPreserved:true,emptyMeansZero:true,invalidBlocked:true,keyboard:true,axeViolations:0,consoleErrors:errors.filter(x=>!x.includes('400 (Bad Request)')),mockedPosts:posts.length,externalIntegrationsIsolated:true});
      console.log(`PASS ${width}px: ${boundaryChecks} tier checks, 5 payroll cases, 0 axe violations`);
      await context.close();
    }
    const noJS=await browser.newContext({javaScriptEnabled:false,hasTouch:true,viewport:{width:390,height:844}});
    await noJS.route('**/*',route=>route.request().url().startsWith(base)?localFile(route):route.fulfill({status:200,body:''}));
    const page=await noJS.newPage();
    await page.goto(base+'/ksiegowosc-spolka-z-oo.html#kalkulator-wyceny');
    assert.equal(await page.locator('[data-loading]').isVisible(),true);
    assert.equal(await page.locator('#quote-form').isVisible(),false);
    assert.equal(await page.locator('[data-loading] a').getAttribute('href'),'#kontakt');
    assert.equal(await page.locator('[data-ecommerce-promo]').isVisible(),true,'ecommerce panel also works without JavaScript');
    const noJSEcommerceCTA=page.locator('[data-ecommerce-promo] a');
    await noJSEcommerceCTA.evaluate(link=>link.scrollIntoView({behavior:'instant',block:'center'}));
    const linkBox=await noJSEcommerceCTA.boundingBox();
    await page.touchscreen.tap(linkBox.x+linkBox.width/2,linkBox.y+linkBox.height/2);
    await page.waitForURL('**/ksiegowosc-ecommerce.html#indywidualna-wycena');
    await noJS.close();
    await fs.writeFile(path.join(output,'browser-report.json'),JSON.stringify({report,noJS:true},null,2));
    console.log(JSON.stringify({report,noJS:true},null,2));
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
