const fs=require('fs'),path=require('path'),{Worker}=require('worker_threads'),assert=require('assert/strict');
const w=new Worker(path.resolve('tests/native-multi-worker.cjs')),messages=[],waiters=[];
w.on('message',m=>{messages.push(m);for(const x of [...waiters])if(x.test(m)){clearTimeout(x.timer);waiters.splice(waiters.indexOf(x),1);x.resolve(m);}});
w.on('error',e=>{console.error(e);process.exit(1);});
function wait(test){return new Promise((resolve,reject)=>{const x={test,resolve,timer:setTimeout(()=>reject(Error('native multi timeout: '+messages.slice(-8).map(m=>m.t+':'+(m.d||m.token)).join(' | '))),8000)};waiters.push(x);});}
const coordinate=m=>m.t==='out'&&/^\d+,\d+(?:\s+\d+,\d+)?$/.test(m.d.trim());
function go(extra={}){w.postMessage({type:'go',cells:new Uint8Array(225),history:[{x:7,y:7,c:1},{x:8,y:6,c:2}],rule:2,strength:100,hashMB:32,maxNodes:0,caution:1,threads:2,ponder:true,depth:64,timeMs:500,multipv:1,kind:'move',...extra});}
(async()=>{
 const data=fs.readFileSync('pages-release/engines/rapfi-nnue/rapfi.data'),wasm=fs.readFileSync('pages-release/engines/rapfi-nnue/rapfi-multi-simd128.wasm');
 const ready=wait(m=>m.t==='ready');w.postMessage({type:'init',multi:true,scriptURL:path.resolve('pages-release/engines/rapfi-nnue/rapfi-multi-simd128.js'),data:data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),wasm:wasm.buffer.slice(wasm.byteOffset,wasm.byteOffset+wasm.byteLength)});await ready;
 const first=wait(coordinate);go();await first;
 await new Promise(r=>setTimeout(r,250));assert.ok(messages.some(m=>m.t==='out'&&m.d.includes('[Pondering]')),'the real engine starts native pondering');
 const idle=wait(m=>m.t==='stopped'&&m.token===1);w.postMessage({type:'stop',token:1});await idle;
 const ponderFrames=messages.filter(m=>m.t==='out'&&m.d.startsWith('INFO ')).length;await new Promise(r=>setTimeout(r,100));assert.equal(messages.filter(m=>m.t==='out'&&m.d.startsWith('INFO ')).length,ponderFrames,'ponder statistics cannot leak after stop');
 const next=wait(coordinate);go({threads:4,ponder:false,kind:'balance',balanceCount:2});const pair=await next;assert.equal(pair.d.trim().split(/\s+/).length,2,'four-thread native two-point balance works');
 for(const [k,delay] of [0,5,40,100].entries()){
  go({timeMs:30000,depth:255,threads:4,ponder:true});await new Promise(r=>setTimeout(r,delay));
  const token=k+2,cancelled=wait(m=>m.t==='stopped'&&m.token===token);w.postMessage({type:'stop',token});await cancelled;const count=messages.filter(coordinate).length,frames=messages.filter(m=>m.t==='out'&&m.d.startsWith('INFO ')).length;
  await new Promise(r=>setTimeout(r,120));assert.equal(messages.filter(coordinate).length,count,'no coordinate after stop acknowledgement at delay '+delay);
  assert.equal(messages.filter(m=>m.t==='out'&&m.d.startsWith('INFO ')).length,frames,'no stale analysis frame after stop at delay '+delay);
 }
 const instant=wait(coordinate);go({timeMs:200,ponder:true});await instant;const instantStop=wait(m=>m.t==='stopped'&&m.token===10);w.postMessage({type:'stop',token:10});await instantStop;
 const last=wait(coordinate);go({threads:1,ponder:false,timeMs:200});await last;
 await w.terminate();console.log('PASS: real shared-memory engine, 2/4/1 search threads, native background pondering, stop acknowledgement, pair balance and safe reuse');process.exit(0);
})().catch(async e=>{console.error(e);await w.terminate();process.exit(1);});
