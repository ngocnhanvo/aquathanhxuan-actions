import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
const base='https://admin.aquathanhxuan.io.vn',out='artifacts/vb-items';
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
const page=await context.newPage();
const sleep=ms=>page.waitForTimeout(ms);
const shot=n=>page.screenshot({path:`${out}/${n}.png`,fullPage:false});
const vis=async s=>{const l=page.locator(s);return await l.count()&&await l.first().isVisible().catch(()=>false)};
async function clickFrame(loc){await loc.scrollIntoViewIfNeeded().catch(()=>{});await loc.evaluate(n=>n.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}))).catch(()=>{});await sleep(900);}
try{
 await page.goto(base+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:30000});
 await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME||'');
 await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD||'');
 await page.locator('#wp-submit').click(); await page.waitForLoadState('domcontentloaded');
 await page.goto(base+'/wp-admin/admin.php?page=esc-visual-builder',{waitUntil:'domcontentloaded',timeout:30000});
 await page.locator('#esc-vb-frame').waitFor({state:'visible',timeout:30000}); await sleep(5000);
 const frame=page.frameLocator('#esc-vb-frame');

 async function selectTable(table){
   const root=frame.locator(`[data-esc-source-table="${table}"]:visible`).first();
   if(!(await root.count()))return null;
   await clickFrame(root); return root;
 }
 async function addModal(table,name,term='boyu'){
   const root=await selectTable(table); if(!root)return false;
   const add=page.locator('#esc-vb-item-new');
   if(!(await vis('#esc-vb-item-new'))||await add.isDisabled().catch(()=>true))return false;
   await add.click();await sleep(700);
   if(!(await vis('#esc-vb-item-dialog')))return false;
   const search=page.locator('#esc-vb-item-dialog input[type="search"]');
   if(await search.count()){await search.fill(term);await sleep(900);}
   await shot(name);
   await page.locator('#esc-vb-item-dismiss').click().catch(()=>{}); await sleep(250); return true;
 }
 await addModal('tool_home07products','23-add-product-dialog');
 await addModal('home_01','24-sale-add-product-dialog');
 await addModal('tool_home06products','25-category-add-product-dialog');

 // Select concrete product within tool_home07products.
 const root=frame.locator('[data-esc-source-table="tool_home07products"]:visible').first();
 const prods=root.locator('[data-esc-builder-product-id]:visible');
 if(await prods.count()){
   await clickFrame(prods.first());
   await shot('26-product-selected-actions');
   const sort=page.locator('#esc-vb-item-sort-open');
   if(await vis('#esc-vb-item-sort-open')&&!(await sort.isDisabled().catch(()=>true))){
     await sort.click();await sleep(700);await shot('26-sort-source');
     if(await prods.count()>1){await clickFrame(prods.nth(1));await shot('26-sort-target');}
     await page.locator('#esc-vb-item-sort-cancel').click().catch(()=>{});await sleep(250);
   }
   await clickFrame(prods.first());
   const del=page.locator('#esc-vb-item-delete');
   if(await vis('#esc-vb-item-delete')&&!(await del.isDisabled().catch(()=>true))){
     await del.click();await sleep(700);await shot('27-delete-confirm');
     await page.locator('#esc-vb-item-delete-dismiss').click().catch(()=>{});
   }
 }
}finally{await browser.close();}