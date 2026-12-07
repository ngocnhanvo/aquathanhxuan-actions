'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const base='https://aquathanhxuan.io.vn';
const sha='7657ef28f440fcdf9085b0a1200551c574e201ab';
const out='artifacts/aqua-agent-storefront';
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const markerRes=await fetch(base+'/aquathanhxuan-staging-build.json?agentqa='+Date.now(),{headers:{'Cache-Control':'no-cache'}});
  assert.equal(markerRes.status,200,'Production marker missing');
  assert.equal((await markerRes.json()).commit,sha,'Wrong Astro production commit');
  const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  try{
    // Read-only probe: live Astro session and WordPress history must agree.
    const probe=await browser.newContext();
    try{
      const first=await probe.request.get(base+'/api/agent/history');
      assert.equal(first.status(),200,'Initial history API failure');
      assert.deepEqual(await first.json(),[],'New session should have no history');
      const second=await probe.request.get(base+'/api/agent/history');
      assert.equal(second.status(),200,'WordPress-backed history API failure');
      assert(Array.isArray(await second.json()),'History response should be an array');
      console.log('AQUA_AGENT_READONLY_HISTORY_PASS');
    }finally{await probe.close()}

    for(const [width,height] of [[390,844],[926,760],[1440,900]]){
      const context=await browser.newContext({
        viewport:{width,height},
        deviceScaleFactor:2,
        permissions:['clipboard-read','clipboard-write']
      });
      const page=await context.newPage();
      const network=[];
      page.on('pageerror',e=>network.push('ERROR '+String(e)));
      await page.route('**/api/agent/history',async route=>{
        await new Promise(resolve=>setTimeout(resolve,900));
        return route.fulfill({status:200,contentType:'application/json',body:'[]'});
      });
      let clearMethod='';
      await page.route('**/api/agent/history-clear',route=>{
        clearMethod=route.request().method();
        return route.fulfill({status:200,contentType:'application/json',body:'{"success":true}'});
      });
      let lastAgentMessage='';
      await page.route('**/api/agent/chat',async route=>{
        let payload={};
        try{payload=route.request().postDataJSON()||{};}catch(_){}
        lastAgentMessage=String(payload?.message||'');
        return route.fulfill({
          status:200,contentType:'application/json',
          body:JSON.stringify({
            reply:'Mời bạn tham khảo [đèn thủy sinh](/san-pham/den-thuy-sinh). <img src=x onerror="window.__badAgentHtml=true"><script>window.__badAgentHtml=true</script> [link không an toàn](javascript:alert(1))',
            suggestions:[
              {type:'prompt',text:'So sánh các mẫu đèn',prompt:'So sánh các mẫu đèn'},
              {type:'prompt',text:'Tư vấn theo ngân sách',prompt:'Tư vấn theo ngân sách'}
            ]
          })
        });
      });
      try{
        await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:60000});
        const launcher=page.locator('#ai-agent-btn');
        await launcher.waitFor({state:'visible',timeout:20000});
        await launcher.click();
        const menu=page.locator('#consultation-menu');
        assert.equal(await menu.getAttribute('aria-hidden'),'false','Consultation menu not opened');
        assert((await menu.innerText()).includes('Kênh tư vấn'),'Unverified 24/7 claim still shown');
        await page.locator('#open-agent-from-consultation').click();
        const chat=page.locator('#ai-chat-box');
        await chat.waitFor({state:'visible',timeout:15000});
        const skeleton=page.locator('[data-agent-history-skeleton]');
        await skeleton.waitFor({state:'visible',timeout:1000});
        assert.equal(await skeleton.count(),1,'History skeleton must render inside chatbox while loading');
        console.log('AQUA_AGENT_HISTORY_SKELETON_PASS='+width+'x'+height);
        await page.waitForFunction(()=>document.querySelector('#chat-messages')?.textContent?.includes('Xin chào'),null,{timeout:15000});
        assert((await chat.innerText()).includes('Trợ lý thủy sinh'),'Aqua agent title missing');
        assert(/Thanh Xuân/i.test(await chat.innerText()),'WordPress brand missing in welcome');
        const input=page.locator('#chat-input');
        assert.equal(await input.getAttribute('maxlength'),'2000');
        const starterWrap=page.locator('[data-starter-suggestions="true"]');
        await starterWrap.waitFor({state:'visible',timeout:3000});
        const starterButtons=starterWrap.locator('button');
        assert.equal(await starterButtons.count(),4,'Starter CTA count mismatch');
        const starterCta=starterWrap.getByRole('button',{name:'Tư vấn đèn cho bể'});
        await starterCta.click();
        await page.waitForFunction(()=>document.querySelector('#chat-messages')?.textContent?.includes('Tư vấn đèn cho bể'),null,{timeout:5000});
        assert.equal(lastAgentMessage,'Tư vấn đèn cho bể','Starter CTA did not submit its prompt');
        const safeLink=page.locator('#chat-messages a[href*="/san-pham/den-thuy-sinh"]');
        await safeLink.waitFor({state:'visible',timeout:15000});
        assert.equal(await page.locator('#chat-messages img').count(),0,'Untrusted response image must be stripped');
        assert.equal(await page.locator('#chat-messages script').count(),0,'Untrusted script must be stripped');
        assert.equal(await page.evaluate(()=>Boolean(window.__badAgentHtml)),false,'Agent response executed injected code');
        assert.equal(await page.locator('#chat-messages a[href^="javascript:"]').count(),0,'Unsafe link passed through');
        const followup=page.getByRole('button',{name:'So sánh các mẫu đèn'});
        await followup.waitFor({state:'visible',timeout:3000});
        assert.equal(await page.locator('[data-starter-suggestions="true"]').count(),0,'Starter CTA should be removed after submit');

        const responseCopy=page.locator('[data-copy-message]').last();
        await responseCopy.waitFor({state:'visible',timeout:3000});
        await responseCopy.click();
        const copiedResponse=await page.evaluate(()=>navigator.clipboard.readText());
        assert(copiedResponse.includes('Mời bạn tham khảo'),'Copied response missing visible reply');
        assert(!copiedResponse.includes('So sánh các mẫu đèn'),'Copied response must exclude CTA');
        assert(!copiedResponse.includes('Tư vấn theo ngân sách'),'Copied response must exclude CTA');
        assert(!copiedResponse.includes('⚡'),'Copied response must exclude response time');
        assert(!copiedResponse.includes('<script>'),'Copied response must use sanitized visible text');
        console.log('AQUA_AGENT_COPY_RESPONSE_PASS='+width+'x'+height);

        const copyChat=page.locator('#copy-chat-btn');
        await copyChat.click();
        const copiedConversation=await page.evaluate(()=>navigator.clipboard.readText());
        assert(copiedConversation.includes('Bạn: Tư vấn đèn cho bể'),'Conversation copy missing user message');
        assert(copiedConversation.includes('Trợ lý thủy sinh: Mời bạn tham khảo'),'Conversation copy missing bot reply');
        assert(!copiedConversation.includes('So sánh các mẫu đèn'),'Conversation copy must exclude CTA');
        assert(!copiedConversation.includes('⚡'),'Conversation copy must exclude response time');
        console.log('AQUA_AGENT_COPY_CONVERSATION_PASS='+width+'x'+height);

        console.log('AQUA_AGENT_SUGGESTIONS_PASS='+width+'x'+height);
        page.once('dialog',dialog=>dialog.accept());
        await page.locator('#clear-chat-btn').click();
        await page.waitForFunction(()=>document.querySelector('#chat-messages')?.textContent?.includes('Xin chào'),null,{timeout:12000});
        await page.locator('[data-starter-suggestions="true"]').waitFor({state:'visible',timeout:3000});
        assert.equal(await page.getByRole('button',{name:'So sánh các mẫu đèn'}).count(),0,'Follow-up CTA should disappear after clear');
        assert.equal(clearMethod,'POST','Chat reset must use POST');
        await chat.screenshot({path:out+'/agent-'+width+'x'+height+'.png'});
        console.log('AQUA_AGENT_UI_PASS='+width+'x'+height);
        assert.deepEqual(network,[],'Unexpected frontend JS error: '+network.join(' | '));
      }finally{await context.close()}
    }
    console.log('AQUA_AGENT_PRODUCTION_QA=PASS');
  }finally{await browser.close()}
})().catch(e=>{console.error('AQUA_AGENT_PRODUCTION_QA=FAIL '+String(e.stack||e));process.exitCode=1});
