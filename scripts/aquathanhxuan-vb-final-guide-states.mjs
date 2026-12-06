import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
const base='https://admin.aquathanhxuan.io.vn',out='artifacts/vb-final-states';
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
const page=await context.newPage();
page.setDefaultTimeout(2500);
const sleep=ms=>page.waitForTimeout(ms);
const shot=n=>page.screenshot({path:`${out}/${n}.png`,fullPage:false});
async function login(){
 await page.goto(base+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:20000});
 await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME||'');
 await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD||'');
 await page.locator('#wp-submit').click();
 await page.waitForLoadState('domcontentloaded',{timeout:10000}).catch(()=>{});
}
async function postFromFrame(frame,msg){
 await frame.locator('body').evaluate((_,m)=>window.parent.postMessage(m,'https://admin.aquathanhxuan.io.vn'),msg);
}
async function selectSection(frame,table){
 await postFromFrame(frame,{type:'esc-vb-section',section:{source:'ESC Table',tableId:table,row:0}});
 await page.locator('#esc-vb-item-context').waitFor({state:'visible'}).catch(()=>{});
 await page.waitForFunction(t=>document.querySelector('#esc-vb-item-context')?.textContent?.includes(t),table,{timeout:2500}).catch(()=>{});
 await sleep(300);
}
async function openAdd(frame,table,name){
 await selectSection(frame,table);
 const add=page.locator('#esc-vb-item-new');
 if(!(await add.isVisible().catch(()=>false))||await add.isDisabled().catch(()=>true)) return false;
 await add.click({timeout:1500}).catch(()=>{});
 await page.locator('#esc-vb-item-dialog').waitFor({state:'visible',timeout:2500}).catch(()=>{});
 if(!(await page.locator('#esc-vb-item-dialog').isVisible().catch(()=>false)))return false;
 const search=page.locator('#esc-vb-item-dialog input[type="search"]');
 if(await search.count()){
   await search.fill('boyu').catch(()=>{});
   await sleep(700);
 }
 await shot(name);
 await page.locator('#esc-vb-item-dismiss').click({timeout:1200}).catch(()=>{});
 await sleep(200); return true;
}
try{
 await login();
 await page.goto(base+'/wp-admin/admin.php?page=esc-visual-builder',{waitUntil:'domcontentloaded',timeout:20000});
 await page.locator('#esc-vb-frame').waitFor({state:'visible',timeout:20000});
 await sleep(4500);
 const frame=page.frameLocator('#esc-vb-frame');

 await openAdd(frame,'tool_home07products','23-add-product-dialog');
 await openAdd(frame,'home_01','24-sale-add-product-dialog');
 await openAdd(frame,'tool_home06products','25-filter-add-product-dialog');

 // Real product selection in the exact Product source.
 await postFromFrame(frame,{type:'esc-vb-product-selected',tableId:'tool_home07products',productId:'82535'});
 await sleep(900);
 await shot('26-product-selected-actions');
 const sort=page.locator('#esc-vb-item-sort-open');
 if(await sort.isVisible().catch(()=>false) && !(await sort.isDisabled().catch(()=>true))){
   await sort.click({timeout:1500}).catch(()=>{}); await sleep(600);
   await shot('26-sort-source-red');
   const second=frame.locator('[data-esc-source-table="tool_home07products"] [data-esc-builder-product-id]:visible').nth(1);
   if(await second.count()){await second.evaluate(n=>n.click()).catch(()=>{});await sleep(600);}
   await shot('26-sort-target-blue');
   await page.locator('#esc-vb-item-sort-cancel').click({timeout:1200}).catch(()=>{});
 }
 await postFromFrame(frame,{type:'esc-vb-product-selected',tableId:'tool_home07products',productId:'82535'});
 await sleep(700);
 const del=page.locator('#esc-vb-item-delete');
 if(await del.isVisible().catch(()=>false) && !(await del.isDisabled().catch(()=>true))){
   await del.click({timeout:1500}).catch(()=>{}); await sleep(600);
   await shot('27-delete-confirm-dialog');
   await page.locator('#esc-vb-item-delete-dismiss').click({timeout:1200}).catch(()=>{});
 }
} finally {await browser.close();}
