import { chromium } from 'playwright';
import fs from 'node:fs/promises';

const base='https://admin.aquathanhxuan.io.vn';
const out='artifacts/vb-real';
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
const page=await context.newPage();

async function shot(name){ await page.screenshot({path:`${out}/${name}.png`,fullPage:true}); }

try{
  await page.goto(base+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:60000});
  await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME||'');
  await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD||'');
  await Promise.all([
    page.waitForLoadState('domcontentloaded'),
    page.locator('#wp-submit').click()
  ]);
  if(page.url().includes('wp-login.php')) throw new Error('WordPress login failed');

  await page.goto(base+'/wp-admin/admin.php?page=esc-visual-builder',{waitUntil:'domcontentloaded',timeout:60000});
  await page.locator('#esc-vb-frame').waitFor({state:'visible',timeout:60000});
  await page.waitForTimeout(6000);
  await shot('01-visual-builder-overview');

  const frame=page.frameLocator('#esc-vb-frame');
  const editable=frame.locator('[data-esc-builder-cell-field]:visible, [data-esc-vb-footer-field]:visible').first();
  if(await editable.count()){
    await editable.click({timeout:15000}).catch(()=>{});
    await page.waitForTimeout(1500);
    await shot('02-editable-selection');
  }

  const product=frame.locator('[data-esc-builder-product-id]:visible').first();
  if(await product.count()){
    await product.click({timeout:15000}).catch(()=>{});
    await page.waitForTimeout(1500);
    await shot('03-product-item-selected');
  }

  const section=frame.locator('[data-esc-source-table]:visible').first();
  if(await section.count()){
    await section.click({position:{x:12,y:12},timeout:15000}).catch(()=>{});
    await page.waitForTimeout(1200);
    const swap=page.locator('#esc-vb-section-order-open');
    if(await swap.count() && await swap.isVisible().catch(()=>false)){
      await swap.click().catch(()=>{});
      await page.waitForTimeout(700);
    }
    await shot('04-section-actions');
  }

  await page.goto(base+'/wp-admin/edit.php?post_type=product',{waitUntil:'domcontentloaded',timeout:60000});
  await page.waitForTimeout(2000);
  await shot('05-product-list-view-link');
} finally {
  await browser.close();
}
