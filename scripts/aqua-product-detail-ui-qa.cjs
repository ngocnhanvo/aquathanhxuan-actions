'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const WP='https://admin.aquathanhxuan.io.vn';
const FRONT='https://aquathanhxuan.io.vn';
const SOURCE='https://aquathanhxuan.com';
const request=JSON.parse(fs.readFileSync('qa-requests/product-detail-ui.json','utf8'));
assert(/^[0-9a-f]{40}$/.test(request.astro_sha),'Missing exact Astro source commit');
const DIR='artifacts/product-detail-ui';
fs.mkdirSync(DIR,{recursive:true});
const report={sourceSha:request.astro_sha,startedAt:new Date().toISOString(),status:'STARTED',samples:[],screenshots:[],errors:[]};
const persist=()=>fs.writeFileSync(DIR+'/report.json',JSON.stringify(report,null,2)+'\n');
persist();
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const compact=s=>String(s||'').replace(/\s+/g,' ').trim();
async function verifyDeployedSha(){
 const deadline=Date.now()+120000;
 let last='';
 do{
   try{
     const resp=await fetch(FRONT+'/aquathanhxuan-staging-build.json?t='+Date.now(),{signal:AbortSignal.timeout(9000),headers:{'Cache-Control':'no-cache'}});
     if(resp.ok){
       const json=await resp.json();
       last=String(json.commit||'');
       if(last===request.astro_sha)return;
     }else last='HTTP '+resp.status;
   }catch(e){last=String(e)}
   if(Date.now()+10000>=deadline)break;
   await pause(10000);
 }while(Date.now()<deadline);
 throw Error('DEPLOY_READY_TIMEOUT expected='+request.astro_sha+' actual='+last);
}
async function verifyZeroPriceDetail() {
 const url='https://aquathanhxuan.com/san-pham/coi-thanh-hoa';
 const markerResponse=await fetch('https://aquathanhxuan.com/aquathanhxuan-staging-build.json?check='+Date.now(),{signal:AbortSignal.timeout(20000)});
 assert.equal(markerResponse.status,200,'Production deployment marker HTTP status');
 const marker=await markerResponse.json();
 assert.equal(marker.commit,request.astro_sha,'Product detail QA must target exact deployed source');
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try {
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const response=await page.goto(url+'?qa='+Date.now(),{waitUntil:'domcontentloaded',timeout:45000});
  assert.equal(response?.status(),200,'Zero-price product detail HTTP status');
  await page.getByRole('heading',{name:'Cói Thanh Hóa',exact:true}).waitFor();
  assert.equal(await page.locator('#product-purchase-actions').count(),0,'Zero-price product cannot offer cart purchase');
  assert.equal(await page.locator('#product-sticky-purchase').count(),0,'Zero-price product cannot offer sticky cart purchase');
  assert.equal(await page.locator('#quantity-selector-block').count(),0,'Zero-price product cannot offer quantity controls');
  assert.equal(await page.locator('a[href*="quote=1"][href*="coi-thanh-hoa"]').count(),1,'Zero-price product must link to quote contact');
  const quoteLink=await page.locator('a[href*="quote=1"][href*="coi-thanh-hoa"]').first().getAttribute('href');
  assert.equal(new URL(quoteLink,url).pathname,'/lien-he','Vietnamese quote link must open /lien-he');
  report.status='PASS';
  report.samples.push({slug:'coi-thanh-hoa',priceDisplay:'contact',purchaseActions:0,sourceSha:marker.commit});
  persist();
  console.log('ZERO_PRICE_DETAIL_PRODUCTION_QA_PASS source_sha='+marker.commit);
 } finally { await browser.close(); }
}

async function run(){
 if(request.zero_price_guard===true){ await verifyZeroPriceDetail(); return; }
 await verifyDeployedSha();
 console.log('DETAIL_DEPLOY_READY='+request.astro_sha);
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  const admin=await browser.newPage();
  await admin.goto(WP+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:60000});
  if(await admin.locator('#user_login').count()){
   await admin.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
   await admin.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
   await admin.locator('#wp-submit').click();
  }
  await admin.waitForURL(u=>u.pathname.startsWith('/wp-admin/'),{timeout:45000});
  const nonceResp=await admin.request.get(WP+'/wp-admin/admin-ajax.php?action=rest-nonce');
  assert.equal(nonceResp.status(),200);
  const headers={'X-WP-Nonce':(await nonceResp.text()).trim()};
  async function getWC(slug){
   const resp=await admin.request.get(WP+'/wp-json/wc/v3/products?slug='+encodeURIComponent(slug),{headers,timeout:30000});
   assert.equal(resp.status(),200,'Product WC lookup HTTP '+slug);
   const rows=await resp.json();
   assert.equal(rows.length,1,'Product unique slug '+slug);
   return rows[0];
  }
  async function getRaw(id){
   const resp=await admin.request.get(WP+'/wp-json/wp/v2/product/'+id,{headers,timeout:30000});
   assert.equal(resp.status(),200,'Product raw REST '+id);
   return resp.json();
  }
  const slugs=[
   'phan-nen-dennerle-scapers-soil-4lit',
   'hanging-kits-bo-kit-treo-den-wrgb2-pro-chihiros',
   'may-sui-khi-atman-hp-12000',
   'seachem-purigen'
  ];
  for(const slug of slugs){
   const wc=await getWC(slug);
   const raw=await getRaw(wc.id);
   assert.equal(String(raw.regular_price),String(wc.regular_price),'Woo regular price flow '+slug);
   assert.equal(raw.stock_status,wc.stock_status,'Woo stock REST flow '+slug);
   const current=Number(wc.price);
   const regular=Number(wc.regular_price);
   const sale=Number.isFinite(current)&&regular>current;
   const percent=sale?Math.round((regular-current)/regular*100):null;
   const row={slug,sourceId:wc.id,current,regular,stock:wc.stock_status,sale,percent,screenshots:[]};
   for(const width of [1440,390]){
    const ctx=await browser.newContext({viewport:{width,height:width===1440?900:844}});
    const page=await ctx.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const response=await page.goto(FRONT+'/san-pham/'+slug,{waitUntil:'domcontentloaded',timeout:60000});
    assert.equal(response?.status(),200,'Product detail HTTP '+slug+' '+width);
    assert.equal(await page.locator('h1').count(),1,'Product H1 '+slug);
    assert(await page.locator('#data-content-wrapper').count(),'Missing detail markup '+slug);
    const status=await page.locator('[data-product-stock-status]').getAttribute('data-product-stock-status');
    assert.equal(status,wc.stock_status,'Stock UI must reflect live WooCommerce '+slug+' '+width);
    const stockText=compact(await page.locator('[data-product-stock-status]').innerText());
    const label={instock:'Còn hàng',outofstock:'Hết hàng',onbackorder:'Cho phép đặt trước'}[wc.stock_status];
    assert(stockText.includes(label),'Incorrect stock label '+slug+' '+width);
    const shortCount=await page.locator('.product-short-description').count();
    assert.equal(shortCount,compact(wc.short_description)?1:0,'Woo excerpt displayed exactly when present '+slug);
    if(shortCount){
     const sourceText=await page.evaluate(html=>{const el=document.createElement('div');el.innerHTML=html;return el.textContent?.replace(/\s+/g,' ').trim()},wc.short_description);
     const targetText=compact(await page.locator('.product-short-description').textContent());
     assert.equal(targetText,sourceText,'Short description text parity '+slug+' '+width);
    }
    const oldCount=await page.locator('[data-product-regular-price]').count();
    const discountCount=await page.locator('[data-product-discount-percent]').count();
    assert.equal(oldCount,sale?1:0,'Do not invent old price '+slug);
    assert.equal(discountCount,sale?1:0,'Sale badge presence '+slug);
    if(sale){
     assert.equal(await page.locator('[data-product-regular-price]').getAttribute('data-product-regular-price'),String(regular));
     assert.equal(await page.locator('[data-product-discount-percent]').getAttribute('data-product-discount-percent'),String(percent));
    }
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    assert(overflow<=2,'Horizontal scroll '+slug+' '+width+' width='+overflow);
    const screenshot=`${slug}-${width}.png`;
    await page.screenshot({path:DIR+'/'+screenshot,fullPage:true});
    report.screenshots.push(screenshot);
    if(width===1440){
      // Independent source visual reference for information hierarchy.
      const source=await ctx.newPage();
      const original=await source.goto(SOURCE+'/san-pham/'+slug+'/',{waitUntil:'domcontentloaded',timeout:60000});
      assert.equal(original?.status(),200,'Source Product comparison '+slug);
      const name='source-'+slug+'-'+width+'.png';
      await source.screenshot({path:DIR+'/'+name,fullPage:true});
      report.screenshots.push(name);
      await source.close();
    }
    // Read-only purchase UX QA: no WooCommerce cart mutation or test checkout.
    const primary=page.locator('#product-purchase-actions');
    const sticky=page.locator('#product-sticky-purchase');
    assert.equal(await primary.count(),1,'Primary purchase actions '+slug+' '+width);
    assert.equal(await sticky.count(),1,'Missing sticky purchase actions '+slug+' '+width);
    assert.equal(await page.locator('#product-view-cart').getAttribute('href'),await page.locator('#data-content-wrapper').getAttribute('data-cart-slug'),'View cart URL must reuse real CMS route');
    const order=await page.evaluate(()=>{
      const buy=document.getElementById('product-purchase-actions');
      const description=document.querySelector('.product-description');
      return !!buy&&!!description&&Boolean(buy.compareDocumentPosition(description)&Node.DOCUMENT_POSITION_FOLLOWING);
    });
    assert(order,'Buy actions must precede long description '+slug+' '+width);
    // Regression for reported issue: bottom CTA must NOT appear on initial entry,
    // nor when the original purchase buttons are still within the viewport.
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.waitForFunction(()=>document.getElementById('product-sticky-purchase')?.getAttribute('aria-hidden')==='true');
    assert.equal(await sticky.isVisible(),false,'Sticky bar must not appear on first page entry '+slug+' '+width);
    await primary.scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.getElementById('product-sticky-purchase')?.getAttribute('aria-hidden')==='true');
    assert.equal(await sticky.isVisible(),false,'Sticky bar must not appear before scrolling past in-page buttons '+slug+' '+width);
    // Cross the actual bottom edge of the purchase panel, not a fixed scroll pixel.
    await page.evaluate(()=>{
       const buy=document.getElementById('product-purchase-actions');
       if(!buy)throw Error('Missing original purchase actions');
       const after=window.scrollY+buy.getBoundingClientRect().bottom+8;
       window.scrollTo(0,after);
    });
    await page.waitForFunction(()=>{
       const buy=document.getElementById('product-purchase-actions');
       return buy?.getBoundingClientRect().bottom<=0 &&
              document.getElementById('product-sticky-purchase')?.getAttribute('aria-hidden')==='false';
    });
    await page.evaluate(()=>{
      const detail=document.querySelector('.product-description');
      if(!detail)throw Error('Missing long description');
      window.scrollTo(0,window.scrollY+detail.getBoundingClientRect().top+160);
    });
    await page.waitForFunction(()=>document.getElementById('product-sticky-purchase')?.classList.contains('is-visible'),{timeout:5000});
    assert.equal(await sticky.getAttribute('aria-hidden'),'false','Sticky purchase accessible on detail scroll');
    // Wait for the 200ms entrance transition before measuring pixel geometry.
    await page.waitForFunction(()=>{
      const bar=document.getElementById('product-sticky-purchase');
      if(!bar)return false;
      const rect=bar.getBoundingClientRect();
      return rect.top>=0 && rect.bottom<=innerHeight+2;
    },null,{timeout:5000});
    const cartLinks=await sticky.locator('a[href]').count();
    assert.equal(cartLinks,1,'Sticky view-cart link '+slug);
    const buyActions=await sticky.locator('#sticky-add-to-cart').count();
    assert.equal(buyActions,1,'Sticky add-cart CTA '+slug);
    const edges=await page.evaluate(()=>{
       const bar=document.getElementById('product-sticky-purchase').getBoundingClientRect();
       const widget=document.getElementById('contact-widget')?.getBoundingClientRect();
       return {top:bar.top,bottom:bar.bottom,widgetBottom:widget?.bottom??null,viewport:innerHeight};
    });
    assert(edges.top>0 && edges.bottom<=edges.viewport+2,'Sticky bar must remain inside viewport '+slug+' '+width+' '+JSON.stringify(edges));
    if(edges.widgetBottom!==null){
      assert(edges.widgetBottom<=edges.top+8,'Consultation bubble overlaps sticky CTA '+slug+' '+width+' '+JSON.stringify(edges));
    }
    // Intercept the delegated click during capture to prove routing without posting /api/cart/add.
    await page.evaluate(()=>{
      window.__aquaStickyCtaSeen=false;
      const intercept=(event)=>{
        if(event.target instanceof Element && event.target.closest('#main-action-btn')){
          window.__aquaStickyCtaSeen=true;
          event.stopImmediatePropagation();
          document.removeEventListener('click',intercept,true);
        }
      };
      document.addEventListener('click',intercept,true);
    });
    await page.locator('#sticky-add-to-cart').click();
    assert.equal(await page.evaluate(()=>window.__aquaStickyCtaSeen),true,'Sticky CTA must delegate to real primary button');
    const stickyShot='sticky-'+slug+'-'+width+'.png';
    await page.screenshot({path:DIR+'/'+stickyShot,fullPage:false});
    report.screenshots.push(stickyShot);
    // Sticky cart copy must stay on one line, including narrower desktop layouts.
    const cartButtonLayout=await sticky.locator('a[href]').evaluate(link=>{
      const label=link.querySelector('span');
      if(!label)throw Error('Sticky view-cart text label missing');
      return {
        nowrap:getComputedStyle(label).whiteSpace==='nowrap',
        lineBoxes:label.getClientRects().length,
        overflow:link.scrollWidth-link.clientWidth,
        text:label.textContent?.trim()||'',
      };
    });
    assert(cartButtonLayout.nowrap && cartButtonLayout.lineBoxes===1 && cartButtonLayout.overflow<=2,
      'View cart must stay single-line without clipping '+slug+' '+width+' '+JSON.stringify(cartButtonLayout));

    // Footer entry must not toggle the bar off/on; keep it at the viewport bottom.
    await page.locator('footer').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.getElementById('product-sticky-purchase')?.getAttribute('aria-hidden')==='false',{timeout:5000});
    await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
    await page.waitForFunction(()=>{
      const bar=document.getElementById('product-sticky-purchase');
      if(!bar)return false;
      const rect=bar.getBoundingClientRect();
      return bar.classList.contains('is-visible') && bar.getAttribute('aria-hidden')==='false' &&
        getComputedStyle(bar).position==='fixed' && Math.abs(rect.bottom-innerHeight)<=2;
    },null,{timeout:5000});
    const footerSticky=await page.evaluate(()=>{
      const bar=document.getElementById('product-sticky-purchase').getBoundingClientRect();
      return {top:bar.top,bottom:bar.bottom,viewport:innerHeight,ariaHidden:document.getElementById('product-sticky-purchase').getAttribute('aria-hidden')};
    });
    assert.equal(footerSticky.ariaHidden,'false','Sticky CTA hidden at footer '+slug+' '+width);
    assert(Math.abs(footerSticky.bottom-footerSticky.viewport)<=2,
      'Sticky CTA moved at footer '+slug+' '+width+' '+JSON.stringify(footerSticky));
    const footerClearance=await page.evaluate(()=>{
      const bar=document.getElementById('product-sticky-purchase').getBoundingClientRect();
      const copyright=document.querySelector('[data-aqua-footer-copyright]').getBoundingClientRect();
      const footer=document.getElementById('footer-contact');
      return {gap:bar.top-copyright.bottom,footerMargin:parseFloat(getComputedStyle(footer).marginBottom),
        barHeight:bar.height,copyrightBottom:copyright.bottom,stickyTop:bar.top};
    });
    assert(footerClearance.gap>=8 && footerClearance.footerMargin>=footerClearance.barHeight+8,
      'Sticky CTA obscures footer copyright '+slug+' '+width+' '+JSON.stringify(footerClearance));
    console.log('PRODUCT_PURCHASE_STICKY_PASS='+JSON.stringify({slug,width,initialHidden:true,beforeOriginalHidden:true,afterOriginalVisible:true,stickyVisibleOnDescription:true,footerVisible:true,cartOneLine:true,delegatedClick:true}));
    assert.deepEqual(errors,[],'Browser errors '+slug);
    await ctx.close();
    row.screenshots.push(screenshot);
    console.log('DETAIL_FRONTEND_PASS='+JSON.stringify({slug,width,stock:wc.stock_status,hasSale:sale,discountPercent:percent,short:shortCount>0}));
   }
   report.samples.push(row);persist();
  }
  // Exact customer-reported route and desktop viewport (original screenshot).
  // This checks the real page in addition to the four Woo source-backed samples.
  report.directStickyRoute=[];
  for(const width of [1657,390]){
   const context=await browser.newContext({viewport:{width,height:width===1657?921:844}});
   try{
    const page=await context.newPage();
    const url=FRONT+'/san-pham/1443750909';
    const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
    assert.equal(response?.status(),200,'Reported direct Product detail HTTP '+width);
    const primary=page.locator('#product-purchase-actions');
    const sticky=page.locator('#product-sticky-purchase');
    assert.equal(await primary.count(),1,'Direct Product primary CTA '+width);
    assert.equal(await sticky.count(),1,'Direct Product sticky CTA '+width);
    await page.waitForFunction(()=>document.getElementById('product-sticky-purchase')?.getAttribute('aria-hidden')==='true');
    await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
    await page.waitForFunction(()=>{
     const bar=document.getElementById('product-sticky-purchase');
     if(!bar)return false;
     const b=bar.getBoundingClientRect();
     return bar.classList.contains('is-visible') && bar.getAttribute('aria-hidden')==='false'
       && getComputedStyle(bar).position==='fixed' && Math.abs(b.bottom-innerHeight)<=2;
    },null,{timeout:8000});
    const geometry=await sticky.locator('a[href]').evaluate(link=>{
     const label=link.querySelector('span');
     const bar=document.getElementById('product-sticky-purchase');
     const rect=bar.getBoundingClientRect();
     const footer=document.querySelector('footer')?.getBoundingClientRect();
     return {
      nowrap:label?getComputedStyle(label).whiteSpace==='nowrap':false,
      lineBoxes:label?.getClientRects().length||0,
      overflow:link.scrollWidth-link.clientWidth,
      stickyBottom:rect.bottom,
      viewportBottom:innerHeight,
      footerVisible:footer?.top<innerHeight,
      text:label?.textContent?.trim()||''
     };
    });
    assert(geometry.nowrap&&geometry.lineBoxes===1&&geometry.overflow<=2,
      'Reported route cart text wrap or overflow '+width+' '+JSON.stringify(geometry));
    assert(Math.abs(geometry.stickyBottom-geometry.viewportBottom)<=2&&geometry.footerVisible,
      'Reported route sticky bar must remain fixed over footer '+width+' '+JSON.stringify(geometry));
    const footerClearance=await page.evaluate(()=>{
      const bar=document.getElementById('product-sticky-purchase').getBoundingClientRect();
      const copyright=document.querySelector('[data-aqua-footer-copyright]').getBoundingClientRect();
      const footer=document.getElementById('footer-contact');
      return {gap:bar.top-copyright.bottom,footerMargin:parseFloat(getComputedStyle(footer).marginBottom),
        barHeight:bar.height,copyrightBottom:copyright.bottom,stickyTop:bar.top};
    });
    assert(footerClearance.gap>=8 && footerClearance.footerMargin>=footerClearance.barHeight+8,
      'Reported route copyright obscured by fixed CTA '+width+' '+JSON.stringify(footerClearance));
    const horizontalOverflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    assert(horizontalOverflow<=3,'Reported route horizontal overflow '+width+' '+horizontalOverflow);
    const screenshot='reported-sticky-1443750909-'+width+'.png';
    await page.screenshot({path:DIR+'/'+screenshot,fullPage:false});
    report.screenshots.push(screenshot);
    report.directStickyRoute.push({width,url,geometry,footerClearance,horizontalOverflow,passed:true});
    console.log('REPORTED_PRODUCT_STICKY_FOOTER_PASS='+JSON.stringify({width,geometry,footerClearance}));
   }finally{await context.close()}
  }
  // New shared RecentlyViewedProducts section: real browser navigation, no Woo cart writes.
  report.recentlyViewed=[];
  const firstViewedSlug='phan-nen-dennerle-scapers-soil-4lit';
  const secondViewedSlug='may-sui-khi-atman-hp-12000';
  for(const width of [1440,390]){
    const ctx=await browser.newContext({viewport:{width,height:width===1440?900:844}});
    try {
      const page=await ctx.newPage();
      const firstUrl=FRONT+'/san-pham/'+firstViewedSlug;
      const secondUrl=FRONT+'/san-pham/'+secondViewedSlug;
      const firstResponse=await page.goto(firstUrl,{waitUntil:'domcontentloaded',timeout:60000});
      assert.equal(firstResponse?.status(),200,'First viewed Product HTTP '+width);
      const section=page.locator('#recently-viewed');
      assert.equal(await section.count(),1,'Viewed section missing on product detail '+width);
      await page.waitForFunction(()=>{
        const current=document.querySelector('#data-content-wrapper')?.getAttribute('data-product-id');
        const saved=JSON.parse(localStorage.getItem('aquathanhxuan:recent-products:v1')||'[]');
        return saved.some(item=>item.id===current);
      },null,{timeout:7000});
      const firstId=await page.locator('#data-content-wrapper').getAttribute('data-product-id');
      assert.equal(await page.locator('#recently-viewed-list > a').count(),0,'Detail must not display its own Product '+width);
      assert(await page.locator('#recently-viewed-empty').isVisible(),'First Product should show history empty state '+width);

      const nextResponse=await page.goto(secondUrl,{waitUntil:'domcontentloaded',timeout:60000});
      assert.equal(nextResponse?.status(),200,'Second viewed Product HTTP '+width);
      await page.waitForFunction(url=>
        [...document.querySelectorAll('#recently-viewed-list > a')].some(a=>a.getAttribute('href')===url)
      ,firstUrl.replace(FRONT,''),{timeout:8000});
      const secondId=await page.locator('#data-content-wrapper').getAttribute('data-product-id');
      assert.notEqual(firstId,secondId,'Two different Product IDs required for history QA');
      const cardUrls=await page.locator('#recently-viewed-list > a').evaluateAll(nodes=>nodes.map(a=>a.getAttribute('href')));
      assert(cardUrls.includes('/san-pham/'+firstViewedSlug),'Previously viewed Product link missing '+width);
      assert(!cardUrls.includes('/san-pham/'+secondViewedSlug),'Current Product incorrectly included '+width);
      assert.equal(await page.locator('#recently-viewed-empty').isVisible(),false,'Empty state should hide when a previous Product exists '+width);
      const title=await page.locator('#recently-viewed-title').innerText();
      assert.equal(title.trim().toLocaleLowerCase('vi'),'sản phẩm đã xem','Recently viewed VI heading '+width);
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      assert(overflow<=3,'Recently viewed layout horizontal overflow '+width+' '+overflow);
      await page.locator('#recently-viewed').scrollIntoViewIfNeeded();
      const screenshot='recently-viewed-detail-'+width+'.png';
      await page.screenshot({path:DIR+'/'+screenshot,fullPage:false});
      report.screenshots.push(screenshot);
      const record={width,firstId,secondId,previousHref:cardUrls[0],currentExcluded:true,horizontalOverflow:overflow,screenshot};
      report.recentlyViewed.push(record);
      console.log('DETAIL_RECENTLY_VIEWED_PASS='+JSON.stringify(record));
    } finally {
      await ctx.close();
    }
  }
  report.status='QA_PASS';
  report.completedAt=new Date().toISOString();persist();
  console.log('DETAIL_PRODUCT_UI_QA_PASS='+JSON.stringify({count:report.samples.length,viewports:[1440,390],screenshots:report.screenshots.length,sha:request.astro_sha}));
 }finally{await browser.close()}
}
run().catch(err=>{report.status='QA_FAILED';report.errors.push(String(err.stack||err).slice(0,1200));persist();console.error('DETAIL_PRODUCT_UI_QA_FAILED='+String(err.stack||err).slice(0,1200));process.exitCode=1});
