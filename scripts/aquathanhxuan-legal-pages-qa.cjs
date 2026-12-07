'use strict';
// Controlled reversible production QA for the three legal Support Pages.
// WRITE_SCOPE: temporarily edit then restore exactly row 0 / field title in
// support_privacy, support_terms and support_protectpolicy. No other CMS writes.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const WP='https://admin.aquathanhxuan.io.vn';
const FRONT='https://aquathanhxuan.io.vn';
const OUT='artifacts/aqua-legal-pages';
const req=JSON.parse(fs.readFileSync('qa-requests/legal-pages-20261207.json','utf8'));
const defs=[
 {slug:'privacy',title:'Chính sách bảo mật',key:'privacy',table:'support_privacy',items:31,required:[
  'Website không thực hiện thanh toán trực tuyến',
  'Thông tin nào có thể được cung cấp cho đơn vị vận chuyển?',
  'rút lại sự đồng ý'
 ]},
 {slug:'terms',title:'Thỏa thuận sử dụng',key:'terms',table:'support_terms',items:32,required:[
  'Website không thu tiền trực tuyến',
  'Phí vận chuyển',
  'Gửi đơn trên website có đồng nghĩa đơn đã được thanh toán'
 ]},
 {slug:'protectpolicy',title:'Chính sách bảo vệ dữ liệu cá nhân',key:'protectpolicy',table:'support_protectpolicy',items:32,required:[
  'không có chức năng thanh toán trực tuyến',
  'Rút lại sự đồng ý, xóa hoặc hạn chế xử lý',
  'Dữ liệu nào được chuyển cho đơn vị vận chuyển?',
  'không mặc nhiên được coi là sự đồng ý'
 ]}
];
assert.equal(req.environment,'production');
assert.equal(req.mode,'controlled-reversible-visual-builder');
assert.match(req.astro_source_sha,/^[a-f0-9]{40}$/);
assert(process.env.WP_ADMIN_USERNAME&&process.env.WP_ADMIN_PASSWORD);
fs.mkdirSync(OUT,{recursive:true});
const audit={result:'STARTED',astro_source_sha:req.astro_source_sha,pages:[],changed:0,restored:0,temporary_created:0,cleanup_remaining:0};
const record=()=>fs.writeFileSync(OUT+'/result.json',JSON.stringify(audit,null,2)+'\n');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const admin=await browser.newPage({viewport:{width:1440,height:900}});
 admin.setDefaultTimeout(35000);
 let nonce='';
 const readGet=async(url,options={})=>{
  let last;
  for(let attempt=0;attempt<4;attempt++){
   try{return await admin.request.get(url,options);}
   catch(error){
    last=error;
    if(!/ECONNRESET|socket hang up|ETIMEDOUT|Timeout/i.test(String(error))||attempt===3)throw error;
    await sleep((attempt+1)*900);
   }
  }
  throw last;
 };
 const table=async id=>{
  const r=await readGet(WP+'/wp-json/tablepress/v1/table/'+id+'?legal_qa='+Date.now(),{
   headers:{'X-WP-Nonce':nonce,'Cache-Control':'no-cache'},timeout:40000,failOnStatusCode:false});
  assert.equal(r.status(),200,'Table REST failed '+id);
  return r.json();
 };
 const findPage=async d=>{
  const r=await readGet(WP+'/wp-json/wp/v2/pages?context=edit&slug='+encodeURIComponent(d.slug)+'&status=publish&per_page=10&_fields=id,slug,status,title,content,acf',{
   headers:{'X-WP-Nonce':nonce},timeout:40000,failOnStatusCode:false});
  assert.equal(r.status(),200,'Page REST failed '+d.slug);
  const rows=await r.json();assert.equal(rows.length,1,'Expected one published Page '+d.slug);
  return rows[0];
 };
 const expectTableTitle=async(id,row,value)=>{
  for(let i=0;i<10;i++){if((await table(id)).items?.[row]?.title===value)return;await sleep(800);}
  throw Error('Table title readback mismatch '+id+' row='+row);
 };
 const selectedEditor=async(d,current,label)=>{
  const panel=admin.locator('#esc-vb-text-editor');
  const input=admin.locator('#esc-vb-edit-title');
  try{
   await panel.waitFor({state:'visible',timeout:30000});
   await input.waitFor({state:'visible',timeout:5000});
   await admin.waitForFunction(expected=>{
    const select=document.querySelector('#esc-vb-edit-row');
    const textarea=document.querySelector('#esc-vb-edit-title');
    return !!select && select.selectedIndex>=0 && !!textarea && !textarea.disabled &&
      textarea.value===expected;
   },current,{timeout:12000});
  }catch(error){
   const diagnostic=await admin.evaluate(()=>({
    panel_display:getComputedStyle(document.querySelector('#esc-vb-text-editor')||document.body).display,
    feedback:String(document.querySelector('#esc-vb-edit-feedback')?.textContent||'').trim(),
    caption:String(document.querySelector('#esc-vb-edit-caption')?.textContent||'').trim(),
    selected:String(document.querySelector('#esc-vb-edit-row')?.value||''),
    options:[...document.querySelectorAll('#esc-vb-edit-row option')].map(x=>({value:x.value,text:x.textContent})).slice(0,30),
    source_state:String(document.querySelector('#esc-vb-source-state')?.textContent||'').trim(),
    rule_keys:Object.keys(window.escVBEditableRules||{}),
    message_trace:Array.isArray(window.__legalQaMessages)?window.__legalQaMessages.slice(-20):[],
    frame_src:String(document.querySelector('#esc-vb-frame')?.getAttribute('src')||'')
   }));
   console.error('LEGAL_BUILDER_SELECTION_DIAGNOSTIC='+JSON.stringify({slug:d.slug,label,diagnostic}));
   throw error;
  }
  assert.equal(await input.isEnabled(),true,'Text editor disabled '+d.slug+' '+label);
  assert.equal(await input.inputValue(),current,'Text editor source mismatch '+d.slug+' '+label);
  const selected=await admin.locator('#esc-vb-edit-row').inputValue();
  assert(selected,'Builder did not select a canonical source '+d.slug+' '+label);
  console.log('LEGAL_BUILDER_SELECTED='+JSON.stringify({slug:d.slug,label,key:selected}));
  return input;
 };
 const selectTitle=async(d,id,current)=>{
  await admin.goto(WP+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page='+id,{waitUntil:'domcontentloaded',timeout:60000});
  await admin.evaluate(()=>{
   window.__legalQaMessages=[];
   const frame=document.querySelector('#esc-vb-frame');
   window.addEventListener('message',event=>{
    if(event.source!==frame?.contentWindow||!event.data)return;
    const section=event.data.section||null;
    window.__legalQaMessages.push({
     type:String(event.data.type||''),
     tableId:String(section?.tableId||event.data.tableId||''),
     row:section?.row??event.data.row??null,
     field:section?.field??null,
     itemContext:event.data.itemContext===true
    });
    if(window.__legalQaMessages.length>40)window.__legalQaMessages.shift();
   },true);
  });
  const frame=admin.frameLocator('#esc-vb-frame');
  const target=frame.locator('[data-esc-source-table="'+d.table+'"] [data-esc-source-row="0"] [data-esc-source-field="title"]').first();
  await target.waitFor({state:'visible',timeout:65000});
  await target.click();
  const input=await selectedEditor(d,current,'row0:title');
  return {frame,input};
 };
 const writeTitle=async(d,id,before,after)=>{
  const {frame,input}=await selectTitle(d,id,before);
  await input.fill(after);
  const responsePromise=admin.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('/wp-json/esc-builder/v1/save-text'),{timeout:30000});
  await admin.locator('#esc-vb-edit-save').click();
  const res=await responsePromise;
  const body=await res.json().catch(()=>({}));
  assert.equal(res.status(),200,'Builder Save HTTP failed '+d.slug);
  assert.equal(Boolean(body.saved),true,'Builder Save did not confirm '+d.slug);
  await expectTableTitle(d.table,0,after);
  await frame.locator('[data-esc-source-table="'+d.table+'"] [data-esc-source-row="0"] [data-esc-source-field="title"]').filter({hasText:after}).waitFor({state:'visible',timeout:15000});
 };
 try{
  await admin.goto(WP+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:60000});
  if(await admin.locator('#user_login').count()){
   await admin.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
   await admin.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
   await admin.locator('#wp-submit').click();
  }
  await admin.waitForURL(u=>u.pathname.startsWith('/wp-admin/'),{timeout:50000});
  const nr=await admin.request.get(WP+'/wp-admin/admin-ajax.php?action=rest-nonce');
  assert.equal(nr.status(),200);nonce=(await nr.text()).trim();

  const marker=await readGet(FRONT+'/aquathanhxuan-staging-build.json?qa='+Date.now(),{timeout:40000,failOnStatusCode:false});
  assert.equal(marker.status(),200,'Production build marker unavailable');
  const deployed=await marker.json();
  assert.equal(deployed.commit,req.astro_source_sha,'Production Astro SHA mismatch');

  for(const d of defs){
   const wp=await findPage(d);
   assert.equal(wp.status,'publish');assert.equal(wp.acf?.action,'SupportPage');assert.equal(wp.acf?.key,d.key);
   assert.equal(wp.acf?.product_lang?.value||wp.acf?.product_lang,'vi');
   assert(String(wp.content?.raw||wp.content?.rendered||'').includes('[table id='+d.table+' /]'));
   const base=await table(d.table);
   assert.deepEqual(base.fields?.map(x=>x.key),['kind','title','description','lucide-icon']);
   assert(!String(base.meta?.api||'').trim());
   assert.equal(base.items?.length,d.items,'Legal Table item count mismatch '+d.table);
   const tableText=(base.items||[]).map(x=>[x.title,x.description].filter(Boolean).join(' ')).join('\n');
   for(const required of d.required)assert(tableText.includes(required),'Legal Table content anchor missing '+d.table+' :: '+required);
   const shell=base.items.map((x,i)=>({x,i})).filter(v=>String(v.x.kind).toLowerCase()==='shell');
   assert.equal(shell.length,13,'Legal shell label count mismatch '+d.table);
   const sectionEyebrow=shell.find(v=>v.x.title==='section_eyebrow');
   assert(sectionEyebrow&&sectionEyebrow.x.description==='Aqua Thanh Xuân','Shell eyebrow missing '+d.table);

   const publicPage=await browser.newPage({viewport:{width:1440,height:900}});
   const errors=[];publicPage.on('pageerror',e=>errors.push(String(e)));
   const res=await publicPage.goto(FRONT+'/'+d.slug,{waitUntil:'domcontentloaded',timeout:60000});
   assert.equal(res?.status(),200,'Public page HTTP failed '+d.slug);
   await publicPage.locator('h1').filter({hasText:d.title}).waitFor({state:'visible',timeout:20000});
   await publicPage.locator('[data-esc-source-table="'+d.table+'"]').waitFor({state:'visible',timeout:20000});
   const publicText=String(await publicPage.locator('body').textContent()||'');
   for(const required of d.required)assert(publicText.includes(required),'Public legal content anchor missing '+d.slug+' :: '+required);
   assert.equal(await publicPage.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),true,'Desktop overflow '+d.slug);
   assert.equal(errors.length,0,'Desktop pageerror '+d.slug);
   await publicPage.screenshot({path:OUT+'/'+d.slug+'-desktop.png',fullPage:true});
   await publicPage.setViewportSize({width:390,height:844});await publicPage.reload({waitUntil:'domcontentloaded'});
   assert.equal(await publicPage.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),true,'Mobile overflow '+d.slug);
   await publicPage.screenshot({path:OUT+'/'+d.slug+'-mobile.png',fullPage:true});
   await publicPage.close();

   const original=String(base.items[0]?.title||'');
   assert(original&&base.items[0]?.kind==='lead','Controlled target row changed '+d.table);
   const qa=original+' [QA-'+process.env.GITHUB_RUN_ID+']';
   try{
    const first=await selectTitle(d,wp.id,original);
    // Prove a detached shell label on the same Page resolves to its precise
    // physical source row/description field rather than to another section.
    const shellNode=first.frame.locator('[data-esc-source-table="'+d.table+'"][data-esc-source-row="'+sectionEyebrow.i+'"][data-esc-source-field="description"]').first();
    await shellNode.waitFor({state:'visible',timeout:20000});await shellNode.click();
    await selectedEditor(d,'Aqua Thanh Xuân','shell:section_eyebrow');

    await writeTitle(d,wp.id,original,qa);audit.changed++;record();
    // Reload Builder is an independent mapping/readback check.
    await admin.reload({waitUntil:'domcontentloaded',timeout:60000});
    const reloaded=admin.frameLocator('#esc-vb-frame').locator('[data-esc-source-table="'+d.table+'"] [data-esc-source-row="0"] [data-esc-source-field="title"]').first();
    await reloaded.filter({hasText:qa}).waitFor({state:'visible',timeout:65000});
    await writeTitle(d,wp.id,qa,original);audit.restored++;record();
    const restored=await table(d.table);
    assert.deepEqual(restored.items,base.items,'Table not fully restored '+d.table);
    await admin.reload({waitUntil:'domcontentloaded',timeout:60000});
    await admin.frameLocator('#esc-vb-frame').locator('[data-esc-source-table="'+d.table+'"] [data-esc-source-row="0"] [data-esc-source-field="title"]').filter({hasText:original}).waitFor({state:'visible',timeout:65000});
   }catch(error){
    // Fail closed: if the QA marker reached WordPress but the UI path failed,
    // restore this exact cell through the native TablePress editor only when
    // all other source rows still equal the recorded baseline.
    const current=await table(d.table);
    if(current.items?.[0]?.title===qa){
      for(let i=1;i<base.items.length;i++)assert.deepEqual(current.items[i],base.items[i],'Concurrent edit prevents safe cleanup '+d.table);
      await admin.goto(WP+'/wp-admin/admin.php?page=tablepress&action=edit&table_id='+d.table,{waitUntil:'domcontentloaded',timeout:60000});
      await admin.waitForFunction(()=>Boolean(window.tp?.editor?.getData),null,{timeout:25000});
      const grid=await admin.evaluate(()=>window.tp.editor.getData());
      const newGrid=grid.map(r=>[...r]);newGrid[2][1]=original;
      const editNonce=(await admin.content()).match(/edit_table:\s*'([^']+)'/)?.[1];assert(editNonce,'TablePress nonce missing');
      const form=new URLSearchParams();
      for(const [k,v] of [
       ['action','tablepress_save_table'],['_ajax_nonce',editNonce],['tablepress[id]',d.table],['tablepress[new_id]',d.table],
       ['tablepress[name]',String(current.name||d.table)],['tablepress[description]',String(current.description||'')],
       ['tablepress[data]',JSON.stringify(newGrid)],['tablepress[options]',JSON.stringify(current.options||{})],
       ['tablepress[visibility]',JSON.stringify(current.visibility||{rows:newGrid.map(()=>1),columns:[1,1,1,1]})],
       ['tablepress[number][rows]',String(newGrid.length)],['tablepress[number][columns]','4'],['custom_api',''],['custom_image',''],['custom_cols',''],['custom_rows','']
      ])form.append(k,v);
      const saved=await admin.evaluate(async body=>{const r=await fetch('/wp-admin/admin-ajax.php',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8'},body});return {status:r.status,json:await r.json()};},form.toString());
      assert(saved.status===200&&saved.json?.success===true,'Native cleanup failed '+d.table);
      await expectTableTitle(d.table,0,original);audit.restored++;record();
    }
    throw error;
   }
   audit.pages.push({id:wp.id,slug:d.slug,table:d.table,items:base.items.length,builder_save_restore:'PASS',public_desktop_mobile:'PASS'});
   record();
  }
  assert.equal(audit.changed,3);assert.equal(audit.restored,3);
  audit.result='PASS';audit.cleanup_remaining=0;record();
  console.log('AQUA_LEGAL_PAGES_QA_PASS '+JSON.stringify(audit));
 }catch(error){
  audit.result='FAIL';audit.error=String(error.stack||error).slice(0,1800);
  // Re-check for a leftover QA suffix without mutating unrelated values.
  try{
   let left=0;
   for(const d of defs){const t=await table(d.table);left+=(t.items||[]).filter(x=>/ \[QA-\d+\]$/.test(String(x.title||''))).length;}
   audit.cleanup_remaining=left;
  }catch{}
  record();
  console.error('AQUA_LEGAL_PAGES_QA_FAIL='+audit.error);
  process.exitCode=1;
 }finally{await browser.close();}
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
