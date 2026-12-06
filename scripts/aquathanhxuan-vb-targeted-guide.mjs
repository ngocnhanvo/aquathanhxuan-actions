import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
const base='https://admin.aquathanhxuan.io.vn', out='artifacts/vb-targeted';
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
const page=await context.newPage();
const shot=n=>page.screenshot({path:`${out}/${n}.png`,fullPage:false});
const sleep=ms=>page.waitForTimeout(ms);
const vis=async s=>{const l=page.locator(s);return await l.count()&&await l.first().isVisible().catch(()=>false)};
async function login(){
 await page.goto(base+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:30000});
 await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME||'');
 await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD||'');
 await page.locator('#wp-submit').click();
 await page.waitForLoadState('domcontentloaded');
 if(page.url().includes('wp-login.php')) throw Error('login failed');
}
try{
 await login();
 await page.goto(base+'/wp-admin/admin.php?page=esc-visual-builder',{waitUntil:'domcontentloaded',timeout:30000});
 await page.locator('#esc-vb-frame').waitFor({state:'visible',timeout:30000});
 await sleep(5000);
 const frame=page.frameLocator('#esc-vb-frame');
 await shot('19-overview');

 // editable text
 const text=frame.locator('[data-esc-builder-cell-field]:visible').first();
 if(await text.count()){
   await text.evaluate(n=>n.click()); await sleep(800); await shot('20-editable-text-selected');
 }
 // footer text
 const footer=frame.locator('[data-esc-vb-footer-field]:visible').first();
 if(await footer.count()){
   await footer.scrollIntoViewIfNeeded().catch(()=>{}); await footer.evaluate(n=>n.click()); await sleep(800); await shot('21-footer-edit');
 }

 // product item - known supported
 const product=frame.locator('[data-esc-builder-product-id]:visible').first();
 if(await product.count()){
   await product.scrollIntoViewIfNeeded().catch(()=>{}); await product.evaluate(n=>n.click()); await sleep(900);
   await shot('22-product-selected');
   if(await vis('#esc-vb-item-new')){
     await page.locator('#esc-vb-item-new').click(); await sleep(800);
     if(await vis('#esc-vb-item-dialog')){
       const search=page.locator('#esc-vb-item-dialog input[type="search"]');
       if(await search.count()){ await search.fill('boyu'); await sleep(900); }
       await shot('23-add-product-search');
       await page.locator('#esc-vb-item-dismiss').click().catch(()=>{}); await sleep(300);
     }
   }
   // sort
   if(await vis('#esc-vb-item-sort-open') && !(await page.locator('#esc-vb-item-sort-open').isDisabled().catch(()=>true))){
     await page.locator('#esc-vb-item-sort-open').click(); await sleep(700); await shot('26-sort-source-mode');
     const ps=frame.locator('[data-esc-builder-product-id]:visible');
     if(await ps.count()>1){ await ps.nth(1).evaluate(n=>n.click()); await sleep(800); await shot('26-sort-target-mode'); }
     await page.locator('#esc-vb-item-sort-cancel').click().catch(()=>{}); await sleep(300);
   }
   // delete dialog
   await product.evaluate(n=>n.click()); await sleep(500);
   if(await vis('#esc-vb-item-delete') && !(await page.locator('#esc-vb-item-delete').isDisabled().catch(()=>true))){
     await page.locator('#esc-vb-item-delete').click(); await sleep(800); await shot('27-delete-dialog');
     await page.locator('#esc-vb-item-delete-dismiss').click().catch(()=>{}); await sleep(300);
   }
 }
 // section swap from currently selected scope
 if(await vis('#esc-vb-section-order-open')){
   await page.locator('#esc-vb-section-order-open').click(); await sleep(700); await shot('28-section-swap-source');
   const roots=frame.locator('[data-esc-source-table]:visible');
   if(await roots.count()>1){ await roots.nth(1).evaluate(n=>n.click()).catch(()=>{}); await sleep(800); await shot('28-section-swap-target'); }
   await page.locator('#esc-vb-section-order-cancel').click().catch(()=>{});
 }

 // product list + preview
 await page.goto(base+'/wp-admin/edit.php?post_type=product',{waitUntil:'domcontentloaded',timeout:30000}); await sleep(1200);
 const row=page.locator('#the-list tr').first(); await row.hover().catch(()=>{}); await sleep(400); await shot('29-product-list-xem');
 const view=row.locator('.row-actions a').filter({hasText:'Xem'}).first();
 const href=await view.getAttribute('href').catch(()=>null);
 if(href){ await page.goto(href,{waitUntil:'domcontentloaded',timeout:30000}); await sleep(1500); await shot('29-product-preview'); }
} finally {await browser.close();}
