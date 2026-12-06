import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';

const admin='https://admin.aquathanhxuan.io.vn';
const builder=admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82454';
const productId=82535;
const out='artifacts/vb-live-freshness';
await fs.mkdir(out,{recursive:true});

const browser=await chromium.launch({headless:true,channel:'chrome'});
const context=await browser.newContext({viewport:{width:1440,height:900}});
const page=await context.newPage();
page.setDefaultTimeout(60000);

await page.goto(admin+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:60000});
await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME||'');
await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD||'');
await page.locator('#loginform').evaluate(form=>form.submit());
await page.waitForURL(u=>!u.href.includes('wp-login.php'),{timeout:60000});
await page.goto(builder,{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{});
await page.locator('#esc-vb-frame').waitFor({state:'visible',timeout:60000});
const src=await page.locator('#esc-vb-frame').getAttribute('src');
if(!src) throw new Error('Builder iframe src missing');
const u=new URL(src);
const ticket=u.searchParams.get('ticket')||'';
const pageId=Number(u.pathname.split('/').filter(Boolean).pop());
const verify=await fetch(admin+'/wp-json/esc-builder/v1/verify',{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({ticket,page_id:pageId,bootstrap:true}),cache:'no-store'
});
const payload=await verify.json();
const raw=payload?.bootstrap?.sources?.tool_home07products?.table||null;
const items=Array.isArray(raw?.items)?raw.items:[];
const row=items.find(x=>Number(x?.key??x?._id)===productId)||null;
const rest=await fetch(admin+`/wp-json/wp/v2/product/${productId}?context=view`,{cache:'no-store'});
const product=await rest.json();
const card=page.frameLocator('#esc-vb-frame').locator(`[data-esc-builder-product-id="${productId}"]:visible`).first();
await card.waitFor({state:'visible',timeout:60000});
const cardText=((await card.textContent())||'').trim();

const result={
  pageId,verifyStatus:verify.status,productStatus:rest.status,
  manifest:(payload?.bootstrap?.manifest?.tables||[]).find(t=>t.id==='tool_home07products')||null,
  table:{id:raw?.id||'',meta:raw?.meta||{},row},
  product:{
    id:product?.id,
    title:product?.title?.rendered||'',
    slug:product?.slug||'',
    modified_gmt:product?.modified_gmt||'',
    origin_product_id:product?.acf?.origin_product_id??null,
    product_lang:product?.acf?.product_lang??null
  },
  cardText
};
await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
await browser.close();
