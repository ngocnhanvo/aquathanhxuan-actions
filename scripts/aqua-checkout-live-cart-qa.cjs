'use strict';
/** Disposable anonymous cart verification. Never reaches /api/cart/checkout or creates a Woo order. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const FRONT='https://aquathanhxuan.io.vn';
const OUT='artifacts/aqua-checkout-live-cart';
fs.mkdirSync(OUT,{recursive:true});
const result={project:'aquathanhxuan.com',mode:'DISPOSABLE_CART_ONLY_NO_ORDER',status:'STARTED',checks:[],cleanup:null};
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
async function benchmarkCheckoutGet(label,path,rounds=3) {
 const samples=[];
 for(let i=0;i<rounds;i++){
  const begin=performance.now();
  const r=await fetch(FRONT+path,{headers:{Accept:'text/html','Cache-Control':'no-store'},signal:AbortSignal.timeout(40000)});
  const ttfbMs=Math.round(performance.now()-begin);
  const body=await r.text();
  const fullMs=Math.round(performance.now()-begin);
  assert.equal(r.status,200,label+' HTTP failed');
  assert(body.includes('checkout-data-bridge')&&body.includes('checkout-form'),label+' missing checkout SSR');
  if(label==='checkout-with-cart')assert(body.includes('82477'), 'SSR lost current Woo cart item');
  samples.push({ttfb_ms:ttfbMs,full_ms:fullMs,body_bytes:Buffer.byteLength(body)});
 }
 const ordered=samples.map(x=>x.ttfb_ms).sort((a,b)=>a-b);
 const summary={step:label,median_ttfb_ms:ordered[Math.floor(ordered.length/2)],samples};
 console.log('AQUA_CHECKOUT_CART_SSR_PROFILE='+JSON.stringify(summary));
 result.checks.push(summary);save();
}
(async()=>{
 let cartKey='',itemKey='';
 try{
  // Published Woo simple Product 82477, source ID 266939, price 2,700,000 VND.
  // This test never retries add to avoid duplicate quantity on ambiguous responses.
  const added=(await post('/api/cart/add',{_id:82477,quantity:1,lang:'vi',name:'',cartKey:null})).msg;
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
  result.checks.push({step:'add_cart_item',http:'PASS',productId:82477,itemCount:1});
  save();
  const cart=await get('/api/cart?cart_key='+encodeURIComponent(cartKey));
  const subtotal=Number(cart?.totals?.subtotal||0);
  const discount=Number(cart?.totals?.discount_total||0);
  const coupons=getCoupons(cart);
  const expectedDiscount=Math.round(subtotal*0.10);
  console.log('AQUA_CART_SYNCED_SUMMARY='+JSON.stringify({coupons,subtotal,discount,expectedDiscount}));
  result.checks.push({step:'after_sync',coupons,subtotal,discount,expectedDiscount});save();
  // Measure the real checkout path with a disposable cart: all requests
  // remain GET/read-only here, no order is created, and the item is deleted
  // in the existing finally block.
  await benchmarkCheckoutGet('checkout-without-cart','/checkout');
  await benchmarkCheckoutGet('checkout-with-cart','/checkout?cart_key='+encodeURIComponent(cartKey));
  assert(subtotal>200000,'Test product subtotal did not meet promotion threshold: '+subtotal);
  assert.deepEqual(coupons,['mf10'],'High-value 2.7m cart must use only MF10 (not MF5): '+JSON.stringify(coupons));
  assert(discount>0,'WooCommerce returned no discount');
  assert(Math.abs(discount-expectedDiscount)<=1,
    'Discount does not equal native 10%: actual='+discount+' expected='+expectedDiscount);
  result.checks.push({step:'woo_automatic_coupon',code:coupons[0],subtotal,discount,expectedDiscount,total:Number(cart?.totals?.total||0),pass:true});
  save();
  console.log('AQUA_CART_PROMOTION_PASS='+JSON.stringify(result.checks.at(-1)));
 }catch(e){
  result.status='FAIL';result.error=String(e.message||e).slice(0,350);
  console.error('AQUA_CART_PROMOTION_FAIL='+result.error);
  process.exitCode=1;
 }finally{
  if(cartKey&&itemKey){
   try{
    const deleted=(await post('/api/cart/del',{cart_key:cartKey,item_key:itemKey})).data;
    const items=Array.isArray(deleted?.items)?deleted.items:Object.values(deleted?.items||{});
    assert.equal(items.length,0,'Disposable cart was not emptied');
    result.cleanup='PASS';console.log('AQUA_CART_CLEANUP=PASS');
   }catch(e){result.cleanup='FAIL';console.error('AQUA_CART_CLEANUP_FAIL='+String(e.message||e).slice(0,250));process.exitCode=1}
  }else{result.cleanup='NOT_POSSIBLE_NO_SESSION_KEY'}
  if(!process.exitCode)result.status='PASS';
  save();
 }
})();
