const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const admin='https://admin.aquathanhxuan.com',front='https://aquathanhxuan.com';
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  const blocked=[];await context.route(/\/wp-json\/esc-builder\/v1\/(?:insert-item|update-item|delete-item|swap-items|save-section-order|save-text|save-image)\b/,route=>{blocked.push(route.request().method());return route.abort();});
  const page=await context.newPage();page.setDefaultTimeout(20000);
  await page.goto(admin+'/wp-login.php',{waitUntil:'domcontentloaded'});
  await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
  if(await page.locator('#loginform input[type="number"],#loginform input[name*="captcha" i],#loginform input[id*="captcha" i],#loginform input[name*="math" i]').count())throw Error('Owner authentication challenge');
  await Promise.all([page.waitForURL(u=>u.origin===admin&&u.pathname.startsWith('/wp-admin')),page.locator('#wp-submit').click()]);
  await page.goto(admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82454',{waitUntil:'domcontentloaded'});
  const el=page.locator('#esc-vb-frame');await el.waitFor({state:'visible'});const frame=await (await el.elementHandle()).contentFrame();await frame.waitForURL(u=>u.origin===front&&/\/esc-builder\/preview\//.test(u.pathname));
  const target=frame.locator('[data-aqua-home-sale][data-sale-ready="true"] [data-esc-builder-product-id]:visible').first();await target.waitFor({state:'visible',timeout:45000});const expected=await target.evaluate(n=>({id:n.getAttribute('data-esc-builder-product-id'),owner:n.closest('[data-esc-source-table]')?.getAttribute('data-esc-source-table')||n.closest('[data-tablepress-preview]')?.getAttribute('data-tablepress-preview')}));
  await target.click({position:{x:5,y:5}});await page.waitForFunction(({id})=>document.getElementById('esc-vb-item-status')?.textContent?.includes('Đã chọn sản phẩm '+id),expected,{timeout:30000});
  const deletion=page.locator('#esc-vb-item-delete');assert.equal(await deletion.innerText(),'Xóa');await deletion.click();
  const dialog=page.locator('#esc-vb-item-delete-dialog');await dialog.waitFor({state:'visible'});await page.waitForFunction(()=>!document.getElementById('esc-vb-item-delete-confirm')?.disabled);
  const mark=frame.locator('[data-esc-vb-item-delete]');
  await mark.first().waitFor({state:'visible'});
  const actual=await mark.evaluateAll(nodes=>nodes.map(n=>({id:n.getAttribute('data-esc-builder-product-id'),owner:n.closest('[data-esc-source-table]')?.getAttribute('data-esc-source-table')||n.closest('[data-tablepress-preview]')?.getAttribute('data-tablepress-preview'),outline:getComputedStyle(n).outlineColor})));
  assert.deepEqual(actual,[{...expected,outline:'rgb(220, 38, 38)'}]);
  const geom=await dialog.evaluate(d=>{const r=d.getBoundingClientRect(),s=getComputedStyle(d);return {right:innerWidth-r.right,bottom:innerHeight-r.bottom,width:r.width,backdrop:getComputedStyle(d,'::backdrop').backgroundColor,top:s.borderTopWidth};});
  assert.ok(Math.abs(geom.right-16)<2&&Math.abs(geom.bottom-16)<2&&geom.width<=390&&geom.backdrop==='rgba(15, 23, 42, 0.17)'&&geom.top==='4px',JSON.stringify(geom));
  await page.locator('#esc-vb-item-delete-dismiss').click();await mark.first().waitFor({state:'detached'});await dialog.waitFor({state:'hidden'});
  const labels=await Promise.all(['new','duplicate','edit','delete'].map(id=>page.locator('#esc-vb-item-'+id).textContent()));assert.deepEqual(labels.map(x=>x.trim()),['Thêm','Nhân bản','Sửa','Xóa']);
  await frame.evaluate(()=>{window.qaDeleteMessages=[];window.addEventListener('message',event=>{if(event.data?.type==='esc-vb-item-delete-mark')window.qaDeleteMessages.push(event.data);});});
  const banner=frame.locator('[data-tablepress-preview="home_00"] [data-esc-builder-image-row]:visible').first();
  if(await banner.count()){
    const row=await banner.getAttribute('data-esc-builder-image-row');await banner.click({position:{x:5,y:5}});
    await page.waitForFunction(row=>document.getElementById('esc-vb-item-context')?.textContent?.includes('home_00 · dòng '+(Number(row)+1)),row);
    await deletion.click();await dialog.waitFor({state:'visible'});await page.waitForFunction(()=>!document.getElementById('esc-vb-item-delete-confirm')?.disabled);
    try{await mark.first().waitFor({state:'attached',timeout:6000});}catch(error){const diag=await frame.evaluate(()=>({messages:window.qaDeleteMessages,roots:[...document.querySelectorAll('[data-tablepress-preview="home_00"]')].map(r=>({tag:r.tagName,source:r.getAttribute('data-esc-source-table'),rows:[...r.querySelectorAll('[data-esc-builder-image-row],[data-esc-builder-row],[data-esc-builder-cell-row]')].map(n=>({tag:n.tagName,row:n.getAttribute('data-esc-builder-row'),img:n.getAttribute('data-esc-builder-image-row'),cell:n.getAttribute('data-esc-builder-cell-row'),owner:n.closest('[data-tablepress-preview],[data-esc-source-table]')?.getAttribute('data-tablepress-preview'),source:n.closest('[data-tablepress-preview],[data-esc-source-table]')?.getAttribute('data-esc-source-table')})).slice(0,25)}))}));console.log('AQUA_GENERIC_MARK_DIAGNOSTIC='+JSON.stringify(diag));throw error;}
    const owners=await mark.evaluateAll(nodes=>nodes.map(n=>({row:n.getAttribute('data-esc-builder-image-row')||n.getAttribute('data-esc-builder-row'),owner:n.closest('[data-tablepress-preview]')?.getAttribute('data-tablepress-preview')||'mobile'})));
    assert.ok(owners.length>0&&owners.every(n=>n.row===row&&(n.owner==='home_00'||n.owner==='mobile')),JSON.stringify(owners));
    await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});await mark.first().waitFor({state:'detached'});
    console.log('AQUA_GENERIC_BANNER_DELETE_PRODUCTION_PASS exact_row=1 escape=1');
  } else console.log('AQUA_GENERIC_BANNER_PRODUCTION_SKIPPED no visible banner row; isolated generic fixture covered');
  assert.deepEqual(blocked,[]);console.log('AQUA_DELETE_POPUP_PRODUCTION_PASS exact_product=1 bottom_right=1 red_mark=1 cancel=1 labels=4 cms_writes=0');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
