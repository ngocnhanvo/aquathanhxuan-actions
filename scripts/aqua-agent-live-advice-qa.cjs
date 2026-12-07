'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');

const base='https://aquathanhxuan.io.vn';
const out='artifacts/aqua-agent-advice-live';
fs.mkdirSync(out,{recursive:true});

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  try{
    await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:60000});
    await page.locator('#ai-agent-btn').waitFor({state:'visible',timeout:20000});
    await page.locator('#ai-agent-btn').click();
    await page.locator('#open-agent-from-consultation').click();
    const chat=page.locator('#ai-chat-box');
    await chat.waitFor({state:'visible',timeout:15000});
    await page.waitForFunction(()=>document.querySelector('#chat-messages')?.textContent?.includes('Xin chào'),null,{timeout:20000});

    const starter=page.locator('[data-starter-suggestions="true"]');
    await starter.waitFor({state:'visible',timeout:5000});
    await starter.getByRole('button',{name:'Tư vấn lọc cho bể'}).click();

    const tankSize=page.getByRole('button',{name:'Bể 60–120L'});
    await tankSize.waitFor({state:'visible',timeout:30000});
    const firstText=await page.locator('#chat-messages').innerText();
    assert(!/Odyssea|Chihiros|Xuân meilong|mẫu sản phẩm hiện có/i.test(firstText),
      'Generic filter advice must not list products before tank context');
    assert(/dung tích|kích thước bể/i.test(firstText),
      'First advice step must ask for tank size');
    console.log('AQUA_AGENT_LIVE_SLOT_TANK_SIZE_PASS');

    await tankSize.click();

    const fish=page.getByRole('button',{name:'Chủ yếu nuôi cá'});
    const shrimp=page.getByRole('button',{name:'Chủ yếu nuôi tép'});
    const planted=page.getByRole('button',{name:'Bể thủy sinh nhiều cây'});
    await fish.waitFor({state:'visible',timeout:30000});
    await shrimp.waitFor({state:'visible',timeout:5000});
    await planted.waitFor({state:'visible',timeout:5000});

    const secondText=await page.locator('#chat-messages').innerText();
    assert(/nuôi gì|tải sinh học|kiểu lọc|chủ yếu/i.test(secondText),
      'Second advice step must ask filter-use context');
    assert(!/Odyssea|Chihiros|Xuân meilong/i.test(secondText),
      'Second advice step must not lose filter intent and list lighting products');
    console.log('AQUA_AGENT_LIVE_SLOT_FILTER_USE_PASS');

    await shrimp.click();
    const lastMessage=page.locator('#chat-messages > div').last();
    await page.waitForFunction(()=>{
      const nodes=document.querySelectorAll('#chat-messages > div');
      const last=nodes[nodes.length-1];
      return last && !last.classList.contains('loading') && (last.textContent||'').trim().length>0;
    },null,{timeout:45000});
    const finalText=await lastMessage.innerText();
    assert(!/Odyssea|Chihiros|Xuân meilong|tấm chắn|đèn led|đèn trắng/i.test(finalText),
      'Completed filter advice leaked lighting/shade products: '+finalText);
    assert(/lọc/i.test(finalText),'Completed advice must remain in filter context: '+finalText);

    const followupWrap=lastMessage.locator('[data-agent-suggestions="true"]');
    const asksBudget=/(ngân sách|tầm giá|khoảng giá|mức chi)/i.test(finalText) &&
      (finalText.includes('?') || /(cho biết|cho mình|dự kiến|mong muốn)/i.test(finalText));
    if(asksBudget){
      await followupWrap.waitFor({state:'visible',timeout:5000});
      const labels=(await followupWrap.locator('button').allTextContents()).map(x=>x.trim()).filter(Boolean);
      assert(labels.length>0,'Budget question should expose evidence-backed CTA');
      assert(labels.some(x=>/đ|ngân sách/i.test(x)),'Budget CTA must contain money or budget option: '+labels.join(' | '));
      for(const bad of ['Tìm sản phẩm phù hợp','Tư vấn setup bể','Phí giao hàng thế nào?']){
        assert(!labels.includes(bad),'Budget question leaked generic CTA: '+bad);
      }
      console.log('AQUA_AGENT_LIVE_BUDGET_CTA_PASS');
    }else if(await followupWrap.count()){
      const labels=(await followupWrap.locator('button').allTextContents()).map(x=>x.trim()).filter(Boolean);
      for(const bad of ['Tìm sản phẩm phù hợp','Tư vấn setup bể','Phí giao hàng thế nào?']){
        assert(!labels.includes(bad),'Filter advice leaked generic CTA: '+bad);
      }
    }
    console.log('AQUA_AGENT_LIVE_FILTER_FAMILY_PASS');

    await chat.screenshot({path:out+'/filter-advice-slot-flow.png'});
    assert.deepEqual(errors,[],'Unexpected browser errors: '+errors.join(' | '));
  } finally {
    try {
      const cleared=await page.evaluate(async()=>{
        const res=await fetch('/api/agent/history-clear',{
          method:'POST',
          headers:{'Content-Type':'application/json'},
          credentials:'same-origin',
          body:'{}'
        });
        return {status:res.status,body:await res.json().catch(()=>null)};
      });
      assert.equal(cleared.status,200,'Cleanup history-clear failed');
      assert.equal(cleared.body?.success,true,'Cleanup history-clear did not confirm success');
      const history=await page.evaluate(async()=>{
        const res=await fetch('/api/agent/history',{credentials:'same-origin',cache:'no-store'});
        return {status:res.status,body:await res.json()};
      });
      assert.equal(history.status,200,'Cleanup history readback failed');
      assert.deepEqual(history.body,[],'Temporary QA chat history was not removed');
      console.log('AQUA_AGENT_LIVE_QA_CLEANUP_PASS');
    } catch (cleanupError) {
      console.error('AQUA_AGENT_LIVE_QA_CLEANUP_FAIL '+String(cleanupError.stack||cleanupError));
      process.exitCode=1;
    }
    await context.close();
    await browser.close();
  }
  if(!process.exitCode) console.log('AQUA_AGENT_LIVE_ADVICE_QA=PASS');
})().catch(e=>{
  console.error('AQUA_AGENT_LIVE_ADVICE_QA=FAIL '+String(e.stack||e));
  process.exitCode=1;
});
