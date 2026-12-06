'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const requestPath = path.join(process.cwd(),'qa-requests','product-preview-performance.json');
const request = JSON.parse(fs.readFileSync(requestPath,'utf8'));
const URL = String(request.target || 'https://aquathanhxuan.io.vn/preview/san-pham');
const RUNS = 4;

function round(n){ return Math.round(Number(n||0)*10)/10; }
function median(values){
  const a=[...values].sort((x,y)=>x-y);
  return a.length%2 ? a[(a.length-1)/2] : (a[a.length/2-1]+a[a.length/2])/2;
}
function p75(values){
  const a=[...values].sort((x,y)=>x-y);
  return a[Math.min(a.length-1,Math.ceil(a.length*0.75)-1)];
}

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-http2']});
  const rows=[];
  try{
    for(let i=0;i<RUNS;i++){
      const context=await browser.newContext({
        viewport:{width:1440,height:900},
        locale:'vi-VN',
        serviceWorkers:'block'
      });
      const page=await context.newPage();
      const requestRows=[];
      const errors=[];
      page.on('pageerror',e=>errors.push(String(e.message||e)));
      page.on('requestfailed',req=>errors.push('REQUEST_FAILED '+req.url()+' '+(req.failure()?.errorText||'')));
      page.on('requestfinished',req=>{
        try{
          const t=req.timing();
          if(t && Number.isFinite(t.responseEnd)){
            requestRows.push({
              url:req.url(),
              resourceType:req.resourceType(),
              ms:round(t.responseEnd),
            });
          }
        }catch{}
      });
      await page.addInitScript(()=>{
        window.__perfQA={lcp:0,cls:0,longTasks:0,longTaskMs:0};
        new PerformanceObserver(list=>{
          for(const e of list.getEntries()) window.__perfQA.lcp=Math.max(window.__perfQA.lcp,e.startTime||0);
        }).observe({type:'largest-contentful-paint',buffered:true});
        new PerformanceObserver(list=>{
          for(const e of list.getEntries()) if(!e.hadRecentInput) window.__perfQA.cls+=(e.value||0);
        }).observe({type:'layout-shift',buffered:true});
        try{
          new PerformanceObserver(list=>{
            for(const e of list.getEntries()){
              window.__perfQA.longTasks++;
              window.__perfQA.longTaskMs+=e.duration||0;
            }
          }).observe({type:'longtask',buffered:true});
        }catch{}
      });
      const started=Date.now();
      let response;
      let lastError;
      for(let attempt=0;attempt<2&&!response;attempt++){
        try{
          response=await page.goto(URL,{waitUntil:'domcontentloaded',timeout:120000});
        }catch(error){
          lastError=error;
          if(attempt===0) await page.waitForTimeout(800);
        }
      }
      if(!response) throw lastError || new Error('No navigation response');
      const gotoMs=Date.now()-started;
      if(!response) throw new Error('No navigation response run '+(i+1));
      await page.waitForLoadState('load',{timeout:30000}).catch(()=>{});
      await page.waitForTimeout(1800);
      const metrics=await page.evaluate(()=>{
        const nav=performance.getEntriesByType('navigation')[0];
        const paints=Object.fromEntries(performance.getEntriesByType('paint').map(e=>[e.name,e.startTime]));
        const resources=performance.getEntriesByType('resource');
        return {
          ttfb:nav?.responseStart||0,
          responseEnd:nav?.responseEnd||0,
          domContentLoaded:nav?.domContentLoadedEventEnd||0,
          load:nav?.loadEventEnd||0,
          fcp:paints['first-contentful-paint']||0,
          lcp:window.__perfQA?.lcp||0,
          cls:window.__perfQA?.cls||0,
          longTasks:window.__perfQA?.longTasks||0,
          longTaskMs:window.__perfQA?.longTaskMs||0,
          resourceCount:resources.length,
          transferBytes:resources.reduce((n,r)=>n+(r.transferSize||0),0),
          encodedBytes:resources.reduce((n,r)=>n+(r.encodedBodySize||0),0),
          scripts:resources.filter(r=>r.initiatorType==='script').length,
          images:resources.filter(r=>r.initiatorType==='img').length,
        };
      });
      const slowest=requestRows.sort((a,b)=>b.ms-a.ms).slice(0,12);
      const headers=await response.allHeaders();
      const row={
        run:i+1,
        status:response.status(),
        gotoMs,
        ...Object.fromEntries(Object.entries(metrics).map(([k,v])=>[k,typeof v==='number'?round(v):v])),
        previewSource:headers['x-esc-preview-source']||'',
        cacheControl:headers['cache-control']||'',
        serverTiming:headers['server-timing']||'',
        errors,
        slowest
      };
      rows.push(row);
      console.log('PRODUCT_PREVIEW_PERF_RUN='+JSON.stringify(row));
      await context.close();
    }

    const nums=key=>rows.map(r=>Number(r[key]||0));
    const summary={
      url:URL,
      runs:rows.length,
      statusOk:rows.every(r=>r.status===200),
      median:{
        ttfb:round(median(nums('ttfb'))),
        domContentLoaded:round(median(nums('domContentLoaded'))),
        load:round(median(nums('load'))),
        fcp:round(median(nums('fcp'))),
        lcp:round(median(nums('lcp'))),
        cls:round(median(nums('cls'))),
        longTaskMs:round(median(nums('longTaskMs'))),
        resourceCount:round(median(nums('resourceCount'))),
        transferBytes:round(median(nums('transferBytes')))
      },
      p75:{
        ttfb:round(p75(nums('ttfb'))),
        domContentLoaded:round(p75(nums('domContentLoaded'))),
        fcp:round(p75(nums('fcp'))),
        lcp:round(p75(nums('lcp'))),
        cls:round(p75(nums('cls')))
      },
      errors:rows.reduce((n,r)=>n+r.errors.length,0)
    };
    console.log('PRODUCT_PREVIEW_PERF_SUMMARY='+JSON.stringify(summary));
    if(!summary.statusOk) process.exitCode=2;
  } finally {
    await browser.close();
  }
})().catch(error=>{
  console.error('PRODUCT_PREVIEW_PERF_FATAL='+String(error.stack||error));
  process.exitCode=1;
});
