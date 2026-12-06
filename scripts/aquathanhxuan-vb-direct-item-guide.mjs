import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
const base='https://admin.aquathanhxuan.io.vn',out='artifacts/vb-direct';
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
const page=await context.newPage();
const sleep=ms=>page.waitForTimeout(ms);
const shot=n=>page.screenshot({path:`${out}/${n}.png`,fullPage:false});
const vis=async s=>{const l=page.locator(s);return await l.count()&&await l.first().isVisible().catch(()=>false)};
try{
 await page.goto(base+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:30000});
 await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME||'');
 await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD||'');
 await page.locator('#wp-submit').click(); await page.waitForLoadState('domcontentloaded');
 await page.goto(base+'/wp-admin/admin.php?page=esc-visual-builder',{waitUntil:'domcontentloaded',timeout:30000});
 await page.locator('#esc-vb-frame').waitFor({state:'visible',timeout:30000}); await sleep(5000);
 const frame=page.frameLocator('#esc-vb-frame');
 async function selectSection(table,row=0){
   await frame.locator('body').evaluate((_,x)=>window.parent.postMessage({type:'esc-vb-section',section:{source:'ESC Table',tableId:x.table,row:x.row}},'https://admin.aquathanhxuan.io.vn'),{table,row});
   await sleep(900);
 }
 async function selectProduct(table,id){
   await frame.locator('body').evaluate((_,x)=>window.parent.postMessage({type:'esc-vb-product-selected',tableId:x.table,productId:x.id},'https://admin.aquathanhxuan.io.vn'),{table,id});
   await sleep(1000);
 }
 async function add(table,name){
   await selectSection(table,0);
   const b=page.locator('#esc-vb-item-new');
   if(!(await vis('#esc-vb-item-new'))||await b.isDisabled().catch(()=>true)) return;
   await b.click(); await sleep(700);
   const search=page.locator('#esc-vb-item-dialog input[type="search"]');
   if(await search.count()){await search.fill('boyu');await sleep(800);}
   await shot(name);
   await page.locator('#esc-vb-item-dismiss').click().catch(()=>{}); await sleep(250);
 }
 await add('tool_home07products','23-add-product-dialog');
 await add('home_01','24-sale-add-product-dialog');
 await add('tool_home06products','25-filter-add-product-dialog');

 await selectProduct('tool_home07products','82535');
 await shot('26-product-selected-actions');
 const sort=page.locator('#esc-vb-item-sort-open');
 if(await vis('#esc-vb-item-sort-open')&&!(await sort.isDisabled().catch(()=>true))){
   await sort.click();await sleep(700);await shot('26-sort-source');
   await frame.locator('body').evaluate(()=>window.parent.postMessage({type:'esc-vb-item-target-picked',tableId:'tool_home07products',row:1,requestId:document.body.dataset.nope||undefined},'https://admin.aquathanhxuan.io.vn')).catch(()=>{});
   // real picker remains active; click second card for actual target
   const second=frame.locator('[data-esc-source-table="tool_home07products"] [data-esc-builder-product-id]:visible').nth(1);
   if(await second.count()){await second.evaluate(n=>n.click()).catch(()=>{});await sleep(700);}
   await shot('26-sort-target');
   await page.locator('#esc-vb-item-sort-cancel').click().catch(()=>{});
 }
 await selectProduct('tool_home07products','82535');
 const del=page.locator('#esc-vb-item-delete');
 if(await vis('#esc-vb-item-delete')&&!(await del.isDisabled().catch(()=>true))){
   await del.click();await sleep(700);await shot('27-delete-confirm');
   await page.locator('#esc-vb-item-delete-dismiss').click().catch(()=>{});
 }
}finally{await browser.close();}