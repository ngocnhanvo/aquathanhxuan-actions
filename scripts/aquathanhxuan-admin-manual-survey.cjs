'use strict';
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const WP = String(process.env.WP_URL || 'https://admin.aquathanhxuan.io.vn').replace(/\/$/, '');
const USER = process.env.WP_ADMIN_USERNAME;
const PASS = process.env.WP_ADMIN_PASSWORD;
const OUT = path.resolve('artifacts/admin-manual-survey');
const requestConfig = JSON.parse(fs.readFileSync('qa-requests/admin-manual-survey.json','utf8'));
const selectionOnly = requestConfig.focused_test === 'selection_skeleton';
const compactToolbarOnly = requestConfig.focused_test === 'compact_toolbar';
const itemParentSectionOnly = requestConfig.focused_test === 'item_parent_section';
const unsupportedItemOnly = requestConfig.focused_test === 'unsupported_item';
const editableTextOutlineOnly = requestConfig.focused_test === 'editable_text_outline';
const footerSaveRestoreOnly = requestConfig.focused_test === 'footer_copy_save_restore';
const footerCopyOnly = requestConfig.focused_test === 'footer_copy_fields' || footerSaveRestoreOnly;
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
  if(!selectionOnly&&!compactToolbarOnly&&!itemParentSectionOnly&&!unsupportedItemOnly&&!editableTextOutlineOnly&&!footerCopyOnly){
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
  await capture(page,'05b-product-new','/wp-admin/post-new.php?post_type=product');
  await capture(page,'05-products-list','/wp-admin/edit.php?post_type=product');
  const productEdit=await page.locator('table.wp-list-table tbody tr a.row-title').first().getAttribute('href').catch(()=>null);
  await capture(page,'06-product-categories','/wp-admin/edit-tags.php?taxonomy=product_cat&post_type=product');
  if(productEdit){
    const u=new URL(productEdit,WP+'/wp-admin/');
    if(u.origin===new URL(WP).origin&&u.pathname.endsWith('/post.php')){
      await capture(page,'07-product-edit-general',u.toString());
      // Screenshot the genuine product-category checkboxes in the existing edit form.
      const categoryBox=page.locator('#product_catdiv').first();
      if(await categoryBox.count()){
        await categoryBox.scrollIntoViewIfNeeded().catch(()=>{});
        await mask(page);
        await page.screenshot({path:path.join(OUT,'07c-product-category-assign.png'),fullPage:false,animations:'disabled'});
        result.screens.push({key:'07c-product-category-assign',file:'07c-product-category-assign.png',path:safePath(page.url()),heading:'Chọn danh mục khi sửa sản phẩm',status:200});
      }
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
  }

  // Screens for the customer-facing Visual Builder guide. Never save CMS data.
  // The preview can use admin-ajax POST for read-only bootstrap; avoid blocking
  // those requests, but intercept all known editing, product and order writes.
  await context.unroute('**/*');
  const risky = url => ['/wp-json/cocart/','/wp-json/wc/','/api/cart/'].some(part=>url.includes(part)) || (url.includes('/wp-json/esc-builder/v1/') && ['save','insert','delete','swap','update'].some(part=>url.includes('/'+part)));
  // Only the one narrowly scoped Footer-copy field and two exact test values
  // may be written during the explicit save/restore QA mode.
  const footerSafeWrites=new Set();
  let footerSaveRequests=0;
  await context.route('**/*', route=>{
    const req=route.request();
    if (!['GET','HEAD'].includes(req.method()) && risky(req.url())){
      let authorized=false;
      if(footerSaveRestoreOnly && req.method()==='POST' &&
          req.url().split('?')[0]===WP+'/wp-json/esc-builder/v1/save-footer-info'){
        let body=null;
        try{body=req.postDataJSON()}catch{}
        authorized=body?.field==='footer_copyright_prefix' &&
          typeof body.value==='string' &&
          footerSafeWrites.has(body.value) && footerSaveRequests<4;
      }
      if(authorized){++footerSaveRequests;return route.continue();}
      return route.abort('blockedbyclient');
    }
    return route.continue();
  });
  const captureState = async (key, heading) => {
    await mask(page);
    await page.screenshot({path:path.join(OUT,key+'.png'),fullPage:false,animations:'disabled',timeout:25000});
    const meta={key,file:key+'.png',path:safePath(page.url()),heading,status:200};
    result.screens.push(meta);
    console.log('MANUAL_SCREEN '+JSON.stringify(meta));
  };
  try {
    await page.goto(WP+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82454',
      {waitUntil:'domcontentloaded',timeout:45000});
    const preview=page.frameLocator('#esc-vb-frame');
    const hero=preview.locator('[data-aqua-home-hero]').first();
    const sale=preview.locator('[data-aqua-home-sale]').first();

    if(footerCopyOnly){
      const footer=preview.locator('#footer-contact');
      await footer.waitFor({state:'visible',timeout:120000});
      const cmsProjection=await page.evaluate(async()=>{
        const response=await fetch('/wp-json/wp/v2/thong-tin-chung?status=publish&per_page=100&_fields=id,esc_footer_copy',{
          credentials:'same-origin',cache:'no-store'
        });
        const body=await response.json().catch(()=>null);
        const required=['footer_title_featured','footer_title_support',
          'footer_title_contact','footer_label_address','footer_label_phone',
          'footer_label_email','footer_tagline','footer_copyright_prefix'];
        const items=Array.isArray(body)?body:[];
        return {status:response.status,count:items.length,
          dataKeys:items[0]?Object.keys(items[0]):[],
          copyKeys:items[0]?.esc_footer_copy?Object.keys(items[0].esc_footer_copy):[],
          missing:required.filter(key=>!items.some(item=>
            typeof item?.esc_footer_copy?.[key]==='string'&&
            item.esc_footer_copy[key].trim().length>0)),
          complete:items.some(item=>required.every(key=>
            typeof item?.esc_footer_copy?.[key]==='string'&&
            item.esc_footer_copy[key].trim().length>0))};
      });
      if(cmsProjection.status!==200||!cmsProjection.complete)
        throw Error('WordPress Info REST copy projection missing: '+JSON.stringify(cmsProjection));
      console.log('MANUAL_BUILDER_FOOTER_REST=PASS '+JSON.stringify(cmsProjection));
      const fields=[
        'footer_title_featured','footer_title_support','footer_title_contact',
        'footer_label_address','footer_label_phone','footer_label_email',
        'footer_tagline','footer_copyright_prefix','tencongty'
      ];
      const evidence=[];
      for(const field of fields){
        const selected=footer.locator('[data-esc-vb-footer-field="'+field+'"]').first();
        await selected.waitFor({state:'visible',timeout:30000});
        const original=(await selected.textContent()||'').trim();
        if(!original)throw Error('Empty actual Footer copy: '+field);
        await selected.click({timeout:25000});
        await page.locator('#esc-vb-selection-skeleton').waitFor({state:'hidden',timeout:45000});
        try {
          await page.waitForFunction(expected=>{
            const pane=document.querySelector('#esc-vb-footer-editor');
            const input=document.querySelector('#esc-vb-footer-value');
            return Boolean(pane?.getClientRects().length)&&
              Boolean(input)&&!input.disabled&&input.value.trim()===expected;
          },original,{timeout:18000});
        } catch(error) {
          const diagnostic=await page.evaluate(expected=>{
            const panel=document.querySelector('#esc-vb-footer-editor');
            const input=document.querySelector('#esc-vb-footer-value');
            return {panelVisible:Boolean(panel?.getClientRects().length),
              inputEnabled:Boolean(input)&&!input.disabled,
              currentLength:input?.value.trim().length??null,
              expectedLength:expected.length,
              sourceMatchesVisible:input?.value.trim()===expected,
              caption:(document.querySelector('#esc-vb-footer-caption')?.textContent||'').trim().slice(0,80)};
          },original);
          throw Error('Footer field '+field+' editor readback mismatch: '+JSON.stringify(diagnostic));
        }
        if(field==='footer_tagline'){
          // Match the actual canonical WordPress Info record. A content editor
          // must not enforce a fixed slogan or overwrite customer copy.
          const source=await page.evaluate(async()=>{
            const res=await fetch('/wp-json/wp/v2/thong-tin-chung?status=publish&per_page=100&_fields=id,esc_footer_copy',{credentials:'same-origin',cache:'no-store'});
            const records=await res.json().catch(()=>[]);
            return {status:res.status,count:Array.isArray(records)?records.length:0,
              value:Array.isArray(records)?records[0]?.esc_footer_copy?.footer_tagline:null};
          });
          if(source.status!==200||source.count!==1||source.value!==original)
            throw Error('Footer tagline differs from WordPress Info source');
          console.log('MANUAL_BUILDER_FOOTER_TAGLINE_PARITY=PASS '+JSON.stringify({
            matchesWordPressInfo:true,textLength:original.length
          }));
        }
        await footer.locator('[data-esc-vb-text-selected][data-esc-vb-footer-field="'+field+'"]')
          .first().waitFor({state:'visible',timeout:30000});
        const selectedStyle=await selected.evaluate(node=>{
          const style=getComputedStyle(node);
          return {selected:node.hasAttribute('data-esc-vb-text-selected'),
            outlineStyle:style.outlineStyle,outlineColor:style.outlineColor,
            selectedCount:document.querySelectorAll('#footer-contact [data-esc-vb-text-selected]').length};
        });
        if(!selectedStyle.selected||selectedStyle.outlineStyle!=='dashed'||
           selectedStyle.outlineColor!=='rgb(37, 99, 235)'||selectedStyle.selectedCount!==1)
          throw Error('Wrong Footer field selection '+field+': '+JSON.stringify(selectedStyle));
        evidence.push({field,source:'WordPress Info',selected:true,editor:true,outline:'blue dashed'});
        console.log('MANUAL_BUILDER_FOOTER_FIELD=PASS '+JSON.stringify(evidence.at(-1)));
      }
      // Draft writes only to Preview. The Cancel button must restore the exact
      // previous public wording with no WordPress Save request.
      const title=footer.locator('[data-esc-vb-footer-field="footer_title_featured"]').first();
      await title.click({timeout:25000});
      await page.locator('#esc-vb-selection-skeleton').waitFor({state:'hidden',timeout:45000});
      const original=(await title.textContent()||'').trim();
      const draft='QA nháp Footer không lưu WordPress';
      await page.locator('#esc-vb-footer-value').fill(draft);
      await page.waitForTimeout(200);
      const typed=(await title.textContent()||'').trim();
      if(typed!==draft)throw Error('Footer draft does not update preview: '+typed);
      await page.locator('#esc-vb-footer-editor button').filter({hasText:'Hủy thay đổi'}).click();
      await page.waitForTimeout(150);
      const restored=(await title.textContent()||'').trim();
      if(restored!==original)throw Error('Footer draft cancel mismatch: '+restored);
      console.log('MANUAL_BUILDER_FOOTER_DRAFT=PASS '+JSON.stringify({restored:true,noWordPressSave:true}));
      // Published native Footer links retain their original ESC Table owner;
      // the new WordPress Info fields must not absorb link label editing.
      const link=footer.locator('[data-esc-source-table="pub_aquafooterlinks"] [data-esc-builder-cell-row][data-esc-builder-cell-field="label"]').first();
      await link.waitFor({state:'visible',timeout:30000});
      await link.click({timeout:25000});
      await page.locator('#esc-vb-selection-skeleton').waitFor({state:'hidden',timeout:45000});
      await page.locator('#esc-vb-text-editor').waitFor({state:'visible',timeout:45000});
      const native=(await page.locator('#esc-vb-edit-caption').textContent()||'').trim();
      if(!native.includes('pub_aquafooterlinks'))
        throw Error('Native Footer link source mismatch: '+native);
      console.log('MANUAL_BUILDER_FOOTER_LINK=PASS '+JSON.stringify({owner:'pub_aquafooterlinks',textEditor:true}));
      if(footerSaveRestoreOnly){
        const field='footer_copyright_prefix';
        const target=footer.locator('[data-esc-vb-footer-field="'+field+'"]').first();
        const textarea=page.locator('#esc-vb-footer-value');
        const saveButton=page.locator('#esc-vb-footer-editor button').filter({hasText:'Lưu WordPress'}).first();
        const cancelButton=page.locator('#esc-vb-footer-editor button').filter({hasText:'Hủy thay đổi'});
        const readCMS=async()=>page.evaluate(async()=>{
          const response=await fetch('/wp-json/wp/v2/thong-tin-chung?status=publish&per_page=100&_fields=id,esc_footer_copy',{
            credentials:'same-origin',cache:'no-store'
          });
          if(!response.ok)throw Error('Footer REST readback HTTP '+response.status);
          const body=await response.json();
          if(!Array.isArray(body)||body.length!==1||!body[0]?.esc_footer_copy)
            throw Error('Footer Info REST source missing or ambiguous');
          return {id:body[0].id,copy:body[0].esc_footer_copy};
        });
        const baseline=await readCMS();
        const original=baseline.copy[field];
        if(typeof original!=='string'||!original.trim()||original.length>430)
          throw Error('Unsafe Footer original: refusing controlled write');
        const modified=original+' · QA';
        footerSafeWrites.add(original);
        footerSafeWrites.add(modified);
        const copyEquals=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
        const saveAndVerify=async(value)=>{
          const before=await readCMS();
          if(before.id!==baseline.id)throw Error('WordPress Info owner switched');
          if(before.copy[field]===value)return;
          if(await cancelButton.isVisible().catch(()=>false) &&
             await cancelButton.isEnabled().catch(()=>false))
            await cancelButton.click();
          await target.click({timeout:25000});
          await page.locator('#esc-vb-selection-skeleton').waitFor({state:'hidden',timeout:45000});
          await page.waitForFunction(expected=>{
            const pane=document.querySelector('#esc-vb-footer-editor');
            const el=document.querySelector('#esc-vb-footer-value');
            return Boolean(pane?.getClientRects().length)&&!!el&&!el.disabled&&
              el.value.trim()===expected;
          },before.copy[field],{timeout:25000});
          await textarea.fill(value);
          await saveButton.click({timeout:25000});
          try{
            await page.waitForFunction(expected=>{
              const input=document.querySelector('#esc-vb-footer-value');
              const text=document.querySelector('#esc-vb-footer-editor [role=status]')?.textContent||'';
              return input?.value.trim()===expected&&/đã lưu WordPress|WordPress đã lưu/i.test(text);
            },value,{timeout:12000});
          }catch(error){
            const diag=await page.evaluate(()=>({
              status:document.querySelector('#esc-vb-footer-editor [role=status]')?.textContent?.slice(0,300),
              input:document.querySelector('#esc-vb-footer-value')?.value?.slice(0,100),
              saveDisabled:[...document.querySelectorAll('#esc-vb-footer-editor button')]
                .filter(x=>x.textContent?.includes('Lưu WordPress')).map(x=>x.disabled)
            }));
            const readback=await readCMS();
            console.log('MANUAL_BUILDER_FOOTER_SAVE_DIAGNOSTIC '+JSON.stringify({
              status:diag.status,input:diag.input,saveDisabled:diag.saveDisabled,
              actualCopy:readback.copy[field],expectedValue:value,
              saveRequests:footerSaveRequests
            }));
            if(readback.copy[field]!==value)throw error;
          }
          for(let attempt=0;attempt<5;attempt++){
            const readback=await readCMS();
            if(readback.id===baseline.id && readback.copy[field]===value)return;
            await pause(800);
          }
          throw Error('Footer REST readback mismatch after Save');
        };
        let writeError=null;
        try{
          await saveAndVerify(modified);
          const changed=await readCMS();
          if(!copyEquals(
              Object.fromEntries(Object.entries(changed.copy).filter(([k])=>k!==field)),
              Object.fromEntries(Object.entries(baseline.copy).filter(([k])=>k!==field))
          ))throw Error('Unrelated Footer copy changed during controlled Save');
          console.log('MANUAL_BUILDER_FOOTER_SAVE_READBACK=PASS '+JSON.stringify({
            field,scoped:true,changed:true,restored:false
          }));
        }catch(error){
          writeError=error;
          console.log('MANUAL_BUILDER_FOOTER_SAVE_CHECK_ERROR '+String(error.message).slice(0,170));
        }finally{
          // Do not leave a temporary label in production, even if the test failed.
          let cleanupError=null;
          for(let attempt=0;attempt<3;attempt++){
            try{
              const state=await readCMS();
              if(state.id!==baseline.id)throw Error('Info owner changed before cleanup');
              if(state.copy[field]!==original)await saveAndVerify(original);
              const restored=await readCMS();
              if(restored.id!==baseline.id||!copyEquals(restored.copy,baseline.copy))
                throw Error('Footer cleanup mismatched original WordPress copy');
              cleanupError=null;
              break;
            }catch(error){
              cleanupError=error;
              await pause(1000);
            }
          }
          if(cleanupError){
            console.error('MANUAL_BUILDER_FOOTER_CLEANUP_FAILED '+String(cleanupError.message).slice(0,170));
            throw Error('FOOTER_CLEANUP_FAILED: '+String(cleanupError.message).slice(0,170));
          }
          console.log('MANUAL_BUILDER_FOOTER_RESTORE=PASS '+JSON.stringify({
            field,unchangedOtherFields:true,originalRestored:true,cleanupRemaining:0
          }));
        }
        if(writeError)throw writeError;
      }
      await captureState('20l-footer-cms-fields','Visual Builder - sửa tiêu đề và chữ Footer');
      console.log('MANUAL_SURVEY_COMPLETE screens='+result.screens.length+' errors='+result.errors.length);
      await browser.close();
      return;
    }

    if(editableTextOutlineOnly){
      const home06=preview.locator('[data-tablepress-preview="home_06"]').first();
      await home06.waitFor({state:'visible',timeout:120000});
      const title=home06.locator('[data-esc-builder-cell-row][data-esc-builder-cell-field="title"]').first();
      const button=home06.locator('[data-esc-builder-cell-row][data-esc-builder-cell-field="button_label"]').first();
      const readonly=home06.locator('.aqua-substrate-catalog__tab').first();
      for(const [field,target] of [['title',title],['button_label',button]]){
        await target.waitFor({state:'visible',timeout:30000});
        await target.click({timeout:25000});
        await home06.locator('[data-esc-vb-text-selected][data-esc-builder-cell-field="'+field+'"]').first()
          .waitFor({state:'visible',timeout:45000});
        // The confirmation marker can arrive before the right-panel skeleton
        // finishes its transition. Wait for the whole inspector to become
        // interactive, not only the first stale visible editor from a prior item.
        await page.locator('#esc-vb-selection-skeleton').waitFor({state:'hidden',timeout:45000});
        await page.locator('#esc-vb-text-editor').waitFor({state:'visible',timeout:45000});
        const selection=await target.evaluate(node=>{
          const style=getComputedStyle(node);
          return {
            marked:node.hasAttribute('data-esc-vb-text-selected'),
            outlineStyle:style.outlineStyle,
            outlineColor:style.outlineColor,
            markers:document.querySelectorAll('[data-esc-vb-text-selected]').length,
            readonlyMarkers:document.querySelectorAll('[data-esc-vb-item-selected]').length
          };
        });
        const inspector=await page.evaluate(()=>({
          caption:(document.querySelector('#esc-vb-edit-caption')?.textContent||'').trim(),
          selectedField:(document.querySelector('#esc-vb-edit-row')?.selectedOptions[0]?.textContent||'').trim(),
          editorVisible:Boolean(document.querySelector('#esc-vb-text-editor')?.getClientRects().length)
        }));
        if(!selection.marked||selection.outlineStyle!=='dashed'||
           selection.outlineColor!=='rgb(37, 99, 235)'||selection.markers!==1||
           !inspector.caption.includes('home_06')||!inspector.editorVisible||
           !inspector.selectedField.includes(field==='title'?'Tiêu đề':'button_label')){
          throw new Error('Editable home_06 '+field+' border mismatch: '+
            JSON.stringify({selection,inspector}));
        }
        console.log('MANUAL_BUILDER_BLUE_TEXT_OUTLINE=PASS '+JSON.stringify({field,selection,inspector}));
      }
      // Switching to a readonly category must remove the previous blue field
      // border and retain the exact gray item frame, without showing text UI.
      await readonly.waitFor({state:'visible',timeout:30000});
      await readonly.click({timeout:25000});
      await page.locator('#esc-vb-text-editor').waitFor({state:'hidden',timeout:30000});
      const readonlyState=await readonly.evaluate(node=>{
        const style=getComputedStyle(node);
        return {
          selected:node.hasAttribute('data-esc-vb-item-selected'),
          outlineStyle:style.outlineStyle,
          outlineColor:style.outlineColor,
          blueMarkers:document.querySelectorAll('[data-esc-vb-text-selected]').length
        };
      });
      if(!readonlyState.selected||readonlyState.outlineStyle!=='dashed'||
         readonlyState.outlineColor!=='rgb(148, 163, 184)'||readonlyState.blueMarkers!==0)
        throw new Error('Readonly home_06 selection border mismatch: '+JSON.stringify(readonlyState));
      console.log('MANUAL_BUILDER_READONLY_GRAY_SELECTION=PASS '+JSON.stringify(readonlyState));
      await captureState('20j-builder-blue-text-outline','Visual Builder - viền xanh nét đứt của field sửa chữ');
      console.log('MANUAL_SURVEY_COMPLETE screens='+result.screens.length+' errors='+result.errors.length);
      await browser.close();
      return;
    }

    if(unsupportedItemOnly){
      const home02=preview.locator('[data-tablepress-preview="home_02"]').first();
      await home02.waitFor({state:'visible',timeout:120000});

      // First click a real, non-text-editable item surface. The inspector must
      // identify the selected source without borrowing text controls from its
      // wrapper section, and Preview must retain a neutral-gray item frame.
      const readonlyTarget=home02.locator('.aqua-substrate-catalog__tab').first();
      await readonlyTarget.waitFor({state:'visible',timeout:30000});
      await readonlyTarget.click({timeout:25000});
      await page.locator('#esc-vb-item-panel').waitFor({state:'visible',timeout:30000});
      await page.locator('#esc-vb-selection-skeleton').waitFor({state:'hidden',timeout:45000});
      await page.waitForFunction(()=>{
        const unsupported=document.querySelector('#esc-vb-item-unsupported');
        const actions=document.querySelector('#esc-vb-item-actions');
        const text=document.querySelector('#esc-vb-text-editor');
        return Boolean(unsupported?.getClientRects().length)&&
          !Boolean(actions?.getClientRects().length)&&
          !Boolean(text?.getClientRects().length);
      },{timeout:30000});
      const readonlyState=await page.evaluate(()=>({
        context:(document.querySelector('#esc-vb-item-context')?.textContent||'').trim(),
        unsupportedVisible:Boolean(document.querySelector('#esc-vb-item-unsupported')?.getClientRects().length),
        unsupportedText:(document.querySelector('#esc-vb-item-unsupported')?.textContent||'').replace(/\s+/g,' ').trim(),
        actionsVisible:Boolean(document.querySelector('#esc-vb-item-actions')?.getClientRects().length),
        visibleActionButtons:[...document.querySelectorAll('#esc-vb-item-actions button')]
          .filter(node=>node.getClientRects().length).map(node=>(node.textContent||'').trim()),
        status:(document.querySelector('#esc-vb-item-status')?.textContent||'').trim(),
        textCaption:(document.querySelector('#esc-vb-edit-caption')?.textContent||'').trim(),
        textVisible:Boolean(document.querySelector('#esc-vb-text-editor')?.getClientRects().length)
      }));
      const graySelection=await home02.locator('[data-esc-vb-item-selected]').first().evaluate(node=>{
        const style=getComputedStyle(node);
        return {
          present:node.hasAttribute('data-esc-vb-item-selected'),
          outlineStyle:style.outlineStyle,
          outlineColor:style.outlineColor
        };
      }).catch(()=>null);
      if(!graySelection){
        const diag=await readonlyTarget.evaluate(node=>{
          const root=node.closest('[data-tablepress-preview],[data-esc-source-table]');
          const tagged=node.closest('[data-esc-builder-image-row],[data-esc-builder-row]');
          const semantic=node.closest('article,li,[role="tab"],a,button');
          const style=getComputedStyle(node);
          return {
            node:node.tagName.toLowerCase(),
            html:node.outerHTML.slice(0,300),
            root:root?.getAttribute('data-tablepress-preview')||root?.getAttribute('data-esc-source-table')||null,
            tagged:tagged?.tagName.toLowerCase()||null,
            taggedIsRoot:tagged===root,
            semantic:semantic?.tagName.toLowerCase()||null,
            anyMarker:document.querySelectorAll('[data-esc-vb-item-selected]').length,
            anyProductMarker:document.querySelectorAll('[data-esc-vb-product-selected]').length,
            draftsStyles:document.querySelectorAll('style[data-esc-vb-item-pick-style]').length,
            previewClass:document.documentElement.className,
            targetOutline:style.outlineStyle
          };
        });
        console.log('MANUAL_BUILDER_GRAY_DIAG '+JSON.stringify(diag));
      }
      if(!readonlyState.context.includes('home_02')||!readonlyState.unsupportedVisible||
         readonlyState.actionsVisible||readonlyState.visibleActionButtons.length!==0||
         !readonlyState.unsupportedText.includes('Quản lý item: Không hỗ trợ')||
         !readonlyState.unsupportedText.includes('Section này không phải danh sách item')||
         readonlyState.status!==''||readonlyState.textVisible||readonlyState.textCaption!==''||
         !graySelection?.present||graySelection.outlineStyle!=='dashed'||
         graySelection.outlineColor!=='rgb(148, 163, 184)')
        throw new Error('Readonly home_02 item disclosure mismatch: '+
          JSON.stringify({readonlyState,graySelection}));

      // Then click an explicitly mapped editable text field. Only this precise
      // field click may disclose the text editor, and the readonly gray item
      // frame must be cleared so the visual state is not ambiguous.
      const editableTarget=home02.locator('[data-esc-builder-cell-row][data-esc-builder-cell-field="title"]').first();
      await editableTarget.waitFor({state:'visible',timeout:30000});
      await editableTarget.click({timeout:25000});
      await page.locator('#esc-vb-selection-skeleton').waitFor({state:'hidden',timeout:45000});
      await page.locator('#esc-vb-text-editor').waitFor({state:'visible',timeout:30000});
      const editableState=await page.evaluate(()=>({
        textCaption:(document.querySelector('#esc-vb-edit-caption')?.textContent||'').trim(),
        textVisible:Boolean(document.querySelector('#esc-vb-text-editor')?.getClientRects().length),
        selectedValue:(document.querySelector('#esc-vb-edit-row')?.value||'')
      }));
      const grayAfterEditable=await home02.locator('[data-esc-vb-item-selected]').count();
      if(!editableState.textVisible||!editableState.textCaption.includes('home_02')||
         editableState.selectedValue!=='title'||grayAfterEditable!==0)
        throw new Error('Editable home_02 field disclosure mismatch: '+
          JSON.stringify({editableState,grayAfterEditable}));

      // Switching back to an unsupported tab must close the editor again and
      // restore the persistent gray marker. No stale async text panel may leak.
      await readonlyTarget.click({timeout:25000});
      await page.locator('#esc-vb-text-editor').waitFor({state:'hidden',timeout:30000});
      const switchedBack=await readonlyTarget.evaluate(node=>{
        const style=getComputedStyle(node);
        return {
          marked:node.hasAttribute('data-esc-vb-item-selected'),
          outlineStyle:style.outlineStyle,
          outlineColor:style.outlineColor
        };
      });
      if(!switchedBack.marked||switchedBack.outlineStyle!=='dashed'||
         switchedBack.outlineColor!=='rgb(148, 163, 184)')
        throw new Error('Readonly selection did not restore after editable field: '+
          JSON.stringify(switchedBack));

      console.log('MANUAL_BUILDER_ITEM_UNSUPPORTED=PASS '+JSON.stringify(readonlyState));
      console.log('MANUAL_BUILDER_READONLY_GRAY_SELECTION=PASS '+JSON.stringify(graySelection));
      console.log('MANUAL_BUILDER_TEXT_CLICK_DISCLOSURE=PASS '+JSON.stringify({...editableState,switchedBack}));
      await captureState('20c-builder-item-unsupported','Visual Builder - click đúng field mới hiện sửa chữ');
      console.log('MANUAL_SURVEY_COMPLETE screens='+result.screens.length+' errors='+result.errors.length);
      await browser.close();
      return;
    }

    if(itemParentSectionOnly){
      const combo=preview.locator('[data-tablepress-preview="home_03"]').first();
      await combo.waitFor({state:'visible',timeout:120000});
      const product=combo.locator('[data-esc-source-table="tool_combo01"] [data-esc-builder-product-id][data-esc-vb-product-readonly="true"]').first();
      await product.waitFor({state:'visible',timeout:30000});
      const nested=await product.evaluate(el=>({
        productId:el.getAttribute('data-esc-builder-product-id')||'',
        childTable:el.closest('[data-esc-source-table]')?.getAttribute('data-esc-source-table')||'',
        wrapperTable:el.closest('[data-tablepress-preview]')?.getAttribute('data-tablepress-preview')||''
      }));
      if(!/^\d+$/.test(nested.productId)||nested.childTable!=='tool_combo01'||nested.wrapperTable!=='home_03')
        throw new Error('Nested Home 03 combo Product source is not identifiable: '+JSON.stringify(nested));
      await product.locator('a').first().click({timeout:25000});
      await page.locator('#esc-vb-item-panel').waitFor({state:'visible',timeout:30000});
      await page.locator('#esc-vb-selection-skeleton').waitFor({state:'hidden',timeout:45000});
      await page.waitForFunction(({childTable})=>{
        const item=(document.querySelector('#esc-vb-item-context')?.textContent||'').trim();
        const summary=(document.querySelector('#esc-vb-section-summary')?.textContent||'').trim();
        const textVisible=Boolean(document.querySelector('#esc-vb-text-editor')?.getClientRects().length);
        return item.includes(childTable)&&summary.includes('home_03')&&!textVisible;
      },{childTable:nested.childTable},{timeout:45000});
      const state=await page.evaluate(childTable=>({
        itemContext:(document.querySelector('#esc-vb-item-context')?.textContent||'').trim(),
        textCaption:(document.querySelector('#esc-vb-edit-caption')?.textContent||'').trim(),
        textOptions:[...document.querySelectorAll('#esc-vb-edit-row option')].map(n=>(n.textContent||'').trim()),
        sectionSummary:(document.querySelector('#esc-vb-section-summary')?.textContent||'').trim(),
        textVisible:Boolean(document.querySelector('#esc-vb-text-editor')?.getClientRects().length),
        childTable
      }),nested.childTable);
      if(!state.itemContext.includes(nested.childTable)||state.itemContext.includes('home_02')||
         !state.sectionSummary.includes('home_03')||state.textVisible||
         state.textCaption!==''||state.textOptions.length!==0)
        throw new Error('Product item leaked wrapper text controls: '+JSON.stringify(state));
      if(await combo.locator('[data-esc-builder-selected]').count()===0)
        throw new Error('Home 03 wrapper did not receive Builder section selection');
      await page.locator('#esc-vb-section-order-open').click();
      await page.locator('#esc-vb-section-order-body').waitFor({state:'visible',timeout:30000});
      const swapSource=(await page.locator('#esc-vb-section-swap-source').textContent()||'').trim();
      if(!swapSource.includes('home_03'))
        throw new Error('Section swap still points away from Home 03: '+swapSource);
      await page.locator('#esc-vb-section-order-cancel').click();

      // Static ESC Table items may expose several editable text fields, but
      // every option must belong to the exact selected row; no section title
      // or sibling row is allowed to leak into the text editor.
      const home05=preview.locator('[data-tablepress-preview="home_05"]').first();
      await home05.waitFor({state:'visible',timeout:30000});
      const staticItem=home05.locator('[data-esc-builder-row]').first();
      const staticRow=Number(await staticItem.getAttribute('data-esc-builder-row'));
      if(!Number.isSafeInteger(staticRow)||staticRow<0)
        throw new Error('Home 05 item row is not identifiable');
      const staticTarget=staticItem.locator('h3,p,span').first();
      await staticTarget.click({timeout:25000});
      await page.locator('#esc-vb-selection-skeleton').waitFor({state:'hidden',timeout:45000});
      await page.locator('#esc-vb-text-editor').waitFor({state:'visible',timeout:30000});
      const staticText=await page.evaluate(row=>{
        const panel=document.querySelector('#esc-vb-text-editor');
        const options=[...document.querySelectorAll('#esc-vb-edit-row option')]
          .map(n=>(n.textContent||'').trim()).filter(Boolean);
        return {
          visible:Boolean(panel?.getClientRects().length),
          options,
          selected:(document.querySelector('#esc-vb-edit-row')?.value||''),
          expectedPrefix:'Dòng '+(row+1)+' · '
        };
      },staticRow);
      if(!staticText.visible||!staticText.options.length||
         staticText.options.some(label=>!label.startsWith(staticText.expectedPrefix)||
           label.startsWith('Tiêu đề section')))
        throw new Error('Static item text scope leaked another row/section: '+JSON.stringify(staticText));

      // A section such as home_02 has editable section text but is not an
      // item collection. Item controls must not be borrowed from another
      // source: show an explicit unsupported capability state instead.
      const home02=preview.locator('[data-tablepress-preview="home_02"]').first();
      await home02.waitFor({state:'visible',timeout:30000});
      const home02Target=home02.locator('[data-esc-builder-cell-row][data-esc-builder-cell-field]').first();
      await home02Target.click({timeout:25000});
      await page.locator('#esc-vb-selection-skeleton').waitFor({state:'hidden',timeout:45000});
      await page.waitForFunction(()=>{
        const unsupported=document.querySelector('#esc-vb-item-unsupported');
        const actions=document.querySelector('#esc-vb-item-actions');
        const text=document.querySelector('#esc-vb-text-editor');
        return Boolean(unsupported?.getClientRects().length)&&
          !Boolean(actions?.getClientRects().length)&&
          Boolean(text?.getClientRects().length);
      },{timeout:30000});
      const unsupportedState=await page.evaluate(()=>({
        context:(document.querySelector('#esc-vb-item-context')?.textContent||'').trim(),
        unsupportedVisible:Boolean(document.querySelector('#esc-vb-item-unsupported')?.getClientRects().length),
        unsupportedText:(document.querySelector('#esc-vb-item-unsupported')?.textContent||'').replace(/\s+/g,' ').trim(),
        actionsVisible:Boolean(document.querySelector('#esc-vb-item-actions')?.getClientRects().length),
        visibleActionButtons:[...document.querySelectorAll('#esc-vb-item-actions button')]
          .filter(node=>node.getClientRects().length).map(node=>(node.textContent||'').trim()),
        textCaption:(document.querySelector('#esc-vb-edit-caption')?.textContent||'').trim(),
        textVisible:Boolean(document.querySelector('#esc-vb-text-editor')?.getClientRects().length)
      }));
      if(!unsupportedState.context.includes('home_02')||
         !unsupportedState.unsupportedVisible||unsupportedState.actionsVisible||
         unsupportedState.visibleActionButtons.length!==0||
         !unsupportedState.unsupportedText.includes('Không hỗ trợ')||
         !unsupportedState.unsupportedText.includes('Section này không phải danh sách item')||
         !unsupportedState.textVisible||!unsupportedState.textCaption.includes('home_02'))
        throw new Error('Unsupported item capability UI mismatch: '+JSON.stringify(unsupportedState));

      console.log('MANUAL_BUILDER_ITEM_TEXT_SCOPE=PASS '+JSON.stringify({staticRow,...staticText}));
      console.log('MANUAL_BUILDER_ITEM_UNSUPPORTED=PASS '+JSON.stringify(unsupportedState));
      console.log('MANUAL_BUILDER_ITEM_PARENT_SECTION=PASS '+JSON.stringify({...nested,...state,swapSource}));
      await captureState('20c-builder-item-parent-section','Visual Builder - capability item đúng nguồn');
      console.log('MANUAL_SURVEY_COMPLETE screens='+result.screens.length+' errors='+result.errors.length);
      await browser.close();
      return;
    }

    if(compactToolbarOnly){
      await sale.waitFor({state:'visible',timeout:120000});
      await page.waitForTimeout(1200);
      await captureState('20b-builder-home-ready','Visual Builder - trang chủ đã tải');
      await sale.locator('.aqua-sale__bolt').first().click({timeout:25000});
      await page.locator('#esc-vb-item-panel').waitFor({state:'visible',timeout:20000});
      await page.locator('#esc-vb-selection-skeleton').waitFor({state:'hidden',timeout:20000});
      await page.locator('#esc-vb-section-order-panel .esc-vb-section-footer-actions').waitFor({state:'visible',timeout:20000});
      const compactToolbarState=await page.evaluate(()=>{
        const sidebar=document.querySelector('#esc-vb-layout .esc-vb-sidebar');
        const itemPanel=document.getElementById('esc-vb-item-panel');
        const sectionPanel=document.getElementById('esc-vb-section-order-panel');
        const internal=document.getElementById('esc-vb-builder-internal-state');
        const footer=sectionPanel?.querySelector('.esc-vb-section-footer-actions');
        const visible=el=>Boolean(el&&el.getClientRects().length);
        const footerButtons=[...(footer?.querySelectorAll('button')||[])].filter(visible)
          .map(el=>(el.textContent||'').trim());
        return {
          itemVisible:visible(itemPanel),
          internalVisible:visible(internal),
          itemBeforeSection:Boolean(itemPanel&&sectionPanel&&
            (itemPanel.compareDocumentPosition(sectionPanel)&Node.DOCUMENT_POSITION_FOLLOWING)),
          sectionIsLast:Boolean(sidebar&&sectionPanel&&sidebar.lastElementChild===sectionPanel),
          footerButtons
        };
      });
      if(!compactToolbarState.itemVisible||compactToolbarState.internalVisible||
         !compactToolbarState.itemBeforeSection||!compactToolbarState.sectionIsLast||
         JSON.stringify(compactToolbarState.footerButtons)!==JSON.stringify(['Hoán đổi section','Làm mới section']))
        throw new Error('Compact Builder toolbar mismatch: '+JSON.stringify(compactToolbarState));
      console.log('MANUAL_BUILDER_COMPACT_TOOLBAR=PASS '+JSON.stringify(compactToolbarState));
      await captureState('20c-builder-compact-toolbar','Visual Builder - item trước, cuối chỉ còn hai nút section');
      console.log('MANUAL_SURVEY_COMPLETE screens='+result.screens.length+' errors='+result.errors.length);
      await browser.close();
      return;
    }

    await hero.waitFor({state:'visible',timeout:55000});
    await sale.waitFor({state:'visible',timeout:55000});
    await page.waitForTimeout(2600);
    await captureState('20b-builder-home-ready','Visual Builder - trang chủ đã tải');

    // Exercise the real authenticated inspector without CMS writes.
    // One slow first schema read makes the skeleton observable; subsequent
    // selections must reuse the in-session versioned cache.
    const itemReads=new Map();
    const itemNetwork=[];
    page.on('response',response=>{
      if(response.url().includes('/esc-builder/v1/item-schema')){
        const entry={status:response.status(),duration:Date.now(),url:'/wp-json/esc-builder/v1/item-schema'};
        itemNetwork.push(entry);
        void response.json().then(body=>{
          entry.code=String(body?.code||'').slice(0,80);
          entry.message=String(body?.message||'').slice(0,120);
          entry.tableId=String(body?.table_id||'').slice(0,80);
          entry.count=Array.isArray(body?.items)?body.items.length:null;
        }).catch(()=>{});
        console.log('MANUAL_ITEM_SCHEMA_RESPONSE '+JSON.stringify(entry));
      }
    });
    page.on('requestfailed',request=>{
      if(request.url().includes('/esc-builder/v1/item-schema'))
        console.log('MANUAL_ITEM_SCHEMA_FAILED '+JSON.stringify({error:request.failure()?.errorText}));
    });
    await page.route('**/wp-json/esc-builder/v1/item-schema',async route=>{
      const body=route.request().postDataJSON()||{};
      const id=String(body.table_id||'');
      const count=(itemReads.get(id)||0)+1;
      itemReads.set(id,count);
      if(id==='home_00'&&count===1)await pause(1100);
      await route.continue();
    });

    // Deterministic cold-load check: Builder boot may have preselected
    // the first Hero already. Invalidate only the browser's local read cache.
    const hadHeroCache=await page.evaluate(()=>{
      const cache=window.escVBSelectionCache;
      const warm=Boolean(cache?.peek('item:home_00'));
      cache?.invalidateTable('home_00');
      window.__escSkeletonTrace=[];
      for(const name of ['escVBSelectionBegin','escVBSelectionFinish','escVBSelectionReset']){
        const original=window[name];
        if(typeof original!=='function')continue;
        window[name]=(...args)=>{
          const panel=document.getElementById('esc-vb-selection-skeleton');
          const before=[panel?.hidden,panel?.getAttribute('aria-busy')];
          const output=original(...args);
          window.__escSkeletonTrace.push({
            name,args,output,
            before,after:[panel?.hidden,panel?.getAttribute('aria-busy')],
            at:Math.round(performance.now())
          });
          return output;
        };
      }
      return warm;
    });
    console.log('MANUAL_BUILDER_HERO_PREWARM='+hadHeroCache);

    // Verify a genuine static ESC Table row exposes Edit without writing CMS.
    const staticHeroItem=hero.locator('[data-home-slide][data-esc-builder-row]').first();
    if(await staticHeroItem.count()){
      await staticHeroItem.click({position:{x:12,y:12},timeout:15000});
      await page.waitForTimeout(250);
      console.log('MANUAL_BUILDER_SELECTION_DEBUG '+JSON.stringify({
        reads:[...itemReads],
        ...(await page.evaluate(()=>({
          begin:typeof window.escVBSelectionBegin,
          cache:typeof window.escVBSelectionCache,
          skeletonHidden:document.querySelector('#esc-vb-selection-skeleton')?.hidden,
          skeletonBusy:document.querySelector('#esc-vb-selection-skeleton')?.getAttribute('aria-busy'),
          itemPanelHidden:document.querySelector('#esc-vb-item-panel')?.hidden,
          status:document.querySelector('#esc-vb-item-status')?.textContent,
          context:document.querySelector('#esc-vb-item-context')?.textContent,
          trace:window.__escSkeletonTrace?.slice(-25)
        })))
      }));
      await page.locator('#esc-vb-selection-skeleton').waitFor({state:'visible',timeout:5500});
      const loadingPanelState=await page.evaluate(()=>{
        const sidebar=document.querySelector('#esc-vb-layout .esc-vb-sidebar');
        const visible=id=>{
          const el=document.querySelector(id);
          return Boolean(el && el.getClientRects().length);
        };
        return {
          loading:sidebar?.getAttribute('data-esc-vb-loading'),
          busy:sidebar?.getAttribute('aria-busy'),
          skeleton:visible('#esc-vb-selection-skeleton'),
          inspector:visible('#esc-vb-inspector-details'),
          check:visible('#esc-vb-check'),
          items:visible('#esc-vb-item-panel'),
          text:visible('#esc-vb-text-editor'),
          image:visible('#esc-vb-image-editor')
        };
      });
      if(loadingPanelState.loading!=='true'||loadingPanelState.busy!=='true'||
         !loadingPanelState.skeleton||loadingPanelState.inspector||loadingPanelState.check||
         loadingPanelState.items||loadingPanelState.text||loadingPanelState.image)
        throw new Error('Loading sidebar still exposes controls: '+JSON.stringify(loadingPanelState));
      console.log('MANUAL_BUILDER_LOADING_LOCK=PASS '+JSON.stringify(loadingPanelState));
      await page.locator('#esc-vb-item-panel').waitFor({state:'visible',timeout:15000});
      try {
        await page.waitForFunction(() => {
          const edit=document.querySelector('#esc-vb-item-edit');
          return edit && !edit.disabled;
        },null,{timeout:45000});
      } catch(error) {
        const state=await page.evaluate(()=>({
          status:document.querySelector('#esc-vb-item-status')?.textContent,
          context:document.querySelector('#esc-vb-item-context')?.textContent,
          selected:document.querySelector('#esc-vb-item-edit')?.disabled,
          pending:document.querySelector('#esc-vb-selection-skeleton')?.getAttribute('aria-busy'),
          cache:!!window.escVBSelectionCache?.peek('item:home_00'),
          trace:window.__escSkeletonTrace?.slice(-30)
        }));
        throw new Error('Inspector did not become editable: '+JSON.stringify({state,itemReads:[...itemReads],itemNetwork,reason:String(error.message)}));
      }
      const staticContext=(await page.locator('#esc-vb-item-context').textContent()||'').trim();
      if(!staticContext.includes('dòng'))throw new Error('Static item row was not selected: '+staticContext);
      await page.locator('#esc-vb-selection-skeleton').waitFor({state:'hidden',timeout:15000});
      const loadedPanelState=await page.evaluate(()=>({
        loading:document.querySelector('#esc-vb-layout .esc-vb-sidebar')?.hasAttribute('data-esc-vb-loading'),
        busy:document.querySelector('#esc-vb-layout .esc-vb-sidebar')?.getAttribute('aria-busy'),
        items:Boolean(document.querySelector('#esc-vb-item-panel')?.getClientRects().length),
        editDisabled:document.querySelector('#esc-vb-item-edit')?.disabled
      }));
      if(loadedPanelState.loading||loadedPanelState.busy!=='false'||
         !loadedPanelState.items||loadedPanelState.editDisabled)
        throw new Error('Sidebar controls were not restored after loading: '+JSON.stringify(loadedPanelState));
      console.log('MANUAL_BUILDER_LOADING_UNLOCK=PASS '+JSON.stringify(loadedPanelState));
      if(itemReads.get('home_00')!==1)
        throw new Error('First home_00 selection should read item-schema exactly once: '+
          itemReads.get('home_00'));
      await staticHeroItem.click({position:{x:12,y:12},timeout:15000});
      await page.waitForTimeout(250);
      if(itemReads.get('home_00')!==1 ||
         !await page.locator('#esc-vb-selection-skeleton').isHidden())
        throw new Error('Cached home_00 item selection refetched or showed skeleton');
      console.log('MANUAL_BUILDER_SELECTION_SKELETON=PASS first=visible cached=instant reads=1');

      const addStatic=page.locator('#esc-vb-item-new');
      const editStatic=page.locator('#esc-vb-item-edit');
      const deleteStatic=page.locator('#esc-vb-item-delete');
      if(await addStatic.isDisabled())throw new Error('Static add item control is disabled');
      if(await editStatic.isDisabled())throw new Error('Static edit item control is disabled');
      if(await deleteStatic.isHidden()||await deleteStatic.isDisabled())
        throw new Error('Static delete item control is unavailable');

      await addStatic.click();
      await page.locator('#esc-vb-item-dialog').waitFor({state:'visible',timeout:15000});
      await page.locator('#esc-vb-item-fields [data-esc-item-field]').first()
        .waitFor({state:'attached',timeout:25000});
      let heading=(await page.locator('#esc-vb-item-dialog-heading').textContent()||'').trim();
      if(heading!=='Thêm item mới')throw new Error('Static add dialog heading mismatch: '+heading);
      await page.locator('#esc-vb-item-dismiss').click();

      await editStatic.click();
      await page.locator('#esc-vb-item-dialog').waitFor({state:'visible',timeout:15000});
      await page.locator('#esc-vb-item-fields [data-esc-item-field]').first()
        .waitFor({state:'attached',timeout:25000});
      heading=(await page.locator('#esc-vb-item-dialog-heading').textContent()||'').trim();
      if(heading!=='Sửa item')throw new Error('Static edit dialog heading mismatch: '+heading);
      await captureState('20ba-builder-static-item-edit','Visual Builder - sửa item tĩnh (chưa lưu)');
      await page.locator('#esc-vb-item-dismiss').click();

      await deleteStatic.click();
      await page.locator('#esc-vb-item-delete-dialog').waitFor({state:'visible',timeout:15000});
      await page.waitForFunction(() => {
        const button=document.querySelector('#esc-vb-item-delete-confirm');
        return button && !button.disabled;
      },null,{timeout:25000});
      await page.locator('#esc-vb-item-delete-dismiss').click();
      console.log('MANUAL_BUILDER_STATIC_MUTATIONS=PASS add=true edit=true delete=true context='+
        JSON.stringify(staticContext));
    }else{
      throw new Error('Static Hero item marker unavailable for edit verification');
    }

    // Select section and show contextual item management. Clear any
    // prefetch to guarantee a true cold case and wait for the matching source.
    await page.evaluate(()=>window.escVBSelectionCache?.invalidateTable('home_01'));
    await sale.locator('.aqua-sale__bolt').first().click({timeout:18000});
    await page.locator('#esc-vb-item-panel').waitFor({state:'visible',timeout:15000});
    await page.waitForFunction(() =>
      document.querySelector('#esc-vb-item-context')?.textContent?.includes('home_01') &&
      !document.querySelector('#esc-vb-item-new')?.disabled,
      null,{timeout:15000});
    if(itemReads.get('home_01')!==1)
      throw new Error('First home_01 section selection expected one read, got '+itemReads.get('home_01'));
    await staticHeroItem.click({position:{x:12,y:12},timeout:15000});
    await page.waitForTimeout(150);
    await sale.locator('.aqua-sale__bolt').first().click({timeout:18000});
    await page.waitForFunction(() =>
      document.querySelector('#esc-vb-item-context')?.textContent?.includes('home_01') &&
      !document.querySelector('#esc-vb-item-new')?.disabled,
      null,{timeout:15000});
    if(itemReads.get('home_00')!==1||itemReads.get('home_01')!==1||
       !await page.locator('#esc-vb-selection-skeleton').isHidden())
      throw new Error('Re-selecting cached sections caused redundant reads/skeleton');
    // Pure client-side cache invalidation simulates the notification sent
    // after a confirmed save; no API mutation is executed.
    await page.evaluate(()=>window.dispatchEvent(
      new CustomEvent('esc-vb-source-changed',{detail:{tableId:'home_01'}})));
    // Clicking an already-active section is not a new selection event.
    // Switch elsewhere first, then return and verify that stale cache
    // causes exactly one canonical schema refresh.
    await staticHeroItem.click({position:{x:12,y:12},timeout:15000});
    await sale.locator('.aqua-sale__bolt').first().click({timeout:18000});
    await page.waitForFunction(() =>
      document.querySelector('#esc-vb-item-context')?.textContent?.includes('home_01') &&
      !document.querySelector('#esc-vb-item-new')?.disabled,
      null,{timeout:15000});
    if(itemReads.get('home_01')!==2)
      throw new Error('Invalidated home_01 section should refetch once: '+itemReads.get('home_01'));
    console.log('MANUAL_BUILDER_SELECTION_CACHE=PASS first=1 revisit=0 invalidated=1');
    await page.locator('#esc-vb-selection-skeleton').waitFor({state:'hidden',timeout:15000});
    await page.locator('#esc-vb-item-panel').waitFor({state:'visible',timeout:15000});
    await page.locator('#esc-vb-section-order-panel .esc-vb-section-footer-actions').waitFor({state:'visible',timeout:15000});

    const compactToolbarState=await page.evaluate(()=>{
      const sidebar=document.querySelector('#esc-vb-layout .esc-vb-sidebar');
      const itemPanel=document.getElementById('esc-vb-item-panel');
      const sectionPanel=document.getElementById('esc-vb-section-order-panel');
      const internal=document.getElementById('esc-vb-builder-internal-state');
      const footer=sectionPanel?.querySelector('.esc-vb-section-footer-actions');
      const visible=el=>Boolean(el&&el.getClientRects().length);
      const footerButtons=[...(footer?.querySelectorAll('button')||[])].filter(visible)
        .map(el=>(el.textContent||'').trim());
      return {
        itemVisible:visible(itemPanel),
        internalVisible:visible(internal),
        itemBeforeSection:Boolean(itemPanel&&sectionPanel&&
          (itemPanel.compareDocumentPosition(sectionPanel)&Node.DOCUMENT_POSITION_FOLLOWING)),
        sectionIsLast:Boolean(sidebar&&sectionPanel&&sidebar.lastElementChild===sectionPanel),
        footerButtons
      };
    });
    if(!compactToolbarState.itemVisible||compactToolbarState.internalVisible||
       !compactToolbarState.itemBeforeSection||!compactToolbarState.sectionIsLast||
       JSON.stringify(compactToolbarState.footerButtons)!==JSON.stringify(['Hoán đổi section','Làm mới section']))
      throw new Error('Compact Builder toolbar mismatch: '+JSON.stringify(compactToolbarState));
    console.log('MANUAL_BUILDER_COMPACT_TOOLBAR=PASS '+JSON.stringify(compactToolbarState));

    if(selectionOnly){
      await captureState('20c-builder-sale-selected','Visual Builder - item trước, cuối chỉ còn hai nút section');
      console.log('MANUAL_SURVEY_COMPLETE screens='+result.screens.length+' errors='+result.errors.length);
      await browser.close();
      return;
    }
    await captureState('20c-builder-sale-selected','Visual Builder - đã chọn khối Sale và công cụ item');

    // A read-only preview of the Product chooser: do not press Save.
    await page.locator('#esc-vb-item-new').click();
    await page.locator('#esc-vb-item-dialog').waitFor({state:'visible',timeout:15000});
    await page.locator('#esc-vb-item-fields input[type="search"]').waitFor({state:'visible',timeout:35000});
    await captureState('20d-builder-add-product','Visual Builder - thêm sản phẩm bằng tìm tên hoặc mã');
    await page.locator('#esc-vb-item-dismiss').click();

    // Sort screenshots are supplementary to this manual survey. Dedicated
    // Visual Builder CI owns sort correctness, so a screenshot timing issue
    // must not skip the add/edit/delete controls that follow.
    const sortOpen=page.locator('#esc-vb-item-sort-open');
    if (await sortOpen.count()) {
      try{
        await sortOpen.click();
        await page.locator('#esc-vb-item-sort-body').waitFor({state:'visible',timeout:15000});
        await captureState('20e-builder-sort-start','Visual Builder - bắt đầu chọn hai sản phẩm để hoán đổi');
        const cards=sale.locator('[data-sale-card][data-esc-builder-product-id] .aqua-sale__name-link');
        if (await cards.count()>1) {
          await cards.nth(0).click();
          await page.waitForFunction(() => {
            const txt=document.querySelector('#esc-vb-item-sort-source')?.textContent||'';
            return txt && !txt.includes('Chưa chọn');
          },null,{timeout:18000});
          await cards.nth(1).click();
          await page.waitForFunction(() => !document.querySelector('#esc-vb-item-sort-save')?.disabled,null,{timeout:18000});
          await captureState('20f-builder-sort-pair','Visual Builder - nguồn đỏ, đích xanh (chưa lưu)');
        }
      }catch(e){
        console.log('MANUAL_BUILDER_SORT_NOTE '+String(e.message).slice(0,180));
      }finally{
        await page.locator('#esc-vb-item-sort-cancel').click().catch(()=>{});
      }
    }
    // Choose an existing product on the homepage to show delete actions.
    const saleName=sale.locator('[data-sale-card][data-esc-builder-product-id] .aqua-sale__name-link').first();
    if(await saleName.count()){
      await saleName.click();
      await page.locator('#esc-vb-item-delete').waitFor({state:'visible',timeout:15000});
      await captureState('20g-builder-item-selected','Visual Builder - sản phẩm đang chọn');
    }
    // Click live banner text/image to show their editor panels; no save.
    const titleLink=sale.locator('#aqua-sale-title[data-esc-builder-cell-field]').first();
    if(await titleLink.count()){
      await titleLink.click({timeout:10000});
      await page.waitForTimeout(1200);
      await captureState('20j-builder-text-edit','Visual Builder - chọn chữ trang chủ');
    }
    const heroImage=hero.locator('[data-hero-slide][data-active="true"] [data-esc-builder-image-row]').first();
    if(await heroImage.count()){
      await heroImage.evaluate(el=>el.click());
      await page.waitForTimeout(1200);
      await captureState('20k-builder-image-edit','Visual Builder - chọn ảnh banner');
    }
    // Capture a non-Sale curated product block too, if present.
    const substrate=preview.locator('[data-aqua-home-substrate]').first();
    if(await substrate.count()){
      await substrate.scrollIntoViewIfNeeded().catch(()=>{});
      await captureState('20h-builder-home-products','Visual Builder - danh sách sản phẩm trang chủ');
      const productLink=substrate.locator('[data-substrate-card] .aqua-substrate-catalog__name').first();
      if(await productLink.count()){
        await productLink.click().catch(()=>{});
        await page.waitForTimeout(500);
        await captureState('20i-builder-home-product-selected','Visual Builder - chọn sản phẩm trong khối danh mục');
      }
    }
  }catch(e){
    result.errors.push({key:'20-builder-states',error:String(e.message).slice(0,250)});
    console.log('MANUAL_BUILDER_STATE_ERROR '+String(e.stack||e).slice(0,700));
  }
  if(!selectionOnly&&!compactToolbarOnly&&!itemParentSectionOnly&&!unsupportedItemOnly&&!editableTextOutlineOnly&&!footerCopyOnly){
  await capture(page,'23-general-info-list','/wp-admin/edit.php?post_type=thong-tin-chung');
  const infoEdit=await page.locator('table.wp-list-table tbody tr a.row-title').first().getAttribute('href').catch(()=>null);
  if(infoEdit){
    const u=new URL(infoEdit,WP+'/wp-admin/');
    if(u.origin===new URL(WP).origin&&u.pathname.endsWith('/post.php')){
      await capture(page,'24-general-info-edit',u.toString());
      await page.evaluate(()=>document.querySelector('.acf-fields,.postbox')?.scrollIntoView({block:'center'})).catch(()=>{});
      await mask(page);
      await page.screenshot({path:path.join(OUT,'24b-general-info-fields.png'),fullPage:false});
      result.screens.push({key:'24b-general-info-fields',file:'24b-general-info-fields.png',path:safePath(page.url()),heading:'Thông tin chung - trường dữ liệu',status:200});
    }
  }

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
  }
  fs.writeFileSync(path.join(OUT,'survey.json'),JSON.stringify(result,null,2));
  console.log('MANUAL_SURVEY_COMPLETE screens='+result.screens.length+' errors='+result.errors.length);
  if((selectionOnly||compactToolbarOnly||itemParentSectionOnly||unsupportedItemOnly||editableTextOutlineOnly||footerCopyOnly)&&result.errors.length)process.exitCode=1;
  await browser.close();
})().catch(e=>{
  console.error('MANUAL_SURVEY_ERROR='+String(e.message).slice(0,300));
  fs.writeFileSync(path.join(OUT,'survey.json'),JSON.stringify(result,null,2));
  if(browser)browser.close().catch(()=>{});
  process.exitCode=1;
});