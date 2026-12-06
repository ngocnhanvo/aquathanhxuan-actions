import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';

const admin='https://admin.aquathanhxuan.io.vn';
const builder=admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82454';
const productId=82535;
const productEdit=admin+`/wp-admin/post.php?post=${productId}&action=edit`;
const marker=' [VB-LIVE-QA]';
const out='artifacts/vb-live-freshness';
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

async function gotoBuilder(){
  let lastError;
  for(let attempt=0;attempt<3;attempt++){
    try{
      await page.goto(builder,{waitUntil:'domcontentloaded',timeout:60000});
      lastError=null;
      break;
    }catch(error){
      lastError=error;
      // WordPress occasionally aborts the navigation after sending the admin
      // document. If the target DOM exists, continue; otherwise retry cleanly.
      if(page.url().includes('page=esc-visual-builder') && await page.locator('#esc-vb-frame').count()) {
        lastError=null;
        break;
      }
      await page.waitForTimeout(1200);
    }
  }
  if(lastError) throw lastError;
}

async function openBuilder(){
  const started=performance.now();
  await gotoBuilder();
  await page.locator('#esc-vb-frame').waitFor({state:'visible',timeout:60000});
  await page.waitForFunction(()=>/Builder đã kiểm tra WordPress/.test(
    document.querySelector('#esc-vb-source-state')?.textContent||''),{timeout:60000});
  const frame=page.frameLocator('#esc-vb-frame');
  await frame.locator('body').waitFor({state:'visible',timeout:60000});
  return {frame,readyMs:performance.now()-started};
}

async function readProductTitle(){
  await page.goto(productEdit,{waitUntil:'domcontentloaded',timeout:60000});
  const title=page.locator('[name="post_title"], #title').first();
  await title.waitFor({state:'visible',timeout:30000});
  return (await title.inputValue()).trim();
}

async function saveProductTitle(value){
  await page.goto(productEdit,{waitUntil:'domcontentloaded',timeout:60000});
  const title=page.locator('[name="post_title"], #title').first();
  await title.waitFor({state:'visible',timeout:30000});
  await title.fill(value);
  const publish=page.locator('#publish').first();
  if(await publish.count() && await publish.isVisible().catch(()=>false)){
    await publish.click();
    await page.waitForTimeout(1400);
  }else{
    const form=page.locator('form#post');
    if(!(await form.count())) throw new Error('Product edit form unavailable');
    await form.evaluate(form=>form.submit());
    await page.waitForTimeout(1800);
  }
  const saved=await page.locator('[name="post_title"], #title').first().inputValue();
  if(saved.trim()!==value.trim()) throw new Error('Product title readback mismatch');
}

let original='';
let temporary='';
let changed=false;
let testError='';
const result={productId,marker,precheck:{},changed:{},restored:{}};

try{
  await login();
  const initial=await openBuilder();
  const initialCard=initial.frame.locator(`[data-esc-builder-product-id="${productId}"]:visible`).first();
  const productCount=await initialCard.count();
  result.precheck={
    readyMs:initial.readyMs,
    productCount,
    initialCardText:productCount?((await initialCard.textContent())||'').trim():''
  };
  if(!productCount) throw new Error('QA Product is not referenced by Builder page 82454');

  original=await readProductTitle();
  if(!original || original.includes(marker.trim())) throw new Error('Unsafe original Product title');
  temporary=original+marker;
  await saveProductTitle(temporary);
  changed=true;

  const live=await openBuilder();
  const liveCard=live.frame.locator(`[data-esc-builder-product-id="${productId}"]:visible`).first();
  await liveCard.waitFor({state:'visible',timeout:30000});
  const liveCardText=((await liveCard.textContent())||'').trim();
  const markerVisible=liveCardText.includes(marker.trim());
  result.changed={
    readyMs:live.readyMs,
    markerVisible,
    temporaryTitle:temporary,
    liveCardText,
    sourceState:((await page.locator('#esc-vb-source-state').textContent())||'').trim()
  };
  if(!markerVisible) throw new Error('Visual Builder did not show the unbuilt Product title change');
}catch(error){
  testError=error instanceof Error?error.message:String(error);
}finally{
  try{
    if(changed && original){
      await saveProductTitle(original);
      const readback=await readProductTitle();
      const restoredBuilder=await openBuilder();
      const card=restoredBuilder.frame.locator(`[data-esc-builder-product-id="${productId}"]:visible`).first();
      await card.waitFor({state:'visible',timeout:30000});
      const cardText=((await card.textContent())||'').trim();
      result.restored={
        readyMs:restoredBuilder.readyMs,
        wordpressTitle:readback,
        cardText,
        markerAbsent:!cardText.includes(marker.trim()),
        originalVisible:cardText.includes(original),
        clean:readback===original && !cardText.includes(marker.trim())
      };
      if(!result.restored.clean) {
        testError+=(testError?'; ':'')+'cleanup/readback failed';
      }
    }
  }catch(error){
    testError+=(testError?'; ':'')+'cleanup error: '+(error instanceof Error?error.message:String(error));
  }
  result.error=testError;
  await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
  await browser.close();
}
console.log(JSON.stringify(result,null,2));
if(testError) throw new Error(testError);
