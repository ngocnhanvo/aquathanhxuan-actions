import fs from 'node:fs/promises';
const frontend='https://aquathanhxuan.io.vn';
const wp='https://admin.aquathanhxuan.io.vn';
const out='artifacts/vb-snapshot-diagnostic';
await fs.mkdir(out,{recursive:true});

async function jsonFetch(url,init={}){
  const r=await fetch(url,{...init,headers:{...(init.headers||{}),'Cache-Control':'no-cache'}});
  const text=await r.text();
  let body; try{body=JSON.parse(text);}catch{body=text.slice(0,500);}
  return {status:r.status,body,url:r.url};
}
const candidates=[
  frontend+'/data/page-default.json',
  frontend+'/client/data/page-default.json'
];
let pageResult=null;
for(const url of candidates){
  const r=await jsonFetch(url);
  if(r.status===200 && r.body && typeof r.body==='object'){pageResult=r;break;}
}
if(!pageResult) throw new Error('deployed page-default.json unavailable');

const manifest=await jsonFetch(wp+'/wp-json/astro/v1/builder-snapshot-versions',{
  method:'POST',
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify({page_ids:[82454]})
});
if(manifest.status!==200) throw new Error('snapshot version endpoint HTTP '+manifest.status);

const blocks=(pageResult.body.contents||[]).map((block,i)=>({
  i,
  shortcode:String(block?.shortcode||''),
  topVersion:String(block?.data?.rendered_version||''),
  jsonVersion:String(block?.data?.json?.rendered_version||''),
  dataShape:block?.data && typeof block.data==='object'
    ? Object.keys(block.data).slice(0,12):[]
}));
const state=manifest.body?.pages?.['82454']||{};
const byId=new Map((state.tables||[]).map(t=>[String(t.id).toLowerCase(),t]));
const compare=blocks.filter(b=>b.shortcode).map(b=>{
  const m=byId.get(b.shortcode.toLowerCase());
  return {...b,manifestVersion:String(m?.version||''),dynamic:m?.dynamic,
    topMatch:Boolean(b.topVersion&&b.topVersion===m?.version),
    jsonMatch:Boolean(b.jsonVersion&&b.jsonVersion===m?.version)};
});
const missing=(state.tables||[]).filter(t=>!compare.some(b=>b.shortcode.toLowerCase()===String(t.id).toLowerCase()))
  .map(t=>({id:t.id,version:t.version,dynamic:t.dynamic}));
const result={
  pageUrl:pageResult.url,
  pageId:pageResult.body.id,
  shortcodeCount:compare.length,
  stampedTop:compare.filter(x=>x.topVersion).length,
  stampedJson:compare.filter(x=>x.jsonVersion).length,
  topMatches:compare.filter(x=>x.topMatch).length,
  jsonMatches:compare.filter(x=>x.jsonMatch).length,
  compare,
  missing
};
await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
