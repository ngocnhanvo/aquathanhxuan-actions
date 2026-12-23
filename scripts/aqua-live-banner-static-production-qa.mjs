import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const wp='https://admin.aquathanhxuan.com', site='https://aquathanhxuan.com';
const routes=['/','/trang-chu'];
const read=async url=>{const r=await fetch(url+(url.includes('?')?'&':'?')+'aqua_banner_qa='+Date.now(),{headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(25000)});assert.equal(r.status,200,url);return r};
const marker=await (await read(site+'/aquathanhxuan-staging-build.json')).json();
assert.equal(marker.target,'aquathanhxuan.com');
const table=async()=>await (await read(wp+'/wp-json/tablepress/v1/table/home_00')).json();
const before=await table();assert.equal(before.id,'home_00');assert.ok(before.items.length>1);
const browser=await chromium.launch({headless:true});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
try {
 const admin=await browser.newPage();
 await admin.goto(wp+'/wp-login.php',{waitUntil:'domcontentloaded'});
 assert.equal(new URL(admin.url()).origin,wp);
 await admin.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
 await admin.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
 await Promise.all([admin.waitForURL(u=>u.origin===wp&&u.pathname.startsWith('/wp-admin'),{timeout:40000}),admin.locator('#wp-submit').click()]);
 await admin.goto(wp+'/wp-admin/admin.php?page=tablepress&action=edit&table_id=home_00',{waitUntil:'domcontentloaded',timeout:50000});
 assert.equal(new URL(admin.url()).origin,wp);assert.equal(new URL(admin.url()).searchParams.get('table_id'),'home_00');
 await admin.waitForFunction(()=>Boolean(window.tp?.editor?.getData),null,{timeout:30000});
 const find=admin.getByRole('button',{name:/^(Save Changes|Lưu thay đổi)$/i}).or(admin.locator('input[type=submit][value="Save Changes"],#tablepress-button-save-changes')).filter({visible:true});
 assert.ok(await find.count()>0,'native Save Changes present');
 const saved=new Promise(resolve=>{
   const listener=r=>{if(r.request().method()==='POST'&&r.url().includes('admin-ajax.php')&&String(r.request().postData()||'').includes('tablepress_save_table')){admin.off('response',listener);resolve(r);}};
   admin.on('response',listener);
 });
 const start=Date.now();
 await find.first().click({timeout:15000});
 const response=await Promise.race([saved,pause(30000).then(()=>null)]);
 assert.ok(response&&response.status()===200,'native table save acknowledged');
 const after=await table();assert.deepEqual(after.items,before.items,'native no-op save preserves banner rows');
 console.log('NATIVE_SAVE_NO_CONTENT_CHANGE=PASS rows='+before.items.length);
 const publicPage=await browser.newPage({viewport:{width:1440,height:900}});
 let checked=false;
 for(let tries=0;tries<20;tries++){
   checked=true;
   for(const route of routes){
     const body=await(await read(site+route)).text();
     const hero=body.match(/<section[^>]+data-aqua-home-hero[\s\S]*?<\/section>/i)?.[0]||'';
     if(!hero.includes('/images/pages/aqua-live-v1-')||hero.includes('admin.aquathanhxuan.com/wp-content/uploads/')) checked=false;
   }
   if(checked)break;
   await pause(3000);
 }
 assert.ok(checked,'both public hero fragments must publish static local WebP');
 console.log('LIVE_BUILD_PUBLIC_STATIC_ROUTES=PASS elapsed_ms='+String(Date.now()-start));
 for(const route of routes){
   for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
     await publicPage.setViewportSize(viewport);
     await publicPage.goto(site+route+'?aqua_banner_qa='+Date.now(),{waitUntil:'domcontentloaded',timeout:30000});
     await publicPage.locator('[data-aqua-home-hero]').waitFor();
     const checks=await publicPage.evaluate(()=>{
       const hero=document.querySelector('[data-aqua-home-hero]');
       const attrs=['src','srcset','data-srcset','data-hero-src','data-hero-srcset'];
       const refs=[...hero.querySelectorAll('img,source')].flatMap(e=>attrs.map(a=>e.getAttribute(a)).filter(Boolean)).filter(v=>!v.startsWith('data:'));
       const sources=refs.flatMap(v=>v.split(',').map(x=>x.trim().split(/\s+/)[0]));
       const preload=[...document.querySelectorAll('link[rel=preload][as=image][imagesizes="100vw"]')].map(l=>l.getAttribute('href'));
       return {sources:[...new Set(sources)],preload,active:hero.querySelector('[data-hero-slide][data-active=true]')?.getAttribute('data-audience')};
     });
     assert.ok(checks.sources.length>2);
     assert.ok(checks.sources.every(x=>/^\/images\/pages\/aqua-live-v1-[a-f0-9]{64}-\d+w\.webp$/.test(x)));
     assert.ok(checks.preload.length>0&&checks.preload.every(x=>checks.sources.includes(x)));
     for(const src of checks.sources){
       const r=await publicPage.request.head(site+src,{timeout:15000});
       assert.equal(r.status(),200,'static '+src);
       assert.match(r.headers()['content-type']||'',/^image\/webp/i);
     }
     const active=publicPage.locator('[data-aqua-home-hero] [data-hero-slide][data-active=true] img');
     await active.waitFor({state:'visible',timeout:20000});
     await publicPage.waitForFunction(()=>{const img=document.querySelector('[data-aqua-home-hero] [data-hero-slide][data-active=true] img');return img&&img.complete&&img.naturalWidth>1&&img.currentSrc.includes('/images/pages/aqua-live-v1-')},{timeout:20000});
     if(viewport.width===1440){
       const slide=await publicPage.locator('[data-aqua-home-hero] [data-hero-slide]').evaluateAll(els=>els.findIndex(e=>e.dataset.active==='true'));
       await publicPage.locator('[data-aqua-home-hero] [data-hero-next]').click();
       await publicPage.waitForFunction(old=>[...document.querySelectorAll('[data-aqua-home-hero] [data-hero-slide]')].findIndex(e=>e.dataset.active==='true')!==old,slide,{timeout:10000});
     }
     console.log('LIVE_BANNER_BROWSER=PASS route='+route+' viewport='+viewport.width+' variants='+checks.sources.length+' preloads='+checks.preload.length);
   }
 }
 const end=await(await read(site+'/aquathanhxuan-staging-build.json')).json();
 assert.equal(end.release_id,marker.release_id);assert.equal(end.commit,marker.commit);
 console.log('FULL_BUILD_NOT_TRIGGERED=PASS');
}finally{await browser.close()}
