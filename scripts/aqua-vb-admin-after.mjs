import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';

const admin='https://admin.aquathanhxuan.io.vn';
const builder=admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82454&esc_vb_perf_profile=1';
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
    const detail=document.querySelector('#esc-vb-server-profile-detail')?.dataset.profile||'';
    let profile={};
    try{ profile=detail?JSON.parse(detail):{}; }catch{}
    return {
      nav:n?{
        ttfb:n.responseStart,responseEnd:n.responseEnd,
        domContentLoaded:n.domContentLoadedEventEnd,
        transferSize:n.transferSize,encodedBodySize:n.encodedBodySize
      }:null,
      profile
    };
  });
  return {label,wall,...data};
}
const avg=(rows,key)=>rows.reduce((s,r)=>s+(r.nav?.[key]||0),0)/rows.length;
const keys=['page','origin','media','ticket','markup','text_ui','image_ui','item_ui','menu_ui','footer_ui','footer_media_ui','footer_assets_ui','callback_total'];
function profileAvg(rows){
  return Object.fromEntries(keys.map(key=>[key,rows.reduce((s,r)=>s+(Number(r.profile?.[key])||0),0)/rows.length]));
}

try{
  await login();
  await page.route('**/esc-builder/preview/**',route=>route.abort());
  const pageRuns=[],builderRuns=[];
  for(let i=0;i<3;i++) pageRuns.push(await measure(pages,'pages-'+(i+1)));
  for(let i=0;i<5;i++) builderRuns.push(await measure(builder,'builder-profile-'+(i+1)));
  await page.unroute('**/esc-builder/preview/**');
  const result={
    pageRuns,builderRuns,
    summary:{
      pagesTtfbAvg:avg(pageRuns,'ttfb'),
      builderTtfbAvg:avg(builderRuns,'ttfb'),
      pagesDomAvg:avg(pageRuns,'domContentLoaded'),
      builderDomAvg:avg(builderRuns,'domContentLoaded'),
      phpOverheadTtfb:avg(builderRuns,'ttfb')-avg(pageRuns,'ttfb'),
      profileAvg:profileAvg(builderRuns)
    }
  };
  await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
