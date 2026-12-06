import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';

const admin='https://admin.aquathanhxuan.io.vn';
const base=admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82454';
const out='artifacts/vb-footer-regression';
await fs.mkdir(out,{recursive:true});

async function run(mode,url){
  const browser=await chromium.launch({headless:true,channel:'chrome'});
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  const page=await context.newPage();
  page.setDefaultTimeout(60000);
  const footerResponses=[];
  const consoleRows=[];
  page.on('console',m=>consoleRows.push({type:m.type(),text:m.text()}));
  page.on('response',async response=>{
    if(response.url().includes('/wp-json/esc-builder/v1/footer-info')){
      let body='';
      try{body=await response.text();}catch{}
      footerResponses.push({status:response.status(),url:response.url(),body:body.slice(0,1000)});
    }
  });
  try{
    await page.goto(admin+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:60000});
    await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME||'');
    await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD||'');
    await page.locator('#loginform').evaluate(form=>form.submit());
    await page.waitForURL(u=>!u.href.includes('wp-login.php'),{timeout:60000});

    const started=performance.now();
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
    const adminDom=performance.now()-started;
    await page.waitForFunction(()=>/Builder đã kiểm tra WordPress/.test(
      document.querySelector('#esc-vb-source-state')?.textContent||''),{timeout:45000});
    const readyAt=performance.now()-started;
    const frame=page.frameLocator('#esc-vb-frame');
    const target=frame.locator('[data-esc-vb-footer-field="footer_title_featured"]:visible').first();
    const count=await target.count();
    let text='',clicked=false;
    if(count){
      text=(await target.textContent())?.trim()||'';
      await target.scrollIntoViewIfNeeded().catch(()=>{});
      await target.click({timeout:5000}).catch(()=>{});
      clicked=true;
    }
    await page.waitForTimeout(8000);
    const pane=page.locator('#esc-vb-footer-editor');
    const visible=await pane.isVisible().catch(()=>false);
    const status=(await pane.locator('p[role="status"]').textContent().catch(()=>''))||'';
    const value=(await page.locator('#esc-vb-footer-value').inputValue().catch(()=>''))||'';
    const source=(await pane.locator('.esc-vb-footer-note').first().textContent().catch(()=>''))||'';
    const selected=await target.getAttribute('data-esc-vb-text-selected').catch(()=>null);
    return {mode,url:page.url(),adminDom,readyAt,count,text,clicked,visible,status,value,source,selected,footerResponses,consoleRows:consoleRows.slice(-30)};
  }finally{
    await browser.close();
  }
}

const result={
  default:await run('default',base),
  full:await run('full',base+'&esc_vb_full_plugins=1')
};
await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
