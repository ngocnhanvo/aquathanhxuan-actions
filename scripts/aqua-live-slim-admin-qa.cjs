/** Post-deployment, read-only smoke across full and deliberately slim Aqua admin pages. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin='https://admin.aquathanhxuan.com';
(async()=>{
  assert(process.env.WP_ADMIN_USERNAME&&process.env.WP_ADMIN_PASSWORD,'QA credentials unavailable');
  const browser=await chromium.launch({headless:true});
  try{
    const context=await browser.newContext({viewport:{width:1100,height:850}});
    const page=await context.newPage();
    page.setDefaultTimeout(20000);
    await page.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});
    assert.equal(new URL(page.url()).origin,origin);
    await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
    await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
    await Promise.all([page.waitForURL(u=>u.origin===origin&&u.pathname.startsWith('/wp-admin')),page.locator('#wp-submit').click()]);
    let fixture=null;
    await context.route('**/wp-admin/admin-ajax.php',async route=>{
      const req=route.request();
      if(req.method()!=='POST') return route.continue();
      const action=new URLSearchParams(req.postData()||'').get('action');
      if(action!=='aqua_live_admin_status') return route.abort();
      if(!fixture) return route.continue();
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data:fixture})});
    });
    await context.route('**/wp-json/**',route=>['GET','HEAD','OPTIONS'].includes(route.request().method())?route.continue():route.abort());
    const screens=['options-general.php?page=aqua-live-build','tools.php','nav-menus.php','upload.php','admin.php?page=wc-admin'];
    for (const screen of screens){
      await page.goto(origin+'/wp-admin/'+screen,{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>Boolean(window.aquaLiveAdminConfig?.nonce && document.querySelector('#aqua-live-admin-toast')));
      const status=await page.evaluate(async()=>{
        const c=window.aquaLiveAdminConfig;
        const r=await fetch(c.url,{method:'POST',credentials:'same-origin',cache:'no-store',body:new URLSearchParams({action:'aqua_live_admin_status',nonce:c.nonce})});
        const j=await r.json();return {ok:r.ok,success:j.success,enabled:j.data?.enabled,active:j.data?.active};
      });
      assert(status.ok&&status.success&&status.enabled&&typeof status.active==='boolean','status missing on '+screen);
      console.log('AQUA_LIVE_SLIM_SCREEN_PASS '+screen+' active='+status.active);
    }
    // Browser-only mocked queue; no saves or real events. The real deployed
    // status controller must survive navigation across slim screens.
    fixture={active:true,count:2,phase:'pending',started_label:'11:00:05',elapsed_seconds:0};
    for (const screen of ['tools.php','nav-menus.php']){
      await page.goto(origin+'/wp-admin/'+screen,{waitUntil:'domcontentloaded'});
      await page.locator('#aqua-live-admin-label').filter({hasText:'Đang đồng bộ (2), bắt đầu từ 11:00:05'}).waitFor();
      await page.reload({waitUntil:'domcontentloaded'});
      await page.locator('#aqua-live-admin-label').filter({hasText:'Đang đồng bộ (2), bắt đầu từ 11:00:05'}).waitFor();
    }
    fixture={active:false,last_result:'published'};
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await page.locator('#aqua-live-admin-toast').waitFor({state:'hidden'});
    console.log('AQUA_LIVE_SLIM_BROWSER_PASS real status on five screens and isolated mocked navigation/F5/ack; no CMS writes');
  }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
