// Compare the pre-fix worktree (--before) with the normal strict regression suite.
const {setup,launch,origin,channel,before}=require('./offer31-offline.cjs');
const assert=require('node:assert/strict'),path=require('node:path');
const cit='Estoński CIT',standard='Pełna księgowość – zmiana biura',quote='Wycena księgowości spółki',report='Raport dla zarządu';
const own='Proszę o kontakt. Obecnie płacimy 900 zł.';
async function run(browser,w,h){
  const {c,page:p,api}=await setup(browser,w,h);
  const form=p.locator('#leadForm'),topic=form.locator('#topic'),include=p.locator('[data-include-quote]');
  const frame=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const shot=async label=>{
    await frame();
    if(process.env.JOURNEY_OUTPUT&&[390,1440].includes(w))await p.screenshot({path:path.join(process.env.JOURNEY_OUTPUT,(before?'v3':'v31')+'-'+w+'-'+label+'.png')});
  };
  const submit=async fail=>{
    api.fail=fail;
    const n=api.posts.length;
    for(const [k,v] of Object.entries({name:'Test',company:'Test',phone:'555123456',email:'qa@example.invalid'}))
      await form.locator('[name='+k+']').fill(v);
    await form.locator('[name=consent]').check();
    await form.evaluate(f=>{f.requestSubmit();f.requestSubmit()});
    await form.locator('[data-state='+(fail?'error':'success')+']').waitFor();
    assert.equal(api.posts.length,n+1);
    return api.posts.at(-1);
  };
  const message=()=>form.evaluate(f=>new FormData(f).get('message'));
  const checkChat=async selector=>{
    const covered=await p.locator(selector).evaluate(async el=>{
      const chat=document.querySelector('#growthos-lead-chat-ai').shadowRoot.querySelector('#launcher');
      const rect=chat.getBoundingClientRect();
      const target=rect.top+rect.height/2;
      const r=el.getBoundingClientRect();
      scrollBy({top:r.top+r.height/2-target,behavior:'instant'});
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
      const a=el.getBoundingClientRect(),b=chat.getBoundingClientRect();
      return getComputedStyle(chat).visibility==='visible'&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
    });
    if(covered)console.log(w,'covered',selector);
    if(!before)assert.ok(!covered,selector);
  };
  const calc=async()=>{
    await p.locator('[data-interactive]').waitFor();
    for(const [k,n] of Object.entries({documents:10,bankOperations:10,employees:0}))
      await p.locator('#quote-'+k).fill(''+n);
    assert.equal(await p.locator('[data-value=total]').innerText(),'900 zł');
    await p.locator('.quote-result-card').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await shot('start');
    if(!before)assert.match(await p.locator('[data-result]').innerText(),/Pakiet Start/i);
    for(const s of ['[data-value=total]','.quote-total span','[data-annual-notice]','[data-handoff]'])await checkChat(s);
    await p.locator('[data-handoff]').click();
    await shot('handoff');
    const pos=await p.evaluate(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect();
      return {header:box('header').bottom,top:box('[data-contact-quote]').top,bottom:box('[data-contact-quote]').bottom,
        y:box('#name').top,end:box('#name').bottom,focus:document.activeElement.matches('[data-contact-quote]')};
    });
    console.log(w,'handoff',JSON.stringify(pos));
    if(!before){
      assert.ok(pos.focus&&pos.top>=pos.header-1&&pos.bottom<=h&&pos.y>=pos.header&&pos.end<=h);
      assert.match(await p.locator('[data-contact-quote]').innerText(),/Pakiet Start/i);
      await p.keyboard.press('Tab');
      assert.ok(await include.evaluate(e=>document.activeElement===e));
      await p.keyboard.press('Tab');await p.keyboard.press('Enter');
      await p.locator('[data-contact-quote] a').click();
      await p.locator('#quote-documents').fill('11');
      assert.match(await message(),/miesięcznie: 11/);
      await p.locator('#quote-documents').fill('10');
      await p.locator('[data-handoff]').click();
    }
  };
  try{
    await p.goto(origin+'/ksiegowosc-cit-estonski-online.html');
    await p.locator('#acceptEssential').click();
    const card=p.getByText(before?'Oszacuj koszt obsługi':'Zapytaj o wycenę estońskiego CIT',{exact:true});
    await card.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await shot('card');
    if(!before){
      for(const selector of ['.hero a[href*="estonski-cit"]',null]){
        await (selector?p.locator(selector).first():card).click();
        await p.waitForURL(origin+'/?service=estonski-cit#kontakt');
        assert.equal(await topic.inputValue(),cit);
        await p.goBack();
      }
    }
    if(before)await card.click();
    else await p.goto(origin+'/ksiegowosc-spolka-z-oo.html#kalkulator-wyceny');
    await calc();
    await form.locator('#message').fill(own);
    if(!before){
      // A stale checkbox must not leak the estimate even without a change event.
      await topic.evaluate((el,v)=>el.value=v,cit);
      assert.equal(await message(),own);
      await topic.evaluate((el,v)=>el.value=v,standard);
    }
    await topic.selectOption(cit);
    await topic.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
    await shot('cit');
    if(!before){
      assert.equal(await message(),own);
      assert.equal(await include.isChecked(),false);
      await include.evaluate(e=>e.checked=true);
      assert.equal(await message(),own);
      await topic.selectOption(standard);
      assert.equal(await include.isChecked(),false);
      await include.check();
      assert.match(await message(),/Szacunkowy koszt od 900/);
      await topic.selectOption(cit);
    }
    const error=await submit(true);
    const sent=await submit(false);
    console.log(w,'CIT',JSON.stringify(sent));
    assert.deepEqual(error,sent);
    if(!before)assert.equal(sent.message,own);
    assert.equal(await p.locator('[data-contact-quote]').isVisible(),false);
    assert.equal(await p.locator('#quote-documents').inputValue(),'10');
    await p.goto(origin+'/blog/ile-kosztuje-ksiegowosc-spolki-z-oo.html');
    await p.locator('a[href$="#kalkulator-wyceny"]').first().click();
    await calc();
    await form.locator('#message').fill(own);
    await include.uncheck();
    assert.equal((await submit(true)).message,own);
    await include.check();
    const normal=await submit(true);
    assert.deepEqual(await submit(false),normal);
    assert.equal(normal.message.match(/Orientacyjne podsumowanie/g).length,1);
    assert.match(normal.message,/Szacunkowy koszt od 900 zł/);
    console.log(w,'START',JSON.stringify(normal));
    const start=origin+'/?service=raport-zarzadu&utm_source=demo&gclid=DEMO#kontakt';
    const yellow=async()=>{
      await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
      await p.locator('a[href="#wycena-spolki"]').click();
      await p.waitForURL(u=>u.hash==='#wycena-spolki');
      await frame();
    };
    await p.goto(start);
    assert.equal(await topic.inputValue(),report);
    await yellow();
    await shot('switch');
    console.log(w,'yellow',await topic.inputValue());
    if(!before){
      assert.equal(await topic.inputValue(),quote);
      assert.match(await p.locator('.hp-form-note').innerText(),/Do wstępnej wyceny/);
      assert.ok(await p.locator('#message').getAttribute('placeholder'));
      assert.equal(await form.locator('#documents').inputValue(),'');
      assert.ok(await form.locator('#documents').isVisible());
      await yellow();
      await p.goBack();
      await p.waitForFunction(()=>document.querySelector('#topic').value==='Raport dla zarządu');
      await p.goForward();
      await p.waitForFunction(()=>document.querySelector('#topic').value==='Wycena księgowości spółki');
      await p.reload();
      assert.equal(await topic.inputValue(),quote);
    }
    await form.locator('#message').fill(own);
    const switched=await submit(false);
    console.log(w,'SWITCH',JSON.stringify(switched));
    if(!before){
      assert.equal(switched.topic,quote);
      assert.equal(switched.subject,quote+' - nowe zapytanie');
      assert.equal(switched.utm_source,undefined);
      assert.equal(switched.documents,undefined);
      await p.goto(origin+'/');
      await p.evaluate(()=>localStorage.setItem('cookieConsent','all'));
      await p.goto(start);
      await form.locator('#message').fill(own);
      await yellow();
      await shot('choice');
      assert.equal(await topic.inputValue(),report);
      assert.ok(await p.locator('[data-keep-topic]').isVisible());
      await p.locator('[data-keep-topic]').click();
      assert.equal(await topic.inputValue(),report);
      await yellow();
      await p.locator('[data-use-quote]').click();
      assert.equal(await topic.inputValue(),quote);
      assert.equal(await form.locator('#message').inputValue(),own);
      const accepted=await submit(false);
      assert.equal(accepted.utm_source,'demo');
      assert.equal(accepted.gclid,'DEMO');
      await p.goto(origin+'/');
      await p.goto(start);
      await topic.selectOption(cit);
      await yellow();
      assert.equal(await topic.inputValue(),cit);
      await p.locator('[data-keep-topic]').click();
      await p.evaluate(()=>location.hash='kontakt');
      await frame();
      assert.equal(await topic.inputValue(),cit);
      assert.equal((await submit(false)).topic,cit);
    }
    if(!before){
      await p.goto(origin+'/');
      await p.goto(start);
      await p.evaluate(()=>location.hash='top');
      await frame();
      await p.evaluate(()=>location.hash='kontakt');
      await frame();
      assert.equal(await topic.inputValue(),report);
      assert.ok(await form.locator('#documents').isDisabled());
      assert.equal((await submit(false)).utm_source,undefined);
    }
    assert.deepEqual(api.errors,[]);
    console.log(w,h,'PASS');
  }finally{await c.close();}
}
(async()=>{
  const browser=await launch();
  console.log(channel,browser.version());
  try{
    for(const [w,h] of [[390,705],[360,800],[768,1024],[1440,900]])await run(browser,w,h);
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
