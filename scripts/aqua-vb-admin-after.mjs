import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';

const admin='https://admin.aquathanhxuan.io.vn';
const base=admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82454';
const out='artifacts/vb-admin-after';
await fs.mkdir(out,{recursive:true});

async function openBuilder(){
  const browser=await chromium.launch({headless:true,channel:'chrome'});
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  const page=await context.newPage();
  page.setDefaultTimeout(60000);
  await page.goto(admin+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:60000});
  await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME||'');
  await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD||'');
  await page.locator('#loginform').evaluate(form=>form.submit());
  await page.waitForURL(u=>!u.href.includes('wp-login.php'),{timeout:60000});
  const t=performance.now();
  await page.goto(base,{waitUntil:'domcontentloaded',timeout:60000});
  await page.waitForFunction(()=>/Builder đã kiểm tra WordPress/.test(
    document.querySelector('#esc-vb-source-state')?.textContent||''),{timeout:45000});
  return {browser,page,frame:page.frameLocator('#esc-vb-frame'),readyAt:performance.now()-t};
}

async function productCase(){
  const {browser,page,frame,readyAt}=await openBuilder();
  try{
    const card=frame.locator('[data-esc-source-table="tool_home07products"] [data-esc-builder-product-id]:visible').first();
    const count=await card.count();
    let productId=null;
    if(count){
      productId=await card.getAttribute('data-esc-builder-product-id');
      await card.scrollIntoViewIfNeeded().catch(()=>{});
      await card.evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}))).catch(()=>{});
    }
    await page.waitForTimeout(1800);
    const panel=page.locator('#esc-vb-item-panel');
    const panelVisible=await panel.isVisible().catch(()=>false);
    return {
      readyAt,count,productId,panelVisible,
      context:(await page.locator('#esc-vb-item-context').textContent().catch(()=>''))||'',
      unsupportedVisible:await page.locator('#esc-vb-item-unsupported').isVisible().catch(()=>false),
      addVisible:await page.locator('#esc-vb-item-new').isVisible().catch(()=>false),
      deleteVisible:await page.locator('#esc-vb-item-delete').isVisible().catch(()=>false),
      sortVisible:await page.locator('#esc-vb-item-sort-open').isVisible().catch(()=>false)
    };
  } finally {await browser.close();}
}

async function footerCase(){
  const {browser,page,frame,readyAt}=await openBuilder();
  try{
    const root=frame.locator('[data-esc-vb-footer-field="footer_title_featured"]:visible').first();
    const count=await root.count();
    let innerCount=0,text='';
    if(count){
      text=(await root.textContent().catch(()=>''))||'';
      const inner=root.locator('[data-esc-vb-footer-value]').first();
      innerCount=await inner.count();
      const target=innerCount?inner:root;
      await target.scrollIntoViewIfNeeded().catch(()=>{});
      await target.evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}))).catch(()=>{});
    }
    await page.waitForTimeout(1500);
    const pane=page.locator('#esc-vb-footer-editor');
    return {
      readyAt,count,innerCount,text:text.trim().replace(/\s+/g,' ').slice(0,120),
      footerVisible:await pane.isVisible().catch(()=>false),
      value:await page.locator('#esc-vb-footer-value').inputValue().catch(()=>''),
      status:(await page.locator('#esc-vb-footer-editor [role="status"]').textContent().catch(()=>''))||''
    };
  } finally {await browser.close();}
}

async function textCase(){
  const {browser,page,frame,readyAt}=await openBuilder();
  try{
    const cell=frame.locator('[data-esc-source-table="home_05"] [data-esc-builder-cell-field="title"]:visible').first();
    const count=await cell.count();
    if(count){
      await cell.scrollIntoViewIfNeeded().catch(()=>{});
      await cell.evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}))).catch(()=>{});
    }
    await page.waitForTimeout(1200);
    return {readyAt,count,textVisible:await page.locator('#esc-vb-text-editor').isVisible().catch(()=>false),
      caption:(await page.locator('#esc-vb-edit-caption').textContent().catch(()=>''))||'',
      mediaReady:await page.evaluate(()=>typeof window.wp?.media==='function'),
      pageOptionCount:await page.locator('#esc-vb-page option').count()};
  } finally {await browser.close();}
}

const result={text:await textCase(),footer:await footerCase(),product:await productCase()};
await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
