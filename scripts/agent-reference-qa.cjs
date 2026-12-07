'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const out='artifacts/agent-reference';
fs.mkdirSync(out,{recursive:true});

async function inspectEsc(browser,width,height){
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1});
  const page=await context.newPage();
  try{
    await page.goto('https://esc.vn/',{waitUntil:'domcontentloaded',timeout:60000});
    await page.screenshot({path:`${out}/esc-initial-${width}x${height}.png`,fullPage:false});
    const candidates=await page.locator('text=Chat với AI Agent').evaluateAll(nodes=>nodes.map(el=>{
      const r=el.getBoundingClientRect();
      const style=getComputedStyle(el);
      let p=el;
      const chain=[];
      for(let i=0;i<5 && p;i++,p=p.parentElement){
        const pr=p.getBoundingClientRect();
        const ps=getComputedStyle(p);
        chain.push({tag:p.tagName,id:p.id,cls:String(p.className).slice(0,260),display:ps.display,visibility:ps.visibility,opacity:ps.opacity,w:pr.width,h:pr.height});
      }
      return {tag:el.tagName,id:el.id,cls:String(el.className).slice(0,260),display:style.display,visibility:style.visibility,opacity:style.opacity,w:r.width,h:r.height,chain};
    }));
    console.log('ESC_CANDIDATES='+JSON.stringify(candidates));
    const launcher=page.locator('text=Chat với AI Agent').filter({visible:true}).first();
    let clickable=launcher;
    if(await launcher.count()){
      clickable=launcher.locator('xpath=ancestor-or-self::*[self::button or self::a][1]');
      if(!(await clickable.count())) clickable=launcher;
    } else {
      const all=page.locator('text=Chat với AI Agent');
      clickable=all.first().locator('xpath=ancestor::*[self::button or self::a][1]');
    }
    await clickable.waitFor({state:'attached',timeout:10000});
    const launcherBox=await clickable.boundingBox();
    const launcherTag=await clickable.evaluate(el=>el.tagName);
    const launcherHtml=await clickable.evaluate(el=>el.outerHTML);
    if(launcherBox) await clickable.click({force:true});
    const chat=page.locator('#ai-chat-box');
    await chat.waitFor({state:'visible',timeout:15000});
    const title=await chat.locator('h3').first().innerText().catch(()=> '');
    const headerText=await chat.locator('#chat-header').innerText().catch(()=> '');
    const input=chat.locator('#chat-input');
    const placeholder=await input.getAttribute('placeholder');
    const rect=await chat.boundingBox();
    await page.screenshot({path:`${out}/esc-${width}x${height}.png`,fullPage:false});
    console.log('ESC_AGENT='+JSON.stringify({width,height,launcherTag,launcherBox,launcherHtml:launcherHtml.slice(0,1200),title,headerText,placeholder,rect}));
  } finally { await context.close(); }
}

async function inspectAqua(browser,width,height){
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1});
  const page=await context.newPage();
  await page.route('**/api/agent/history',r=>r.fulfill({status:200,contentType:'application/json',body:'[]'}));
  try{
    await page.goto('https://aquathanhxuan.io.vn/',{waitUntil:'domcontentloaded',timeout:60000});
    const launcher=page.locator('#ai-agent-btn');
    await launcher.waitFor({state:'visible',timeout:20000});
    const beforeText=(await launcher.innerText()).trim();
    const launcherBox=await launcher.boundingBox();
    await launcher.click();
    const menu=page.locator('#consultation-menu');
    await menu.waitFor({state:'visible',timeout:10000});
    const menuText=(await menu.innerText()).trim();
    await page.locator('#open-agent-from-consultation').click();
    const chat=page.locator('#ai-chat-box');
    await chat.waitFor({state:'visible',timeout:15000});
    const rect=await chat.boundingBox();
    const title=await chat.locator('h3').first().innerText().catch(()=> '');
    const placeholder=await chat.locator('#chat-input').getAttribute('placeholder');
    await page.screenshot({path:`${out}/aqua-${width}x${height}.png`,fullPage:false});
    console.log('AQUA_AGENT='+JSON.stringify({width,height,beforeText,launcherBox,menuText,title,placeholder,rect}));
  } finally { await context.close(); }
}

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  try{
    for(const [w,h] of [[390,844],[1440,900]]){
      await inspectEsc(browser,w,h);
      await inspectAqua(browser,w,h);
    }
    console.log('AGENT_REFERENCE_QA=PASS');
  } finally { await browser.close(); }
})().catch(e=>{console.error('AGENT_REFERENCE_QA=FAIL '+String(e.stack||e));process.exitCode=1;});
