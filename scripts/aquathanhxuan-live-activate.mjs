import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const wp='https://admin.aquathanhxuan.com';
const site='https://aquathanhxuan.com';
const expected=JSON.parse(await fs.readFile(process.argv[2],'utf8'));
assert.equal(expected.project,'aquathanhxuan.com');
assert.equal(expected.action,'enable-after-acceptance');
assert.match(expected.astro_sha,/^[0-9a-f]{40}$/);
assert.match(expected.release_id,/^[0-9]+\.[0-9]+$/);
if(!process.env.WP_ADMIN_USERNAME || !process.env.WP_ADMIN_PASSWORD) throw Error('Aqua WordPress admin credential unavailable');

async function publicGet(path){
 const res=await fetch(site+path,{redirect:'error',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(20000)});
 assert.equal(res.status,200,'public preflight '+path);
 return res;
}
const marker=await (await publicGet('/aquathanhxuan-staging-build.json?live-readiness='+Date.now())).json();
assert.equal(marker.branch,'master');
assert.equal(marker.target,'aquathanhxuan.com');
assert.equal(marker.commit,expected.astro_sha);
assert.equal(marker.release_id,expected.release_id);
const manifest=await (await publicGet('/data/aqua-live-mounts.json')).json();
assert.equal(manifest.format,2);
for(const route of ['/','/trang-chu']){
 const body=await (await publicGet(route)).text();
 assert.ok(manifest.mounts[route].some(m=>m.dependencies.includes('tool_home02products')));
 assert.match(body,/data-tablepress-preview="home_02"/,route+' has the public Astro component');
}
await publicGet('/san-pham');
const products=await (await publicGet('/api/products')).json();
assert.ok(products.ok===true&&Array.isArray(products.data)&&products.data.length>0,'SSR product API');
console.log('AQUA_LIVE_BUILD_PRODUCTION_BASELINE=PASS marker, both pages and product API');

const path='/wp-admin/options-general.php?page=aqua-live-build';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(25000);
 await page.goto(wp+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:35000});
 assert.equal(new URL(page.url()).origin,wp,'Aqua admin login origin');
 await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
 await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
 await Promise.all([
   page.waitForURL(u=>u.origin===wp&&u.pathname.startsWith('/wp-admin'),{timeout:40000}),
   page.locator('#wp-submit').click()
 ]);
 const settings=async()=>{
   const response=await page.goto(wp+path,{waitUntil:'domcontentloaded',timeout:35000});
   assert.equal(response?.status(),200,'Live Build admin settings read');
   assert.equal(new URL(page.url()).origin,wp);
   assert.equal(new URL(page.url()).searchParams.get('page'),'aqua-live-build');
   const field=page.locator('input[type="checkbox"][name="aqua_live_build_enabled"]');
   assert.equal(await field.count(),1,'single native Live Build WordPress toggle');
   return field;
 };
 const field=await settings();
 if(!(await field.isChecked())){
   await field.check();
   const form=field.locator('xpath=ancestor::form[1]');
   assert.equal(new URL(await form.getAttribute('action'),page.url()).origin,wp);
   assert.equal(new URL(await form.getAttribute('action'),page.url()).pathname,'/wp-admin/options.php');
   await Promise.all([
     page.waitForURL(u=>u.origin===wp&&u.searchParams.get('page')==='aqua-live-build'&&u.searchParams.get('settings-updated')==='true',{timeout:35000}),
     form.locator('#submit').click(),
   ]);
 }
 assert.equal(await (await settings()).isChecked(),true,'persisted WordPress Live Build toggle');
 console.log('AQUA_LIVE_BUILD_PRODUCTION_ENABLED=PASS verified after fresh admin read');
}finally{await browser.close();}
