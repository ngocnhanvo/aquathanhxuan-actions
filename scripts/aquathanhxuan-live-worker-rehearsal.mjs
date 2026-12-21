import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const local='http://127.0.0.1:4329';
const wp='https://admin.aquathanhxuan.com';
const build=path.resolve('dist');
const fixture=await fs.mkdtemp(path.resolve('aqua-live-fixture-'));
const root=path.join(fixture,'domains','aquathanhxuan.com','public_html');
const wpRoot=path.join(fixture,'domains','admin.aquathanhxuan.com','public_html');
const plugin=path.resolve(process.argv[2]||'../source-php/wp-content/plugins/github-trigger/aqua-live-worker.php');
const harness=fileURLToPath(new URL('./aqua-live-worker-fixture.php',import.meta.url));
const routes=['/','/trang-chu'];
const target='tool_home02products';
let child,moved=false;
try {
 await fs.mkdir(path.dirname(root),{recursive:true});
 await fs.mkdir(wpRoot,{recursive:true});
 await fs.rename(build,root); moved=true;
 const marker={commit:'a'.repeat(40),release_id:'900.1',target:'aquathanhxuan.com'};
 await fs.writeFile(path.join(root,'client','aquathanhxuan-staging-build.json'),JSON.stringify(marker));
 const manifest=JSON.parse(await fs.readFile(path.join(root,'client/data/aqua-live-mounts.json'),'utf8'));
 const chosen=Object.fromEntries(routes.map(route=>[route,manifest.mounts[route].filter(m=>(m.dependencies.includes(target)||m.table==='home_00'))]));
 for(const route of routes) assert.ok(chosen[route].some(m=>m.table==='home_02'),route+' actual parent mount');
 // Scope this harness to known real mounts. No live CMS writes and no production renderer.
 const ids=[...new Set(Object.values(chosen).flatMap(rows=>rows.flatMap(m=>m.dependencies)))];
 const tables=Object.fromEntries(await Promise.all(ids.map(async id=>{
   const res=await fetch(wp+'/wp-json/tablepress/v1/table/'+encodeURIComponent(id),{signal:AbortSignal.timeout(25000)});
   assert.equal(res.status,200,id+' authoritative table REST read');
   const table=await res.json();
   assert.equal(String(table.id).toLowerCase(),id);
   return [id,table];
 })));
 assert.ok(tables[target]?.items?.filter(r=>r.keyAPI||r['api-key']||r.key||r._id).length>1);
 tables[target].items=tables[target].items.slice().reverse();
 const tablesFile=path.join(fixture,'tables.json');
 const rawProductFile=path.join(fixture,'raw-product.json');
 const queue=path.join(fixture,'queue.json');
 await fs.writeFile(tablesFile,JSON.stringify(tables));
 await fs.writeFile(rawProductFile,JSON.stringify(null));
 await fs.writeFile(path.join(root,'client/data/aqua-live-mounts.json'),JSON.stringify({
   ...manifest,routes:Object.fromEntries(routes.map(route=>[route,manifest.routes[route]])),mounts:chosen,
 }));
 const event={type:'tablepress',id:200,shortcode:target,action:'modify',event_id:'fixture-reorder'};
 await fs.writeFile(queue,JSON.stringify([event]));
 const html=(route)=>fs.readFile(path.join(root,'client',route.slice(1),'index.html'),'utf8');
 const baseline=Object.fromEntries(await Promise.all(routes.map(async route=>[route,await html(route)])));
 const {ENV_FILE:_ignored,...runtimeEnv}=process.env;
 child=spawn(process.execPath,[path.join(root,'server','entry.mjs')],{
   cwd:root,env:{...runtimeEnv,HOST:'127.0.0.1',PORT:'4329',WC_URL:wp,WC_URL_CLIENT:'https://aquathanhxuan.com'},
   stdio:['ignore','inherit','inherit'],
 });
 for(let i=0;i<60;i++){
   try{if((await fetch(local,{signal:AbortSignal.timeout(1200)})).ok)break;}catch{}
   assert.equal(child.exitCode,null,'real built Node process must stay alive');
   if(i===59)throw Error('Aqua Live Build rehearse server start timed out');
   await new Promise(r=>setTimeout(r,400));
 }
 const run=(flag)=>new Promise((resolve,reject)=>{
   const p=spawn('php',[harness,wpRoot,plugin,queue,tablesFile,flag,rawProductFile],{stdio:['ignore','pipe','inherit']});
   let output='';p.stdout.on('data',x=>output+=x);
   p.on('error',reject);
   p.on('close',code=>code===0?resolve(output.trim()):reject(Error('PHP worker fixture exit '+code)));
 });
 const pending=()=>fs.readFile(queue,'utf8').then(JSON.parse);
 const stateFile=path.join(path.dirname(root),'.aquathanhxuan-live/current.json');
 assert.equal(await run('0'),'off');
 assert.deepEqual(await pending(),[event]);
 // Provision the fixture spool before testing a missing ticket: OFF correctly
 // does not create it, and a missing spool is service-unavailable, not 404.
 const fixtureSpool=path.dirname(stateFile);
 await fs.mkdir(fixtureSpool,{mode:0o700});
 assert.equal((await fs.stat(fixtureSpool)).mode&0o077,0);
 assert.equal((await fetch(local+'/api/live-build/render',{method:'POST',headers:{'X-Aqua-Render-Ticket':'a'.repeat(48)}})).status,404);
 assert.equal(await run('1'),'published');
 assert.deepEqual(await pending(),[]);
 const state=JSON.parse(await fs.readFile(stateFile,'utf8'));
 for(const route of routes){
   const body=await (await fetch(local+route)).text();
   assert.equal(body,state.pages[route],route+' standalone Node serves actual overlay');
   assert.notEqual(body,baseline[route],route+' nested order affects HTML');
   assert.ok(body.includes('data-tablepress-preview="home_02"'));
 }
 assert.equal(await html('/'),baseline['/'],'Live Build does not overwrite static baseline');
 // Reproduce the actual hero regression through the deployed PHP -> Astro render contract.
 const heroTable=tables.home_00;
 assert.ok(Array.isArray(heroTable?.items)&&heroTable.items.length>1,'Hero fixture needs published rows');
 const heroMountHtml=(html,route)=>{
   const mount=chosen[route].find(row=>row.table==='home_00')?.mount;
   assert.ok(mount);
   const left='<!--aqua-live:'+mount+':begin-->',right='<!--aqua-live:'+mount+':end-->';
   const start=html.indexOf(left), stop=html.indexOf(right);
   assert.ok(start>=0&&stop>start);
   return html.slice(start+left.length,stop);
 };
 const heroEvent={type:'tablepress',id:201,shortcode:'home_00',action:'modify',event_id:'fixture-hero'
 };
 heroTable.items=heroTable.items.slice().reverse();
 await fs.writeFile(tablesFile,JSON.stringify(tables));
 await fs.writeFile(queue,JSON.stringify([heroEvent]));
 assert.equal(await run('1'),'published');
 assert.deepEqual(await pending(),[]);
 for(const route of routes){
   const body=await (await fetch(local+route)).text();
   const original=heroMountHtml(baseline[route],route), patched=heroMountHtml(body,route);
   assert.notEqual(original,patched,route+' hero reorder changes the actual mount');
   assert.ok(patched.includes('data-aqua-home-hero'),route+' still serves the interactive hero structure');
   assert.doesNotMatch(original,/<script\b/i,route+' original mounts cannot own client startup');
   assert.doesNotMatch(patched,/<script\b/i,route+' Live Build must not inject a source-path script');
   const moduleTags=(document)=>[...document.matchAll(/<script\b[^>]*type=["']module["'][\s\S]*?<\/script>/gi)].map(m=>m[0]);
   const modules=moduleTags(baseline[route]);
   assert.ok(modules.length>=2,route+' baseline must include compiled client assets');
   assert.deepEqual(moduleTags(body),modules,route+' real overlay keeps the full-page client modules');
 }
 console.log('AQUA_LIVE_HERO_PATCH=PASS changed both mounts without replacing browser controllers');
 const candidate=tables[target].items.find(row=>/^[1-9][0-9]*$/.test(String(row.keyAPI||row['api-key']||row.key||row._id)));
 const productId=Number(candidate.keyAPI||candidate['api-key']||candidate.key||candidate._id);
 const wpProduct=await fetch(wp+'/wp-json/wp/v2/product/'+productId,{signal:AbortSignal.timeout(25000)});
 assert.equal(wpProduct.status,200,'authoritative public product REST fixture');
 const raw=await wpProduct.json();
 assert.equal(raw.id,productId);
 assert.equal(raw.status,'publish');
 const title='AquaLiveFixture Unique QA Product';
 raw.title={...raw.title,rendered:title};
 raw.stock_status='outofstock';
 await fs.writeFile(rawProductFile,JSON.stringify(raw));
 const productEvent={type:'product',id:productId,group_id:Number(raw.acf?.origin_product_id||raw.id),live_eligible:true,action:'modify',event_id:'fixture-product'};
 await fs.writeFile(queue,JSON.stringify([productEvent]));
 assert.equal(await run('1'),'published');
 assert.deepEqual(await pending(),[]);
 const api=await (await fetch(local+'/api/products')).json();
 assert.equal(api.ok,true);
 const updated=api.data.find(row=>String(row._id)===String(productEvent.group_id));
 assert.equal(updated.itemName.vi,title);
 assert.equal(updated.itemStockStatus.vi,'outofstock');
 const ssr=await fetch(local+'/san-pham?q='+encodeURIComponent(title));
 assert.equal(ssr.status,200);
 const listing=await ssr.text();
 assert.ok(listing.includes('data-catalog-product="'+productEvent.group_id+'"'),'canonical SSR sees newly published product group');
 assert.ok(listing.includes(title));
 // Controlled removal exercises the same nested table without deleting business records.
 delete tables[target];
 await fs.writeFile(tablesFile,JSON.stringify(tables));
 await fs.writeFile(queue,JSON.stringify([{...event,action:'del',event_id:'fixture-delete'}]));
 assert.equal(await run('1'),'published');
 assert.deepEqual(await pending(),[]);
 const deleted=JSON.parse(await fs.readFile(stateFile,'utf8'));
 assert.equal(deleted.inactive[target],true);
 for(const route of routes) assert.notEqual(deleted.pages[route],state.pages[route],route+' child deletion changes public HTML');
 console.log('AQUA_LIVE_BUILD_WORKER_E2E=PASS scoped local rearrange/delete on / and /trang-chu; OFF preserved pending; no deploy or CMS writes');
} finally {
 if(child && child.exitCode===null) {
   const stopped=new Promise(resolve=>child.once('close',resolve));
   child.kill(); await stopped;
 }
 if(moved) await fs.rename(root,build);
 await fs.rm(fixture,{recursive:true,force:true});
}
