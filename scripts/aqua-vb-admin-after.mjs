import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';

const admin='https://admin.aquathanhxuan.io.vn';
const current=admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82454';
const direct=admin+'/wp-admin/admin.php?page=esc-visual-builder-direct-probe&esc_vb_page=82454&esc_vb_route_probe=1';
const bare=direct+'&noheader=1';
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
  const t=performance.now();
  const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
  const wall=performance.now()-t;
  const nav=await page.evaluate(()=>{
    const n=performance.getEntriesByType('navigation')[0];
    return n?{ttfb:n.responseStart,responseEnd:n.responseEnd,dom:n.domContentLoadedEventEnd,
      transferSize:n.transferSize,encodedBodySize:n.encodedBodySize}:null;
  });
  return {label,status:response?.status()||0,url:page.url(),wall,nav,
    hasBuilder:await page.locator('#esc-vb-app').count()>0};
}
const mean=(rows,key)=>rows.reduce((s,r)=>s+(r.nav?.[key]||0),0)/rows.length;

try{
  await login();
  await page.route('**/esc-builder/preview/**',r=>r.abort());
  const controls=[],currentRuns=[],directRuns=[],bareRuns=[];
  for(let i=0;i<3;i++) controls.push(await measure(pages,'pages-'+(i+1)));
  for(let i=0;i<4;i++) currentRuns.push(await measure(current,'current-'+(i+1)));
  for(let i=0;i<4;i++) directRuns.push(await measure(direct,'direct-'+(i+1)));
  for(let i=0;i<4;i++) bareRuns.push(await measure(bare,'bare-'+(i+1)));
  await page.unroute('**/esc-builder/preview/**');
  const result={controls,currentRuns,directRuns,bareRuns,summary:{
    pagesTtfb:mean(controls,'ttfb'),
    currentTtfb:mean(currentRuns,'ttfb'),
    directTtfb:mean(directRuns,'ttfb'),
    bareTtfb:mean(bareRuns,'ttfb'),
    pagesDom:mean(controls,'dom'),
    currentDom:mean(currentRuns,'dom'),
    directDom:mean(directRuns,'dom'),
    bareDom:mean(bareRuns,'dom'),
    bareTtfbSaving:mean(directRuns,'ttfb')-mean(bareRuns,'ttfb'),
    bareDomSaving:mean(directRuns,'dom')-mean(bareRuns,'dom')
  }};
  await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
