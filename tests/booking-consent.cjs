const {setup,launch,origin,root,channel,before}=require('./offer31-offline.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const urls=['','blog/','autor/'].flatMap(dir=>fs.readdirSync(path.join(root,dir)).filter(x=>x.endsWith('.html')).map(x=>dir+x))
  .filter(file=>fs.readFileSync(path.join(root,file),'utf8').includes('bookings.cloud.microsoft/book/'));
async function click(page){
  return page.evaluate(()=>{
    const results=[];
    // Intercept the default action at the window, after the site's handlers.
    function stop(e){results.at(-1).blocked=e.defaultPrevented;e.preventDefault();}
    window.addEventListener('click',stop);
    const count=()=>Array.from(window.fbq?.queue||[]).filter(x=>x[0]==='track'&&x[1]==='Contact').length;
    for(const a of document.querySelectorAll('a[href^="https://bookings.cloud.microsoft/book/"]')){
      const row={metaEnabled:!!document.querySelector('script[data-booking-meta]'),tracked:a.classList.contains('js-track-calendly')};
      results.push(row);
      const n=dataLayer.length,m=count();
      a.click();
      const added=dataLayer.slice(n);
      row.meta=count()-m;
      row.events=added.filter(x=>x[1]==='click_calendly').map(x=>x[2]);
      row.leads=added.filter(x=>x.event==='web3forms_success'||x[1]==='generate_lead').length;
    }
    window.removeEventListener('click',stop);
    return results;
  });
}
async function run(browser,file){
  const {page,c,api}=await setup(browser,390,705);
  try{
    await page.goto(origin+'/'+file);
    if(file==='blog/ksef-gotowosc.html'){
      // This booking link is rendered only after completing the local quiz.
      await page.locator('.ksef-answer--no').evaluateAll(answers=>answers.forEach(a=>a.click()));
      await page.locator('.ksef-show-result').click();
      await page.locator('.ksef-result__cta a[href*="bookings.cloud.microsoft"]').waitFor();
    }
    const none=await click(page);
    if(!none.length)return;
    const panel=await c.newPage();
    await panel.goto(origin+'/polityka-prywatnosci.html#cookie-settings');
    const choose=async v=>{
      const n=await page.evaluate(()=>dataLayer.filter(x=>x[1]==='click_calendly').length);
      await panel.locator('[data-choice="'+v+'"]').evaluate(b=>b.click());
      await page.waitForFunction(v=>dataLayer.filter(x=>x[0]==='consent').at(-1)?.[2].analytics_storage===v,v==='all'?'granted':'denied');
      assert.equal(await page.evaluate(()=>dataLayer.filter(x=>x[1]==='click_calendly').length),n,'replay');
    };
    if(await page.locator('#acceptEssential').count())await page.locator('#acceptEssential').evaluate(b=>b.click());
    else await choose('essential');
    const denied=await click(page);
    await choose('all');
    const granted=await click(page);
    await choose('essential');
    const revoked=await click(page);
    await choose('all');
    const again=await click(page);
    const first=denied.find(x=>x.tracked);
    if(!before){
      for(const rows of [none,denied,granted,revoked,again]){
        assert.equal(rows.length,none.length);
        for(const row of rows){
          const allowed=rows===granted||rows===again;
          assert.equal(row.blocked,false,file);
          assert.equal(row.leads,0,file);
          assert.equal(row.events.length,Number(allowed),file);
          assert.equal(row.meta,Number(allowed&&row.tracked&&row.metaEnabled),file);
          if(allowed){
            assert.equal(row.events[0].event_category,'engagement',file);
            assert.ok(row.events[0].event_label);
          }
        }
      }
      assert.deepEqual(again,granted);
      // The writing document receives no storage event. The click itself
      // must check current consent, even with no focus or visibility change.
      await page.evaluate(()=>localStorage.setItem('cookieConsent','essential'));
      assert.deepEqual(await click(page),denied);
      await page.evaluate(()=>{
        localStorage.setItem('cookieConsent','all');
        Storage.prototype.getItem=()=>{throw new Error('Storage disabled')};
      });
      assert.deepEqual(await click(page),denied);
      assert.deepEqual(api.errors,[],file);
      assert.equal(api.posts.length,0);
    }
    const sums=rows=>[rows.reduce((n,x)=>n+x.events.length,0),rows.reduce((n,x)=>n+x.meta,0)];
    return {file,total:none.length,marked:!!first,category:first?.events[0]?.event_category,
      counts:[none,denied,granted,revoked,again].map(sums)};
  }finally{await c.close();}
}
(async()=>{
  const b=await launch(),out=[];
  try{
    for(let i=0;i<urls.length;i+=3)out.push(...(await Promise.all(urls.slice(i,i+3).map(file=>run(b,file)))).filter(Boolean));
    out.forEach(x=>console.log(JSON.stringify(x)));
    const links=out.reduce((s,x)=>s+x.total,0);
    console.log(channel,b.version(),'pages',out.length,'links',links,'marked pages',out.filter(x=>x.marked).length,
      'denied first marked events',out.filter(x=>x.category).length,'lead',out.filter(x=>x.category==='lead').length);
    for(let i=0;i<5;i++)console.log(['none','denied','all','revoked','again'][i],...([0,1].map(j=>out.reduce((n,x)=>n+x.counts[i][j],0))));
    assert.equal(out.length,53);
    assert.equal(links,175);
    if(!before){
      for(const i of [2,4])assert.equal(out.reduce((n,x)=>n+x.counts[i][1],0),81,'original Meta scope');
    }
    assert.equal(out.filter(x=>x.marked).length,43);
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
