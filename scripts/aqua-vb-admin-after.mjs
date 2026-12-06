import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';

const admin='https://admin.aquathanhxuan.io.vn';
const base=admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82454';
const slim=base+'&esc_vb_perf_slim=1';
const out='artifacts/vb-admin-after';
await fs.mkdir(out,{recursive:true});

async function inspect(label,url){
  const browser=await chromium.launch({headless:true,channel:'chrome'});
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  const page=await context.newPage();
  page.setDefaultTimeout(60000);
  await page.goto(admin+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:60000});
  await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME||'');
  await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD||'');
  await page.locator('#loginform').evaluate(form=>form.submit());
  await page.waitForURL(u=>!u.href.includes('wp-login.php'),{timeout:60000});
  const started=performance.now();
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
  await page.waitForFunction(()=>/Builder đã kiểm tra WordPress/.test(
    document.querySelector('#esc-vb-source-state')?.textContent||''),{timeout:45000});
  const readyAt=performance.now()-started;
  const frame=page.frameLocator('#esc-vb-frame');
  const cells=frame.locator('[data-esc-builder-cell-field]:visible');
  const count=Math.min(await cells.count(),60);
  const candidates=[];
  let textSelected=false,selectedCandidate=null,caption='',feedback='';
  for(let i=0;i<count;i++){
    const cell=cells.nth(i);
    const meta=await cell.evaluate(el=>({
      field:el.getAttribute('data-esc-builder-cell-field')||'',
      row:el.getAttribute('data-esc-builder-cell-row')||'',
      table:el.closest('[data-esc-source-table]')?.getAttribute('data-esc-source-table')||'',
      text:(el.textContent||'').trim().replace(/\s+/g,' ').slice(0,120)
    })).catch(()=>null);
    if(meta)candidates.push(meta);
    await cell.scrollIntoViewIfNeeded().catch(()=>{});
    await cell.evaluate(el=>el.click()).catch(()=>{});
    await page.waitForTimeout(500);
    if(await page.locator('#esc-vb-text-editor').isVisible().catch(()=>false)){
      textSelected=true;selectedCandidate=meta;
      caption=(await page.locator('#esc-vb-edit-caption').textContent().catch(()=>''))||'';
      feedback=(await page.locator('#esc-vb-edit-feedback').textContent().catch(()=>''))||'';
      break;
    }
  }
  let footerSelected=false,footerField=null;
  const footer=frame.locator('[data-esc-vb-footer-field]:visible').first();
  if(await footer.count()){
    footerField=await footer.getAttribute('data-esc-vb-footer-field');
    await footer.scrollIntoViewIfNeeded().catch(()=>{});
    await footer.evaluate(el=>el.click()).catch(()=>{});
    await page.waitForTimeout(1000);
    footerSelected=await page.locator('#esc-vb-footer-editor').isVisible().catch(()=>false);
  }
  const result={label,readyAt,textSelected,selectedCandidate,caption,feedback,
    candidateCount:await cells.count(),candidates,footerField,footerSelected,
    mediaReady:await page.evaluate(()=>typeof window.wp?.media==='function'),
    pageOptionCount:await page.locator('#esc-vb-page option').count()};
  await browser.close();
  return result;
}

const result={normal:await inspect('normal',base),slim:await inspect('slim',slim)};
await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
