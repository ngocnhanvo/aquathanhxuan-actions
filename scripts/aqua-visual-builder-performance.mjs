import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';

const admin = 'https://admin.aquathanhxuan.io.vn';
const out = 'artifacts/visual-builder-perf';
await fs.mkdir(out,{recursive:true});

async function run(label) {
  const browser = await chromium.launch({headless:true, channel:'chrome'});
  const context = await browser.newContext({viewport:{width:1440,height:900}});
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  const events = [];
  page.on('response', response => {
    const url = response.url();
    if (url.includes('/esc-builder/preview/')) {
      events.push({
        url,
        status: response.status(),
        serverTiming: response.headers()['server-timing'] || '',
        date: new Date().toISOString()
      });
    }
  });
  const t0 = performance.now();
  await page.goto(admin + '/wp-login.php',{waitUntil:'domcontentloaded',timeout:60000});
  await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME || '');
  await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD || '');
  await page.locator('#loginform').evaluate(form => form.submit());
  await page.waitForURL(url => !url.href.includes('wp-login.php'),{timeout:60000});
  const loginMs = performance.now() - t0;

  const openStart = performance.now();
  await page.goto(admin + '/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82454',{
    waitUntil:'domcontentloaded',timeout:60000
  });
  const adminDomMs = performance.now() - openStart;
  const frameEl = page.locator('#esc-vb-frame');
  await frameEl.waitFor({state:'visible',timeout:60000});
  const frameVisibleMs = performance.now() - openStart;
  const frame = page.frameLocator('#esc-vb-frame');
  await frame.locator('body').waitFor({state:'visible',timeout:90000});
  const bodyMs = performance.now() - openStart;
  await frame.locator('html.esc-builder-preview').waitFor({state:'attached',timeout:90000});
  const builderReadyDomMs = performance.now() - openStart;
  await page.waitForTimeout(1500);

  const nav = await frame.locator('body').evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0];
    return n ? {
      ttfb: n.responseStart,
      domContentLoaded: n.domContentLoadedEventEnd,
      loadEvent: n.loadEventEnd,
      duration: n.duration,
      transferSize: n.transferSize,
      encodedBodySize: n.encodedBodySize
    } : null;
  }).catch(()=>null);

  const result = {
    label, loginMs, adminDomMs, frameVisibleMs, bodyMs, builderReadyDomMs,
    previewResponses: events, navigation: nav
  };
  await browser.close();
  return result;
}

const results = [];
results.push(await run('cold-1'));
results.push(await run('cold-2'));
await fs.writeFile(out + '/result.json', JSON.stringify(results,null,2));
console.log(JSON.stringify(results,null,2));

// post-deploy probe 2026-12-06

// bootstrap-source probe 2026-12-06 19:20

// product-batch probe 2026-12-06 19:27
// current post-slim benchmark 2026-12-06
// safe snapshot version benchmark page 82454 2026-12-06
// clean rebaseline benchmark 2026-12-06
// clean post-verify-slim benchmark 2026-12-06
// final safe-version + verify-slim benchmark 2026-12-06
// final benchmark after Product-batch rebaseline 2026-12-06
