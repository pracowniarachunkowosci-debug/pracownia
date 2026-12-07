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
      const context = await browser.newContext({viewport:{width,height:1000},isMobile:width===390,hasTouch:width===390});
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
      const select=(key,item)=>quote.locator(`[name="${key}"][value="${item}"]`).check();
      const numeric=async key=>Number((await value(key).innerText()).replace(/[^\d,]/g,'').replace(',','.'));
      const countKeys=['domesticDocuments','euDocuments','nonEuDocuments','bankOperations','exchangeDifferences','payrollPersons'];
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
      assert.match(await quote.locator('.quote-reporting legend').innerText(),/^Jaki zakres współpracy Cię interesuje\?/);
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
      assert.equal(await quote.locator('[name="tax"]').count(),2);
      assert.equal(await quote.locator('[name="package"]').count(),3);
      assert.equal(await quote.locator('input[type="range"]').count(),6);
      assert.equal(await quote.locator('input[type="number"]').count(),6);
      assert.equal(await quote.locator('[name="payrollPersons"]').count(),1);
      assert.equal(await quote.locator('select,[name="statements"],[name="accounts"],[name="payroll"],[name="legal"]').count(),0);
      assert.equal(await quote.getByRole('button').count(),1);
      assert.equal(await numeric('total'),900);
      assert.equal(await numeric('annual'),900);
      await inspect('initial');
      await page.evaluate(()=>{window.quoteLiveSentinel='same document';});

      // The visible scope and engine gate both keep other legal forms out of automatic pricing.
      const legalResults=await page.evaluate(async()=>{
        const {calculateQuote}=await import('/assets/js/quote-engine.mjs');
        return ['zoo','sa','psa','komandytowa','jawna','other'].map(legal=>{
          const result=calculateQuote({legal,tax:'classic',package:'start',domesticDocuments:500,euDocuments:0,nonEuDocuments:0,bankOperations:1000,exchangeDifferences:0,payrollPersons:0});
          return {legal,route:result.route,total:result.monthlyTotal};
        });
      });
      assert.deepEqual(legalResults,[{legal:'zoo',route:'standard',total:8420},...['sa','psa','komandytowa','jawna','other'].map(legal=>({legal,route:'consultation',total:null}))]);
      const otherLegal=page.getByRole('link',{name:'Inna forma prawna lub pytanie o CIT? Porozmawiajmy.'});
      assert.equal(await otherLegal.getAttribute('href'),'#kontakt');

      // Every package and payroll scenario updates directly, without next/submit/blur.
      const payrollCases=[];
      for (const [pkg,basePrice] of [['start',900],['rozwoj',1400],['strategia',2500]]) {
        await select('package',pkg);
        for (const count of [0,1,2,5,30]) {
          await number('payrollPersons').fill(String(count));
          assert.equal(await numeric('total'),basePrice+75*count);
          assert.equal(await numeric('annual'),basePrice);
          assert.equal(await value('payroll').innerText(),`${count} × 75 zł = ${new Intl.NumberFormat('pl-PL').format(count*75)} zł`);
          assert.equal(await quote.locator('[data-mobile-total]').innerText(),`${new Intl.NumberFormat('pl-PL').format(basePrice+75*count)} zł netto`);
          payrollCases.push({package:pkg,people:count,monthlyKnown:basePrice+75*count,annual:basePrice});
        }
      }
      await number('payrollPersons').fill('0');
      await select('package','start');
      await select('tax','estonian');
      assert.equal(await quote.locator('[name="package"][value="start"]').isDisabled(),true);
      assert.equal(await quote.locator('[name="package"]:checked').inputValue(),'rozwoj');
      assert.equal(await numeric('total'),1400);
      assert.equal(await numeric('annual'),1400);
      await inspect('estonian');
      await select('package','strategia');
      assert.equal(await numeric('total'),2500);
      assert.equal(await numeric('annual'),2500);
      await select('tax','classic');
      assert.equal(await quote.locator('[name="package"][value="start"]').isEnabled(),true);
      assert.equal(await quote.locator('[name="package"]:checked').inputValue(),'strategia');
      // Keyboard radio selection is also enough to recalculate the result.
      await quote.locator('[name="package"][value="strategia"]').focus();
      await page.keyboard.press('ArrowUp');
      assert.equal(await numeric('total'),1400);
      await select('package','start');

      const volumeCases=[];
      for (const [key,count,equivalents] of [['domesticDocuments',21,21],['euDocuments',11,22],['nonEuDocuments',5,25],['bankOperations',41,20.5],['exchangeDifferences',81,20.25]]) {
        await fillCounts({[key]:count});
        assert.equal(await numeric(key),count);
        assert.equal(await numeric('equivalents'),equivalents);
        assert.equal(await numeric('total'),1300);
        volumeCases.push({key,count,equivalents,total:1300});
      }
      const tiers=[[20,900,1400,2500],[50,1300,1900,2900],[100,1700,2400,3400],[150,2200,2900,3900],[200,2700,3400,4400],[250,3200,3900,4900],[300,3700,4400,5400],[350,4200,4900,5900],[400,4700,5400,6400]];
      let boundaryChecks=0;
      await fillCounts();
      for (const [p,pkg] of ['start','rozwoj','strategia'].entries()) {
        await select('package',pkg);
        for (const [i,row] of tiers.entries()) {
          await number('domesticDocuments').fill(String(row[0]));
          for (const fraction of [0,0.25,1]) {
            await number('exchangeDifferences').fill(String(fraction*4));
            const expected=fraction===0 ? row[p+1] : i<8 ? tiers[i+1][p+1] : row[p+1]+fraction*[6.2,7.2,8.2][p];
            assert.equal(await numeric('equivalents'),row[0]+fraction);
            assert.equal(await numeric('total'),expected,`${pkg} ${row[0]+fraction} equivalents`);
            assert.equal(await numeric('annual'),[900,1400,2500][p]);
            boundaryChecks++;
          }
        }
        await fillCounts({domesticDocuments:500,bankOperations:1000});
        assert.equal(await numeric('equivalents'),1000);
        assert.equal(await numeric('total'),[8420,9720,11320][p]);
        assert.equal(await value('tier').innerText(),'Powyżej 400');
        await number('payrollPersons').fill('5');
        assert.equal(await numeric('total'),[8795,10095,11695][p]);
        volumeCases.push({package:pkg,domesticDocuments:500,bankOperations:1000,equivalents:1000,people:5,total:[8795,10095,11695][p]});
        await fillCounts();
      }
      await select('package','start');
      await fillCounts({domesticDocuments:400,bankOperations:1,exchangeDifferences:1});
      assert.equal(await numeric('equivalents'),400.75);
      assert.equal(await numeric('total'),4704.65);
      assert.match(await value('price-calculation').innerText(),/0,75 × 6,2 zł = 4\s?704,65 zł/);
      await select('tax','estonian');
      assert.equal(await numeric('total'),5405.4);
      assert.equal(await quote.locator('[name="package"][value="start"]').isDisabled(),true);
      await select('tax','classic');
      await select('package','start');
      for (const key of countKeys) {
        const range=quote.locator(`[data-range="${key}"]`);
        const max=Number(await range.getAttribute('max'));
        assert.equal(await number(key).getAttribute('max'),null);
        await number(key).fill(String(max+25));
        assert.equal(await numeric(key),max+25);
        assert.equal(await range.inputValue(),String(max));
        assert.equal(await quote.locator(`#quote-over-${key}`).isVisible(),true);
        await range.focus(); await range.press('Home'); await range.press('ArrowRight');
        assert.equal(await number(key).inputValue(),'1');
        assert.equal(await numeric(key),1);
        await range.press('End');
        assert.equal(await number(key).inputValue(),String(max));
        await number(key).fill(String(max+1));
      }
      await inspect('above-slider-scale');
      // Empty is zero; malformed/incomplete input never silently becomes zero.
      for (const key of countKeys) {
        await number(key).fill('');
        assert.equal(await numeric(key),0);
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
      await number('payrollPersons').fill('9007199254740991');
      await inspect('invalid');
      await fillCounts({domesticDocuments:20,euDocuments:10,nonEuDocuments:5,bankOperations:40,exchangeDifferences:8,payrollPersons:5});
      await select('package','rozwoj');
      assert.equal(await numeric('total'),2775);
      assert.equal(await numeric('annual'),1400);
      assert.equal(await numeric('equivalents'),87);
      for (const [key,equation] of Object.entries({domesticDocuments:'20 × 1 = 20',euDocuments:'10 × 2 = 20',nonEuDocuments:'5 × 5 = 25',bankOperations:'40 / 2 = 20',exchangeDifferences:'8 / 4 = 2'})) {
        assert.equal(await quote.locator(`[data-conversion="${key}"]`).innerText(),equation);
      }
      assert.equal(await page.evaluate(()=>window.quoteLiveSentinel),'same document','all changes happened without a reload');
      await inspect('final');
      const section=page.locator('#wycena-spolki');
      await promo.screenshot({path:path.join(output,`${width}-ecommerce-panel.png`),style:'header {visibility:hidden!important}'});
      // Hide only the page header for this isolated section capture, not calculator content.
      await section.screenshot({path:path.join(output,`${width}-calculator.png`),style:'header {visibility:hidden!important}'});
      if(width===390) {
        await number('payrollPersons').scrollIntoViewIfNeeded();
        const sticky=await quote.locator('.quote-mobile-total').boundingBox();
        const nav=await page.locator('header.nav').boundingBox();
        assert.ok(sticky.y>=0 && sticky.y+sticky.height<1000,'live mobile subtotal remains in viewport');
        assert.ok(sticky.y>=nav.y+nav.height,'live subtotal is below the site navigation');
        await page.screenshot({path:path.join(output,'390-live-viewport.png')});
      }
      const contact=page.locator('form[data-contact-form="spolka"]');
      const message=contact.locator('[name="message"]');
      const attachment=page.locator('[data-contact-quote]');
      const includeQuote=attachment.getByRole('checkbox');
      const outgoingMessage=()=>contact.evaluate(form=>new FormData(form).get('message'));
      await message.fill('Moja wcześniejsza wiadomość. <img src=x onerror=alert(1)>');
      assert.equal(await attachment.isVisible(),false);
      assert.equal(await outgoingMessage(),await message.inputValue());
      await quote.locator('[data-handoff]').click();
      assert.equal(await includeQuote.isChecked(),true);
      let messageText=await outgoingMessage();
      assert.match(messageText,/Moja wcześniejsza wiadomość/);
      assert.match(messageText,/Dokumenty krajowe \/ miesiąc: 20/);
      assert.match(messageText,/Operacje bankowe \/ miesiąc: 40/);
      assert.match(messageText,/Różnice kursowe: 8 \/ 4 = 2/);
      assert.match(messageText,/Łącznie: 87 dokumentów przeliczeniowych/);
      assert.match(messageText,/Próg: Powyżej 50 do 100/);
      assert.match(messageText,/Pakiet Rozwój — wycena wolumenu: 2\s?400 zł/);
      assert.match(messageText,/Orientacyjny koszt miesięczny wolumenu i kadr: 2\s?775 zł/);
      assert.match(messageText,/Kadry i płace \(5 os.\): 375 zł/);
      assert.match(messageText,/Opłata roczna: 1\s?400 zł/);
      assert.doesNotMatch(messageText,/Wyciągi|Rachunki bankowe/);
      assert.equal(await message.isEditable(),true);
      await quote.locator('[data-handoff]').click();
      assert.equal(await outgoingMessage(),messageText);
      const notes='Moja wcześniejsza wiadomość. <img src=x onerror=alert(1)>\n20 faktur dotyczy listopada.';
      await message.fill(notes);
      await select('package','strategia');
      assert.match(await outgoingMessage(),/Orientacyjny koszt miesięczny wolumenu i kadr: 3\s?775 zł/);
      await includeQuote.uncheck();
      assert.equal(await outgoingMessage(),notes);
      await quote.locator('[data-handoff]').click();
      await number('payrollPersons').fill('-1');
      assert.equal(await outgoingMessage(),notes,'invalid input drops the previous quote');
      await number('payrollPersons').fill('5');
      await quote.locator('[data-handoff]').click();
      messageText=await outgoingMessage();
      assert.equal(await message.inputValue(),notes);
      assert.equal(messageText,notes+'\n\n'+await attachment.locator('[data-quote-text]').textContent());
      assert.match(messageText,/Orientacyjny koszt miesięczny wolumenu i kadr: 3\s?775 zł/);
      assert.doesNotMatch(messageText,/2\s?775 zł/);
      assert.match(messageText,/Opłata roczna: 2\s?500 zł/);
      assert.equal((messageText.match(/Orientacyjne podsumowanie zapytania/g)||[]).length,1);
      assert.equal(posts.length,0,'calculator/handoff must never send a form');
      assert.equal(requests.filter(r=>r.method!=='GET').length,0,'no automatic external data submission');
      // Existing contact form uses the original endpoint/fields, intercepted locally.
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
      assert.equal(await attachment.isVisible(),false,'successful submit resets the attached quote');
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
      report.push({width,passed:true,ecommercePanelVisible:true,ecommercePanelLayout:width===390?'stacked-full-width-cta':'copy-left-cta-right',ecommerceLinkCorrect:true,bothCTAsWorking:true,packageHeadingUpdated:true,payrollCases,volumeCases,boundaryChecks,legalResults,liveUpdate:true,sixSlidersAndNumericInputs:true,aboveScale:true,emptyMeansZero:true,invalidBlocked:true,estonianStartBlocked:true,keyboard:true,axeViolations:0,editableHandoff:true,consoleErrors:errors.filter(x=>!x.includes('400 (Bad Request)')),mockedPosts:posts.length,externalIntegrationsIsolated:true});
      console.log(`PASS ${width}px: ${boundaryChecks} tier checks, 15 payroll cases, 0 axe violations`);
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
