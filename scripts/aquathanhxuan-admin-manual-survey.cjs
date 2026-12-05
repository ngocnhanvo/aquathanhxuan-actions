'use strict';
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const WP = String(process.env.WP_URL || 'https://admin.aquathanhxuan.io.vn').replace(/\/$/, '');
const USER = process.env.WP_ADMIN_USERNAME;
const PASS = process.env.WP_ADMIN_PASSWORD;
const OUT = path.resolve('artifacts/admin-manual-survey');
if (!USER || !PASS) throw new Error('Missing WordPress admin credentials in GitHub Secrets');
fs.mkdirSync(OUT, { recursive: true });
const result = { capturedAt: new Date().toISOString(), baseUrl: WP, screens: [], menu: [], errors: [] };
let browser;
const pause=ms=>new Promise(ok=>setTimeout(ok,ms));
function safePath(url){
  try {const u=new URL(url,WP); if(u.origin!==new URL(WP).origin)return '';
  const q=new URLSearchParams();for(const k of ['post_type','taxonomy','page','tab'])if(u.searchParams.has(k))q.set(k,u.searchParams.get(k));
  return u.pathname+(q.toString()?'?'+q:'');}catch{return '';}
}
async function mask(page){
  await page.evaluate(()=>{
    document.querySelectorAll('input,textarea').forEach(el=>{
      const type=(el.getAttribute('type')||'text').toLowerCase();
      if(['hidden','submit','button','reset','checkbox','radio','file'].includes(type))return;
      if(el.value){
        if(type==='email'||/email/i.test(el.name||''))el.value='vi-du@example.com';
        else if(type==='password')el.value='';
        else if(/post_title|title/i.test(el.id||el.name||''))return;
        else el.value='Thông tin minh họa';
      }
    });
    document.querySelectorAll('textarea').forEach(el=>{if(el.value)el.value='Nội dung minh họa đã được ẩn';});
  }).catch(()=>{});
  const css=[
    '#wpadminbar #wp-admin-bar-my-account,#wpadminbar #wp-admin-bar-user-info,#wp-admin-bar-my-sites,',
    '.user-email,.user-login,.user-url,.column-email,.column-username,.column-name,.column-last_login,',
    'table.wp-list-table tbody td,.wp-list-table tbody th.check-column ~ td,',
    '.woocommerce-settings-table input[type="text"],.woocommerce-settings-table input[type="email"],',
    '.woocommerce-settings-table input[type="password"],.wp-mail-smtp input:not([type="checkbox"]),',
    '.fluent-smtp input:not([type="checkbox"]),.mailpoet-form input:not([type="checkbox"]),',
    '.smtp-password,.smtp-username,.api-key,.form-table input[type="password"]{filter:blur(8px)!important}',
    '.notice,.update-nag{display:none!important}'
  ].join('\n');
  await page.addStyleTag({content:css}).catch(()=>{});
}
async function capture(page,key,route,extra={}){
  try{
    const u=new URL(route,WP+'/wp-admin/');if(u.origin!==new URL(WP).origin)throw Error('Foreign origin');
    const resp=await page.goto(u.toString(),{waitUntil:'domcontentloaded',timeout:30000});
    await pause(1200);
    if(page.url().includes('/wp-login.php'))throw Error('Redirected to login');
    await mask(page);
    const file=key+'.png';await page.screenshot({path:path.join(OUT,file),fullPage:false,animations:'disabled',timeout:20000});
    const info=await page.evaluate(()=>({
      heading:(document.querySelector('h1.wp-heading-inline,h1')?.innerText||'').trim().slice(0,80),
      subHeadings:[...document.querySelectorAll('h2,h3')].map(n=>(n.innerText||'').trim().slice(0,65)).filter(Boolean).slice(0,18),
      buttons:[...document.querySelectorAll('button,a.button,input[type=submit]')].map(n=>(n.innerText||n.value||n.getAttribute('aria-label')||'').trim().slice(0,55)).filter(Boolean).slice(0,28),
      tabs:[...document.querySelectorAll('.nav-tab,.wp-submenu a,.woocommerce-settings-navigation a,.product_data_tabs a')].map(n=>(n.innerText||'').trim().slice(0,45)).filter(Boolean).slice(0,35),
      labels:[...document.querySelectorAll('label,th[scope=row]')].map(n=>(n.innerText||'').trim().slice(0,60)).filter(Boolean).slice(0,35),
      documentTitle:document.title.slice(0,100)
    }));
    const item={key,file,path:safePath(u.toString()),status:resp?.status()||0,...info,...extra};result.screens.push(item);
    console.log('MANUAL_SCREEN '+JSON.stringify({key,path:item.path,status:item.status,heading:item.heading}));
    return true;
  }catch(e){result.errors.push({key,path:safePath(route),error:String(e.message).slice(0,170)});console.log('MANUAL_SCREEN_ERROR '+key+' '+String(e.message).slice(0,160));return false;}
}
(async()=>{
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1400,height:900},deviceScaleFactor:1,locale:'vi-VN'});
  const page=await context.newPage();
  await page.goto(WP+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:40000});
  await page.screenshot({path:path.join(OUT,'00-login.png'),fullPage:false});
  result.screens.push({key:'00-login',file:'00-login.png',path:'/wp-login.php',heading:'Đăng nhập WordPress',status:200});
  if(await page.locator('#user_login').count()){
    await page.locator('#user_login').fill(USER);
    await page.locator('#user_pass').fill(PASS);
    await Promise.all([
      page.waitForURL(u=>u.pathname.startsWith('/wp-admin/'),{waitUntil:'domcontentloaded',timeout:45000}),
      page.locator('#wp-submit').click()
    ]);
  }
  if(!page.url().includes('/wp-admin/'))throw Error('WORDPRESS_LOGIN_FAILED');
  console.log('MANUAL_LOGIN=PASS');
  await context.route('**/*',async route=>{
    const req=route.request();
    if(!['GET','HEAD'].includes(req.method())){console.log('MANUAL_BLOCKED_NON_GET '+req.method()+' '+safePath(req.url()));return route.abort('blockedbyclient');}
    return route.continue();
  });
  await capture(page,'01-dashboard','/wp-admin/index.php');
  result.menu=await page.evaluate(()=>Array.from(document.querySelectorAll('#adminmenu li.menu-top')).map(li=>({
    title:(li.querySelector('a.menu-top .wp-menu-name')?.innerText||'').trim().slice(0,60),
    href:li.querySelector('a.menu-top')?.getAttribute('href')||'',
    children:Array.from(li.querySelectorAll('.wp-submenu a')).map(a=>({title:(a.innerText||'').trim().slice(0,55),href:a.getAttribute('href')||''}))
  })).filter(e=>e.title));
  console.log('MANUAL_MENU '+JSON.stringify(result.menu).slice(0,12000));
  await capture(page,'02-users-list','/wp-admin/users.php');
  await capture(page,'03-users-new','/wp-admin/user-new.php');
  await capture(page,'04-profile','/wp-admin/profile.php');
  const passwordHeading=page.locator('h2').filter({hasText:/Quản lý tài khoản|Account Management/i}).first();
  if(await passwordHeading.count()){
    await passwordHeading.scrollIntoViewIfNeeded().catch(()=>{});
    await mask(page);
    await page.screenshot({path:path.join(OUT,'04b-profile-password.png'),fullPage:false});
    result.screens.push({key:'04b-profile-password',file:'04b-profile-password.png',path:'/wp-admin/profile.php',heading:'Quản lý tài khoản - mật khẩu',status:200});
  }
  await capture(page,'05-products-list','/wp-admin/edit.php?post_type=product');
  const productEdit=await page.locator('table.wp-list-table tbody tr a.row-title').first().getAttribute('href').catch(()=>null);
  await capture(page,'06-product-categories','/wp-admin/edit-tags.php?taxonomy=product_cat&post_type=product');
  if(productEdit){
    const u=new URL(productEdit,WP+'/wp-admin/');
    if(u.origin===new URL(WP).origin&&u.pathname.endsWith('/post.php')){
      await capture(page,'07-product-edit-general',u.toString());
      // WooCommerce Product data is a collapsible WordPress meta box.
      // Expand it strictly in the browser DOM for screenshots; no POST/save.
      await page.evaluate(()=>{
        const box=document.querySelector('#woocommerce-product-data');
        if(!box)return;
        box.classList.remove('closed');
        const inside=box.querySelector('.inside');if(inside)inside.style.setProperty('display','block','important');
        const general=box.querySelector('#general_product_data');if(general)general.style.setProperty('display','block','important');
      });
      await pause(700);
      const productPanel=page.locator('#woocommerce-product-data');
      if(await productPanel.count()){
        await productPanel.scrollIntoViewIfNeeded().catch(()=>{});
        await mask(page);
        await page.screenshot({path:path.join(OUT,'07b-product-data-general.png'),fullPage:false});
        result.screens.push({key:'07b-product-data-general',file:'07b-product-data-general.png',
          path:'/wp-admin/post.php?action=edit&post_type=product',heading:'Dữ liệu sản phẩm - chung',status:200});
      }
      const tabs=[['08-product-edit-inventory','li.inventory_options a'],['09-product-edit-shipping','li.shipping_options a'],['10-product-edit-attributes','li.attribute_options a']];
      for(const [key,selector]of tabs){
        const el=page.locator(selector).first();if(!(await el.count()))continue;
        await el.click({timeout:5000}).catch(()=>{});await pause(400);
        await page.evaluate(key=>{
          const box=document.querySelector('#woocommerce-product-data');
          if(!box)return;
          box.classList.remove('closed');
          const inside=box.querySelector('.inside');if(inside)inside.style.setProperty('display','block','important');
          const id=key.startsWith('08')?'#inventory_product_data':key.startsWith('09')?'#shipping_product_data':'#attribute_product_data';
          const panel=box.querySelector(id);if(panel)panel.style.setProperty('display','block','important');
        },key);
        await page.locator('#woocommerce-product-data').scrollIntoViewIfNeeded().catch(()=>{});
        await mask(page);
        await page.screenshot({path:path.join(OUT,key+'.png'),fullPage:false});
        result.screens.push({key,file:key+'.png',path:'/wp-admin/post.php?action=edit&post_type=product',heading:key,status:200});
      }
    }
  }
  await capture(page,'11-pages-list','/wp-admin/edit.php?post_type=page');
  const pageEdit=await page.locator('table.wp-list-table tbody tr a.row-title').first().getAttribute('href').catch(()=>null);
  if(pageEdit){const u=new URL(pageEdit,WP+'/wp-admin/');if(u.origin===new URL(WP).origin&&u.pathname.endsWith('/post.php'))await capture(page,'12-page-edit',u.toString());}
  await capture(page,'20-page-visual-builder','/wp-admin/edit.php?post_type=page&page=esc-visual-builder');
  await capture(page,'21-esc-tables','/wp-admin/admin.php?page=tablepress');
  await capture(page,'13-build-website','/wp-admin/admin.php?page=vcs-build-trigger');
  await capture(page,'14-woocommerce-email','/wp-admin/admin.php?page=wc-settings&tab=email');
  const settingsButton=await page.locator('a.button').filter({hasText:'Cài đặt'}).first().getAttribute('href').catch(()=>null);
  if(settingsButton){
    const buttonUrl=new URL(settingsButton,WP+'/wp-admin/');
    if(buttonUrl.origin===new URL(WP).origin && buttonUrl.pathname.startsWith('/wp-admin/')){
      await capture(page,'22-woocommerce-email-template',buttonUrl.toString());
    }
  }
  let emailIndex=15;const seen=new Set();
  for(const menu of result.menu){
    for(const m of [{title:menu.title,href:menu.href},...menu.children]){
      if(!/email|mail|smtp|thư điện tử|hộp thư|thư điện/i.test(m.title+' '+m.href))continue;
      if(emailIndex>21)break;
      const u=new URL(m.href,WP+'/wp-admin/');
      if(u.origin!==new URL(WP).origin||!u.pathname.startsWith('/wp-admin/')||seen.has(u.toString()))continue;
      if(/action=send|test|log|delete|bulk|import|export|nonce|token|api_key/i.test(u.search))continue;
      seen.add(u.toString());const key=String(emailIndex++).padStart(2,'0')+'-email-menu';
      await capture(page,key,u.toString(),{menuTitle:m.title});
      if(u.searchParams.get('page')==='wp-mail-smtp'){
        await page.evaluate(()=>{
          const candidates=[...document.querySelectorAll('h2,h3,h4,label')];
          const target=candidates.find(n=>/Kết nối chính|Primary Connection|Email gửi|From Email/i.test(n.innerText||''));
          if(target)target.scrollIntoView({block:'start'});
        }).catch(()=>{});
        await pause(400);await mask(page);
        await page.screenshot({path:path.join(OUT,'15b-smtp-settings.png'),fullPage:false});
        result.screens.push({key:'15b-smtp-settings',file:'15b-smtp-settings.png',path:'/wp-admin/admin.php?page=wp-mail-smtp',heading:'WP Mail SMTP - cài đặt chi tiết',status:200});
      }
    }
  }
  fs.writeFileSync(path.join(OUT,'survey.json'),JSON.stringify(result,null,2));
  console.log('MANUAL_SURVEY_COMPLETE screens='+result.screens.length+' errors='+result.errors.length);
  await browser.close();
})().catch(e=>{
  console.error('MANUAL_SURVEY_ERROR='+String(e.message).slice(0,300));
  fs.writeFileSync(path.join(OUT,'survey.json'),JSON.stringify(result,null,2));
  if(browser)browser.close().catch(()=>{});
  process.exitCode=1;
});