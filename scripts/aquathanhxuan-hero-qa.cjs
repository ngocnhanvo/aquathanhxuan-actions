const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const host='https://aquathanhxuan.com';
  const t=Date.now(); const fails=[];
  for(const width of [1440,390]){
   const p=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
   for(const route of ['/','/trang-chu']){
    const log=[]; const pageError=e=>log.push(String(e));p.on('pageerror',pageError);
    const resp=await p.goto(host+route+'?carousel-qa='+t,{waitUntil:'domcontentloaded',timeout:30000});
    assert.equal(resp.status(),200);
    const hero=p.locator('[data-aqua-home-hero]').first();
    await hero.waitFor({timeout:15000});
    const html=await resp.text();const c=html.indexOf('<!--aqua-live:home_00:');
    const marker=(c>=0?html.slice(c,c+90).match(/<!--aqua-live:home_00:\d+:begin-->/)?.[0]:null);
    const fragment=marker?html.slice(html.indexOf(marker),html.indexOf(marker.replace('begin','end'))):'';
    const row=()=>hero.locator('[data-hero-slide][data-active=true]').first().getAttribute('data-audience').then(async audience=>({audience,index:await hero.locator('[data-hero-slide]').evaluateAll(nodes=>nodes.findIndex(n=>n.dataset.active==='true'))}));
    const scriptSrc=await p.locator('script[src]').evaluateAll(nodes=>nodes.map(n=>new URL(n.src).pathname));
    const slides=await hero.locator('[data-hero-slide]').evaluateAll(nodes=>nodes.map(n=>n.dataset.audience));
    await hero.evaluate(async node=>{
      for(let i=0;i<50&&node.dataset.heroReady!=='true';i++)await new Promise(resolve=>setTimeout(resolve,100));
    });
    const ready=await hero.getAttribute('data-hero-ready');const start=await row();
    if(ready!=='true'||scriptSrc.some(x=>x.endsWith('.astro')))fails.push({route,width,msg:'Compiled carousel controller did not start'});
    if(width<768&&start.audience==='desktop')fails.push({route,width,msg:'Desktop banner selected on mobile'});
    if(slides.filter(x=>x==='both'||x===(width<=767?'mobile':'desktop')).length>1){
      try{
        await hero.locator('[data-hero-next]').click({timeout:4000});
        const next=await row();assert.notEqual(next.index,start.index,'Next did not change the slide');
        assert.equal(await hero.locator('[data-hero-slide][data-active=true]').count(),1,'Exactly one visible banner');
        await hero.locator('[data-hero-prev]').click({timeout:4000});
        assert.equal((await row()).index,start.index,'Previous did not return to first slide');
        const dot=hero.locator('[data-hero-dot]:not([hidden])').nth(1);
        await dot.click({timeout:4000});assert.equal((await row()).index,next.index,'Dot did not select next slide');
      }catch(e){fails.push({route,width,msg:e.message});}
    }else if(width>767) fails.push({route,width,msg:'Fixture lacks 2 eligible desktop banners'});
    const base=await fetch(host+(route==='/'?'/index.html':'/trang-chu/index.html')+'?carousel-base='+t,{redirect:'manual'});
    const baseHtml=await base.text();
    console.log('AQUA_HERO_OBS '+JSON.stringify({route,width,ready,slides,marker,fragmentScripts:(fragment.match(/<script\b/gi)||[]).length,fragmentStyles:(fragment.match(/<style\b/gi)||[]).length,scriptSrc,bodyCache:resp.headers()['cache-control'],baseStatus:base.status,baseScripts:[...baseHtml.matchAll(/<script\b[^>]* src="([^"]+)"/gi)].map(m=>m[1]).filter(s=>s.includes('/_astro/')),errors:log.slice(0,5)}));
    p.off('pageerror',pageError);
   }
   await p.close();
  }
  assert.deepEqual(fails,[]); console.log('AQUA_HERO_NAVIGATION=PASS');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
