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

async function snapshotDiagnostic(){
  const client='https://aquathanhxuan.io.vn';
  const pageId=82454;
  const common=await (await fetch(client+'/data/cms-common.json',{cache:'no-store'})).json();
  const index=(common.pages||[]).find(p=>Number(p.id)===pageId);
  if(!index) throw new Error('Page 82454 missing from cms-common');
  const slug=String(index.slug||'').split('/').filter(Boolean).join('/');
  const pageSnapshot=await (await fetch(client+'/data/page-'+(slug||'default')+'.json',{cache:'no-store'})).json();
  const rows=[];
  for(const block of pageSnapshot.contents||[]){
    if(block?.shortcode) rows.push({
      where:'contents',id:String(block.shortcode),
      renderedVersion:typeof block?.data?.rendered_version==='string'?block.data.rendered_version:''
    });
  }
  for(const table of pageSnapshot.tablePress||[]){
    if(table?.shortcode) rows.push({
      where:'tablePress',id:String(table.shortcode),
      renderedVersion:typeof table?.json?.rendered_version==='string'?table.json.rendered_version:''
    });
  }
  const vr=await fetch(admin+'/wp-json/astro/v1/builder-snapshot-versions',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({page_ids:[pageId]}),cache:'no-store'
  });
  if(!vr.ok) throw new Error('version endpoint HTTP '+vr.status);
  const payload=await vr.json();
  const state=payload?.pages?.[String(pageId)]||{};
  const current=new Map((state.tables||[]).map(t=>[String(t.id).toLowerCase(),t]));
  const comparison=rows.map(row=>{
    const live=current.get(row.id.toLowerCase())||{};
    return {...row,currentVersion:String(live.version||''),dynamic:live.dynamic,
      exists:Boolean(live.exists),match:Boolean(row.renderedVersion)&&row.renderedVersion===String(live.version||'')};
  });
  return {
    slug,
    pageVersion:String(state.page_version||''),
    total:comparison.length,
    stamped:comparison.filter(x=>x.renderedVersion).length,
    matched:comparison.filter(x=>x.match).length,
    unmatched:comparison.filter(x=>!x.match),
    comparison
  };
}
const diagnostic=await snapshotDiagnostic();
const output={results,diagnostic};
await fs.writeFile(out + '/result.json', JSON.stringify(output,null,2));
console.log(JSON.stringify(output,null,2));

// post-deploy probe 2026-12-06

// bootstrap-source probe 2026-12-06 19:20

// product-batch probe 2026-12-06 19:27
// current post-slim benchmark 2026-12-06
// safe snapshot version benchmark page 82454 2026-12-06
// clean rebaseline benchmark 2026-12-06
// clean post-verify-slim benchmark 2026-12-06
// final safe-version + verify-slim benchmark 2026-12-06
// final benchmark after Product-batch rebaseline 2026-12-06
