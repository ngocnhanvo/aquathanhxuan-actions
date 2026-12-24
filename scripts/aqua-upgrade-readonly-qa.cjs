/** Read-only check of deployed Aqua Live Build admin markup, status auth, and real JS. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin='https://admin.aquathanhxuan.com';
(async()=>{
  assert(process.env.WP_ADMIN_USERNAME&&process.env.WP_ADMIN_PASSWORD,'QA credentials unavailable');
  const browser=await chromium.launch({headless:true});
  try {
    const context=await browser.newContext({viewport:{width:1100,height:850}});
    const page=await context.newPage();
    page.setDefaultTimeout(20000);
    await page.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});
    assert.equal(new URL(page.url()).origin,origin);
    await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
    await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
    await Promise.all([page.waitForURL(u=>u.origin===origin&&u.pathname.startsWith('/wp-admin')),page.locator('#wp-submit').click()]);
    const forbidden=[];
    let fixture=null,fail=false,simulating=false;
    await context.route('**/wp-admin/admin-ajax.php',async route=>{
      const req=route.request();
      if(req.method()!=='POST') return route.continue();
      const action=new URLSearchParams(req.postData()||'').get('action');
      if(action==='aqua_live_admin_status'){
        if(!simulating) return route.continue();
        if(fail) return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({success:false})});
        return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data:fixture})});
      }
      // Block even unrelated heartbeat POST in QA. Never save or mutate CMS.
      return route.abort();
    });
    await context.route('**/wp-admin/options.php',route=>{
      if(route.request().method()==='POST'){forbidden.push('options');return route.abort();}
      return route.continue();
    });
    const url=origin+'/wp-admin/options-general.php?page=aqua-live-build';
    await page.goto(url,{waitUntil:'domcontentloaded'});
    const cfg=await page.evaluate(()=>Boolean(window.aquaLiveAdminConfig?.nonce && window.aquaLiveAdminConfig?.url));
    assert(cfg,'Live Build status script/config unavailable');
    const read=await page.evaluate(async()=>{
      const c=window.aquaLiveAdminConfig;
      const r=await fetch(c.url,{method:'POST',credentials:'same-origin',cache:'no-store',
        body:new URLSearchParams({action:'aqua_live_admin_status',nonce:c.nonce})});
      const j=await r.json();
      return {ok:r.ok,success:j.success,active:j.data?.active,enabled:j.data?.enabled,
        keys:Object.keys(j.data||{})};
    });
    assert(read.ok&&read.success&&typeof read.active==='boolean'&&read.enabled,'actual signed status failed or Live Build disabled');
    assert(!read.keys.some(k=>/token|event_id|secret|password|session|path/i.test(k)),'status exposed sensitive keys');
    const invalid=await page.evaluate(async()=>{
      const c=window.aquaLiveAdminConfig;
      const r=await fetch(c.url,{method:'POST',credentials:'same-origin',cache:'no-store',
        body:new URLSearchParams({action:'aqua_live_admin_status',nonce:'invalid-fixture'})});
      return r.status;
    });
    assert.equal(invalid,403,'invalid nonce must be refused');
    assert(await page.getByText('Lượt đồng bộ gần nhất',{exact:true}).count(),'last diagnosis field missing');
    console.log('AQUA_LIVE_ADMIN_SERVER_READ_PASS enabled=true active='+read.active+' invalid_nonce=403');
    // Simulate responses in this browser only, preserving real deployed markup and JS.
    simulating=true;
    fixture={active:true,count:1,phase:'pending',started_label:'11:00:00',elapsed_seconds:2};
    const box=page.locator('#aqua-live-admin-toast');
    const label=box.locator('#aqua-live-admin-label');
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await label.filter({hasText:'Đang đồng bộ (1), bắt đầu từ 11:00:00'}).waitFor();
    fixture={active:true,count:2,phase:'pending',started_label:'11:00:05',elapsed_seconds:0};
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await label.filter({hasText:'Đang đồng bộ (2), bắt đầu từ 11:00:05'}).waitFor();
    await page.reload({waitUntil:'domcontentloaded'});
    await label.filter({hasText:'Đang đồng bộ (2), bắt đầu từ 11:00:05'}).waitFor();
    fail=true;
    await Promise.all([page.waitForResponse(r=>r.url().includes('admin-ajax.php')&&r.status()===503,{timeout:10000}),
      page.evaluate(()=>window.dispatchEvent(new Event('focus')))]);
    assert(await box.isVisible(),'temporary status failure dismissed toast');
    fail=false;
    fixture={active:false,last_result:'published'};
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await box.waitFor({state:'hidden'});
    assert.deepEqual(forbidden,[]);
    console.log('AQUA_LIVE_ADMIN_DEPLOYED_JS_PASS mocked pending/coalesced reload/error/ack; no CMS writes');
    if (process.env.AQUA_UPGRADE_QA_SCOPE==='all') {
      simulating=false;
      await page.goto(origin+'/wp-admin/tools.php?page=aqua-agent-settings',{waitUntil:'domcontentloaded'});
      assert(await page.getByRole('heading',{name:'Cấu hình AI Agent Aqua Thanh Xuân'}).count(),'Agent settings page missing');
      for(const field of ['#aqua-queue-planner','#aqua-queue-synthesis','#aqua-prompt-planner','#aqua-prompt-synthesis','#aqua-brand-icon-select']) {
        assert(await page.locator(field).count(),'Agent form field missing: '+field);
      }
      assert.equal(await page.locator('input[name=action][value=aqua_agent_public_settings]').count(),3);
      await page.goto(origin+'/wp-admin/tools.php?page=aqua-agent-conversations',{waitUntil:'domcontentloaded'});
      assert(await page.getByRole('heading',{name:'Hội thoại AI Aqua Thanh Xuân'}).count(),'Conversation admin page missing');
      // Do not open any real conversation or output account-specific history.
      console.log('AQUA_AGENT_ADMIN_FORMS_PASS read-only settings/queue/prompt/branding/history');
      const publicConfig=await context.request.get('https://aquathanhxuan.com/api/agent/public-config');
      assert.equal(publicConfig.status(),200,'same-origin branding API unavailable');
      const config=await publicConfig.json();
      assert(Object.hasOwn(config,'branding'),'public branding schema missing');
      assert(!JSON.stringify(config).match(/api_key|apiKey|secret|system_prompt|planner_priority/i),'public branding exposed private settings');
      console.log('AQUA_AGENT_PUBLIC_CONFIG_PASS');
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e.message);process.exitCode=1;});
