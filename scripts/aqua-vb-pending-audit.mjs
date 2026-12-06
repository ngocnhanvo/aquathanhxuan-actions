import fs from 'node:fs/promises';
const base='https://admin.aquathanhxuan.io.vn/wp-json/astro/v1/';
const endpoints=[
  'get-product-logs','get-tablepress-logs','get-page-logs',
  'get-product-category-logs','get-thongtinchung-logs','get-menu-logs','get-redirect-logs'
];
const out='artifacts/vb-pending-audit';
await fs.mkdir(out,{recursive:true});
const result={};
for(const endpoint of endpoints){
  const r=await fetch(base+endpoint,{headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(20000)});
  const text=await r.text();
  let body;
  try{body=JSON.parse(text);}catch{body=text.slice(0,2000);}
  result[endpoint]={status:r.status,body};
}
await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
if(Object.values(result).some(x=>x.status!==200)) process.exitCode=2;
// audit after live Product cache fix 2026-12-06
// audit before e38620a Product live render build 2026-12-06
// final audit before Product-live render build 2026-12-06
// post-live-QA audit before final rebaseline 2026-12-06
// audit before Product POST Astro build 2026-12-06
// final post-batch-QA audit before rebaseline 2026-12-06
// final audit after Product POST rebaseline 2026-12-06
