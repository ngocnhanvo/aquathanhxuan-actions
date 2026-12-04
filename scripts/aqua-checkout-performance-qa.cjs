// Read-only browser/network diagnostics: never add cart items or submit checkout.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const origin = 'https://aquathanhxuan.io.vn';
const wordpress = 'https://admin.aquathanhxuan.io.vn';
const output = path.join(process.cwd(), 'artifacts/aqua-checkout-performance');
fs.mkdirSync(output, { recursive: true });
const run = { recorded_at: new Date().toISOString(), origin, results: {}, errors: [] };
const oneNumber = n => Number.isFinite(n) ? Math.round(n) : null;
function summarize(samples) {
  const valid = samples.filter(x => x && x.ok && Number.isFinite(x.ttfb_ms)).map(x => x.ttfb_ms).sort((a,b)=>a-b);
  if (!valid.length) return { success: 0, attempts: samples.length, samples };
  return { success: valid.length, attempts: samples.length,
    min_ttfb_ms: oneNumber(valid[0]), median_ttfb_ms: oneNumber(valid[Math.floor(valid.length/2)]),
    max_ttfb_ms: oneNumber(valid[valid.length-1]), samples };
}
function mark(label, text) { console.log('AQUA_CHECKOUT_PERF ' + label + ' ' + text); }
async function fetchReadOnly(browserContext, label, url, rounds=4) {
  const samples = [];
  for (let i=0; i<rounds; ++i) {
    const p = await browserContext.newPage();
    try {
      const started = Date.now();
      const response = await p.goto(url, { waitUntil:'domcontentloaded', timeout:25000 });
      const timing = await p.evaluate(() => {
        const entry = performance.getEntriesByType('navigation')[0];
        return entry ? { ttfb_ms: entry.responseStart, domcontentloaded_ms: entry.domContentLoadedEventEnd,
          load_ms: entry.loadEventEnd, transfer_bytes: entry.transferSize,
          encoded_body_bytes: entry.encodedBodySize } : {};
      });
      samples.push({ ok: !!response && response.status() < 500, status: response?.status(),
        ...timing, elapsed_ms: Date.now()-started, cache_control: response?.headers()['cache-control'] ?? null });
    } catch(err) {
      samples.push({ ok: false, error: String(err?.message || err).slice(0,170) });
    } finally { await p.close(); }
  }
  const summary=summarize(samples);
  run.results[label]=summary;
  mark(label, JSON.stringify(summary));
}
async function directGet(context, label, url, rounds=5) {
  const samples=[];
  for(let i=0; i<rounds; i++) {
    try {
      const t=Date.now();
      const response=await context.request.get(url,{timeout:22000,failOnStatusCode:false});
      samples.push({ ok: response.status() < 500, status:response.status(), elapsed_ms:Date.now()-t,
        ttfb_ms:Date.now()-t, payload_bytes:(await response.body()).length,
        cache_control:response.headers()['cache-control'] ?? null });
    } catch(err) {samples.push({ok:false,error:String(err?.message||err).slice(0,170)});}
  }
  const summary=summarize(samples);run.results[label]=summary;mark(label,JSON.stringify(summary));
}
async function main() {
  const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:1366,height:768},serviceWorkers:'block'});
  try {
    await fetchReadOnly(context,'checkout-html',origin+'/checkout',4);
    await fetchReadOnly(context,'product-html',origin+'/san-pham/api-melafix-473ml',3);
    await directGet(context,'payment-methods-api',origin+'/api/cart/payment-methods',5);
    await directGet(context,'wp-rest-index',wordpress+'/wp-json/',4);
    const page=await context.newPage();
    const resourceTimings=[];
    page.on('response', async response => {
      if (!response.url().startsWith(origin) && !response.url().startsWith(wordpress)) return;
      const url=new URL(response.url());
      if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/wp-json/')) {
        try {resourceTimings.push({url:url.origin+url.pathname,status:response.status(),timing:await response.request().timing()});}
        catch {}
      }
    });
    try {
      await page.goto(origin+'/checkout', {waitUntil:'load',timeout:30000});
      await page.waitForTimeout(3000);
      run.results.checkout_browser = await page.evaluate(() => ({
        title:document.title,
        payment_text:document.querySelector('#checkout-payment-methods')?.textContent?.trim().slice(0,150) ?? null,
        selector_present:!!document.querySelector('#checkout-shipping-section'),
        nav:performance.getEntriesByType('navigation').map(e=>({
          ttfb_ms:Math.round(e.responseStart),dcl_ms:Math.round(e.domContentLoadedEventEnd),
          load_ms:Math.round(e.loadEventEnd) })),
        apiResources:performance.getEntriesByType('resource').filter(e=>e.name.includes('/api/')).map(e=>{
          let path;try{path=new URL(e.name).pathname;}catch{return null;}
          return {path,duration_ms:Math.round(e.duration),start_ms:Math.round(e.startTime)};
        }).filter(Boolean).slice(0,30)
      }));
      run.results.checkout_browser.apiResponses = resourceTimings.map(r=>({url:r.url,status:r.status}));
      mark('checkout_browser',JSON.stringify(run.results.checkout_browser));
    }catch(err){run.errors.push('checkout_browser:'+String(err?.message||err).slice(0,200));}
    finally{await page.close();}
    const t=run.results.checkout_browser?.apiResources || [];
    if(t.some(x=>x.path==='/api/cart/shipping-quote'))run.errors.push('Unexpected shipping quote request with shipping selection disabled');
  }finally{await context.close();await browser.close();}
  fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(run,null,2));
  if(run.results['checkout-html']?.success === 0)throw Error('Checkout unavailable');
  if(run.results['payment-methods-api']?.success === 0)throw Error('Payment methods API unavailable');
}
main().catch(err=>{console.error('AQUA_CHECKOUT_PERF_FAILED',err.message);process.exitCode=1;});
