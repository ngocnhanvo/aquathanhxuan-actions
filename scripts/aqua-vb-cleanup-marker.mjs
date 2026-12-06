import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
const admin='https://admin.aquathanhxuan.io.vn';
const productId=82535;
const original='Đèn Led UFO BAO YOU WRGB';
const qaPrefix=original+' [VB-LIVE-QA';
const out='artifacts/vb-cleanup-marker';
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'});
const context=await browser.newContext({viewport:{width:1280,height:800}});
const page=await context.newPage();
page.setDefaultTimeout(45000);

async function gotoLoose(url){
  try { await page.goto(url,{waitUntil:'commit',timeout:45000}); }
  catch(e){
    if(!String(e).includes('ERR_ABORTED')) throw e;
  }
}
async function openEdit(){
  await gotoLoose(admin+`/wp-admin/post.php?post=${productId}&action=edit`);
  const title=page.locator('[name="post_title"], #title').first();
  await title.waitFor({state:'visible',timeout:45000});
  return title;
}
try{
  await gotoLoose(admin+'/wp-login.php');
  await page.locator('#user_login').waitFor({state:'visible',timeout:30000});
  await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME||'');
  await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD||'');
  await page.locator('#loginform').evaluate(form=>form.submit());
  await page.waitForURL(url=>!url.href.includes('wp-login.php'),{timeout:45000});

  let title=await openEdit();
  const before=(await title.inputValue()).trim();
  let action='none';
  if(before.startsWith(qaPrefix)){
    await title.fill(original);
    action='restored';
    const publish=page.locator('#publish').first();
    await publish.click({noWaitAfter:true});
    await page.waitForTimeout(2500);
  } else if(before!==original){
    throw new Error('Refusing cleanup because Product title changed concurrently: '+before);
  }

  title=await openEdit();
  const after=(await title.inputValue()).trim();
  const result={productId,before,after,action,clean:after===original};
  await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
  if(!result.clean) throw new Error('Product cleanup failed');
}finally{await browser.close();}
// cleanup before Product live render build 2026-12-06
