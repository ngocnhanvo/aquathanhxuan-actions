/** Read-only visual regression: uses the same home_01 picker as the admin. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin='https://admin.aquathanhxuan.com';
(async()=>{
  assert(process.env.WP_ADMIN_USERNAME&&process.env.WP_ADMIN_PASSWORD,'QA credentials missing');
  const browser=await chromium.launch({headless:true});
  try{
    const context=await browser.newContext({viewport:{width:860,height:802}});
    const blocked=[];
    await context.route(/\/wp-json\/esc-builder\/v1\/(?:insert-item|update-item|delete-item|swap-items|save-section-order)\b/,route=>{
      blocked.push(route.request().method());return route.abort();
    });
    const page=await context.newPage();
    page.setDefaultTimeout(18000);
    await page.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});
    assert.equal(new URL(page.url()).origin,origin);
    await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
    await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
    await Promise.all([page.waitForURL(u=>u.origin===origin&&u.pathname.startsWith('/wp-admin')),page.locator('#wp-submit').click()]);
    const failures=[];
    for(const width of [860,390]){
      await page.setViewportSize({width,height:802});
      await page.goto(origin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82454',{waitUntil:'domcontentloaded'});
      const sale=page.frameLocator('#esc-vb-frame').locator('[data-aqua-home-sale][data-sale-ready="true"]').first();
      await sale.locator('.aqua-sale__bolt').click({timeout:45000});
      const add=page.locator('#esc-vb-item-new');
      await add.click();
      const dialog=page.locator('#esc-vb-item-dialog[open]');
      const search=dialog.locator('input[type=search]');
      await search.fill('Seachem');
      const options=dialog.locator('.esc-vb-product-results button');
      await options.first().waitFor();
      const layout=await options.evaluateAll(buttons=>{
        const rects=buttons.map(button=>{
          const bounds=button.getBoundingClientRect();
          const range=document.createRange();range.selectNodeContents(button);
          const lines=[...range.getClientRects()];
          return {label:button.textContent,wrapped:lines.length>1,clipped:lines.some(r=>r.left<bounds.left-1||r.right>bounds.right+1||r.top<bounds.top-1||r.bottom>bounds.bottom+1),bounds:{top:bounds.top,bottom:bounds.bottom}};
        });
        return {count:rects.length,wrapped:rects.some(v=>v.wrapped),clipped:rects.filter(v=>v.clipped).length,
          overlap:rects.some((v,i)=>i>0&&v.bounds.top<rects[i-1].bounds.bottom-1)};
      });
      if(layout.count<2||(width<500&&!layout.wrapped)||layout.clipped||layout.overlap)failures.push({width,layout});
      await search.fill('83143');
      const exact=options.filter({hasText:'ID 83143'});await exact.waitFor();
      const label=await exact.innerText();
      if(!label.includes('NH3 & PH')||/\&(?:amp|#\d+);/.test(label))failures.push({width,entityVisible:!label.includes('NH3 & PH')});
      const available=await exact.isEnabled();
      if(available){
        await exact.click();
        assert(await dialog.locator('#esc-vb-item-confirm').isEnabled(),'Selection must enable Tạo item');
      }
      await dialog.locator('#esc-vb-item-dismiss').click();
      await dialog.waitFor({state:'hidden'});
      console.log('AQUA_PRODUCT_PICKER_CHECK width='+width+' '+JSON.stringify(layout));
    }
    assert.deepEqual(blocked,[],'QA attempted a write');
    assert.deepEqual(failures,[],'Product search label/row regression');
    console.log('AQUA_PRODUCT_PICKER_PRODUCTION=PASS no content writes');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
