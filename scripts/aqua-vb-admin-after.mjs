import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';

const admin='https://admin.aquathanhxuan.io.vn';
const builder=admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82454';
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
  const nav=await page.evaluate(()=>{
    const n=performance.getEntriesByType('navigation')[0];
    return n?{
      ttfb:n.responseStart,responseEnd:n.responseEnd,
      domContentLoaded:n.domContentLoadedEventEnd,
      transferSize:n.transferSize,encodedBodySize:n.encodedBodySize
    }:null;
  });
  return {label,wall,nav};
}
const avg=(rows,key)=>rows.reduce((s,r)=>s+(r.nav?.[key]||0),0)/rows.length;

try{
  await login();
  await page.route('**/esc-builder/preview/**',route=>route.abort());
  const pageRuns=[],builderRuns=[];
  for(let i=0;i<3;i++) pageRuns.push(await measure(pages,'pages-'+(i+1)));
  for(let i=0;i<5;i++) builderRuns.push(await measure(builder,'builder-shell-'+(i+1)));
  await page.unroute('**/esc-builder/preview/**');

  const totalStart=performance.now();
  await page.goto(builder,{waitUntil:'domcontentloaded',timeout:60000});
  const adminDom=performance.now()-totalStart;
  await page.locator('#esc-vb-frame').waitFor({state:'visible',timeout:30000});
  const frameVisible=performance.now()-totalStart;
  let ready=false,source='';
  try{
    await page.waitForFunction(()=>/Builder đã kiểm tra WordPress/.test(
      document.querySelector('#esc-vb-source-state')?.textContent||''),{timeout:40000});
    ready=true;
  }catch{}
  const totalReady=performance.now()-totalStart;
  source=(await page.locator('#esc-vb-source-state').textContent().catch(()=>''))||'';

  const result={
    pageRuns,builderRuns,
    summary:{
      pagesTtfbAvg:avg(pageRuns,'ttfb'),
      builderTtfbAvg:avg(builderRuns,'ttfb'),
      pagesDomAvg:avg(pageRuns,'domContentLoaded'),
      builderDomAvg:avg(builderRuns,'domContentLoaded'),
      phpOverheadTtfb:avg(builderRuns,'ttfb')-avg(pageRuns,'ttfb'),
      full:{adminDom,frameVisible,totalReady,ready,source}
    }
  };
  await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
