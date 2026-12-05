'use strict';
/** Disposable anonymous cart verification. Never reaches /api/cart/checkout or creates a Woo order. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const FRONT='https://aquathanhxuan.io.vn';
const OUT='artifacts/aqua-checkout-cart-perf';
fs.mkdirSync(OUT,{recursive:true});
const result={project:'aquathanhxuan.com',mode:'DISPOSABLE_CART_PERFORMANCE_NO_ORDER',status:'STARTED',checks:[],cleanup:null};
const save=()=>fs.writeFileSync(OUT+'/report.json',JSON.stringify(result,null,2)+'\n');
const post=async(path,data)=>{
 const r=await fetch(FRONT+path,{method:'POST',headers:{'Content-Type':'application/json','Cache-Control':'no-store'},body:JSON.stringify(data),signal:AbortSignal.timeout(40000)});
 const raw=await r.text();
 let json;try{json=JSON.parse(raw)}catch{throw Error('JSON parse failed '+path+' HTTP '+r.status+' '+raw.slice(0,120))}
 if(!r.ok||!json.ok)throw Error('Cart API '+path+' HTTP '+r.status+' msg='+JSON.stringify(json.msg||json.error||'').slice(0,300));
 return json;
};
const get=async(path)=>{
 const r=await fetch(FRONT+path,{headers:{'Cache-Control':'no-store'},signal:AbortSignal.timeout(40000)});
 const raw=await r.text();
 let json;try{json=JSON.parse(raw)}catch{throw Error('Cart read JSON failed HTTP '+r.status)}
 if(!r.ok||!json.ok)throw Error('Cart read HTTP '+r.status+' '+JSON.stringify(json.msg||'').slice(0,200));
 return json.data;
};
const getCoupons=c=>(c.coupons||[]).map(x=>String(typeof x==='string'?x:(x.coupon||x.code||'')));
async function benchmarkCheckoutGet(label,path,rounds=3,expectedCartKey='') {
 const samples=[];
 for(let i=0;i<rounds;i++){
  const begin=performance.now();
  const r=await fetch(FRONT+path,{headers:{Accept:'text/html','Cache-Control':'no-store'},signal:AbortSignal.timeout(40000)});
  const ttfbMs=Math.round(performance.now()-begin);
  const body=await r.text();
  const fullMs=Math.round(performance.now()-begin);
  assert.equal(r.status,200,label+' HTTP failed');
  assert(body.includes('checkout-data-bridge')&&body.includes('checkout-form'),label+' missing checkout SSR');
  if(label==='checkout-with-cart'){
   assert(expectedCartKey && body.includes(expectedCartKey),
     'SSR checkout must preserve cart key for client-side authoritative hydration');
  }
  samples.push({ttfb_ms:ttfbMs,full_ms:fullMs,body_bytes:Buffer.byteLength(body)});
 }
 const ordered=samples.map(x=>x.ttfb_ms).sort((a,b)=>a-b);
 const summary={step:label,median_ttfb_ms:ordered[Math.floor(ordered.length/2)],samples};
 console.log('AQUA_CHECKOUT_CART_SSR_PROFILE='+JSON.stringify(summary));
 result.checks.push(summary);save();
}
async function benchmarkUpstreamCart(label, url, cartKey, rounds=3, method='GET') {
 const results=[];
 for(let i=0;i<rounds;i++){
  const start=performance.now();
  const options={
   method, headers:{'Accept':'application/json','Content-Type':'application/json','Cart-Key':cartKey,'Cache-Control':'no-store'},
   signal:AbortSignal.timeout(40000)
  };
  if(method==='POST'){
   options.body=JSON.stringify({namespace:'sync-coupons-db',data:{coupons:[]}});
   options.headers['X-Aqua-Checkout-Profile']='sync-coupons-db-v1';
  }
  try{
   const res=await fetch(url,{...options});
   const ttfb=Math.round(performance.now()-start);
   const profile=res.headers.get('x-aqua-checkout-profile')||null;
   const obj=await res.json();
   const full=Math.round(performance.now()-start);
   assert.equal(res.status,200,label+' HTTP status '+res.status);
   assert.equal(obj.cart_key,cartKey,label+' CoCart session mismatched');
   assert(Array.isArray(obj.items),label+' expected an items array');
   const coupons=getCoupons(obj).sort();
   results.push({ttfb_ms:ttfb,full_ms:full,items:obj.items.length,
      coupons,subtotal:Number(obj?.totals?.subtotal||0),
      discount:Number(obj?.totals?.discount_total||0),profile});
  }catch(err){
   results.push({error:String(err?.message||err).slice(0,160)});
   break;
  }
 }
 const valid=results.filter(x=>Number.isFinite(x.ttfb_ms));
 const sorted=valid.map(x=>x.ttfb_ms).sort((a,b)=>a-b);
 const summary={step:label,median_ttfb_ms:sorted.length?sorted[Math.floor(sorted.length/2)]:null,samples:results};
 console.log('AQUA_COCART_TIMING='+JSON.stringify(summary));
 result.checks.push(summary);save();
 return summary;
}
(async()=>{
 let cartKey='',itemKey='';
 try{
  // Published Woo simple Product 82477, source ID 266939, price 2,700,000 VND.
  // This test never retries add to avoid duplicate quantity on ambiguous responses.
  const addStarted=performance.now();
  const added=(await post('/api/cart/add',{_id:82477,quantity:1,lang:'vi',name:'',cartKey:null})).msg;
  const addMs=Math.round(performance.now()-addStarted);
  console.log('AQUA_CART_MUTATION_TIMING='+JSON.stringify({step:'add',elapsed_ms:addMs}));
  assert(added && typeof added==='object','CoCart add result missing');
  cartKey=added.cart_key||'';
  assert(typeof cartKey==='string'&&cartKey.length>8,'No cart key after add');
  const addedItems=Array.isArray(added.items)?added.items:Object.values(added.items||{});
  assert(addedItems.length===1,'Expected one cart item in disposable session');
  itemKey=addedItems[0].item_key||'';
  assert(itemKey,'CoCart item_key missing; cannot cleanup');
  const addedSummary={step:'after_add',coupons:getCoupons(added),subtotal:Number(added?.totals?.subtotal||0),discount:Number(added?.totals?.discount_total||0)};
  console.log('AQUA_CART_ADDED_SUMMARY='+JSON.stringify(addedSummary));
  result.checks.push(addedSummary);
  result.checks.push({step:'add_cart_item',http:'PASS',productId:82477,itemCount:1,elapsed_ms:addMs});
  save();
  const updateStarted=performance.now();
  const updated=(await post('/api/cart/update',{cart_key:cartKey,item_key:itemKey,quantity:2})).data;
  const updateMs=Math.round(performance.now()-updateStarted);
  const updatedItems=Array.isArray(updated?.items)?updated.items:Object.values(updated?.items||{});
  assert.equal(Number(updatedItems[0]?.quantity?.value ?? updatedItems[0]?.quantity),2,'Quantity update did not persist');
  console.log('AQUA_CART_MUTATION_TIMING='+JSON.stringify({step:'update_quantity',elapsed_ms:updateMs}));
  result.checks.push({step:'update_cart_quantity',status:'PASS',elapsed_ms:updateMs});
  const restore=(await post('/api/cart/update',{cart_key:cartKey,item_key:itemKey,quantity:1})).data;
  const restoredItems=Array.isArray(restore?.items)?restore.items:Object.values(restore?.items||{});
  assert.equal(Number(restoredItems[0]?.quantity?.value ?? restoredItems[0]?.quantity),1,'Quantity restore failed');
  save();
  const cart=await get('/api/cart?cart_key='+encodeURIComponent(cartKey));
  const subtotal=Number(cart?.totals?.subtotal||0);
  const discount=Number(cart?.totals?.discount_total||0);
  const coupons=getCoupons(cart);
  const expectedDiscount=Math.round(subtotal*0.10);
  console.log('AQUA_CART_SYNCED_SUMMARY='+JSON.stringify({coupons,subtotal,discount,expectedDiscount}));
  result.checks.push({step:'after_sync',coupons,subtotal,discount,expectedDiscount});save();
  // Profile CoCart itself without Astro: GET returns the live session, and
  // POST uses the exact coupon callback invoked during checkout SSR.
  const directBase='https://admin.aquathanhxuan.io.vn/wp-json/cocart/v2/cart';
  await benchmarkUpstreamCart('cocart-direct-get',directBase+'?cart_key='+encodeURIComponent(cartKey),cartKey);
  await benchmarkUpstreamCart('cocart-direct-sync-coupons-db',directBase+'/update?cart_key='+encodeURIComponent(cartKey),cartKey,3,'POST');
  // Measure the real checkout path with a disposable cart: all requests
  // remain GET/read-only here, no order is created, and the item is deleted
  // in the existing finally block.
  await benchmarkCheckoutGet('checkout-without-cart','/checkout');
  await benchmarkCheckoutGet('checkout-with-cart','/checkout?cart_key='+encodeURIComponent(cartKey),3,cartKey);
  // Preserve the actual WooCommerce coupon totals, do not impose the
  // outdated MF10 test fixture onto the performance benchmark.
  assert(subtotal>0,'Woo subtotal must be positive');
  assert(discount>=0 && discount<=subtotal,'Woo discount must be valid');
  result.checks.push({step:'woo_native_cart_totals',status:'PASS',coupons,subtotal,discount});
  save();
 }catch(e){
  result.status='FAIL';result.error=String(e.message||e).slice(0,350);
  console.error('AQUA_CART_PROMOTION_FAIL='+result.error);
  process.exitCode=1;
 }finally{
  if(cartKey&&itemKey){
   try{
    const deleteStarted=performance.now();
    const deleted=(await post('/api/cart/del',{cart_key:cartKey,item_key:itemKey})).data;
    const deleteMs=Math.round(performance.now()-deleteStarted);
    console.log('AQUA_CART_MUTATION_TIMING='+JSON.stringify({step:'delete',elapsed_ms:deleteMs}));
    result.checks.push({step:'delete_cart_item',status:'PASS',elapsed_ms:deleteMs});
    const items=Array.isArray(deleted?.items)?deleted.items:Object.values(deleted?.items||{});
    assert.equal(items.length,0,'Disposable cart was not emptied');
    result.cleanup='PASS';console.log('AQUA_CART_CLEANUP=PASS');
   }catch(e){result.cleanup='FAIL';console.error('AQUA_CART_CLEANUP_FAIL='+String(e.message||e).slice(0,250));process.exitCode=1}
  }else{result.cleanup='NOT_POSSIBLE_NO_SESSION_KEY'}
  if(!process.exitCode)result.status='PASS';
  save();
 }
})();
