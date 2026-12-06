import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';

const base='https://admin.aquathanhxuan.io.vn';
const out='artifacts/vb-exact';
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
const page=await context.newPage();
const meta={};
const sleep=(ms)=>page.waitForTimeout(ms);
async function shot(name){ await page.screenshot({path:`${out}/${name}.png`,fullPage:false}); }
async function visible(sel){ const l=page.locator(sel); return (await l.count())>0 && await l.first().isVisible().catch(()=>false); }
async function closeDialog(){
  if(await visible('#esc-vb-item-dialog')){
    await page.locator('#esc-vb-item-dismiss').click().catch(()=>{});
    await sleep(350);
  }
  if(await visible('#esc-vb-item-delete-dialog')){
    await page.locator('#esc-vb-item-delete-dismiss').click().catch(()=>{});
    await sleep(350);
  }
}
async function openAddForSection(frame, root, name, term='boyu'){
  await root.scrollIntoViewIfNeeded().catch(()=>{});
  await root.click({position:{x:12,y:12},timeout:10000}).catch(()=>{});
  await sleep(900);
  if(!(await visible('#esc-vb-item-panel'))) return false;
  const add=page.locator('#esc-vb-item-new');
  if(!(await add.isVisible().catch(()=>false)) || await add.isDisabled().catch(()=>true)) return false;
  await add.click().catch(()=>{});
  await sleep(900);
  if(!(await visible('#esc-vb-item-dialog'))) return false;
  const search=page.locator('#esc-vb-item-dialog input[type="search"]');
  if(await search.count()){
    await search.fill(term);
    await sleep(1200);
    const candidate=page.locator('#esc-vb-item-dialog .esc-vb-product-results button:not(:disabled)').first();
    if(await candidate.count()) {
      meta[name+'_picked']=await candidate.textContent().catch(()=>null);
      await candidate.click().catch(()=>{});
      await sleep(350);
    }
  }
  await shot(name);
  await closeDialog();
  return true;
}

try{
  await page.goto(base+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:60000});
  await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME||'');
  await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD||'');
  await Promise.all([page.waitForLoadState('domcontentloaded'),page.locator('#wp-submit').click()]);
  if(page.url().includes('wp-login.php')) throw new Error('WordPress login failed');

  await page.goto(base+'/wp-admin/admin.php?page=esc-visual-builder',{waitUntil:'domcontentloaded',timeout:60000});
  await page.locator('#esc-vb-frame').waitFor({state:'visible',timeout:60000});
  await sleep(6500);
  const frame=page.frameLocator('#esc-vb-frame');
  await shot('19-overview');

  meta.sections=await frame.locator('[data-esc-source-table]:visible').evaluateAll(nodes=>nodes.slice(0,50).map((n,i)=>({
    i,table:n.getAttribute('data-esc-source-table'),text:(n.innerText||'').trim().replace(/\s+/g,' ').slice(0,180)
  })));
  meta.products=await frame.locator('[data-esc-builder-product-id]:visible').evaluateAll(nodes=>nodes.slice(0,50).map((n,i)=>({
    i,id:n.getAttribute('data-esc-builder-product-id'),text:(n.innerText||'').trim().replace(/\s+/g,' ').slice(0,160)
  })));

  // 20 + 21: choose an exact editable text cell and show the real right inspector.
  const cells=frame.locator('[data-esc-builder-cell-field]:visible');
  for(let i=0;i<Math.min(await cells.count(),20);i++){
    const c=cells.nth(i);
    await c.scrollIntoViewIfNeeded().catch(()=>{});
    await c.evaluate(n=>n.click()).catch(()=>{});
    await sleep(700);
    if(await visible('#esc-vb-text-editor')){
      meta.editable_text={i,text:(await c.textContent().catch(()=>''))?.trim().slice(0,120)};
      await shot('20-selected-editable-field');
      await shot('21-text-editor-real');
      break;
    }
  }

  // Footer text uses its own canonical WordPress Info source.
  const foot=frame.locator('[data-esc-vb-footer-field]:visible').first();
  if(await foot.count()){
    await foot.scrollIntoViewIfNeeded().catch(()=>{});
    await foot.click({timeout:8000}).catch(()=>{});
    await sleep(700);
    meta.footer_field=await foot.getAttribute('data-esc-vb-footer-field').catch(()=>null);
    await shot('21-footer-text-real');
  }

  // 22 static item: find an item where Sửa item is actually enabled.
  const rows=frame.locator('[data-esc-builder-row]:visible');
  for(let i=0;i<Math.min(await rows.count(),24);i++){
    const row=rows.nth(i);
    const isProd=await row.evaluate(n=>Boolean(n.closest('[data-esc-builder-product-id]'))).catch(()=>true);
    if(isProd) continue;
    await row.scrollIntoViewIfNeeded().catch(()=>{});
    await row.evaluate(n=>n.click()).catch(()=>{});
    await sleep(650);
    const edit=page.locator('#esc-vb-item-edit');
    if(await edit.isVisible().catch(()=>false) && !(await edit.isDisabled().catch(()=>true))){
      meta.static_item={i,text:(await row.textContent().catch(()=>''))?.trim().replace(/\s+/g,' ').slice(0,160)};
      await shot('22-static-item-selected');
      await edit.click().catch(()=>{});
      await sleep(650);
      if(await visible('#esc-vb-item-dialog')) await shot('22-static-item-edit-dialog');
      await closeDialog();
      break;
    }
  }

  // Product item: show readonly WC limitation and real item actions.
  const products=frame.locator('[data-esc-builder-product-id]:visible');
  let productSectionRoot=null;
  if(await products.count()){
    const p=products.first();
    await p.scrollIntoViewIfNeeded().catch(()=>{});
    await p.evaluate(n=>n.click()).catch(()=>{});
    await sleep(900);
    meta.product_selected={id:await p.getAttribute('data-esc-builder-product-id'),text:(await p.textContent().catch(()=>''))?.trim().replace(/\s+/g,' ').slice(0,160)};
    await shot('22-product-readonly-panel');
    productSectionRoot=p.locator('xpath=ancestor-or-self::*[@data-esc-source-table][1]');
  }

  // 23 generic add Product modal from selected Product table.
  if(await products.count()){
    const p=products.first();
    const root=p.locator('xpath=ancestor::*[@data-esc-source-table][1]');
    if(await root.count()) await openAddForSection(frame,root,'23-add-product-modal','boyu');
  }

  // 24 Sale section: find an actual section whose visible text identifies Sale/discount.
  const roots=frame.locator('[data-esc-source-table]:visible');
  let saleDone=false;
  for(let i=0;i<Math.min(await roots.count(),30);i++){
    const r=roots.nth(i); const txt=((await r.textContent().catch(()=>''))||'').replace(/\s+/g,' ').trim();
    if(/sale|khuy[eê]n m[aã]i|gi[aả]m gi[aá]/i.test(txt) && txt.length<5000){
      meta.sale_section={i,table:await r.getAttribute('data-esc-source-table'),text:txt.slice(0,180)};
      saleDone=await openAddForSection(frame,r,'24-sale-add-product-modal','boyu');
      if(saleDone) break;
    }
  }

  // 25 a category/product block such as Nền/Máy lọc/Đèn/Combo.
  let catDone=false;
  for(let i=0;i<Math.min(await roots.count(),30);i++){
    const r=roots.nth(i); const txt=((await r.textContent().catch(()=>''))||'').replace(/\s+/g,' ').trim();
    if(/n[eề]n|m[aá]y l[oọ]c|đ[eè]n|combo/i.test(txt) && txt.length<5000){
      meta.category_section={i,table:await r.getAttribute('data-esc-source-table'),text:txt.slice(0,180)};
      catDone=await openAddForSection(frame,r,'25-category-add-product-modal','boyu');
      if(catDone) break;
    }
  }

  // 26 item swap: use two visible Product cards, source red then target blue.
  if(await products.count()>=2){
    const first=products.nth(0), second=products.nth(1);
    await first.scrollIntoViewIfNeeded().catch(()=>{}); await first.evaluate(n=>n.click()).catch(()=>{}); await sleep(750);
    const sort=page.locator('#esc-vb-item-sort-open');
    if(await sort.isVisible().catch(()=>false) && !(await sort.isDisabled().catch(()=>true))){
      await sort.click().catch(()=>{}); await sleep(900);
      await shot('26-item-swap-source-red');
      await second.scrollIntoViewIfNeeded().catch(()=>{}); await second.evaluate(n=>n.click()).catch(()=>{}); await sleep(800);
      await shot('26-item-swap-target-blue');
      await page.locator('#esc-vb-item-sort-cancel').click().catch(()=>{}); await sleep(400);
    }
  }

  // 27 delete: open real confirmation dialog but do not confirm.
  if(await products.count()){
    const p=products.first(); await p.scrollIntoViewIfNeeded().catch(()=>{}); await p.evaluate(n=>n.click()).catch(()=>{}); await sleep(750);
    const del=page.locator('#esc-vb-item-delete');
    if(await del.isVisible().catch(()=>false) && !(await del.isDisabled().catch(()=>true))){
      await del.click().catch(()=>{}); await sleep(900);
      await shot('27-delete-item-confirmation');
      await closeDialog();
    }
  }

  // 28 section swap: source red + target blue, no save.
  let sourceRoot=null, targetRoot=null;
  for(let i=0;i<Math.min(await roots.count(),30);i++){
    const r=roots.nth(i);
    const box=await r.boundingBox().catch(()=>null);
    if(box && box.width>300 && box.height>80){ sourceRoot=r; break; }
  }
  if(sourceRoot){
    await sourceRoot.scrollIntoViewIfNeeded().catch(()=>{}); await sourceRoot.evaluate(n=>n.click()).catch(()=>{}); await sleep(800);
    const sw=page.locator('#esc-vb-section-order-open');
    if(await sw.isVisible().catch(()=>false)){
      await sw.click().catch(()=>{}); await sleep(850);
      await shot('28-section-swap-source-red');
      for(let i=1;i<Math.min(await roots.count(),30);i++){
        const r=roots.nth(i); const box=await r.boundingBox().catch(()=>null);
        if(box && box.width>300 && box.height>80){
          await r.scrollIntoViewIfNeeded().catch(()=>{}); await r.evaluate(n=>n.click()).catch(()=>{}); await sleep(850);
          const targetText=await page.locator('#esc-vb-section-swap-target').textContent().catch(()=>null);
          if(targetText && !/Chưa chọn/.test(targetText)){ targetRoot=r; break; }
        }
      }
      await shot('28-section-swap-target-blue');
      await page.locator('#esc-vb-section-order-cancel').click().catch(()=>{}); await sleep(400);
    }
  }
  meta.section_swap_target=targetRoot?true:false;

  // 29 exact Product list row and real preview route.
  await page.goto(base+'/wp-admin/edit.php?post_type=product',{waitUntil:'domcontentloaded',timeout:60000});
  await sleep(1500);
  const firstRow=page.locator('#the-list tr').first();
  await firstRow.hover().catch(()=>{}); await sleep(500);
  await shot('29-product-list-view-link');
  const view=firstRow.locator('.row-actions .view a, .row-actions a').filter({hasText:'Xem'}).first();
  const href=await view.getAttribute('href').catch(()=>null);
  meta.preview_href=href;
  if(href){
    await page.goto(href,{waitUntil:'domcontentloaded',timeout:60000});
    await sleep(2500);
    await shot('29-product-preview-real');
  }

  await fs.writeFile(`${out}/inventory.json`,JSON.stringify(meta,null,2));
} finally { await browser.close(); }
