const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const admin='https://admin.aquathanhxuan.com',front='https://aquathanhxuan.com';
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  // No CMS writes or model calls are permitted during this acceptance.
  await context.route(/\/wp-json\/esc-(?:ai-agent|agent)\/v1\/(?:chat|action|attachment)\b/,r=>r.abort());
  const page=await context.newPage();page.setDefaultTimeout(25000);
  for(let attempt=0;;attempt++){
    try{await page.goto(admin+'/wp-login.php',{waitUntil:'domcontentloaded'});break;}
    catch(e){if(attempt>=2||!/(ERR_NAME_NOT_RESOLVED|ERR_CONNECTION_RESET|ERR_CONNECTION_TIMED_OUT|ERR_CONNECTION_CLOSED)/.test(String(e.message)))throw e;
      console.log('Transient WP readiness error; retry '+(attempt+1));
      await new Promise(r=>setTimeout(r,3000));}
  }
  await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
  await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
  if(await page.locator('#loginform input[type="number"],#loginform input[name*="captcha" i],#loginform input[id*="captcha" i],#loginform input[name*="math" i]').count())throw Error('Owner authentication challenge');
  await Promise.all([page.waitForURL(u=>u.origin===admin&&u.pathname.startsWith('/wp-admin')),page.locator('#wp-submit').click()]);
  const url=admin+'/wp-admin/admin.php?page=esc-ai-admin-models';
  const pageResp=await page.goto(url,{waitUntil:'domcontentloaded'});assert.equal(pageResp.status(),200);
  const menu=page.locator('#toplevel_page_esc-ai-admin-agent');
  const labels=await menu.locator('a').allTextContents();
  assert.ok(labels.some(x=>x.trim()==='Cấu hình AI'));assert.ok(!labels.some(x=>x.trim()==='Chatbot công khai'));
  await page.locator('#aqua-llm-queues').waitFor();
  assert.equal(await page.locator('.aqua-llm-list').count(),3);
  assert.equal(await page.locator('#aqua-queue-planner,#aqua-queue-synthesis').count(),0);
  assert.equal(await page.locator('input[name="scope"][value="queues"]').count(),0);
  assert.equal(await page.locator('input[name="api_key"][value]:not([value=""])').count(),0);
  assert.equal(await page.locator('#aqua-prompt-planner,#aqua-prompt-synthesis').count(),2);
  const promptPlanner=page.locator('#aqua-prompt-planner'),promptReply=page.locator('#aqua-prompt-synthesis');
  assert.ok(await promptPlanner.isEditable()&&await promptReply.isEditable(),'both prompt fields editable');
  const promptLengths=[(await promptPlanner.inputValue()).trim().length,(await promptReply.inputValue()).trim().length];
  assert.ok(promptLengths.every(n=>n>0),'effective system prompts must be visible');
  assert.equal((await page.locator('label[for="aqua-prompt-planner"]').innerText()).trim(),'Tiếp nhận (Planner)');
  assert.equal((await page.locator('label[for="aqua-prompt-synthesis"]').innerText()).trim(),'Phản hồi');
  assert.ok(await page.getByText('Xóa nội dung một ô rồi lưu để khôi phục mặc định',{exact:false}).count(),'blank restores default help');
  console.log('PASS: real WordPress planner and response editable effective values, lengths='+promptLengths.join('/')+'; reset contract visible; no writes');
  assert.equal(await page.locator('#aqua-brand-icon-select').count(),1);
  const sel=page.locator('#aqua-brand-locale');await sel.waitFor();
  const locales=await sel.locator('option').count();
  assert.ok(locales>0);
  if(locales>1){await sel.selectOption({index:1});assert.equal(await page.locator('fieldset[data-aqua-brand-locale]:visible').count(),1);}
  assert.ok(await page.evaluate(()=>typeof wp?.media==='function'),'WordPress media picker loaded');
  assert.equal(await page.locator('#aqua-current-llms').count(),0);
  const queueCounts=await page.locator('#aqua-llm-queues .aqua-llm-list').evaluateAll(xs=>xs.map(x=>x.querySelectorAll('li').length));
  const needsActivation=await page.locator('#aqua-llm-queues input[name="activate_public"]').count();
  const importButton=await page.locator('input[name="operation"][value="import"]').count();
  if(queueCounts[0]||queueCounts[1]||!needsActivation)assert.equal(importButton,0);
  console.log('PASS: no legacy LLM summary; managed queue counts='+queueCounts.join('/')+'; public activation required='+Boolean(needsActivation)+'; import button='+importButton);
  console.log('PASS: one Cấu hình AI page, three managed queues, prompts, icon picker, localized greeting; no duplicate menu or legacy input');
  for(const path of ['/wp-admin/admin.php?page=aqua-agent-settings','/wp-admin/tools.php?page=aqua-agent-settings']){
   const response=await page.goto(admin+path,{waitUntil:'domcontentloaded'});assert.equal(response.status(),200);
   assert.equal(new URL(page.url()).searchParams.get('page'),'esc-ai-admin-models');assert.equal(new URL(page.url()).pathname,'/wp-admin/admin.php');
   console.log('PASS: old link redirected to Cấu hình AI');
  }
  assert.equal((await context.request.get(admin+'/wp-json/esc-agent/v1/public-branding')).status(),200);
  assert.equal((await context.request.get(front)).status(),200);
  console.log('PASS: public site and branding unchanged; no CMS writes or LLM calls');
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exit(1)});
