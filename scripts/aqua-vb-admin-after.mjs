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

async function textCase(){
  const {browser,page,frame,readyAt}=await openBuilder();
  try{
    const candidates=[
      frame.locator('[data-esc-source-table="home_05"] [data-esc-builder-cell-field="title"]:visible').first(),
      frame.locator('[data-esc-source-table="pub_aquafooterlinks"] [data-esc-builder-cell-field="label"]:visible').nth(5)
    ];
    let clicked=null,visible=false,elapsed=null;
    for(const cell of candidates){
      if(!(await cell.count()))continue;
      clicked=await cell.evaluate(el=>({
        table:el.closest('[data-esc-source-table]')?.getAttribute('data-esc-source-table')||'',
        row:el.getAttribute('data-esc-builder-cell-row')||'',
        field:el.getAttribute('data-esc-builder-cell-field')||'',
        text:(el.textContent||'').trim().replace(/\s+/g,' ').slice(0,100)
      }));
      await cell.scrollIntoViewIfNeeded().catch(()=>{});
      const t=performance.now();
      await cell.click({force:true,timeout:5000}).catch(()=>{});
      visible=await page.locator('#esc-vb-text-editor').waitFor({state:'visible',timeout:10000}).then(()=>true).catch(()=>false);
      elapsed=performance.now()-t;
      if(visible)break;
    }
    return {readyAt,clicked,visible,elapsed,
      caption:(await page.locator('#esc-vb-edit-caption').textContent().catch(()=>''))||'',
      feedback:(await page.locator('#esc-vb-edit-feedback').textContent().catch(()=>''))||'',
      mediaReady:await page.evaluate(()=>typeof window.wp?.media==='function'),
      pageOptionCount:await page.locator('#esc-vb-page option').count()};
  }finally{await browser.close();}
}

async function productCase(){
  const {browser,page,frame,readyAt}=await openBuilder();
  try{
    const card=frame.locator('[data-esc-source-table="tool_home07products"] [data-esc-builder-product-id]:visible').first();
    const count=await card.count();
    let productId=null,visible=false,elapsed=null;
    if(count){
      productId=await card.getAttribute('data-esc-builder-product-id');
      await card.scrollIntoViewIfNeeded().catch(()=>{});
      const t=performance.now();
      await card.click({force:true,timeout:5000}).catch(()=>{});
      visible=await page.locator('#esc-vb-item-panel').waitFor({state:'visible',timeout:10000}).then(()=>true).catch(()=>false);
      elapsed=performance.now()-t;
    }
    return {readyAt,count,productId,visible,elapsed,
      context:(await page.locator('#esc-vb-item-context').textContent().catch(()=>''))||'',
      addVisible:await page.locator('#esc-vb-item-new').isVisible().catch(()=>false),
      deleteVisible:await page.locator('#esc-vb-item-delete').isVisible().catch(()=>false),
      sortVisible:await page.locator('#esc-vb-item-sort-open').isVisible().catch(()=>false)};
  }finally{await browser.close();}
}

async function footerCase(){
  const {browser,page,frame,readyAt}=await openBuilder();
  try{
    const root=frame.locator('[data-esc-vb-footer-field="footer_title_featured"]:visible').first();
    const count=await root.count();
    let visible=false,elapsed=null,text='';
    if(count){
      text=((await root.textContent().catch(()=>''))||'').trim();
      await root.scrollIntoViewIfNeeded().catch(()=>{});
      const t=performance.now();
      await root.click({force:true,timeout:5000}).catch(()=>{});
      visible=await page.locator('#esc-vb-footer-editor').waitFor({state:'visible',timeout:10000}).then(()=>true).catch(()=>false);
      elapsed=performance.now()-t;
    }
    return {readyAt,count,text,visible,elapsed,
      status:(await page.locator('#esc-vb-footer-editor [role="status"]').textContent().catch(()=>''))||''};
  }finally{await browser.close();}
}

const result={text:await textCase(),product:await productCase(),footer:await footerCase()};
await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
