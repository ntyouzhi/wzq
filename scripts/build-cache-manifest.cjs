// Run after editing wzq.html, cache templates, or engine assets, before publishing.
const fs=require('fs'),crypto=require('crypto');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const path=require('path');
const engineDir=fs.existsSync('engines/rapfi-nnue')?'engines/rapfi-nnue':'pages-release/engines/rapfi-nnue';
fs.mkdirSync('pages-release/engines/rapfi-nnue',{recursive:true});if(engineDir==='engines/rapfi-nnue')fs.cpSync(engineDir,'pages-release/engines/rapfi-nnue',{recursive:true});
const files=['rapfi-single-simd128.js','rapfi-single-simd128.wasm','rapfi-multi-simd128.js','rapfi-multi-simd128.wasm','rapfi.data'].map(name=>{const bytes=fs.readFileSync(engineDir+'/'+name);return{name,size:bytes.length,sha256:hash(bytes)};});
const manifest={engineVersion:'rapfi-'+hash(JSON.stringify(files)).slice(0,16),pageVersion:'__PAGE__',files};
let html=fs.readFileSync('wzq.html','utf8');
if(fs.existsSync('puzzles/bank.json')){const bank=JSON.parse(fs.readFileSync('puzzles/bank.json','utf8'));html=html.replace(/<script(?: id="wzq-puzzles")?>window\.QUIZ_BANK\s*=\s*[\s\S]*?<\/script>/,()=>'<script id="wzq-puzzles">window.QUIZ_BANK = '+JSON.stringify(bank)+';</script>');fs.mkdirSync('pages-release/puzzles',{recursive:true});fs.copyFileSync('puzzles/bank.json','pages-release/puzzles/bank.json');}
html=html.replace(/<script id="renlib-reader">[\s\S]*?<\/script>/,'<script id="renlib-reader">\n'+fs.readFileSync('scripts/renlib-reader.js','utf8')+'\n</script>');
const workerBundle=['scripts/renlib-reader.js','scripts/local-library-core.js','scripts/local-library-worker.js'].map(p=>fs.readFileSync(p,'utf8')).join('\n');
html=html.replace(/<script id="local-library-worker-bundle"[^>]*>[\s\S]*?<\/script>/,()=>'<script id="local-library-worker-bundle" type="application/json">'+JSON.stringify(workerBundle).replace(/<\/script/gi,'<\\/script')+'</script>');
html=html.replace(/<script id="local-library-client">[\s\S]*?<\/script>/,()=>'<script id="local-library-client">\n'+fs.readFileSync('scripts/local-library-client.js','utf8')+'\n</script>');
html=html.replace(/  \/\* LOCAL_LIBRARY_APP_BEGIN \*\/[\s\S]*?  \/\* LOCAL_LIBRARY_APP_END \*\//,()=> '  /* LOCAL_LIBRARY_APP_BEGIN */\n'+fs.readFileSync('scripts/local-library-app.template.js','utf8')+'\n  /* LOCAL_LIBRARY_APP_END */');
html=html.replace(/\?wzqv=rapfi-[a-f0-9]{16}/g,'?wzqv='+manifest.engineVersion);
const liveVersion=require('./live/build.cjs');
const readLive=p=>fs.readFileSync('scripts/'+p,'utf8');
const openings=readLive('renju-openings.cjs').split('module.exports=')[0];
const liveCode=readLive('live/app.js').replace('__LIVE_VERSION__',liveVersion);
html=html.replace(/<!-- LIVE_PANEL -->[\s\S]*?<!-- END_LIVE_PANEL -->/,()=> '<!-- LIVE_PANEL -->\n'+readLive('live/panel.html')+'<!-- END_LIVE_PANEL -->');
html=html.replace(/  \/\* LIVE_APP \*\/[\s\S]*?  \/\* END_LIVE_APP \*\//,()=> '  /* LIVE_APP */\n  var livePaint=(()=>{\n'+openings+liveCode+'\nreturn setupLive();})();\n  /* END_LIVE_APP */');
const client=()=>fs.readFileSync('scripts/cache-client.template.js','utf8').replace('__MANIFEST__',JSON.stringify(manifest));
html=html.replace(/<script id="wzq-cache-service">[\s\S]*?<\/script>/,'<script id="wzq-cache-service">\n'+client()+'\n</script>').replace(/name="wzq-build" content="[^"]+"/,'name="wzq-build" content="__PAGE__"');
manifest.pageVersion='room-'+hash(html).slice(0,16);
html=html.replace(/<script id="wzq-cache-service">[\s\S]*?<\/script>/,'<script id="wzq-cache-service">\n'+client()+'\n</script>').replace('name="wzq-build" content="__PAGE__"','name="wzq-build" content="'+manifest.pageVersion+'"');
fs.writeFileSync('wzq.html',html);
fs.writeFileSync('pages-release/wzq-isolation-sw.js',fs.readFileSync('scripts/cache-worker.template.js','utf8').replace('__MANIFEST__',JSON.stringify(manifest)));
fs.copyFileSync('wzq.html','pages-release/index.html');fs.copyFileSync('wzq.html','pages-release/wzq.html');fs.writeFileSync('pages-release/.nojekyll','');
fs.writeFileSync('scripts/cache-manifest.json',JSON.stringify(manifest,null,2)+'\n');
fs.rmSync('pages-release/wzqxt.html',{force:true});
fs.writeFileSync('pages-release/404.html',`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>爱五子棋室</title>
<script>if(location.pathname==='/wzq/wzqxt.html')location.replace('/wzq/'+location.search+location.hash)</script>
<a href="/wzq/">进入爱五子棋室</a></html>`);
console.log(manifest.engineVersion,manifest.pageVersion);

const publicBook='renjunet-26.lib';
if(hash(fs.readFileSync(publicBook))!=='330b74225db3b1cb50cdfb794dff4d48846201c9af923232a1b678a714567f75') throw Error('Unexpected public RenjuNet book');
fs.copyFileSync(publicBook,'pages-release/'+publicBook);
