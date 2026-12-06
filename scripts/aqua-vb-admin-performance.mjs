import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';

const admin='https://admin.aquathanhxuan.io.vn';
const target=admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82454';
const control=admin+'/wp-admin/edit.php?post_type=page';
const out='artifacts/vb-admin-perf';
await fs.mkdir(out,{recursive:true});

const browser=await chromium.launch({headless:true,channel:'chrome'});
const context=await browser.newContext({viewport:{width:1440,height:900}});
const page=await context.newPage();
page.setDefaultTimeout(90000);

async function login(){
  await page.goto(admin+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:60000});
  await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME||'');
  await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD||'');
  await page.locator('#loginform').evaluate(form=>form.submit());
  await page.waitForURL(url=>!url.href.includes('wp-login.php'),{timeout:60000});
}

async function navMetrics(url,label,waitBuilder=false){
  const responseRows=[];
  const handler=response=>{
    const u=response.url();
    if(u===url || u.includes('/esc-builder/preview/') || u.includes('/wp-json/esc-builder/v1/verify')){
      const req=response.request();
      responseRows.push({
        url:u,status:response.status(),resourceType:req.resourceType(),
        timing:req.timing(),serverTiming:response.headers()['server-timing']||''
      });
    }
  };
  page.on('response',handler);
  const started=performance.now();
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:90000});
  const domWait=performance.now()-started;
  let frameVisible=null, builderReady=null, sourceState='';
  if(waitBuilder){
    const frame=page.locator('#esc-vb-frame');
    await frame.waitFor({state:'visible',timeout:90000});
    frameVisible=performance.now()-started;
    const state=page.locator('#esc-vb-source-state');
    await state.waitFor({state:'visible',timeout:90000}).catch(()=>{});
    try{
      await page.waitForFunction(()=>{
        const t=document.querySelector('#esc-vb-source-state')?.textContent||'';
        return /Builder đã kiểm tra WordPress/.test(t);
      },{timeout:90000});
    }catch{}
    builderReady=performance.now()-started;
    sourceState=(await state.textContent().catch(()=>''))||'';
  }
  await page.waitForLoadState('load',{timeout:90000}).catch(()=>{});
  const loadWait=performance.now()-started;
  const nav=await page.evaluate(()=>{
    const n=performance.getEntriesByType('navigation')[0];
    const resources=performance.getEntriesByType('resource')
      .map(r=>({name:r.name,initiatorType:r.initiatorType,startTime:r.startTime,duration:r.duration,responseStart:r.responseStart,responseEnd:r.responseEnd,transferSize:r.transferSize}))
      .sort((a,b)=>b.duration-a.duration).slice(0,20);
    return n?{
      ttfb:n.responseStart,
      responseEnd:n.responseEnd,
      domInteractive:n.domInteractive,
      domContentLoaded:n.domContentLoadedEventEnd,
      loadEventEnd:n.loadEventEnd,
      duration:n.duration,
      transferSize:n.transferSize,
      resources
    }:null;
  });
  let iframeNav=null;
  if(waitBuilder){
    const frame=page.frame({url:/\/esc-builder\/preview\//});
    if(frame){
      iframeNav=await frame.evaluate(()=>{
        const n=performance.getEntriesByType('navigation')[0];
        return n?{
          ttfb:n.responseStart,
          responseEnd:n.responseEnd,
          domContentLoaded:n.domContentLoadedEventEnd,
          loadEventEnd:n.loadEventEnd,
          duration:n.duration,
          transferSize:n.transferSize
        }:null;
      }).catch(()=>null);
    }
  }
  page.off('response',handler);
  return {label,url,domWait,loadWait,frameVisible,builderReady,sourceState,nav,iframeNav,responseRows};
}

try{
  await login();
  const results=[];
  results.push(await navMetrics(control,'pages-list',false));
  results.push(await navMetrics(target,'builder-exact-1',true));
  results.push(await navMetrics(target,'builder-exact-2',true));
  await fs.writeFile(out+'/result.json',JSON.stringify(results,null,2));
  console.log(JSON.stringify(results,null,2));
}finally{await browser.close();}

// trigger exact admin probe 2026-12-06
