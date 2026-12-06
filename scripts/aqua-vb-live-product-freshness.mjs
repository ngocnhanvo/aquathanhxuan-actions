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

async function openBuilder(){
  const started=performance.now();
  await page.goto(builder,{waitUntil:'domcontentloaded',timeout:60000});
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
    await Promise.all([
      page.waitForLoadState('domcontentloaded').catch(()=>{}),
      publish.click()
    ]);
  } else {
    const form=page.locator('form#post');
    if(!(await form.count())) throw new Error('Product edit form unavailable');
    await form.evaluate(form=>form.submit());
    await page.waitForLoadState('domcontentloaded').catch(()=>{});
  }
  await page.waitForTimeout(1200);
  const saved=await page.locator('[name="post_title"], #title').first().inputValue();
  if(saved.trim()!==value.trim()) throw new Error('Product title readback mismatch');
}

let original='';
let changed=false;
const result={productId,marker,precheck:{},changed:{},restored:{}};

try{
  await login();

  // Prove this exact Product is actually rendered by the target Visual Builder
  // before making any write.
  const initial=await openBuilder();
  const productNode=initial.frame.locator(`[data-esc-builder-product-id="${productId}"]:visible`).first();
  const productCount=await productNode.count();
  result.precheck={readyMs:initial.readyMs,productCount};
  if(!productCount) throw new Error('QA Product is not referenced by Builder page 82454');

  original=await readProductTitle();
  if(!original || original.includes(marker.trim())) throw new Error('Unsafe original Product title');
  const temporary=original+marker;

  await saveProductTitle(temporary);
  changed=true;

  const live=await openBuilder();
  const liveBody=(await live.frame.locator('body').textContent())||'';
  const markerVisible=liveBody.includes(marker.trim());
  result.changed={
    readyMs:live.readyMs,
    markerVisible,
    temporaryTitle:temporary,
    sourceState:(await page.locator('#esc-vb-source-state').textContent())||''
  };
  if(!markerVisible) throw new Error('Visual Builder did not show the unbuilt Product title change');

} finally {
  if(changed && original){
    await saveProductTitle(original);
    const restoredBuilder=await openBuilder();
    const body=(await restoredBuilder.frame.locator('body').textContent())||'';
    const markerAbsent=!body.includes(marker.trim());
    const originalVisible=body.includes(original);
    const readback=await readProductTitle();
    result.restored={
      readyMs:restoredBuilder.readyMs,
      markerAbsent,
      originalVisible,
      wordpressTitle:readback,
      clean:markerAbsent && readback===original
    };
    if(!result.restored.clean) {
      await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
      throw new Error('QA cleanup/readback failed');
    }
  }
  await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
  await browser.close();
}
console.log(JSON.stringify(result,null,2));
