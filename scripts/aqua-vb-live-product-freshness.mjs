import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';

const admin='https://admin.aquathanhxuan.io.vn';
const productId=82535;
const productEdit=admin+`/wp-admin/post.php?post=${productId}&action=edit`;
const marker=' [VB-LIVE-QA]';
const out='artifacts/vb-live-freshness';
await fs.mkdir(out,{recursive:true});

const browser=await chromium.launch({headless:true,channel:'chrome'});
const context=await browser.newContext({viewport:{width:1280,height:800}});
const page=await context.newPage();
page.setDefaultTimeout(60000);

async function gotoRetry(url){
  let err;
  for(let i=0;i<4;i++){
    try{
      await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
      return;
    }catch(e){
      err=e;
      await page.waitForTimeout(1200);
    }
  }
  throw err;
}
async function login(){
  await gotoRetry(admin+'/wp-login.php');
  await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME||'');
  await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD||'');
  await page.locator('#loginform').evaluate(form=>form.submit());
  await page.waitForURL(u=>!u.href.includes('wp-login.php'),{timeout:60000});
}
async function readTitle(){
  await gotoRetry(productEdit);
  const input=page.locator('[name="post_title"], #title').first();
  await input.waitFor({state:'visible',timeout:30000});
  return (await input.inputValue()).trim();
}
async function saveTitle(value){
  await gotoRetry(productEdit);
  const input=page.locator('[name="post_title"], #title').first();
  await input.waitFor({state:'visible',timeout:30000});
  await input.fill(value);
  const publish=page.locator('#publish').first();
  if(await publish.count() && await publish.isVisible().catch(()=>false)){
    await publish.click();
    await page.waitForTimeout(1800);
  }else{
    await page.locator('form#post').evaluate(form=>form.submit());
    await page.waitForTimeout(1800);
  }
  const readback=await page.locator('[name="post_title"], #title').first().inputValue();
  if(readback.trim()!==value.trim()) throw new Error('Cleanup title readback mismatch');
}

try{
  await login();
  const before=await readTitle();
  const hadMarker=before.includes(marker.trim());
  const cleanTitle=before.replace(marker,'').trim();
  if(hadMarker) await saveTitle(cleanTitle);
  const after=await readTitle();

  const rest=await fetch(admin+`/wp-json/wp/v2/product/${productId}`,{cache:'no-store'});
  const restJson=rest.ok?await rest.json():{};
  const versions=await fetch(admin+'/wp-json/astro/v1/builder-snapshot-versions',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({page_ids:[82454]}),cache:'no-store'
  }).then(r=>r.json());
  const state=versions?.pages?.['82454'];
  const productTables=(state?.tables||[]).filter(t=>String(t.id).startsWith('tool_'));

  const result={
    productId,before,hadMarker,after,
    clean:!after.includes(marker.trim()),
    rest:{status:rest.status,title:restJson?.title?.rendered||'',modified_gmt:restJson?.modified_gmt||''},
    productTables
  };
  await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
  if(!result.clean) throw new Error('Product marker cleanup failed');
}finally{
  await browser.close();
}
