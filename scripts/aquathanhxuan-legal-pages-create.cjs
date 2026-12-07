'use strict';
// WRITE_SCOPE: exactly three legal-information WordPress Pages and their three
// native ESC Tables: privacy/support_privacy, terms/support_terms,
// protectpolicy/support_protectpolicy. No footer, Product, Order, customer,
// payment, existing support Page/Table, or temporary test record is mutated.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const WP='https://admin.aquathanhxuan.io.vn';
assert(process.env.WP_ADMIN_USERNAME&&process.env.WP_ADMIN_PASSWORD,'Missing WordPress admin credentials');

const shell=[
 ['shell','breadcrumb_home','Trang chủ',''],
 ['shell','breadcrumb_support','Chính sách',''],
 ['shell','breadcrumb_aria','Đường dẫn trang',''],
 ['shell','hero_badge','Aqua Thanh Xuân · Chính sách & điều khoản',''],
 ['shell','aside_aria','Kênh hỗ trợ',''],
 ['shell','article_aria','Nội dung chính sách',''],
 ['shell','aside_title','Bạn cần làm rõ thông tin?',''],
 ['shell','aside_description','Đội ngũ Aqua Thanh Xuân sẵn sàng hỗ trợ các câu hỏi liên quan đến chính sách, đơn hàng và việc sử dụng website.',''],
 ['shell','phone_prefix','Gọi',''],
 ['shell','zalo_link','Trao đổi qua Zalo',''],
 ['shell','facebook_link','Facebook Aqua Thanh Xuân',''],
 ['shell','address_title','Địa chỉ liên hệ',''],
 ['shell','section_eyebrow','Aqua Thanh Xuân','']
];

const defs=[
 {
  slug:'privacy',title:'Chính sách bảo mật',key:'privacy',table:'support_privacy',
  description:'Thông tin về cách Aqua Thanh Xuân tiếp nhận, sử dụng và bảo vệ thông tin khi khách hàng truy cập website, liên hệ hoặc mua hàng.',
  items:[
   ['lead','Tôn trọng quyền riêng tư của bạn','Aqua Thanh Xuân chỉ sử dụng thông tin phù hợp với mục đích vận hành website, hỗ trợ khách hàng và xử lý giao dịch. Việc xử lý dữ liệu được giới hạn theo nhu cầu thực tế và quy định pháp luật hiện hành.',''],
   ['heading','Thông tin có thể được tiếp nhận','Tùy cách bạn sử dụng website, một số nhóm thông tin có thể phát sinh trong quá trình tương tác.',''],
   ['feature','Thông tin liên hệ','Họ tên, số điện thoại, email hoặc địa chỉ khi bạn chủ động cung cấp để được tư vấn, giao nhận hay hỗ trợ đơn hàng.','user-round'],
   ['feature','Thông tin đơn hàng','Sản phẩm, số lượng, địa chỉ giao nhận, ghi chú và trạng thái xử lý cần thiết cho việc thực hiện giao dịch.','shopping-bag'],
   ['feature','Thông tin kỹ thuật','Dữ liệu trình duyệt, thiết bị, nhật ký lỗi hoặc cookie cần thiết để website hoạt động, bảo mật và cải thiện trải nghiệm.','shield-check'],
   ['feature','Nội dung trao đổi','Thông tin bạn gửi qua biểu mẫu, hotline, Zalo, email, Facebook hoặc các kênh hỗ trợ chính thức.','messages-square'],
   ['heading','Thông tin được dùng để làm gì?','Mục đích sử dụng phải gắn với việc cung cấp dịch vụ, hỗ trợ hoặc bảo vệ hệ thống.',''],
   ['step','Xử lý yêu cầu và đơn hàng','Xác nhận thông tin, giao nhận, thanh toán, bảo hành, đổi trả hoặc các yêu cầu hỗ trợ liên quan.',''],
   ['step','Vận hành và bảo mật website','Duy trì chức năng, phòng ngừa hành vi bất thường, xử lý lỗi và bảo vệ tài khoản hoặc phiên giao dịch.',''],
   ['step','Cải thiện trải nghiệm','Đánh giá cách các chức năng được sử dụng để điều chỉnh nội dung, hiệu năng và khả năng hỗ trợ khách hàng khi phù hợp.',''],
   ['heading','Quyền và lựa chọn của bạn','',''],
   ['faq','Tôi có thể yêu cầu cập nhật thông tin không?','Bạn có thể liên hệ các kênh chính thức để đề nghị kiểm tra, cập nhật hoặc xử lý thông tin trong phạm vi pháp luật cho phép và sau khi xác minh yêu cầu phù hợp.',''],
   ['faq','Aqua Thanh Xuân có yêu cầu mật khẩu hoặc mã OTP qua trang chính sách không?','Không. Không cung cấp mật khẩu, mã OTP, thông tin thẻ hoặc dữ liệu xác thực nhạy cảm trong nội dung liên hệ thông thường.',''],
   ['note','Liên hệ về quyền riêng tư','Nếu cần làm rõ cách thông tin được xử lý, hãy sử dụng hotline, Zalo, email hoặc Facebook được công bố trên website để gửi yêu cầu.','']
  ]
 },
 {
  slug:'terms',title:'Thỏa thuận sử dụng',key:'terms',table:'support_terms',
  description:'Các nguyên tắc cơ bản khi truy cập, sử dụng nội dung, tạo yêu cầu mua hàng và tương tác với website Aqua Thanh Xuân.',
  items:[
   ['lead','Sử dụng website minh bạch và có trách nhiệm','Khi truy cập hoặc sử dụng các chức năng của website, bạn đồng ý tuân thủ các nguyên tắc sử dụng hợp lý, cung cấp thông tin chính xác khi cần và không gây ảnh hưởng đến hệ thống hoặc quyền của người khác.',''],
   ['heading','Phạm vi sử dụng website','Website cung cấp thông tin sản phẩm, nội dung tham khảo và các chức năng hỗ trợ mua hàng, liên hệ hoặc quản lý giao dịch.',''],
   ['feature','Thông tin sản phẩm','Hình ảnh, mô tả, giá và tình trạng hàng được cập nhật để hỗ trợ lựa chọn; thông tin thực tế tại thời điểm xác nhận đơn là căn cứ xử lý giao dịch.','package-search'],
   ['feature','Tài khoản và thông tin cá nhân','Bạn có trách nhiệm bảo vệ thông tin đăng nhập của mình và chỉ cung cấp dữ liệu cần thiết, chính xác khi sử dụng dịch vụ.','circle-user-round'],
   ['feature','Đặt hàng và thanh toán','Đơn hàng chỉ được xử lý theo phương thức, trạng thái và thông tin xác nhận được hệ thống hoặc đội ngũ Aqua Thanh Xuân ghi nhận.','credit-card'],
   ['feature','Nội dung và hệ thống','Không sử dụng website cho mục đích gây gián đoạn, khai thác trái phép, phát tán nội dung độc hại hoặc xâm phạm quyền hợp pháp của bên khác.','shield'],
   ['heading','Khi thực hiện mua hàng','Hãy kiểm tra kỹ thông tin trước khi xác nhận để hạn chế sai sót trong quá trình xử lý.',''],
   ['step','Kiểm tra sản phẩm và thông tin nhận hàng','Đối chiếu tên sản phẩm, số lượng, giá hiển thị, thông tin liên hệ và địa chỉ giao nhận trước khi gửi đơn.',''],
   ['step','Theo dõi xác nhận đơn','Việc tiếp nhận đơn không thay thế bước xác minh tình trạng hàng, phương thức giao nhận hoặc các điều kiện phát sinh cần được trao đổi.',''],
   ['step','Thực hiện theo chính sách liên quan','Đổi trả, bảo hành, bảo mật và bảo vệ dữ liệu được áp dụng theo nội dung chính sách tương ứng và quy định pháp luật hiện hành.',''],
   ['heading','Câu hỏi thường gặp','',''],
   ['faq','Giá hoặc tình trạng hàng có thể thay đổi không?','Có thể có thay đổi do tồn kho, chương trình bán hàng hoặc cập nhật từ nhà cung cấp. Khi có khác biệt ảnh hưởng đến đơn, Aqua Thanh Xuân sẽ trao đổi trước khi tiếp tục xử lý.',''],
   ['faq','Liên kết đến nền tảng khác được áp dụng thế nào?','Các nền tảng bên ngoài có thể có điều khoản và chính sách riêng. Bạn nên kiểm tra thông tin của dịch vụ đó trước khi tiếp tục tương tác.',''],
   ['note','Phạm vi thỏa thuận','Nội dung này mô tả nguyên tắc sử dụng website và không làm hạn chế các quyền, nghĩa vụ bắt buộc theo quy định pháp luật hiện hành.','']
  ]
 },
 {
  slug:'protectpolicy',title:'Chính sách bảo vệ dữ liệu cá nhân',key:'protectpolicy',table:'support_protectpolicy',
  description:'Nguyên tắc Aqua Thanh Xuân áp dụng để giới hạn truy cập, bảo vệ và xử lý dữ liệu cá nhân trong quá trình phục vụ khách hàng.',
  items:[
   ['lead','Bảo vệ dữ liệu trong suốt quá trình sử dụng','Aqua Thanh Xuân áp dụng các biện pháp tổ chức và kỹ thuật phù hợp với phạm vi vận hành để hạn chế truy cập, sử dụng hoặc tiết lộ dữ liệu cá nhân không đúng mục đích.',''],
   ['heading','Các nguyên tắc bảo vệ','Việc xử lý dữ liệu được gắn với mục đích rõ ràng và chỉ thực hiện trong phạm vi cần thiết cho hoạt động đã được xác định.',''],
   ['feature','Đúng mục đích','Thông tin được sử dụng cho giao dịch, hỗ trợ, vận hành, bảo mật hoặc nghĩa vụ cần thiết liên quan đến dịch vụ.','target'],
   ['feature','Giới hạn truy cập','Quyền truy cập được giới hạn theo vai trò và nhu cầu xử lý công việc, thay vì mặc định mở cho mọi người.','key-round'],
   ['feature','Bảo vệ trong hệ thống','Các biện pháp phù hợp được sử dụng để giảm rủi ro mất mát, truy cập trái phép hoặc thay đổi dữ liệu ngoài ý muốn.','shield-check'],
   ['feature','Tôn trọng quyền của chủ thể dữ liệu','Yêu cầu liên quan đến dữ liệu được tiếp nhận qua kênh chính thức và xử lý sau khi có đủ thông tin xác minh cần thiết.','user-check'],
   ['heading','Vòng đời xử lý dữ liệu','Dữ liệu được xem xét theo từng giai đoạn từ khi tiếp nhận đến khi không còn cần cho mục đích hợp pháp đã xác định.',''],
   ['step','Tiếp nhận','Chỉ thu thập thông tin phát sinh từ việc bạn chủ động cung cấp hoặc từ hoạt động kỹ thuật cần thiết của website.',''],
   ['step','Sử dụng','Dữ liệu được dùng trong phạm vi cần thiết để thực hiện yêu cầu, giao dịch, hỗ trợ và bảo vệ hệ thống.',''],
   ['step','Lưu trữ và kiểm soát truy cập','Thời gian và phạm vi lưu trữ phụ thuộc mục đích xử lý, nghĩa vụ liên quan và yêu cầu vận hành hợp pháp.',''],
   ['step','Xử lý khi không còn cần thiết','Dữ liệu có thể được xóa, ẩn danh hoặc xử lý theo quy trình phù hợp khi mục đích lưu giữ không còn, trừ trường hợp pháp luật yêu cầu khác.',''],
   ['heading','Yêu cầu và sự cố dữ liệu','',''],
   ['faq','Tôi gửi yêu cầu liên quan đến dữ liệu cá nhân bằng cách nào?','Hãy sử dụng kênh liên hệ chính thức và nêu rõ nội dung cần hỗ trợ. Aqua Thanh Xuân có thể yêu cầu thông tin cần thiết để xác minh đúng người và phạm vi yêu cầu.',''],
   ['faq','Nếu phát hiện dấu hiệu bất thường thì nên làm gì?','Hãy thông báo sớm qua kênh hỗ trợ chính thức, đồng thời không chia sẻ mật khẩu, mã OTP hoặc dữ liệu xác thực nhạy cảm trong nội dung công khai.',''],
   ['note','Cập nhật chính sách','Nội dung có thể được điều chỉnh khi quy trình vận hành hoặc yêu cầu pháp luật thay đổi. Phiên bản được công bố trên website là nội dung đang áp dụng tại thời điểm truy cập.','']
  ]
 }
];

const header=['kind','title','description','lucide-icon'];
const labels=['Loại khối','Tiêu đề','Mô tả','Biểu tượng'];
const rowsFor=d=>[header,labels,...d.items,...shell];
const editTable=id=>WP+'/wp-admin/admin.php?page=tablepress&action=edit&table_id='+id;
const api=path=>WP+'/wp-json'+path;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(60000);
 page.on('dialog',async d=>{if(d.type()==='beforeunload'||d.type()==='confirm')await d.accept();else await d.dismiss()});
 const audit={createdTables:[],existingTables:[],createdPages:[],existingPages:[],changed:0,skipped_unchanged:0,temporary_created:0,cleanup_remaining:0};
 try{
  await page.goto(WP+'/wp-login.php',{waitUntil:'domcontentloaded'});
  if(await page.locator('#user_login').count()){
   await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
   await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
   await page.locator('#wp-submit').click();
  }
  await page.waitForURL(u=>u.pathname.startsWith('/wp-admin/'),{timeout:50000});
  const nonceRes=await page.request.get(WP+'/wp-admin/admin-ajax.php?action=rest-nonce');
  assert.equal(nonceRes.status(),200,'REST nonce unavailable');
  const restHeaders={'X-WP-Nonce':(await nonceRes.text()).trim(),'Cache-Control':'no-cache'};
  console.log('LEGAL_AUTH_PASS');

  const findAllocatedTable=async(d,expected)=>{
   const wantedTitle='Chính sách - '+d.title;
   const wantedDescription='Nội dung '+d.title+' quản lý qua ESC Table / Visual Builder';
   const matches=[];
   for(let pageNo=1;pageNo<=20;pageNo++){
    const r=await page.request.get(api('/tablepress/v1/tables/prefix/all?page='+pageNo+'&per_page=30&allocated='+Date.now()),{
      headers:restHeaders,timeout:40000,failOnStatusCode:false});
    assert.equal(r.status(),200,'Cannot inventory allocated TablePress records');
    const rows=await r.json();
    for(const t of rows){
      if(t?.id===d.table||t?.title!==wantedTitle||t?.description!==wantedDescription)continue;
      const blankFields=Array.isArray(t.fields)&&t.fields.length===4&&
        t.fields.every(x=>!String(x?.key||'')&&!String(x?.label||''));
      const blankItems=Array.isArray(t.items)&&t.items.length===expected.length-2&&
        t.items.every(x=>Object.values(x||{}).every(v=>!String(v||'')));
      if(blankFields&&blankItems&&!String(t?.meta?.api||'').trim()&&!String(t?.meta?.image||'').trim())matches.push(t);
    }
    const pages=Number(r.headers()['x-wp-totalpages']||'1');
    if(pageNo>=pages)break;
   }
   assert(matches.length<=1,'Ambiguous allocated TablePress records for '+d.table);
   return matches[0]||null;
  };

  for(const d of defs){
   const expected=rowsFor(d);
   const res=await page.request.get(api('/tablepress/v1/table/'+d.table)+'?legal='+Date.now(),{headers:restHeaders,timeout:40000,failOnStatusCode:false});
   if(res.status()===200){
    const table=await res.json();
    assert.deepEqual(table.fields?.map(x=>x.key),header,'Existing legal Table schema mismatch '+d.table);
    assert.deepEqual(table.fields?.map(x=>x.label),labels,'Existing legal Table labels mismatch '+d.table);
    assert.deepEqual((table.items||[]).map(x=>[x.kind,x.title,x.description,x['lucide-icon']||x.icon||'']),
      expected.slice(2),'Existing legal Table content differs '+d.table);
    audit.existingTables.push(d.table);audit.skipped_unchanged++;
    console.log('LEGAL_TABLE_ALREADY_EXISTS='+d.table+' items='+table.items.length);
    continue;
   }
   assert.equal(res.status(),404,'Unexpected legal Table response '+d.table);
   const allocated=await findAllocatedTable(d,expected);
   let tempId=String(allocated?.id||'');
   if(allocated){
    console.log('LEGAL_ALLOCATED_TABLE_RESUME='+JSON.stringify({target:d.table,tempId}));
   }else{
    await page.goto(WP+'/wp-admin/admin.php?page=tablepress_add',{waitUntil:'domcontentloaded'});
    await page.locator('[name="table[name]"]').fill('Chính sách - '+d.title);
    await page.locator('[name="table[description]"]').fill('Nội dung '+d.title+' quản lý qua ESC Table / Visual Builder');
    await page.locator('[name="table[rows]"]').fill(String(expected.length));
    await page.locator('[name="table[columns]"]').fill('4');
    await page.getByRole('button',{name:'Add Table'}).click();
    await page.waitForURL(u=>u.searchParams.get('action')==='edit'&&u.searchParams.has('table_id'),{timeout:50000});
    tempId=String(new URL(page.url()).searchParams.get('table_id')||'');
    audit.temporary_created++;
    console.log('LEGAL_ALLOCATED_TABLE_NEW='+JSON.stringify({target:d.table,tempId}));
   }
   assert(/^[a-zA-Z0-9_-]+$/.test(tempId),'Invalid allocated TablePress ID');
   let editNonce='';
   for(let attempt=0;attempt<3&&!editNonce;attempt++){
    await page.goto(editTable(tempId),{waitUntil:'domcontentloaded',timeout:60000});
    if(attempt)await sleep(900);
    editNonce=(await page.content()).match(/edit_table: *'([^']+)'/)?.[1]||'';
   }
   assert(editNonce,'Native TablePress edit nonce missing '+tempId);
   const tempRes=await page.request.get(api('/tablepress/v1/table/'+tempId)+'?allocated='+Date.now(),{
     headers:restHeaders,timeout:40000,failOnStatusCode:false});
   assert.equal(tempRes.status(),200,'Allocated TablePress record unreadable '+tempId);
   const temp=await tempRes.json();
   const form=new URLSearchParams();
   for(const [key,value] of [
     ['action','tablepress_save_table'],['_ajax_nonce',editNonce],
     ['tablepress[id]',tempId],['tablepress[new_id]',d.table],
     ['tablepress[name]','Chính sách - '+d.title],
     ['tablepress[description]','Nội dung '+d.title+' quản lý qua ESC Table / Visual Builder'],
     ['tablepress[data]',JSON.stringify(expected)],
     ['tablepress[options]',JSON.stringify(temp.options||{})],
     ['tablepress[visibility]',JSON.stringify({rows:expected.map(()=>1),columns:[1,1,1,1]})],
     ['tablepress[number][rows]',String(expected.length)],
     ['tablepress[number][columns]','4'],
     ['custom_api',''],['custom_image',''],['custom_cols',''],['custom_rows','']
   ])form.append(key,value);
   const saved=await page.evaluate(async body=>{
     const response=await fetch('/wp-admin/admin-ajax.php',{method:'POST',credentials:'same-origin',
       headers:{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8'},body});
     return {status:response.status,json:await response.json()};
   },form.toString());
   assert(saved.status===200&&saved.json?.success===true&&saved.json?.table_id===d.table,
     'Native TablePress create/save failed '+d.table);
   const oldTemp=await page.request.get(api('/tablepress/v1/table/'+tempId)+'?renamed='+Date.now(),{
     headers:restHeaders,timeout:30000,failOnStatusCode:false});
   if(tempId!==d.table)assert.equal(oldTemp.status(),404,'Temporary TablePress ID still exists '+tempId);
   const verify=await page.request.get(api('/tablepress/v1/table/'+d.table)+'?verify='+Date.now(),{headers:restHeaders,timeout:40000});
   assert.equal(verify.status(),200,'Legal Table REST readback failed '+d.table);
   const table=await verify.json();
   assert.equal(table.items?.length,expected.length-2,'Legal Table REST row count mismatch '+d.table);
   audit.createdTables.push(d.table);audit.changed++;
   if(audit.temporary_created>0)audit.temporary_created--;
   console.log('LEGAL_NATIVE_TABLE_PASS='+d.table+' items='+table.items.length);
  }

  const findPage=async d=>{
   const found=[];
   for(const status of ['publish','draft','pending','private']){
    const r=await page.request.get(api('/wp/v2/pages?context=edit&slug='+encodeURIComponent(d.slug)+'&status='+status+'&per_page=10&_fields=id,slug,status,title,content,acf'),{headers:restHeaders,timeout:40000,failOnStatusCode:false});
    if(r.status()===200)found.push(...await r.json());
   }
   // WordPress keeps post_name empty for a freshly saved draft. Recover only
   // our exact empty draft by its literal seed title instead of creating a duplicate.
   const drafts=await page.request.get(api('/wp/v2/pages?context=edit&status=draft&search='+encodeURIComponent(d.slug)+'&per_page=20&orderby=date&order=desc&_fields=id,slug,status,title,content,acf'),{
    headers:restHeaders,timeout:40000,failOnStatusCode:false});
   if(drafts.status()===200){
    for(const x of await drafts.json()){
      const rawTitle=String(x.title?.raw||x.title?.rendered||'').replace(/<[^>]*>/g,'').trim();
      const rawContent=String(x.content?.raw||'').trim();
      if(rawTitle===d.slug && !String(x.slug||'') && !rawContent &&
        !String(x.acf?.action||'') && !String(x.acf?.key||''))found.push(x);
    }
   }
   const unique=[...new Map(found.map(x=>[x.id,x])).values()];
   assert(unique.length<=1,'Multiple WordPress Pages/drafts match legal route '+d.slug);
   return unique[0]||null;
  };

  for(const d of defs){
   let current=await findPage(d);
   if(current?.status==='publish'){
    assert.equal(current.slug,d.slug,'Published legal slug mismatch');
    assert.equal(current.acf?.action,'SupportPage','Published legal action mismatch '+d.slug);
    assert.equal(current.acf?.key,d.key,'Published legal key mismatch '+d.slug);
    assert.equal(current.acf?.product_lang?.value||current.acf?.product_lang,'vi','Published legal locale mismatch '+d.slug);
    assert(String(current.content?.raw||current.content?.rendered||'').includes('[table id='+d.table+' /]'),
      'Published legal Page missing native shortcode '+d.slug);
    audit.existingPages.push({id:current.id,slug:d.slug});audit.skipped_unchanged++;
    console.log('LEGAL_PAGE_ALREADY_EXISTS='+d.slug+' id='+current.id);
    continue;
   }

   let id=current?.id||null;
   if(current){
    const rawTitle=String(current.title?.raw||current.title?.rendered||'').replace(/<[^>]*>/g,'').trim();
    assert([d.slug,d.title].includes(rawTitle),'Refusing unrelated draft with legal route '+d.slug);
    if(current.acf?.action)assert.equal(current.acf.action,'SupportPage','Draft legal action mismatch '+d.slug);
    if(current.acf?.key)assert.equal(current.acf.key,d.key,'Draft legal key mismatch '+d.slug);
    console.log('LEGAL_PAGE_RESUME_DRAFT='+d.slug+' id='+id+' slug='+String(current.slug||'(empty)'));
   } else {
    await page.goto(WP+'/wp-admin/post-new.php?post_type=page',{waitUntil:'domcontentloaded',timeout:60000});
    await page.locator('#title').fill(d.slug);
    await page.locator('#save-post').click();
    await page.waitForURL(u=>u.pathname.endsWith('/wp-admin/post.php')&&/^[0-9]+$/.test(u.searchParams.get('post')||''),{timeout:60000});
    id=Number(new URL(page.url()).searchParams.get('post'));
    assert(Number.isSafeInteger(id)&&id>0,'Legal draft Page ID missing '+d.slug);
    current=await findPage(d);
    assert(current&&current.id===id,'Legal draft recovery failed '+d.slug);
    console.log('LEGAL_DRAFT_ALLOCATED='+d.slug+' id='+id+' slug='+String(current.slug||'(empty)'));
   }

   // Pin the public route before changing the visible Vietnamese title.
   if(current.status!=='publish' && current.slug!==d.slug){
    const slugRes=await page.request.post(api('/wp/v2/pages/'+id),{
      headers:{...restHeaders,'Content-Type':'application/json'},
      data:{slug:d.slug},timeout:40000,failOnStatusCode:false});
    assert.equal(slugRes.status(),200,'Cannot pin legal Page slug '+d.slug);
    const slugged=await slugRes.json();
    assert.equal(slugged.slug,d.slug,'WordPress did not persist legal slug '+d.slug);
    current=slugged;
    console.log('LEGAL_DRAFT_SLUG_PINNED='+d.slug+' id='+id);
   }

   await page.goto(WP+'/wp-admin/post.php?post='+id+'&action=edit',{waitUntil:'domcontentloaded',timeout:60000});
   await page.locator('#title').fill(d.title);
   await page.locator('[data-name="action"] input').fill('SupportPage');
   await page.locator('[data-name="key"] input').fill(d.key);
   await page.locator('[data-name="product_lang"] select').selectOption('vi');

   const existingContent=await page.locator('#content').inputValue();
   if(!existingContent.includes('[table id='+d.table+' /]')){
    assert(!existingContent.trim(),'Refusing to replace non-empty draft content '+d.slug);
    await page.evaluate(()=>{
      const editor=window.tinymce?.get('content');
      if(editor&&!editor.isHidden())editor.hide();
      const wrap=document.getElementById('wp-content-wrap');
      if(!wrap)throw Error('Missing Classic Editor wrapper');
      wrap.classList.remove('tmce-active');wrap.classList.add('html-active');
      const textarea=document.getElementById('content');
      if(!(textarea instanceof HTMLTextAreaElement))throw Error('Missing Page editor textarea');
      textarea.focus();textarea.setSelectionRange(textarea.value.length,textarea.value.length);
      window.wpActiveEditor='content';
    });
    const button=page.locator('#qt_content_tablepress_quicktags_button');
    await button.waitFor({state:'attached',timeout:15000});
    await button.evaluate(el=>el.click());
    const shortcode='[table id='+d.table+' /]';
    const modal=page.frameLocator('#TB_iframeContent');
    let picker=modal.locator('input.insert-shortcode[title="'+shortcode+'"]');
    if(!(await picker.isVisible().catch(()=>false))){
     const search=modal.locator('#tables_search-search-input');
     await search.waitFor({state:'visible',timeout:20000});
     await search.fill(d.table);
     await search.press('Enter');
     picker=modal.locator('input.insert-shortcode[title="'+shortcode+'"]');
    }
    await picker.waitFor({state:'visible',timeout:25000});
    await picker.click();
    await page.waitForFunction(token=>document.querySelector('#content')?.value.includes(token),shortcode,{timeout:20000});
    const html=await page.locator('#content').inputValue();
    assert(html.includes('tablepress-preview-wrap')&&html.includes('data-table-id="'+d.table+'"'),
      'Native Insert Code wrapper incomplete '+d.table);
   }

   await page.evaluate(({title,description})=>{
    const inputTitle=document.querySelector('#yoast_wpseo_title');
    const inputDesc=document.querySelector('#yoast_wpseo_metadesc');
    for(const [node,value] of [[inputTitle,title],[inputDesc,description]]){
      if(!(node instanceof HTMLInputElement||node instanceof HTMLTextAreaElement))continue;
      node.value=value;node.dispatchEvent(new Event('input',{bubbles:true}));node.dispatchEvent(new Event('change',{bubbles:true}));
    }
   },{title:d.title+' | Aqua Thanh Xuân',description:d.description});

   const publish=page.locator('#publish');
   await publish.waitFor({state:'attached'});
   await publish.click();
   await sleep(2200);
   let fresh=null;
   for(let attempt=0;attempt<7;attempt++){
    fresh=await findPage(d);
    if(fresh?.status==='publish')break;
    await sleep(900);
   }
   assert(fresh&&fresh.status==='publish','Legal Page was not published '+d.slug);
   assert.equal(fresh.id,id,'Legal Page ID changed '+d.slug);
   assert.equal(fresh.slug,d.slug,'Published legal slug changed '+d.slug);
   assert.equal(fresh.acf?.action,'SupportPage','Legal action not saved '+d.slug);
   assert.equal(fresh.acf?.key,d.key,'Legal key not saved '+d.slug);
   assert.equal(fresh.acf?.product_lang?.value||fresh.acf?.product_lang,'vi','Legal locale not saved '+d.slug);
   assert(String(fresh.content?.raw||fresh.content?.rendered||'').includes('[table id='+d.table+' /]'),
     'Legal native shortcode missing after publish '+d.slug);
   audit.createdPages.push({id,slug:d.slug});audit.changed++;
   console.log('LEGAL_NATIVE_PAGE_PASS='+JSON.stringify({id,slug:d.slug,table:d.table,key:d.key}));
  }

  assert.equal(audit.createdPages.length+audit.existingPages.length,3,'Legal Page set incomplete');
  assert.equal(audit.createdTables.length+audit.existingTables.length,3,'Legal Table set incomplete');
  console.log('LEGAL_CMS_WRITE_SCOPE_PASS='+JSON.stringify(audit));
 }catch(error){
  console.error('LEGAL_CMS_WRITE_FAIL='+String(error.stack||error));
  console.error('LEGAL_CMS_PARTIAL_PROGRESS='+JSON.stringify(audit));
  process.exitCode=1;
 }finally{await browser.close();}
})().catch(error=>{console.error('LEGAL_CMS_FATAL='+String(error.stack||error));process.exitCode=1;});
