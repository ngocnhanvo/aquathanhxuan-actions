import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';

const admin='https://admin.aquathanhxuan.io.vn';
const base=admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82454';
const full=base+'&esc_vb_full_plugins=1';
const out='artifacts/vb-admin-after';
await fs.mkdir(out,{recursive:true});

const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:0;

async function login(page){
  await page.goto(admin+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:60000});
  await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME||'');
  await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD||'');
  await page.locator('#loginform').evaluate(form=>form.submit());
  await page.waitForURL(u=>!u.href.includes('wp-login.php'),{timeout:60000});
}

async function benchmark(page,url,label,count){
  const rows=[];
  await page.route('**/esc-builder/preview/**',r=>r.abort());
  for(let i=0;i<count;i++){
    const t=performance.now();
    const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
    const wall=performance.now()-t;
    const nav=await page.evaluate(()=>{
      const n=performance.getEntriesByType('navigation')[0];
      return n?{ttfb:n.responseStart,responseEnd:n.responseEnd,dom:n.domContentLoadedEventEnd,
        transferSize:n.transferSize}:null;
    });
    rows.push({label:label+'-'+(i+1),status:response?.status()||0,wall,nav});
  }
  await page.unroute('**/esc-builder/preview/**');
  return rows;
}

async function fullQa(page){
  const t=performance.now();
  await page.goto(base,{waitUntil:'domcontentloaded',timeout:60000});
  const adminDom=performance.now()-t;
  await page.locator('#esc-vb-frame').waitFor({state:'visible',timeout:15000});
  await page.waitForFunction(()=>/Builder đã kiểm tra WordPress/.test(
    document.querySelector('#esc-vb-source-state')?.textContent||''),{timeout:45000});
  const readyAt=performance.now()-t;
  const source=(await page.locator('#esc-vb-source-state').textContent())||'';
  await page.waitForTimeout(1200);
  const mediaReady=await page.evaluate(()=>typeof window.wp?.media==='function');
  const pageOptionCount=await page.locator('#esc-vb-page option').count();
  const frame=page.frameLocator('#esc-vb-frame');

  let textSelected=false,textMeta=null;
  const cells=frame.locator('[data-esc-builder-cell-field]:visible');
  const count=Math.min(await cells.count(),70);
  for(let i=0;i<count;i++){
    const cell=cells.nth(i);
    const meta=await cell.evaluate(el=>({
      field:el.getAttribute('data-esc-builder-cell-field')||'',
      row:el.getAttribute('data-esc-builder-cell-row')||'',
      table:el.closest('[data-esc-source-table]')?.getAttribute('data-esc-source-table')||'',
      text:(el.textContent||'').trim().replace(/\s+/g,' ').slice(0,100)
    })).catch(()=>null);
    await cell.scrollIntoViewIfNeeded().catch(()=>{});
    await cell.evaluate(el=>el.click()).catch(()=>{});
    await page.waitForTimeout(450);
    if(await page.locator('#esc-vb-text-editor').isVisible().catch(()=>false)){
      textSelected=true;textMeta=meta;break;
    }
  }

  let footerSelected=false,footerField=null;
  const footer=frame.locator('[data-esc-vb-footer-field]:visible').first();
  if(await footer.count()){
    footerField=await footer.getAttribute('data-esc-vb-footer-field');
    await footer.scrollIntoViewIfNeeded().catch(()=>{});
    await footer.evaluate(el=>el.click()).catch(()=>{});
    await page.waitForTimeout(800);
    footerSelected=await page.locator('#esc-vb-footer-editor').isVisible().catch(()=>false);
  }

  let productSelected=false;
  const products=frame.locator('[data-esc-builder-product-id]:visible');
  if(await products.count()){
    await products.first().scrollIntoViewIfNeeded().catch(()=>{});
    await products.first().evaluate(el=>el.click()).catch(()=>{});
    await page.waitForTimeout(900);
    productSelected=await page.locator('#esc-vb-item-panel').isVisible().catch(()=>false);
  }

  return {adminDom,readyAt,source,mediaReady,pageOptionCount,textSelected,textMeta,
    footerSelected,footerField,productSelected};
}

const browser=await chromium.launch({headless:true,channel:'chrome'});
const context=await browser.newContext({viewport:{width:1440,height:900}});
const page=await context.newPage();
page.setDefaultTimeout(60000);
try{
  await login(page);
  const defaultRuns=await benchmark(page,base,'default',5);
  const fullRuns=await benchmark(page,full,'full',4);
  const qa=await fullQa(page);
  const result={defaultRuns,fullRuns,summary:{
    defaultTtfb:mean(defaultRuns.map(r=>r.nav?.ttfb||0)),
    fullTtfb:mean(fullRuns.map(r=>r.nav?.ttfb||0)),
    defaultDom:mean(defaultRuns.map(r=>r.nav?.dom||0)),
    fullDom:mean(fullRuns.map(r=>r.nav?.dom||0)),
    ttfbSaving:mean(fullRuns.map(r=>r.nav?.ttfb||0))-mean(defaultRuns.map(r=>r.nav?.ttfb||0)),
    domSaving:mean(fullRuns.map(r=>r.nav?.dom||0))-mean(defaultRuns.map(r=>r.nav?.dom||0)),
    qa
  }};
  await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
