import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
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
 // Exercise independent Page and global visibility through real PHP worker / built Astro.
 const originalVisibility=tables.home_02.meta?.section_visibility;
 assert.equal(originalVisibility,undefined,'Rehearsal expects default visible source, never mutate WordPress');
 const pageIds={};
 for(const route of routes){
   const slug=manifest.routes[route].replace(/^\/+|\/+$/g,'');
   const snapshot=JSON.parse(await fs.readFile(path.join(root,'client/data','page-'+(slug||'default')+'.json'),'utf8'));
   pageIds[route]=Number(snapshot.id);
   assert.ok(Number.isSafeInteger(pageIds[route])&&pageIds[route]>0,'deployed Page identity');
 }
 const checkMask=async (mask,tag)=>{
   tables.home_02.meta={...tables.home_02.meta,section_visibility:mask};
   await fs.writeFile(tablesFile,JSON.stringify(tables));
   await fs.writeFile(queue,JSON.stringify([{type:'tablepress',id:202,shortcode:'home_02',action:'modify',event_id:'fixture-visibility-'+tag}]));
   assert.equal(await run('1'),'published',tag+' worker publication');
   assert.deepEqual(await pending(),[],tag+' journal acknowledged');
   for(const route of routes){
     const body=await (await fetch(local+route)).text();
     const mount=chosen[route].find(m=>m.table==='home_02').mount;
     const left='<!--aqua-live:'+mount+':begin-->',right='<!--aqua-live:'+mount+':end-->';
     assert.ok(body.includes(left)&&body.includes(right),tag+' restorable mount retained');
     const fragment=body.split(left)[1].split(right)[0];
     const expected=mask.global_hidden||mask.page_ids.includes(pageIds[route]);
     if(expected)assert.equal(fragment,'',tag+' public fragment hidden '+route);
     else assert.match(fragment,/data-tablepress-preview="home_02"/,tag+' public fragment visible '+route);
     assert.doesNotMatch(body,/data-esc-builder-visibility-label/,tag+' preview markers stay private');
   }
 };
 await checkMask({global_hidden:false,page_ids:[pageIds['/']]},'page-only');
 await checkMask({global_hidden:true,page_ids:[pageIds['/']]},'global-hide');
 await checkMask({global_hidden:false,page_ids:[pageIds['/']]},'global-show-retains-page');
 await checkMask({global_hidden:false,page_ids:[]},'all-restored');
 delete tables.home_02.meta.section_visibility;
 await fs.writeFile(tablesFile,JSON.stringify(tables));
 console.log('AQUA_SECTION_VISIBILITY_LIVE_E2E_PASS local/global masks, retained markers, restored fragments and acknowledged events');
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
 // Preserve the actual published row data and order, but substitute only
 // image src with deterministic private fixture originals. Astro's preview
 // path keeps the WordPress media URL; the real PHP publisher must map it to
 // real responsive WebP files under the local artifact before serving it.
 const uploadDir=path.join(wpRoot,'wp-content/uploads/aqua-live-rehearsal');
 await fs.mkdir(uploadDir,{recursive:true});
 const heroImages=[];
 for(const [index,row] of heroTable.items.entries()){
   if(typeof row.image!=='string' || !/<img\b/i.test(row.image)) continue;
   const tags=[...row.image.matchAll(/<img\b[^>]*>/gi)];
   assert.equal(tags.length,1,'one visible image per genuine hero row');
   const originalSrc=/(\s)src\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i;
   assert.match(tags[0][0],originalSrc,'original hero row has an image source');
   const stem='Aqua-QA-Hero-'+(index+1);
   const audience=String(row.mobile??'').trim()==='1'?'mobile':String(row.mobile??'').trim()==='0'?'desktop':'both';
   const width=audience==='mobile'?450:1000,height=audience==='mobile'?650:400;
   const file=path.join(uploadDir,stem+'.png');
   const generated=spawnSync('php',['-r',
     '$im=imagecreatetruecolor((int)$argv[2],(int)$argv[3]); imagefill($im,0,0,imagecolorallocate($im,((int)$argv[4]*43)%256,100,200)); if(!imagepng($im,$argv[1])) exit(1); imagedestroy($im);',
     '--',file,String(width),String(height),String(index+1)],{stdio:'inherit'});
   assert.equal(generated.status,0,'GD creates synthetic original');
   const marker='/wp-content/uploads/aqua-live-rehearsal/'+stem+'.png';
   row.image=row.image.replace(tags[0][0],tags[0][0].replace(originalSrc,'$1src="'+marker+'"'));
   assert.ok(row.image.includes(marker),'exact original src replaced; row text and controls unchanged');
   const labels=[40,150,300,480,640,768,1024,1536,2560];
   const widths=labels.slice(0,labels.findIndex(label=>label>=width)+1).map(label=>[label,Math.min(label,width)]);
   heroImages.push({stem,audience,widths});
 }
 assert.ok(heroImages.length>1,'Genuine published hero rows must contain multiple images');
 const expectedHero=heroImages.slice().reverse();
 const heroEvent={type:'tablepress',id:201,shortcode:'home_00',action:'modify',event_id:'fixture-hero'
 };
 heroTable.items=heroTable.items.slice().reverse();
 await fs.writeFile(tablesFile,JSON.stringify(tables));
 await fs.writeFile(queue,JSON.stringify([heroEvent]));
 assert.equal(await run('1'),'published');
 assert.deepEqual(await pending(),[]);
 const namedAssets=new Map();
 for(const route of routes){
   const body=await (await fetch(local+route)).text();
   const original=heroMountHtml(baseline[route],route), patched=heroMountHtml(body,route);
   assert.notEqual(original,patched,route+' hero reorder changes the actual mount');
   assert.ok(patched.includes('data-aqua-home-hero'),route+' still serves the interactive hero structure');
   assert.match(patched,/data-hero-prev(?:[\s=>])/i,route+' previous button retained');
   assert.match(patched,/data-hero-next(?:[\s=>])/i,route+' next button retained');
   assert.match(patched,/data-hero-dots(?:[\s=>])/i,route+' pager retained');
   assert.doesNotMatch(patched,/\/wp-content\/uploads\/aqua-live-rehearsal\//,route+' local CMS originals cannot leak onto public HTML');
   // Independent order oracle from untouched row identities (before reverse).
   const slides=[...patched.matchAll(/<article\b[^>]*\bdata-hero-slide(?:[\s=>])[\s\S]*?<\/article>/gi)].map(m=>m[0]);
   assert.equal(slides.length,expectedHero.length,route+' all genuine slides retained');
   for(const [i,slide] of slides.entries()){
     const expected=expectedHero[i];
     assert.ok(slide.includes('data-audience="'+expected.audience+'"'),route+' audience stays paired with row '+i);
     const expectedSet=expected.widths.map(([label,width])=>'/images/pages/'+expected.stem+'-'+label+'w.webp '+width+'w').join(', ');
     const actualAttrs=[...slide.matchAll(/\s(?:srcset|data-srcset|data-hero-srcset)="([^"]+)"/gi)].map(m=>m[1]);
     assert.ok(actualAttrs.includes(expectedSet),route+' exact reversed image identity and responsive variants '+i);
     for(const [label,width] of expected.widths){
       namedAssets.set('/images/pages/'+expected.stem+'-'+label+'w.webp',width);
     }
   }
   // The first eligible slide after the actual reorder owns each hero preload.
   const links=[...body.slice(0,body.indexOf('</head>')).matchAll(/<link\b[^>]*>/gi)].map(m=>m[0]);
   for(const [audience,media] of [['desktop','(min-width: 768px)'],['mobile','(max-width: 767px)']]){
     const first=expectedHero.find(image=>audience==='desktop'?image.audience!=='mobile':image.audience!=='desktop');
     const matches=links.filter(link=>link.includes('rel="preload"')&&link.includes('as="image"')&&
       link.includes('imagesizes="100vw"')&&link.includes('media="'+media+'"'));
     if(!first){assert.equal(matches.length,0);continue;}
     assert.equal(matches.length,1,route+' exactly one '+audience+' hero preload');
     const last=first.widths.at(-1)[0];
     assert.ok(matches[0].includes('href="/images/pages/'+first.stem+'-'+last+'w.webp"'),route+' preload follows reordered hero');
     assert.ok(matches[0].includes('imagesrcset="')&&matches[0].includes(first.stem+'-40w.webp 40w'));
   }
   assert.doesNotMatch(original,/<script\b/i,route+' original mounts cannot own client startup');
   assert.doesNotMatch(patched,/<script\b/i,route+' Live Build must not inject a source-path script');
   const moduleTags=(document)=>[...document.matchAll(/<script\b[^>]*type=["']module["'][\s\S]*?<\/script>/gi)].map(m=>m[0]);
   const modules=moduleTags(baseline[route]);
   assert.ok(modules.length>=2,route+' baseline must include compiled client assets');
   assert.deepEqual(moduleTags(body),modules,route+' real overlay keeps the full-page client modules');
 }
 // The publisher has to create real static files, not just rewrite URLs.
 const imagePaths=[];
 for(const [url,width] of namedAssets){
   const file=path.join(root,'client',url.slice(1));
   const disk=await fs.readFile(file);
   assert.equal(disk.subarray(0,4).toString(),'RIFF');
   assert.equal(disk.subarray(8,12).toString(),'WEBP');
   const visible=await fetch(local+url,{signal:AbortSignal.timeout(10000)});
   assert.equal(visible.status,200,url+' actual local static asset served');
   assert.deepEqual(Buffer.from(await visible.arrayBuffer()),disk,url+' served exact published bytes');
   imagePaths.push([file,width]);
 }
 const verified=spawnSync('php',['-r',
   'foreach(json_decode($argv[1],true,512,JSON_THROW_ON_ERROR) as [$file,$width]){ $size=getimagesize($file); if(!$size || $size[0]!==$width || ($size["mime"]??"")!=="image/webp") exit(1); }',
   '--',JSON.stringify(imagePaths)],{stdio:'inherit'});
 assert.equal(verified.status,0,'all responsive WebP widths, MIME and no enlargement verified');
 assert.ok(namedAssets.size>0,'real local banner generation is not bypassed');
 const privateCache=path.join(path.dirname(stateFile),'banner-cache');
 assert.equal((await fs.stat(privateCache)).mode&0o077,0,'banner cache remains private');
 assert.ok((await fs.readdir(privateCache)).some(name=>/^[a-f0-9]{64}-[0-9]+w\.webp$/.test(name)));
 console.log('AQUA_LIVE_HERO_PATCH=PASS actual reversed rows, responsive static WebP files='+namedAssets.size+'; both mounts preserve controller modules and preload');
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
