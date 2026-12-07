'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const host='https://admin.aquathanhxuan.io.vn';
const slugs=['chinh-sach-doi-tra-hang','gioi-thieu','dai-ly','khieu-nai','lien-he','privacy','terms','protectpolicy'];
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const page=await browser.newPage();
 try{
  assert(process.env.WP_ADMIN_USERNAME&&process.env.WP_ADMIN_PASSWORD,'CMS credentials unavailable');
  await page.goto(host+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:45000});
  if(await page.locator('#user_login').count()){
   await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
   await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
   await page.locator('#wp-submit').click();
  }
  await page.waitForURL(url=>url.pathname.startsWith('/wp-admin/'),{timeout:45000});
  const nonceRes=await page.request.get(host+'/wp-admin/admin-ajax.php?action=rest-nonce',{timeout:30000});
  assert.equal(nonceRes.status(),200,'REST nonce unavailable');
  const headers={'X-WP-Nonce':(await nonceRes.text()).trim(),'Cache-Control':'no-cache'};
  const origin=await page.request.get(host+'/wp-json/wp/v2/pages?per_page=100&status=publish&_fields=id,slug,title,acf,link',{timeout:30000});
  assert.equal(origin.status(),200,'Public WP Pages REST missing');
  const items=await origin.json();
  const sample=items.filter(x=>x.acf?.action).slice(0,5).map(x=>({id:x.id,slug:x.slug,acf:{action:x.acf.action,key:x.acf.key,product_lang:x.acf.product_lang}}));
  const requested=items.filter(x=>slugs.includes(x.slug)).map(x=>({id:x.id,slug:x.slug,acf:{action:x.acf?.action,key:x.acf?.key}}));
  console.log('SUPPORT_PUBLIC_PAGES='+JSON.stringify({existing:requested,sample}));
  const table=await page.request.get(host+'/wp-json/tablepress/v1/table/pub_aquafooterlinks',{timeout:30000});
  console.log('SUPPORT_FOOTER_TABLE='+JSON.stringify({status:table.status(),items:table.ok()?(await table.json()).items?.filter(i=>i.group==='support'):null}));
  await page.goto(host+'/wp-admin/post-new.php?post_type=page',{waitUntil:'domcontentloaded',timeout:45000});
  const controls=await page.evaluate(()=>({
   location:location.pathname,
   titleInput:!!document.querySelector('#title'),
   contentInput:!!document.querySelector('#content'),
   publishInput:!!document.querySelector('#publish'),
   acf:[...document.querySelectorAll('[data-name]')].filter(x=>['action','key','product_lang','cssmore'].includes(x.getAttribute('data-name'))).map(x=>({
    dataName:x.getAttribute('data-name'),
    dataKey:x.getAttribute('data-key'),
    inputNames:[...x.querySelectorAll('input,select,textarea')].map(n=>n.getAttribute('name')).filter(Boolean).slice(0,5),
    inputTypes:[...x.querySelectorAll('input,select,textarea')].map(n=>n.type||n.tagName).slice(0,5),
   })),
   restNonceAvailable:!!window.wpApiSettings?.nonce,
   restNonceMeta:!!document.querySelector('meta[name=wp-api-nonce]'),
   publishBox:document.querySelector('#post_status')?.value,
  }));
  console.log('SUPPORT_PAGE_EDITOR='+JSON.stringify(controls));
  await page.goto(host+'/wp-admin/admin.php?page=tablepress',{waitUntil:'domcontentloaded',timeout:45000});
  const legalTables=await page.evaluate(()=>[...document.querySelectorAll('#tablepress-all-tables tbody tr')].map(row=>({
    id:row.getAttribute('id')||'',
    title:row.querySelector('.row-title')?.textContent?.trim()||'',
    href:row.querySelector('.row-title')?.getAttribute('href')||''
  })).filter(x=>/Chính sách - (Chính sách bảo mật|Thỏa thuận sử dụng|Chính sách bảo vệ dữ liệu cá nhân)/i.test(x.title) ||
    /support_(privacy|terms|protectpolicy)/i.test(x.id+' '+x.href) || /(^|[^0-9])165([^0-9]|$)/.test(x.id+' '+x.href)));
  const legalRest={};
  for(const id of ['support_privacy','support_terms','support_protectpolicy','165']){
    const r=await page.request.get(host+'/wp-json/tablepress/v1/table/'+id+'?inspect='+Date.now(),{timeout:30000,failOnStatusCode:false});
    legalRest[id]={status:r.status(),data:r.status()===200?await r.json():null};
  }
  console.log('LEGAL_TABLE_ADMIN_INVENTORY='+JSON.stringify(legalTables));
  console.log('LEGAL_TABLE_REST_INVENTORY='+JSON.stringify(legalRest).slice(0,32000));
  const legalPages={};
  for(const status of ['publish','draft','pending','private','future','trash']){
    const r=await page.request.get(host+'/wp-json/wp/v2/pages?context=edit&status='+status+
      '&per_page=40&orderby=date&order=desc&_fields=id,slug,status,title,date,modified,acf,content',{headers,timeout:30000,failOnStatusCode:false});
    legalPages[status]={status:r.status(),rows:r.status()===200?(await r.json()).filter(x=>
      /privacy|terms|protectpolicy/i.test(String(x.slug||'')+' '+String(x.title?.raw||x.title?.rendered||''))):[]};
  }
  console.log('LEGAL_PAGE_REST_INVENTORY='+JSON.stringify(legalPages).slice(0,32000));
 }catch(e){console.error('SUPPORT_PREFLIGHT_FAIL='+e.stack);process.exitCode=1;}
 finally{await browser.close()}
})().catch(e=>{console.error('SUPPORT_PREFLIGHT_FATAL='+e.stack);process.exitCode=1;});
