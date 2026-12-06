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
const control=await context.newPage();
control.setDefaultTimeout(60000);

async function gotoLoose(page,url){
  try { await page.goto(url,{waitUntil:'commit',timeout:60000}); }
  catch(e){ if(!String(e).includes('ERR_ABORTED')) throw e; }
}
async function login(){
  await gotoLoose(control,admin+'/wp-login.php');
  await control.locator('#user_login').waitFor({state:'visible',timeout:30000});
  await control.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME||'');
  await control.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD||'');
  await control.locator('#loginform').evaluate(form=>form.submit());
  await control.waitForURL(u=>!u.href.includes('wp-login.php'),{timeout:60000});
}
async function readTitle(){
  const p=await context.newPage();
  try{
    await gotoLoose(p,productEdit);
    const title=p.locator('[name="post_title"], #title').first();
    await title.waitFor({state:'visible',timeout:45000});
    return (await title.inputValue()).trim();
  } finally { await p.close(); }
}
async function saveTitle(expectedBefore,value){
  const p=await context.newPage();
  try{
    await gotoLoose(p,productEdit);
    const title=p.locator('[name="post_title"], #title').first();
    await title.waitFor({state:'visible',timeout:45000});
    const before=(await title.inputValue()).trim();
    if(before!==expectedBefore) throw new Error('Concurrent Product title change: '+before);
    await title.fill(value);
    const publish=p.locator('#publish').first();
    await publish.click({noWaitAfter:true});
    await p.waitForTimeout(2500);
  } finally { await p.close(); }
  const readback=await readTitle();
  if(readback!==value) throw new Error('Product title readback mismatch: '+readback);
}
async function openBuilder(){
  const p=await context.newPage();
  const started=performance.now();
  await gotoLoose(p,builder);
  await p.locator('#esc-vb-frame').waitFor({state:'visible',timeout:60000});
  await p.waitForFunction(()=>/Builder đã kiểm tra WordPress/.test(
    document.querySelector('#esc-vb-source-state')?.textContent||''),{timeout:60000});
  const frame=p.frameLocator('#esc-vb-frame');
  await frame.locator('body').waitFor({state:'visible',timeout:60000});
  const card=frame.locator(`[data-esc-builder-product-id="${productId}"]:visible`).first();
  await card.waitFor({state:'visible',timeout:60000});
  return {
    page:p,frame,card,
    readyMs:performance.now()-started,
    sourceState:(await p.locator('#esc-vb-source-state').textContent())||''
  };
}
async function freshRestTitle(){
  const url=admin+`/wp-json/wp/v2/product/${productId}?context=view&_esc_preview=${Date.now()}`;
  const r=await fetch(url,{cache:'no-store',headers:{'Cache-Control':'no-cache, no-store, max-age=0','Pragma':'no-cache'}});
  const body=await r.json();
  return {status:r.status,title:body?.title?.rendered||'',modified_gmt:body?.modified_gmt||''};
}

let original='';
let temporary='';
let changed=false;
let testError='';
const result={productId,marker,precheck:{},changed:{},restored:{}};

try{
  await login();
  original=await readTitle();
  if(!original || original.includes(marker.trim())) throw new Error('Unsafe original Product title');
  temporary=original+marker;

  const initial=await openBuilder();
  result.precheck={
    readyMs:initial.readyMs,
    cardText:((await initial.card.textContent())||'').trim(),
    sourceState:initial.sourceState
  };
  await initial.page.close();

  await saveTitle(original,temporary);
  changed=true;
  const restAfterChange=await freshRestTitle();

  const live=await openBuilder();
  const liveCardText=((await live.card.textContent())||'').trim();
  const markerVisible=liveCardText.includes(marker.trim());
  result.changed={
    readyMs:live.readyMs,
    markerVisible,
    temporaryTitle:temporary,
    liveCardText,
    restAfterChange,
    sourceState:live.sourceState
  };
  await live.page.close();
  if(!markerVisible) throw new Error('Visual Builder did not show the unbuilt Product title change');
} catch(e){
  testError=e instanceof Error?e.message:String(e);
} finally {
  try{
    if(changed && original){
      const current=await readTitle();
      if(current===temporary){
        await saveTitle(temporary,original);
      } else if(current!==original){
        throw new Error('Refusing restore after concurrent title change: '+current);
      }
      const restoredTitle=await readTitle();
      const restored=await openBuilder();
      const restoredCardText=((await restored.card.textContent())||'').trim();
      result.restored={
        wordpressTitle:restoredTitle,
        markerAbsent:!restoredCardText.includes(marker.trim()),
        originalVisible:restoredCardText.includes(original),
        cardText:restoredCardText,
        readyMs:restored.readyMs,
        sourceState:restored.sourceState,
        clean:restoredTitle===original && !restoredCardText.includes(marker.trim())
      };
      await restored.page.close();
      if(!result.restored.clean) throw new Error('QA cleanup/readback failed');
    }
  } catch(e){
    const cleanupError=e instanceof Error?e.message:String(e);
    testError=testError?testError+'; cleanup error: '+cleanupError:cleanupError;
  }

  await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
  await browser.close();
}
console.log(JSON.stringify(result,null,2));
if(testError) throw new Error(testError);
