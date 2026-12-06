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
  let error;
  for(let i=0;i<attempts;i++){
    try{
      await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
      return;
    }catch(e){
      error=e;
      if(i+1<attempts) await page.waitForTimeout(1000+500*i);
    }
  }
  throw error;
}
async function login(){
  await gotoRetry(admin+'/wp-login.php');
  await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME||'');
  await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD||'');
  await page.locator('#loginform').evaluate(form=>form.submit());
  await page.waitForURL(u=>!u.href.includes('wp-login.php'),{timeout:60000});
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
    frame,card,readyMs:performance.now()-started,
    sourceState:(await page.locator('#esc-vb-source-state').textContent())||''
  };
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
    const form=page.locator('form#post');
    if(!(await form.count())) throw new Error('Product edit form unavailable');
    await form.evaluate(form=>form.submit());
    await page.waitForTimeout(1800);
  }
  const saved=await page.locator('[name="post_title"], #title').first().inputValue();
  if(saved.trim()!==value.trim()) throw new Error('Product title readback mismatch');
}
async function restTitle(){
  const url=admin+`/wp-json/wp/v2/product/${productId}?context=view&_esc_preview=${Date.now()}`;
  const response=await fetch(url,{cache:'no-store',headers:{'Cache-Control':'no-cache, no-store, max-age=0','Pragma':'no-cache'}});
  const payload=await response.json();
  return {status:response.status,title:payload?.title?.rendered||'',modified_gmt:payload?.modified_gmt||''};
}
async function waitRestTitle(expected, timeoutMs=30000){
  const started=Date.now();
  let last={status:0,title:'',modified_gmt:''};
  while(Date.now()-started<timeoutMs){
    last=await restTitle();
    if(last.status===200 && last.title===expected) return {...last,waitMs:Date.now()-started};
    await new Promise(resolve=>setTimeout(resolve,1000));
  }
  throw new Error('Product REST did not converge to expected title; last='+JSON.stringify(last));
}

let original='';
let changed=false;
let testError='';
const result={productId,marker,precheck:{},changed:{},restored:{}};

try{
  await login();

  const initial=await openBuilder();
  const initialCardText=((await initial.card.textContent())||'').trim();
  result.precheck={readyMs:initial.readyMs,initialCardText,sourceState:initial.sourceState};

  original=await readTitle();
  if(!original || original.includes(marker.trim())) throw new Error('Unsafe original Product title');
  const temporary=original+marker;

  await saveTitle(temporary);
  changed=true;
  const changedRest=await waitRestTitle(temporary);

  const live=await openBuilder();
  const liveCardText=((await live.card.textContent())||'').trim();
  const markerVisible=liveCardText.includes(marker.trim());
  result.changed={
    readyMs:live.readyMs,
    markerVisible,
    temporaryTitle:temporary,
    liveCardText,
    rest:changedRest,
    sourceState:live.sourceState
  };
  if(!markerVisible) throw new Error('Visual Builder did not show the unbuilt Product title change');
}catch(e){
  testError=e instanceof Error?e.message:String(e);
}finally{
  if(changed && original){
    try{
      await saveTitle(original);
      const restoredRest=await waitRestTitle(original);
      const restored=await openBuilder();
      const restoredCardText=((await restored.card.textContent())||'').trim();
      const readback=await readTitle();
      result.restored={
        readyMs:restored.readyMs,
        markerAbsent:!restoredCardText.includes(marker.trim()),
        originalVisible:restoredCardText.includes(original),
        restoredCardText,
        rest:restoredRest,
        wordpressTitle:readback,
        clean:!restoredCardText.includes(marker.trim()) &&
          !restoredRest.title.includes(marker.trim()) && readback===original
      };
      if(!result.restored.clean){
        testError+=(testError?'; ':'')+'QA cleanup/readback failed';
      }
    }catch(e){
      testError+=(testError?'; ':'')+'cleanup error: '+(e instanceof Error?e.message:String(e));
    }
  }
  await fs.writeFile(out+'/result.json',JSON.stringify({...result,error:testError},null,2));
  console.log(JSON.stringify({...result,error:testError},null,2));
  await browser.close();
}
if(testError) throw new Error(testError);
// final live Product render QA on e38620a 2026-12-06
// final Product-batch POST live QA 2026-12-06
