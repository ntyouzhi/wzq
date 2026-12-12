const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const html=fs.readFileSync('wzq.html','utf8'),start=html.indexOf('/* ===== Rapfi 引擎客户端'),end=html.indexOf('</script>',start);
function make({isolated=true,failMulti=false,autoStop=false}={}){
 const workers=[],urls=[],frames=[];class FakeWorker{constructor(){workers.push(this);}postMessage(d){this.last=d;if(d.type==='init')queueMicrotask(()=>this.onmessage({data:d.multi&&failMulti?{t:'fail',d:'unsupported shared memory'}:{t:'ready'}}));if(d.type==='stop'&&autoStop)queueMicrotask(()=>this.onmessage({data:{t:'stopped',token:d.token}}));}terminate(){this.terminated=true;}}
 class BlobURL extends URL{};BlobURL.createObjectURL=()=>'';BlobURL.revokeObjectURL=()=>{};
 const window={crossOriginIsolated:isolated,location:{href:'https://example.com/wzq.html'}};
 vm.runInNewContext(html.slice(start,end),{window,Worker:FakeWorker,Blob:class{},URL:BlobURL,SharedArrayBuffer,WebAssembly,
  fetch:async url=>{urls.push(url);return {ok:true,headers:{get:()=>null},arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer};},setTimeout,clearTimeout,setInterval,clearInterval,AbortController,TextDecoder,atob,console});
 const client=window.RapfiKit.create({fallbackInline:false,onInfo:i=>{if(i)frames.push(JSON.parse(JSON.stringify(i)));},stopTimeoutMs:25});
 return {client,workers,urls,frames,send(line,w=workers.at(-1)){w.onmessage({data:{t:'out',d:line}});},ack(w=workers.at(-1)){w.onmessage({data:{t:'stopped',token:w.last.token}});}};
}
(async()=>{
 let h=make();await h.client.init();assert.equal(h.client.multi,true);assert.ok(h.urls[0].includes('multi'));assert.equal(h.workers[0].last.multi,true);assert.ok(h.workers[0].last.scriptURL.includes('rapfi-multi-simd128.js'));
 const request=h.client.think({cells:new Uint8Array(225),threads:3,ponder:true,tag:4,kind:'move',timeMs:1000});assert.equal(h.workers[0].last.threads,3);assert.equal(h.workers[0].last.ponder,true);
 h.send('INFO DEPTH 8');h.send('7,7');await request;assert.equal(h.client.pondering,true);
 const frames=h.frames.length;h.send('INFO EVAL M1');h.send('8,8');assert.equal(h.frames.length,frames,'ponder frames never enter foreground UI');
 h.send('MESSAGE [Pondering] Depth 8-12');assert.equal(h.client.ponderActive,true);
 const stop=h.client.stop();assert.equal(h.client.pending,null);assert.equal(h.client.pondering,false);assert.ok(h.client.restarting);assert.equal(h.workers[0].terminated,undefined);
 h.send('INFO DEPTH 99');h.send('9,9');h.ack();await stop;assert.equal(h.client.restarting,null);assert.equal(h.workers.length,1,'graceful stop preserves the native hash and worker');
 const running=h.client.think({cells:new Uint8Array(225),threads:99,ponder:true,kind:'scan',timeMs:1000}).then(()=>false,e=>e.name==='AbortError');assert.equal(h.workers[0].last.ponder,false);assert.equal(h.workers[0].last.threads,8);
 const stopping=h.client.stop();h.send('7,7');h.ack();await stopping;assert.equal(await running,true,'a cancelled coordinate is rejected');
 h.client.destroy();
 // Unresponsive multi builds are terminated and recovered from cached bytes.
 h=make();await h.client.init();const failed=h.client.think({cells:new Uint8Array(225),timeMs:1000}).catch(()=>{});await h.client.stop();await failed;assert.equal(h.workers[0].terminated,true);assert.equal(h.workers.length,2);assert.equal(h.urls.length,3);h.client.destroy();
 // Unsupported multi initialisation falls back to NNUE single without a second weight download.
 h=make({failMulti:true});await h.client.init();assert.equal(h.client.ready,true);assert.equal(h.client.multi,false);assert.equal(h.urls.filter(u=>u.includes('rapfi.data')).length,1);assert.equal(h.urls.length,5);h.client.destroy();
 h=make({isolated:false});await h.client.init();assert.equal(h.client.multi,false);assert.equal(h.urls.some(u=>u.includes('multi')),false);h.client.destroy();
 h=make();await h.client.init();const crashed=h.client.think({cells:new Uint8Array(225),timeMs:1000}).catch(()=>{});h.workers[0].onerror({message:'unsupported runtime'});await crashed;await new Promise(r=>setTimeout(r,10));assert.equal(h.workers[0].terminated,true);assert.equal(h.client.multi,false);assert.equal(h.client.ready,true,'a runtime multi failure also recovers to full single NNUE');h.client.destroy();
 console.log('PASS: shared build selection, real thread/ponder flags, stale ponder suppression, acknowledged stop, cancelled coordinates, stop watchdog, cached recovery and single-build fallback');
})().catch(e=>{console.error(e);process.exitCode=1;});
