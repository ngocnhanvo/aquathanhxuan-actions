import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
const admin='https://admin.aquathanhxuan.io.vn';
const base=admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82454';
const slim=base+'&esc_vb_perf_slim=1';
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
async function shell(url,label){
  const t=performance.now();
  const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
  const wall=performance.now()-t;
  return page.evaluate(({label,wall,status})=>{
    const n=performance.getEntriesByType('navigation')[0];
    return {label,wall,status,ttfb:n?.responseStart||0,responseEnd:n?.responseEnd||0,
      dom:n?.domContentLoadedEventEnd||0,transferSize:n?.transferSize||0};
  },{label,wall,status:response?.status()||0});
}
const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:0;
try{
  await login();
  await page.route('**/esc-builder/preview/**',r=>r.abort());
  const normal=[],lean=[];
  for(let i=0;i<4;i++)normal.push(await shell(base,'normal-'+(i+1)));
  for(let i=0;i<5;i++)lean.push(await shell(slim,'slim-'+(i+1)));
  await page.unroute('**/esc-builder/preview/**');

  const t=performance.now();
  await page.goto(slim,{waitUntil:'domcontentloaded',timeout:60000});
  const adminDom=performance.now()-t;
  await page.locator('#esc-vb-frame').waitFor({state:'visible',timeout:15000});
  await page.waitForFunction(()=>/Builder đã kiểm tra WordPress/.test(
    document.querySelector('#esc-vb-source-state')?.textContent||''),{timeout:45000});
  const readyAt=performance.now()-t;
  const source=(await page.locator('#esc-vb-source-state').textContent())||'';
  const mediaReady=await page.evaluate(()=>typeof window.wp?.media==='function');
  await page.waitForTimeout(2500);
  const pageOptionCount=await page.locator('#esc-vb-page option').count();

  const frame=page.frameLocator('#esc-vb-frame');
  let textSelected=false;
  const cells=frame.locator('[data-esc-builder-cell-field]:visible');
  const cellCount=await cells.count();
  for(let i=0;i<Math.min(cellCount,25);i++){
    await cells.nth(i).click({timeout:3000}).catch(()=>{});
    await page.waitForTimeout(300);
    const editor=page.locator('#esc-vb-text-editor');
    if(await editor.isVisible().catch(()=>false)){
      textSelected=true;break;
    }
  }

  let productSelected=false;
  const products=frame.locator('[data-esc-builder-product-id]:visible');
  if(await products.count()){
    await products.first().click({timeout:4000}).catch(()=>{});
    await page.waitForTimeout(1000);
    productSelected=await page.locator('#esc-vb-item-panel').isVisible().catch(()=>false);
  }

  const result={normal,lean,summary:{
    normalTtfb:mean(normal.map(r=>r.ttfb)),
    slimTtfb:mean(lean.map(r=>r.ttfb)),
    normalDom:mean(normal.map(r=>r.dom)),
    slimDom:mean(lean.map(r=>r.dom)),
    ttfbSaving:mean(normal.map(r=>r.ttfb))-mean(lean.map(r=>r.ttfb)),
    domSaving:mean(normal.map(r=>r.dom))-mean(lean.map(r=>r.dom)),
    full:{adminDom,readyAt,source,mediaReady,pageOptionCount,textSelected,productSelected}
  }};
  await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
