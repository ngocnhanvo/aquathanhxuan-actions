import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
const admin='https://admin.aquathanhxuan.io.vn';
const base=admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82454';
const out='artifacts/vb-admin-after';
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
async function measure(url,label){
  const t=performance.now();
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
  const wall=performance.now()-t;
  const nav=await page.evaluate(()=>{
    const n=performance.getEntriesByType('navigation')[0];
    const p=document.querySelector('#esc-vb-server-profile');
    return {
      ttfb:n?.responseStart||0, responseEnd:n?.responseEnd||0,
      dom:n?.domContentLoadedEventEnd||0,
      mediaMs:Number(p?.getAttribute('data-media-ms')||0),
      mediaSkipped:p?.getAttribute('data-media-skipped')||''
    };
  });
  return {label,wall,nav};
}
const avg=(rows,key)=>rows.reduce((s,r)=>s+(r.nav[key]||0),0)/rows.length;
try{
 await login();
 await page.route('**/esc-builder/preview/**',route=>route.abort());
 const normal=[],nomedia=[];
 for(let i=0;i<5;i++)normal.push(await measure(base,'normal-'+(i+1)));
 for(let i=0;i<5;i++)nomedia.push(await measure(base+'&esc_vb_perf_nomedia=1','nomedia-'+(i+1)));
 await page.unroute('**/esc-builder/preview/**');
 const result={normal,nomedia,summary:{
   normalTtfb:avg(normal,'ttfb'),noMediaTtfb:avg(nomedia,'ttfb'),
   normalDom:avg(normal,'dom'),noMediaDom:avg(nomedia,'dom'),
   mediaFunctionMs:avg(normal,'mediaMs'),
   ttfbSaving:avg(normal,'ttfb')-avg(nomedia,'ttfb')
 }};
 await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
 console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
