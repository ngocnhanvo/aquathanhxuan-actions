'use strict';
// LEGAL_CONTENT_PROFILE: cart/order -> delivery, no online payment; reviewed 2026-12-08.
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
  description:'Chính sách về thông tin khách hàng được tiếp nhận khi đặt hàng, liên hệ và giao nhận tại Aqua Thanh Xuân.',
  items:[
   ['lead','Bảo mật thông tin gắn với nhu cầu thực tế','Aqua Thanh Xuân chỉ tiếp nhận và sử dụng thông tin cần thiết để tiếp nhận đơn hàng, liên hệ xác nhận, tổ chức giao nhận, hỗ trợ sau bán hàng và bảo vệ hoạt động của website. Website không thực hiện thanh toán trực tuyến và không yêu cầu khách hàng cung cấp số thẻ, mã CVV hoặc mã OTP thanh toán.',''],
   ['heading','Thông tin có thể được tiếp nhận','Phạm vi thông tin phụ thuộc vào nội dung bạn chủ động cung cấp khi đặt hàng hoặc liên hệ.',''],
   ['feature','Thông tin người đặt và người nhận','Họ tên, số điện thoại, địa chỉ nhận hàng và email nếu bạn chủ động nhập.','user-round'],
   ['feature','Thông tin đơn hàng và giao nhận','Sản phẩm, số lượng, địa chỉ giao hàng, ghi chú nhận hàng và các thông tin cần thiết để xác nhận hoặc thực hiện đơn.','shopping-bag'],
   ['feature','Nội dung trao đổi','Thông tin bạn gửi qua biểu mẫu, hotline, Zalo, email, Facebook hoặc các kênh hỗ trợ chính thức của Aqua Thanh Xuân.','messages-square'],
   ['feature','Thông tin kỹ thuật cần thiết','Dữ liệu trình duyệt, thiết bị, nhật ký lỗi hoặc cookie cần thiết có thể phát sinh để website vận hành, duy trì phiên, phòng ngừa lỗi và bảo đảm an toàn hệ thống.','shield-check'],
   ['heading','Mục đích sử dụng thông tin','Thông tin chỉ được xử lý trong phạm vi phù hợp với yêu cầu hoặc giao dịch của khách hàng và nghĩa vụ pháp lý liên quan.',''],
   ['step','Tiếp nhận và xác nhận đơn hàng','Kiểm tra sản phẩm, số lượng, thông tin liên hệ, khả năng cung cấp và các nội dung cần trao đổi trước khi thực hiện đơn.',''],
   ['step','Tổ chức giao nhận','Liên hệ người nhận, chuẩn bị hàng, xác định phương thức giao và chuyển thông tin cần thiết cho đơn vị vận chuyển khi có sử dụng dịch vụ vận chuyển.',''],
   ['step','Hỗ trợ sau bán hàng','Tiếp nhận yêu cầu đổi trả, bảo hành, khiếu nại hoặc các vấn đề phát sinh liên quan đến đơn hàng.',''],
   ['step','Vận hành và bảo vệ website','Duy trì chức năng, xử lý lỗi, phát hiện hoạt động bất thường và bảo vệ hệ thống hoặc phiên sử dụng.',''],
   ['heading','Chia sẻ thông tin trong phạm vi cần thiết','Aqua Thanh Xuân không cung cấp thông tin khách hàng cho bên khác để sử dụng ngoài mục đích phù hợp với giao dịch, trừ trường hợp có căn cứ hợp pháp.',''],
   ['faq','Thông tin nào có thể được cung cấp cho đơn vị vận chuyển?','Khi cần giao hàng, Aqua Thanh Xuân có thể cung cấp tối thiểu các thông tin cần thiết như tên người nhận, số điện thoại, địa chỉ giao hàng và thông tin kiện hàng hoặc đơn hàng cần cho việc giao nhận.',''],
   ['faq','Thông tin có thể được cung cấp trong trường hợp nào khác?','Thông tin có thể được cung cấp cho đơn vị hỗ trợ kỹ thuật, bên xử lý dữ liệu hoặc cơ quan có thẩm quyền khi thực sự cần cho việc vận hành, thực hiện yêu cầu của khách hàng hoặc theo quy định pháp luật. Phạm vi cung cấp được giới hạn theo mục đích tương ứng.',''],
   ['heading','Lưu giữ và quyền của khách hàng','Thông tin được lưu trong thời gian phù hợp với mục đích xử lý, yêu cầu vận hành, giải quyết giao dịch và nghĩa vụ pháp lý có liên quan.',''],
   ['faq','Tôi có thể yêu cầu kiểm tra, sửa hoặc xóa thông tin không?','Bạn có thể liên hệ các kênh chính thức của Aqua Thanh Xuân để yêu cầu được biết, kiểm tra, chỉnh sửa, rút lại sự đồng ý, yêu cầu xóa hoặc hạn chế xử lý dữ liệu trong phạm vi pháp luật cho phép. Aqua Thanh Xuân có thể yêu cầu thông tin cần thiết để xác minh đúng người gửi yêu cầu.',''],
   ['faq','Website có lưu thông tin thẻ thanh toán không?','Không. Website không thực hiện thanh toán trực tuyến và không yêu cầu nhập số thẻ, mã CVV hoặc mã OTP thanh toán. Việc thanh toán được thực hiện khi giao hàng hoặc theo phương thức hai bên thống nhất ngoài chức năng thanh toán trực tuyến của website.',''],
   ['note','Liên hệ về quyền riêng tư','Nếu cần làm rõ việc sử dụng thông tin hoặc thực hiện quyền liên quan đến dữ liệu cá nhân, hãy sử dụng các kênh liên hệ chính thức được công bố trên website Aqua Thanh Xuân.','']
  ]
 },
 {
  slug:'terms',title:'Thỏa thuận sử dụng',key:'terms',table:'support_terms',
  description:'Điều kiện sử dụng website, gửi đơn hàng, xác nhận, giao nhận và thanh toán áp dụng tại Aqua Thanh Xuân.',
  items:[
   ['lead','Điều kiện sử dụng và đặt hàng','Website Aqua Thanh Xuân cung cấp thông tin sản phẩm và chức năng để khách hàng thêm sản phẩm vào giỏ, gửi thông tin nhận hàng và tạo yêu cầu đặt hàng. Website không thu tiền trực tuyến; việc thanh toán được thực hiện khi giao hàng hoặc theo phương thức được Aqua Thanh Xuân và khách hàng thống nhất.',''],
   ['heading','Quy trình đặt hàng cơ bản','Khách hàng nên kiểm tra kỹ sản phẩm, số lượng và thông tin nhận hàng trước khi gửi đơn.',''],
   ['step','Thêm sản phẩm vào giỏ hàng','Bạn lựa chọn sản phẩm, số lượng và các tùy chọn hiển thị trên website trước khi chuyển sang bước cung cấp thông tin nhận hàng.',''],
   ['step','Gửi thông tin đặt hàng','Bạn cung cấp các thông tin cần thiết như họ tên, số điện thoại, địa chỉ nhận hàng và ghi chú giao hàng nếu có, sau đó gửi yêu cầu đặt hàng.',''],
   ['step','Aqua Thanh Xuân xác nhận đơn','Đơn gửi từ website là thông tin để Aqua Thanh Xuân tiếp nhận và xử lý. Tình trạng hàng, phương thức giao, phí vận chuyển và nội dung cần thiết khác có thể được xác nhận lại với khách hàng trước khi thực hiện.',''],
   ['step','Giao hàng và thanh toán','Hàng hóa được giao theo phương thức đã thống nhất. Website không xử lý thanh toán trực tuyến; khách hàng thanh toán khi giao hàng hoặc theo phương thức khác được hai bên xác nhận.',''],
   ['heading','Giá, chi phí và tình trạng hàng','Thông tin hiển thị trên website được sử dụng để hỗ trợ lựa chọn và đặt hàng; các khoản ảnh hưởng trực tiếp đến đơn phải được thể hiện hoặc trao đổi trước khi thực hiện.',''],
   ['feature','Giá sản phẩm','Giá được áp dụng theo thông tin hiển thị hoặc theo nội dung được xác nhận với khách hàng trong trường hợp có thay đổi hợp lệ trước khi thực hiện đơn.','badge-dollar-sign'],
   ['feature','Phí vận chuyển','Phí giao hàng có thể phụ thuộc địa chỉ nhận, loại hàng, kích thước, khối lượng hoặc đơn vị vận chuyển. Khoản phí chưa xác định chính xác trên website sẽ được thông báo hoặc thỏa thuận trước khi giao.','truck'],
   ['feature','Phương thức thanh toán','Website không có giao dịch thanh toán trực tuyến. Phương thức thanh toán được thực hiện khi giao hàng hoặc theo thỏa thuận cụ thể giữa khách hàng và Aqua Thanh Xuân.','banknote'],
   ['feature','Tình trạng sản phẩm','Tồn kho hoặc khả năng cung cấp có thể thay đổi. Khi có khác biệt ảnh hưởng đến đơn, Aqua Thanh Xuân sẽ liên hệ để khách hàng biết trước khi tiếp tục xử lý.','package-search'],
   ['heading','Rà soát, thay đổi và hủy yêu cầu đặt hàng','Khách hàng có trách nhiệm kiểm tra thông tin trước khi gửi và nên liên hệ sớm nếu cần điều chỉnh sau khi đã gửi đơn.',''],
   ['faq','Gửi đơn trên website có đồng nghĩa đơn đã được thanh toán hoặc chắc chắn được giao không?','Không. Website không thu tiền trực tuyến. Việc gửi đơn ghi nhận yêu cầu mua hàng; Aqua Thanh Xuân có thể cần xác nhận tình trạng hàng, thông tin nhận hàng, phí vận chuyển và phương thức thực hiện trước khi giao.',''],
   ['faq','Tôi có thể thay đổi hoặc hủy đơn không?','Bạn nên liên hệ Aqua Thanh Xuân sớm nhất có thể. Khả năng thay đổi hoặc hủy phụ thuộc vào trạng thái xử lý, đóng gói hoặc giao hàng và các chi phí thực tế đã phát sinh nếu có theo quy định áp dụng.',''],
   ['heading','Giao hàng, kiểm hàng và hỗ trợ sau bán hàng','Việc giao nhận được thực hiện theo thông tin đã xác nhận với khách hàng và chính sách tương ứng được công bố trên website.',''],
   ['faq','Tôi cần kiểm tra gì khi nhận hàng?','Bạn nên đối chiếu người nhận, sản phẩm, số lượng, tình trạng bên ngoài của kiện hàng và các thông tin có thể kiểm tra hợp lý tại thời điểm nhận. Nếu có bất thường, hãy phản hồi sớm qua kênh hỗ trợ chính thức.',''],
   ['faq','Đổi trả, bảo hành hoặc khiếu nại được xử lý thế nào?','Các yêu cầu được tiếp nhận theo chính sách đổi trả, bảo hành, khiếu nại và các quy định pháp luật có liên quan. Điều khoản này không loại trừ các quyền bắt buộc của người tiêu dùng theo pháp luật.',''],
   ['heading','Trách nhiệm khi sử dụng website','Không sử dụng website để gây gián đoạn hệ thống, gửi dữ liệu sai lệch có chủ ý, truy cập trái phép, phát tán nội dung độc hại hoặc xâm phạm quyền hợp pháp của tổ chức, cá nhân khác.',''],
   ['note','Hiệu lực và cập nhật','Aqua Thanh Xuân có thể cập nhật nội dung thỏa thuận khi quy trình vận hành hoặc quy định pháp luật thay đổi. Phiên bản được công bố trên website là phiên bản áp dụng tại thời điểm truy cập, nhưng không làm hạn chế quyền bắt buộc của khách hàng theo pháp luật.','']
  ]
 },
 {
  slug:'protectpolicy',title:'Chính sách bảo vệ dữ liệu cá nhân',key:'protectpolicy',table:'support_protectpolicy',
  description:'Nguyên tắc bảo vệ dữ liệu cá nhân của khách hàng trong quá trình đặt hàng, giao nhận và sử dụng website Aqua Thanh Xuân.',
  items:[
   ['lead','Bảo vệ dữ liệu theo đúng mục đích','Aqua Thanh Xuân bảo vệ dữ liệu cá nhân trong suốt quá trình tiếp nhận, sử dụng, lưu giữ và xử lý thông tin phục vụ đơn hàng, giao nhận, hỗ trợ khách hàng và vận hành website. Phạm vi xử lý được giới hạn theo mục đích thực tế và quy định pháp luật hiện hành.',''],
   ['heading','Vai trò và nguyên tắc xử lý','Trong phạm vi Aqua Thanh Xuân quyết định mục đích và cách thức xử lý thông tin khách hàng cho hoạt động đặt hàng và giao nhận, Aqua Thanh Xuân thực hiện trách nhiệm của bên kiểm soát hoặc bên kiểm soát và xử lý dữ liệu theo quy định áp dụng.',''],
   ['feature','Đúng mục đích','Chỉ xử lý dữ liệu cho mục đích đã xác định như tiếp nhận đơn, liên hệ xác nhận, giao hàng, hỗ trợ sau bán hàng, bảo vệ hệ thống và thực hiện nghĩa vụ pháp lý.','target'],
   ['feature','Tối thiểu cần thiết','Chỉ yêu cầu và sử dụng dữ liệu phù hợp với nhu cầu thực tế của giao dịch; website không yêu cầu dữ liệu thẻ hoặc mã xác thực thanh toán vì không có chức năng thanh toán trực tuyến.','list-filter'],
   ['feature','Giới hạn truy cập','Quyền truy cập dữ liệu được giới hạn cho người hoặc bộ phận cần sử dụng thông tin để thực hiện công việc phù hợp.','key-round'],
   ['feature','Bảo vệ hệ thống','Áp dụng biện pháp quản lý và kỹ thuật phù hợp để giảm rủi ro mất mát, truy cập trái phép, sử dụng sai mục đích hoặc thay đổi dữ liệu ngoài ý muốn.','shield-check'],
   ['heading','Sự đồng ý và quyền của chủ thể dữ liệu','Khi pháp luật yêu cầu sự đồng ý, việc xử lý phải gắn với loại dữ liệu, mục đích xử lý và thông tin cần thiết để khách hàng hiểu quyền của mình.',''],
   ['step','Đồng ý cho mục đích liên quan đến đơn hàng','Thông tin khách hàng cung cấp khi đặt hàng được sử dụng để tiếp nhận, xác nhận, giao nhận và hỗ trợ giao dịch theo nội dung được thông báo. Việc sử dụng cho mục đích khác cần có căn cứ phù hợp và cơ chế đồng ý riêng khi pháp luật yêu cầu.',''],
   ['step','Yêu cầu được biết, xem và chỉnh sửa','Khách hàng có thể liên hệ để yêu cầu thông tin về việc xử lý dữ liệu, kiểm tra hoặc đề nghị chỉnh sửa dữ liệu không chính xác trong phạm vi pháp luật cho phép.',''],
   ['step','Rút lại sự đồng ý, xóa hoặc hạn chế xử lý','Khách hàng có thể gửi yêu cầu rút lại sự đồng ý, xóa hoặc hạn chế xử lý dữ liệu theo quy định áp dụng. Một số dữ liệu vẫn có thể cần được lưu hoặc xử lý khi có căn cứ pháp lý độc lập, nghĩa vụ pháp luật hoặc yêu cầu giải quyết giao dịch.',''],
   ['step','Xác minh yêu cầu','Để bảo vệ dữ liệu, Aqua Thanh Xuân có thể yêu cầu thông tin hợp lý nhằm xác minh đúng người hoặc đúng phạm vi dữ liệu trước khi thực hiện yêu cầu.',''],
   ['heading','Lưu giữ, xóa dữ liệu và xử lý sự cố','Dữ liệu được quản lý theo vòng đời phù hợp với mục đích xử lý, hoạt động hỗ trợ khách hàng và nghĩa vụ pháp lý liên quan.',''],
   ['step','Lưu giữ có giới hạn','Thời gian lưu phụ thuộc vào mục đích xử lý, trạng thái đơn hàng, nhu cầu giải quyết đổi trả, bảo hành, khiếu nại, yêu cầu kế toán hoặc nghĩa vụ pháp luật có liên quan.',''],
   ['step','Xóa hoặc xử lý khi không còn cần thiết','Khi không còn mục đích hợp pháp để tiếp tục lưu giữ, dữ liệu được xem xét xóa, hủy, ẩn danh hoặc xử lý theo quy trình phù hợp, trừ trường hợp pháp luật yêu cầu tiếp tục lưu.',''],
   ['step','Xử lý dấu hiệu sự cố','Khi phát hiện dấu hiệu truy cập, sử dụng hoặc tiết lộ dữ liệu không phù hợp, Aqua Thanh Xuân thực hiện các biện pháp cần thiết để hạn chế ảnh hưởng, kiểm tra nguyên nhân và thực hiện nghĩa vụ thông báo hoặc khắc phục theo quy định áp dụng.',''],
   ['heading','Bên xử lý và đơn vị liên quan','Aqua Thanh Xuân chỉ cung cấp dữ liệu cho bên khác trong phạm vi cần thiết cho mục đích hợp pháp và yêu cầu bên nhận thực hiện trách nhiệm bảo vệ dữ liệu tương ứng khi áp dụng.',''],
   ['faq','Dữ liệu nào được chuyển cho đơn vị vận chuyển?','Khi có giao hàng, dữ liệu được giới hạn ở thông tin cần cho việc giao nhận như tên người nhận, số điện thoại, địa chỉ giao hàng và thông tin kiện hàng hoặc đơn hàng cần thiết.',''],
   ['faq','Dữ liệu có được dùng mặc định cho quảng cáo không?','Thông tin phục vụ đặt hàng và giao nhận không mặc nhiên được coi là sự đồng ý cho mọi hoạt động quảng cáo hoặc tiếp thị. Nếu phát sinh mục đích tiếp thị cần sự đồng ý, Aqua Thanh Xuân sẽ áp dụng cơ chế phù hợp và tách biệt theo quy định.',''],
   ['note','Đầu mối thực hiện quyền dữ liệu','Khách hàng có thể gửi yêu cầu liên quan đến dữ liệu cá nhân qua các kênh liên hệ chính thức được công bố trên website. Aqua Thanh Xuân tiếp nhận và xử lý yêu cầu sau khi có đủ thông tin cần thiết để xác minh và theo thời hạn pháp luật áp dụng.','']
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
 const audit={createdTables:[],updatedTables:[],existingTables:[],createdPages:[],existingPages:[],changed:0,skipped_unchanged:0,temporary_created:0,cleanup_remaining:0};
 const requestGet=async(url,options={})=>{
  let last;
  for(let attempt=0;attempt<4;attempt++){
   try{return await page.request.get(url,options);}
   catch(error){
    last=error;
    if(!/ECONNRESET|socket hang up|ETIMEDOUT|Timeout/i.test(String(error))||attempt===3)throw error;
    await sleep((attempt+1)*900);
   }
  }
  throw last;
 };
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
    const actual=(table.items||[]).map(x=>[x.kind,x.title,x.description,x['lucide-icon']||x.icon||'']);
    const desired=expected.slice(2);
    if(JSON.stringify(actual)===JSON.stringify(desired)){
     audit.existingTables.push(d.table);audit.skipped_unchanged++;
     console.log('LEGAL_TABLE_ALREADY_CURRENT='+d.table+' items='+table.items.length);
     continue;
    }
    await page.goto(editTable(d.table),{waitUntil:'domcontentloaded',timeout:60000});
    const editNonce=(await page.content()).match(/edit_table: *'([^']+)'/)?.[1]||'';
    assert(editNonce,'Native TablePress edit nonce missing '+d.table);
    const visibility={
     rows:expected.map((_,i)=>Array.isArray(table.visibility?.rows)?(table.visibility.rows[i]??1):1),
     columns:[0,1,2,3].map(i=>Array.isArray(table.visibility?.columns)?(table.visibility.columns[i]??1):1)
    };
    const form=new URLSearchParams();
    for(const [key,value] of [
     ['action','tablepress_save_table'],['_ajax_nonce',editNonce],
     ['tablepress[id]',d.table],['tablepress[new_id]',d.table],
     ['tablepress[name]',String(table.name||('Chính sách - '+d.title))],
     ['tablepress[description]',String(table.description||('Nội dung '+d.title+' quản lý qua ESC Table / Visual Builder'))],
     ['tablepress[data]',JSON.stringify(expected)],
     ['tablepress[options]',JSON.stringify(table.options||{})],
     ['tablepress[visibility]',JSON.stringify(visibility)],
     ['tablepress[number][rows]',String(expected.length)],
     ['tablepress[number][columns]','4'],
     ['custom_api',''],['custom_image',''],['custom_cols',''],['custom_rows','']
    ])form.append(key,value);
    const saved=await page.evaluate(async body=>{
     const response=await fetch('/wp-admin/admin-ajax.php',{method:'POST',credentials:'same-origin',
      headers:{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8'},body});
     return {status:response.status,json:await response.json()};
    },form.toString());
    assert(saved.status===200&&saved.json?.success===true,'Native TablePress update failed '+d.table);
    const verify=await page.request.get(api('/tablepress/v1/table/'+d.table)+'?verify_update='+Date.now(),{headers:restHeaders,timeout:40000});
    assert.equal(verify.status(),200,'Updated legal Table REST readback failed '+d.table);
    const updated=await verify.json();
    assert.deepEqual((updated.items||[]).map(x=>[x.kind,x.title,x.description,x['lucide-icon']||x.icon||'']),
     desired,'Updated legal Table content mismatch '+d.table);
    audit.updatedTables.push(d.table);audit.changed++;
    console.log('LEGAL_NATIVE_TABLE_UPDATED='+d.table+' items='+updated.items.length);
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
    const r=await requestGet(api('/wp/v2/pages?context=edit&slug='+encodeURIComponent(d.slug)+'&status='+status+'&per_page=10&_fields=id,slug,status,title,content,acf'),{headers:restHeaders,timeout:40000,failOnStatusCode:false});
    if(r.status()===200)found.push(...await r.json());
   }
   // WordPress keeps post_name empty for a freshly saved draft. Recover only
   // our exact empty draft by its literal seed title instead of creating a duplicate.
   const drafts=await requestGet(api('/wp/v2/pages?context=edit&status=draft&search='+encodeURIComponent(d.slug)+'&per_page=20&orderby=date&order=desc&_fields=id,slug,status,title,content,acf'),{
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
  assert.equal(audit.createdTables.length+audit.updatedTables.length+audit.existingTables.length,3,'Legal Table set incomplete');
  console.log('LEGAL_CMS_WRITE_SCOPE_PASS='+JSON.stringify(audit));
 }catch(error){
  console.error('LEGAL_CMS_WRITE_FAIL='+String(error.stack||error));
  console.error('LEGAL_CMS_PARTIAL_PROGRESS='+JSON.stringify(audit));
  process.exitCode=1;
 }finally{await browser.close();}
})().catch(error=>{console.error('LEGAL_CMS_FATAL='+String(error.stack||error));process.exitCode=1;});
