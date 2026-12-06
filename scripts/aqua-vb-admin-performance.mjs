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
page.setDefaultTimeout(60000);
async function login(){
  await page.goto(admin+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:60000});
  await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME||'');
  await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD||'');
  await page.locator('#loginform').evaluate(form=>form.submit());
  await page.waitForURL(url=>!url.href.includes('wp-login.php'),{timeout:60000});
}
async function nav(url,label){
  const t=performance.now();
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
  const wall=performance.now()-t;
  const nav=await page.evaluate(()=>{
    const n=performance.getEntriesByType('navigation')[0];
    return n?{ttfb:n.responseStart,responseEnd:n.responseEnd,domContentLoaded:n.domContentLoadedEventEnd,transferSize:n.transferSize}:null;
  });
  return {label,wall,nav};
}
try{
 await login();
 const result={};
 result.pages=await nav(control,'pages');
 const preview=[];
 const handler=response=>{
   if(response.url().includes('/esc-builder/preview/')){
     preview.push({url:response.url(),status:response.status(),timing:response.request().timing(),serverTiming:response.headers()['server-timing']||''});
   }
 };
 page.on('response',handler);
 const t=performance.now();
 await page.goto(target,{waitUntil:'domcontentloaded',timeout:60000});
 result.builderWall=performance.now()-t;
 result.builderNav=await page.evaluate(()=>{
   const n=performance.getEntriesByType('navigation')[0];
   return n?{ttfb:n.responseStart,responseEnd:n.responseEnd,domContentLoaded:n.domContentLoadedEventEnd,transferSize:n.transferSize}:null;
 });
 await page.locator('#esc-vb-frame').waitFor({state:'visible',timeout:10000});
 result.frameVisible=performance.now()-t;
 const deadline=Date.now()+30000;
 while(!preview.length && Date.now()<deadline) await page.waitForTimeout(100);
 result.previewResponseAt=performance.now()-t;
 result.preview=preview;
 const frame=page.frame({url:/\/esc-builder\/preview\//});
 if(frame){
   await frame.locator('body').waitFor({state:'visible',timeout:30000}).catch(()=>{});
   result.iframeBodyAt=performance.now()-t;
   result.iframeNav=await frame.evaluate(()=>{
     const n=performance.getEntriesByType('navigation')[0];
     return n?{ttfb:n.responseStart,responseEnd:n.responseEnd,domContentLoaded:n.domContentLoadedEventEnd,transferSize:n.transferSize}:null;
   }).catch(()=>null);
 }
 page.off('response',handler);
 await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
 console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
