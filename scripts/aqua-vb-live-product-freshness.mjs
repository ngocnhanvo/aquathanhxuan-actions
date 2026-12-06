import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';

const admin='https://admin.aquathanhxuan.io.vn';
const client='https://aquathanhxuan.io.vn';
const pageId=82454;
const productId=82535;
const out='artifacts/vb-live-freshness';
await fs.mkdir(out,{recursive:true});

async function fetchJson(url,init){
  const r=await fetch(url,init);
  if(!r.ok) throw new Error(url+' HTTP '+r.status);
  return r.json();
}
function collectVersions(page){
  const rows=[];
  for(const block of page.contents||[]){
    if(block?.shortcode) rows.push({
      where:'contents',id:String(block.shortcode),
      version:typeof block?.data?.rendered_version==='string'?block.data.rendered_version:''
    });
  }
  for(const table of page.tablePress||[]){
    if(table?.shortcode) rows.push({
      where:'tablePress',id:String(table.shortcode),
      version:typeof table?.json?.rendered_version==='string'?table.json.rendered_version:''
    });
  }
  return rows;
}

const common=await fetchJson(client+'/data/cms-common.json');
const index=(common.pages||[]).find(p=>Number(p.id)===pageId);
if(!index) throw new Error('Page 82454 missing from cms-common');
const slug=String(index.slug||'').replace(/^\/+|\/+$/g,'');
const fileSlug=slug||'default';
const pageSnapshot=await fetchJson(client+'/data/page-'+fileSlug+'.json');
const snapshotVersions=collectVersions(pageSnapshot);
const versionPayload=await fetchJson(admin+'/wp-json/astro/v1/builder-snapshot-versions',{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({page_ids:[pageId]})
});
const wpState=versionPayload?.pages?.[String(pageId)]||null;
const currentVersions=new Map((wpState?.tables||[]).map(t=>[String(t.id).toLowerCase(),String(t.version||'')]));
const comparison=snapshotVersions.map(row=>({
  ...row,current:currentVersions.get(row.id.toLowerCase())||'',
  match:Boolean(row.version)&&row.version===(currentVersions.get(row.id.toLowerCase())||'')
}));

const browser=await chromium.launch({headless:true,channel:'chrome'});
const context=await browser.newContext({viewport:{width:1280,height:800}});
const p=await context.newPage();
await p.goto(admin+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:60000});
await p.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME||'');
await p.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD||'');
await p.locator('#loginform').evaluate(form=>form.submit());
await p.waitForURL(url=>!url.href.includes('wp-login.php'),{timeout:60000});
await p.goto(admin+`/wp-admin/post.php?post=${productId}&action=edit`,{waitUntil:'domcontentloaded',timeout:60000});
const title=(await p.locator('[name="post_title"], #title').first().inputValue()).trim();
await browser.close();

const result={
  pageId,index,fileSlug,
  product:{id:productId,title,markerPresent:title.includes('[VB-LIVE-QA]')},
  snapshot:{
    total:snapshotVersions.length,
    stamped:snapshotVersions.filter(x=>x.version).length,
    matched:comparison.filter(x=>x.match).length,
    comparison
  },
  wordpress:{
    pageVersion:wpState?.page_version||'',
    tables:(wpState?.tables||[]).map(t=>({id:t.id,version:t.version,dynamic:t.dynamic,exists:t.exists}))
  }
};
await fs.writeFile(out+'/result.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
if(result.product.markerPresent) throw new Error('Product cleanup residue detected');
