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

async function gotoRetry(url, attempts=4){
  let last;
  for(let i=0;i<attempts;i++){
    try{
      await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
      return;
    }catch(error){
      last=error;
      if(page.url()===url || page.url().startsWith(url)){
        const body=await page.locator('body').count().catch(()=>0);
        if(body) return;
      }
      await page.waitForTimeout(1000+(i*400));
    }
  }
  throw last;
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
  const form=page.locator('form#post');
  if(!(await form.count())) throw new Error('Product edit form unavailable');
  await form.evaluate(form=>form.submit());
  await page.waitForTimeout(1800);
  // Always reopen and read back. Navigation may be aborted client-side even
  // after WordPress has committed the POST.
  const readback=await readTitle();
  if(readback!==value) throw new Error('Product title readback mismatch: '+readback);
}
async function getProductVersion(){
  const r=await fetch(admin+'/wp-json/astro/v1/builder-snapshot-versions',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({page_ids:[82454]}),cache:'no-store'
  });
  if(!r.ok) throw new Error('version endpoint HTTP '+r.status);
  const j=await r.json();
  return (j?.pages?.['82454']?.tables||[]).find(t=>t.id==='tool_home07products')?.version||'';
}
async function getDirectProductTitle(){
  const r=await fetch(admin+`/wp-json/wp/v2/product/${productId}?_esc_preview=${Date.now()}`,{
    cache:'no-store',headers:{'Cache-Control':'no-cache, no-store, max-age=0','Pragma':'no-cache'}
  });
  if(!r.ok) throw new Error('product REST HTTP '+r.status);
  const j=await r.json();
  return String(j?.title?.rendered||'');
}
async function openBuilder(){
  const started=performance.now();
  await gotoRetry(builder);
  await page.locator('#esc-vb-frame').waitFor({state:'visible',timeout:60000});
  await page.waitForFunction(()=>/Builder đã kiểm tra WordPress/.test(
    document.querySelector('#esc-vb-source-state')?.textContent||''),{timeout:60000});
  const frame=page.frameLocator('#esc-vb-frame');
  await frame.locator('body').waitFor({state:'visible',timeout:60000});
  const card=frame.locator(`[data-esc-builder-product-id="${productId}"]:visible`).first();
  await card.waitFor({state:'visible',timeout:60000});
  return {
    frame,card,
    readyMs:performance.now()-started,
    cardText:((await card.textContent())||'').trim(),
    sourceState:((await page.locator('#esc-vb-source-state').textContent())||'').trim()
  };
}

let original='';
let changed=false;
let errorText='';
const result={productId,marker,before:{},changed:{},restored:{}};

try{
  await login();
  original=await readTitle();
  if(!original || original.includes(marker.trim())) throw new Error('Unsafe baseline title: '+original);

  const beforeVersion=await getProductVersion();
  const beforeBuilder=await openBuilder();
  result.before={
    title:original,
    version:beforeVersion,
    cardText:beforeBuilder.cardText,
    readyMs:beforeBuilder.readyMs
  };
  if(!beforeBuilder.cardText.includes(original)) throw new Error('Baseline Builder card does not contain WordPress title');

  const temporary=original+marker;
  await saveTitle(temporary);
  changed=true;
  await page.waitForTimeout(1200);

  const changedVersion=await getProductVersion();
  const directTitle=await getDirectProductTitle();
  const changedBuilder=await openBuilder();
  const markerVisible=changedBuilder.cardText.includes(marker.trim());
  result.changed={
    temporaryTitle:temporary,
    version:changedVersion,
    versionChanged:changedVersion!==beforeVersion,
    directTitle,
    directFresh:directTitle.includes(marker.trim()),
    cardText:changedBuilder.cardText,
    markerVisible,
    readyMs:changedBuilder.readyMs,
    sourceState:changedBuilder.sourceState
  };
  if(changedVersion===beforeVersion) throw new Error('Product edit did not change Builder table version');
  if(!directTitle.includes(marker.trim())) throw new Error('Direct Product REST did not expose fresh title');
  if(!markerVisible) throw new Error('Visual Builder did not show unbuilt Product title change');
}catch(error){
  errorText=error instanceof Error?error.message:String(error);
}finally{
  try{
    if(changed && original){
      await saveTitle(original);
      await page.waitForTimeout(1200);
      const restoredVersion=await getProductVersion();
      const restoredTitle=await getDirectProductTitle();
      const restoredBuilder=await openBuilder();
      result.restored={
        version:restoredVersion,
        wordpressTitle:await readTitle(),
        directTitle:restoredTitle,
        cardText:restoredBuilder.cardText,
        markerAbsent:!restoredBuilder.cardText.includes(marker.trim()),
        originalVisible:restoredBuilder.cardText.includes(original),
        readyMs:restoredBuilder.readyMs,
        sourceState:restoredBuilder.sourceState
      };
      const clean=result.restored.wordpressTitle===original &&
        result.restored.directTitle===original &&
        result.restored.markerAbsent &&
        result.restored.originalVisible;
      result.restored.clean=clean;
      if(!clean) errorText+=(errorText?'; ':'')+'cleanup/readback failed';
    }
  }catch(error){
    errorText+=(errorText?'; ':'')+'cleanup error: '+(error instanceof Error?error.message:String(error));
  }
  result.error=errorText;
  await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
  await browser.close();
}
console.log(JSON.stringify(result,null,2));
if(errorText) throw new Error(errorText);
