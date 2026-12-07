'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');

const base='https://aquathanhxuan.io.vn';
const out='artifacts/aqua-agent-setup-live';
fs.mkdirSync(out,{recursive:true});

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));

  async function clearHistory(){
    const cleared=await page.evaluate(async()=>{
      const res=await fetch('/api/agent/history-clear',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        credentials:'same-origin',
        body:'{}'
      });
      return {status:res.status,body:await res.json().catch(()=>null)};
    });
    assert.equal(cleared.status,200,'history-clear failed');
    assert.equal(cleared.body?.success,true,'history-clear not confirmed');
  }

  try{
    await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:60000});
    await page.locator('#ai-agent-btn').waitFor({state:'visible',timeout:20000});
    await page.locator('#ai-agent-btn').click();
    await page.locator('#open-agent-from-consultation').click();
    const chat=page.locator('#ai-chat-box');
    await chat.waitFor({state:'visible',timeout:15000});
    await page.waitForFunction(()=>document.querySelector('#chat-messages')?.textContent?.includes('Xin chào'),null,{timeout:20000});

    const input=page.locator('#chat-input');
    await input.fill('Tư vấn setup bể');
    await page.locator('#send-btn').click();

    const tankSize=page.getByRole('button',{name:'Bể 60–120L'});
    await tankSize.waitFor({state:'visible',timeout:30000});
    const firstText=await page.locator('#chat-messages').innerText();
    assert(/dung tích|kích thước bể/i.test(firstText),'Setup step 1 must ask tank size');
    assert.equal(await page.getByRole('button',{name:'Tìm sản phẩm phù hợp'}).count(),0,'Setup step 1 leaked generic CTA');
    assert.equal(await page.getByRole('button',{name:'Phí giao hàng thế nào?'}).count(),0,'Setup step 1 leaked shipping CTA');
    console.log('AQUA_AGENT_LIVE_SETUP_TANK_SIZE_PASS');

    await tankSize.click();
    const purpose=page.getByRole('button',{name:'Nuôi cá/tép'});
    await purpose.waitFor({state:'visible',timeout:30000});
    await page.getByRole('button',{name:'Bể thủy sinh trồng cây'}).waitFor({state:'visible',timeout:5000});
    await page.getByRole('button',{name:'Bể san hô'}).waitFor({state:'visible',timeout:5000});
    const secondText=await page.locator('#chat-messages').innerText();
    assert(/nhu cầu|mục đích|chủ yếu dùng/i.test(secondText),'Setup step 2 must ask purpose');
    assert.equal(await page.getByRole('button',{name:'Tìm sản phẩm phù hợp'}).count(),0,'Setup purpose leaked generic CTA');
    console.log('AQUA_AGENT_LIVE_SETUP_PURPOSE_PASS');

    const responsePromise=page.waitForResponse(
      response=>response.url().includes('/api/agent/chat') && response.request().method()==='POST',
      {timeout:60000}
    );
    await purpose.click();
    const response=await responsePromise;
    assert.equal(response.status(),200,'Setup completion request failed');
    const payload=await response.json();
    const reply=String(payload?.reply||'');
    const suggestions=Array.isArray(payload?.suggestions)?payload.suggestions:[];
    assert(reply.length>0,'Setup completion reply is empty');
    assert(!/(cho mình|cho biết|cung cấp).{0,90}(dung tích|kích thước|mục đích)/iu.test(reply),
      'Setup completion repeated required slots: '+reply);

    for(const heading of [
      'Khung setup từ dữ liệu đã công bố',
      'Mẫu lọc đang có',
      'Mẫu đèn đang có',
      'Cần thêm để chốt',
    ]){
      assert(reply.includes(heading),'Setup Advisor missing evidence section "'+heading+'": '+reply);
    }
    const budgetBlockingText=reply
      .replace(/ngân sách là tiêu chí tùy chọn để thu hẹp lựa chọn, không phải điều kiện bắt buộc để tiếp tục tư vấn\.?/giu,'');
    assert(!/(ngân sách|tầm giá|khoảng giá|mức chi).{0,100}(cho biết|cho mình|cần cung cấp|hãy cung cấp|vui lòng cung cấp)/iu.test(budgetBlockingText),
      'Budget must not block completed setup advice: '+reply);
    for(const suggestion of suggestions){
      const label=String(suggestion?.text||suggestion?.prompt||'');
      assert(!['Tìm sản phẩm phù hợp','Tư vấn setup bể','Phí giao hàng thế nào?'].includes(label),
        'Completed setup leaked generic CTA: '+label);
    }
    console.log('AQUA_AGENT_LIVE_SETUP_EVIDENCE_PASS');

    const budgetFollowupPromise=page.waitForResponse(
      response=>response.url().includes('/api/agent/chat') && response.request().method()==='POST',
      {timeout:60000}
    );
    await input.fill('Ngân sách linh hoạt');
    await page.locator('#send-btn').click();
    const budgetFollowup=await budgetFollowupPromise;
    assert.equal(budgetFollowup.status(),200,'Budget continuation request failed');
    const budgetPayload=await budgetFollowup.json();
    const budgetReply=String(budgetPayload?.reply||'');
    const budgetLabels=(Array.isArray(budgetPayload?.suggestions)?budgetPayload.suggestions:[])
      .map(x=>String(x?.text||x?.prompt||''));
    assert(budgetReply.length>0,'Budget continuation reply is empty');
    assert(
      budgetReply.includes('Khung setup từ dữ liệu đã công bố')
        && budgetReply.includes('Mẫu lọc đang có')
        && budgetReply.includes('Mẫu đèn đang có'),
      'Budget continuation fell out of Setup Advisor evidence flow: '+budgetReply
    );
    for(const repeated of ['Chưa xác định ngân sách','Ưu tiên tiết kiệm','Ngân sách linh hoạt']){
      assert(!budgetLabels.includes(repeated),'Accepted budget repeated budget CTA: '+repeated);
    }
    console.log('AQUA_AGENT_LIVE_SETUP_BUDGET_NO_LOOP_PASS');

    console.log('AQUA_AGENT_LIVE_SETUP_COMPLETE_PASS');
    await chat.screenshot({path:out+'/setup-flow.png'});
    assert.deepEqual(errors,[],'Unexpected browser errors: '+errors.join(' | '));
  } finally {
    try{
      await clearHistory();
      const history=await page.evaluate(async()=>{
        const res=await fetch('/api/agent/history',{credentials:'same-origin',cache:'no-store'});
        return {status:res.status,body:await res.json()};
      });
      assert.equal(history.status,200,'Cleanup history readback failed');
      assert.deepEqual(history.body,[],'Temporary setup QA history was not removed');
      console.log('AQUA_AGENT_LIVE_SETUP_CLEANUP_PASS');
    }catch(e){
      console.error('AQUA_AGENT_LIVE_SETUP_CLEANUP_FAIL '+String(e.stack||e));
      process.exitCode=1;
    }
    await context.close();
    await browser.close();
  }

  if(!process.exitCode) console.log('AQUA_AGENT_LIVE_SETUP_QA=PASS');
})().catch(e=>{
  console.error('AQUA_AGENT_LIVE_SETUP_QA=FAIL '+String(e.stack||e));
  process.exitCode=1;
});
