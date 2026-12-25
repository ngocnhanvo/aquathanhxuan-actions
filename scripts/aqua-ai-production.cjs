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
  await page.goto(admin+'/wp-login.php',{waitUntil:'domcontentloaded'});
  await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
  await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
  if(await page.locator('#loginform input[type="number"],#loginform input[name*="captcha" i],#loginform input[id*="captcha" i],#loginform input[name*="math" i]').count())throw Error('Owner authentication challenge');
  await Promise.all([page.waitForURL(u=>u.origin===admin&&u.pathname.startsWith('/wp-admin')),page.locator('#wp-submit').click()]);
  const boot=page.waitForResponse(r=>/esc-ai-agent\/v1\/bootstrap/.test(r.url()));
  const response=await page.goto(admin+'/wp-admin/admin.php?page=esc-ai-admin-agent',{waitUntil:'domcontentloaded'});assert.equal(response.status(),200);
  await page.locator('#esc-ai-admin-app').waitFor({state:'visible'});
  const payload=await (await boot).json();assert.ok(payload.ok);assert.equal(payload.configured_models,0);assert.equal(payload.using_admin_queue,false);assert.ok(payload.user.id>0);
  const menu=page.locator('#toplevel_page_esc-ai-admin-agent');assert.ok(await menu.count());
  const labels=await menu.locator('a').allTextContents();
  for(const label of ['Trợ lý AI','Cấu hình AI','Chatbot công khai','Hội thoại AI Aqua','Aqua Agent RAG','Kết nối MCP']) assert.ok(labels.some(x=>x.trim()===label),label);
  console.log('PASS: ESC AI menu, assistant, authenticated bootstrap, empty independent admin model pool');
  const anon=await context.request.get(admin+'/wp-json/esc-ai-agent/v1/bootstrap');assert.ok([401,403].includes(anon.status()),'REST nonce required');
  await page.goto(admin+'/wp-admin/admin.php?page=esc-ai-admin-models',{waitUntil:'domcontentloaded'});
  await page.locator('#aqua-llm-queues').waitFor();
  assert.equal(await page.locator('.aqua-llm-list').count(),3);
  assert.equal(await page.locator('input[name="api_key"][value]:not([value=""])').count(),0);
  assert.ok((await page.locator('body').innerText()).includes('Chatbox đang giữ cấu hình Aqua hiện hữu'));
  console.log('PASS: distinct 3 LLM queues, no imported key or managed-public switch');
  const legacy=await page.goto(admin+'/wp-admin/tools.php?page=aqua-agent-settings',{waitUntil:'domcontentloaded'});
  console.log('LEGACY route status='+legacy.status()+' path='+new URL(page.url()).pathname+' page='+new URL(page.url()).searchParams.get('page')+' h1='+JSON.stringify((await page.locator('h1').allTextContents()).slice(0,2)));
  assert.equal(legacy.status(),200); assert.ok(page.url().includes('/admin.php?page=aqua-agent-settings'),'legacy route must redirect');
  await page.goto(admin+'/wp-admin/admin.php?page=aqua-agent-settings',{waitUntil:'domcontentloaded'});
  const select=page.locator('#aqua-brand-locale');await select.waitFor();
  const locales=await select.locator('option').count();
  if(locales>1){await select.selectOption({index:1});assert.equal(await page.locator('fieldset[data-aqua-brand-locale]:visible').count(),1);}
  console.log('PASS: canonical settings route, existing prompts and ACF language selector locales='+locales);
  for(const [slug,title] of [['aqua-agent-conversations','Hội thoại AI Aqua'],['esc-rag','Aqua Agent RAG'],['esc-ai-connector','Kết nối MCP']]){
   const resp=await page.goto(admin+'/wp-admin/admin.php?page='+slug,{waitUntil:'domcontentloaded'});assert.equal(resp.status(),200);
   assert.ok((await page.locator('h1').allTextContents()).some(x=>x.includes(title)),slug);
   console.log('PASS: '+slug); if(slug==='esc-ai-connector') console.log('MCP adapter ready='+!(await page.locator('body').innerText()).includes('MCP Adapter chưa sẵn sàng'));
  }
  const branding=await context.request.get(admin+'/wp-json/esc-agent/v1/public-branding');assert.equal(branding.status(),200);
  const home=await context.request.get(front);assert.equal(home.status(),200);
  console.log('PASS: Aqua public branding and home available; no CMS writes, no LLM calls');
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exit(1)});
