import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';

const admin='https://admin.aquathanhxuan.io.vn';
const base=admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82454';
const pages=admin+'/wp-admin/edit.php?post_type=page';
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
  const started=performance.now();
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
  const wall=performance.now()-started;
  const data=await page.evaluate(()=>{
    const n=performance.getEntriesByType('navigation')[0];
    const profile=document.querySelector('#esc-vb-server-profile');
    return {
      nav:n?{
        ttfb:n.responseStart,responseEnd:n.responseEnd,
        domContentLoaded:n.domContentLoadedEventEnd,
        transferSize:n.transferSize,encodedBodySize:n.encodedBodySize
      }:null,
      mediaMs:profile?Number(profile.dataset.mediaMs||0):null,
      mediaSkipped:profile?.dataset.mediaSkipped||null
    };
  });
  return {label,wall,...data};
}
const avg=(rows,key)=>rows.reduce((s,r)=>s+(r.nav?.[key]||0),0)/rows.length;
const avgDirect=(rows,key)=>rows.reduce((s,r)=>s+(Number(r[key])||0),0)/rows.length;

try{
  await login();
  await page.route('**/esc-builder/preview/**',route=>route.abort());
  const pageRuns=[],normalRuns=[],noMediaRuns=[];
  for(let i=0;i<3;i++) pageRuns.push(await measure(pages,'pages-'+(i+1)));
  for(let i=0;i<5;i++) normalRuns.push(await measure(base,'normal-'+(i+1)));
  for(let i=0;i<5;i++) noMediaRuns.push(await measure(base+'&esc_vb_perf_nomedia=1','no-media-'+(i+1)));
  await page.unroute('**/esc-builder/preview/**');

  const result={
    pageRuns,normalRuns,noMediaRuns,
    summary:{
      pagesTtfbAvg:avg(pageRuns,'ttfb'),
      normalTtfbAvg:avg(normalRuns,'ttfb'),
      noMediaTtfbAvg:avg(noMediaRuns,'ttfb'),
      normalDomAvg:avg(normalRuns,'domContentLoaded'),
      noMediaDomAvg:avg(noMediaRuns,'domContentLoaded'),
      mediaEnqueueMsAvg:avgDirect(normalRuns,'mediaMs'),
      noMediaSavedTtfb:avg(normalRuns,'ttfb')-avg(noMediaRuns,'ttfb'),
      noMediaSavedDom:avg(normalRuns,'domContentLoaded')-avg(noMediaRuns,'domContentLoaded')
    }
  };
  await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
