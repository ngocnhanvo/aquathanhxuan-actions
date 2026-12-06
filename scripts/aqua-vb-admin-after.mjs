import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
const admin='https://admin.aquathanhxuan.io.vn';
const target=admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82454&esc_vb_perf_profile=1';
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
async function measure(url,label,profile=false){
  const t=performance.now();
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
  const wall=performance.now()-t;
  const data=await page.evaluate((wantProfile)=>{
    const n=performance.getEntriesByType('navigation')[0];
    let profile=null;
    if(wantProfile){
      const el=document.querySelector('#esc-vb-server-profile-detail');
      try{profile=JSON.parse(el?.getAttribute('data-profile')||'null')}catch{}
    }
    return {
      ttfb:n?.responseStart||0,
      responseEnd:n?.responseEnd||0,
      dom:n?.domContentLoadedEventEnd||0,
      transferSize:n?.transferSize||0,
      profile
    };
  },profile);
  return {label,wall,...data};
}
const mean=(a)=>a.length?a.reduce((s,v)=>s+v,0)/a.length:0;
try{
  await login();
  await page.route('**/esc-builder/preview/**',r=>r.abort());
  const controls=[],runs=[];
  for(let i=0;i<3;i++)controls.push(await measure(pages,'pages-'+(i+1),false));
  for(let i=0;i<5;i++)runs.push(await measure(target,'profile-'+(i+1),true));
  await page.unroute('**/esc-builder/preview/**');
  const keys=['page','origin','media','ticket','markup','text_ui','image_ui','item_ui','menu_ui','footer_ui','footer_media_ui','footer_assets_ui','callback_total'];
  const profileMean={};
  for(const key of keys)profileMean[key]=mean(runs.map(r=>Number(r.profile?.[key]||0)));
  const result={
    controls,runs,
    summary:{
      pagesTtfb:mean(controls.map(r=>r.ttfb)),
      builderTtfb:mean(runs.map(r=>r.ttfb)),
      pagesDom:mean(controls.map(r=>r.dom)),
      builderDom:mean(runs.map(r=>r.dom)),
      profileMean
    }
  };
  await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
