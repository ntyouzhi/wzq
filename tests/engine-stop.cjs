const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('wzq.html','utf8');
const start=html.indexOf('/* ===== Rapfi 引擎客户端'),end=html.indexOf('</script>',start);
const workers=[];let fetches=0;
class FakeWorker {
  constructor(){workers.push(this);}
  postMessage(d){this.last=d;if(d.type==='init')queueMicrotask(()=>this.onmessage({data:{t:'ready'}}));}
  terminate(){this.terminated=true;}
}
const window={};let frames=0;
vm.runInNewContext(html.slice(start,end),{
  window,Worker:FakeWorker,Blob:class{},URL:{createObjectURL:()=>'',revokeObjectURL(){}},
  fetch:async()=>{fetches++;return {ok:true,text:async()=>'// stub engine',headers:{get:()=>null},arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer};},
  setTimeout,clearTimeout,setInterval,clearInterval,AbortController,TextDecoder,atob,console
});
(async()=>{
  const client=window.RapfiKit.create({onInfo(){frames++;}});
  await client.init();assert.equal(client.ready,true);assert.equal(fetches,3);
  const result=client.think({cells:new Uint8Array(225),timeMs:10000,tag:7,kind:'scan',hashMB:128,maxNodes:10000000,caution:5,depth:255}).then(()=>false,()=>true);
  const first=workers[0];assert.ok(client.pending);
  assert.equal(first.last.hashMB,128);assert.equal(first.last.maxNodes,10000000);assert.equal(first.last.caution,5);assert.equal(first.last.depth,255);
  await client.stop();assert.equal(await result,true,'stopping rejects the old search');
  assert.equal(first.terminated,true,'stopping terminates CPU work immediately');
  assert.equal(client.pending,null);assert.equal(client.ready,true);
  assert.equal(fetches,3,'recovery reuses cached bytes without downloading weights again');
  assert.equal(workers.length,2);
  const before=frames;
  first.onmessage({data:{t:'out',d:'INFO EVAL M5'}});
  assert.equal(frames,before,'the old worker cannot publish after cancellation');
  const pairResult=client.think({cells:new Uint8Array(225),timeMs:1000,tag:8,kind:'balance',balanceCount:2});
  const current=workers[1];assert.equal(current.last.balanceCount,2);
  for(const line of ['INFO PV 0','INFO DEPTH 8','INFO EVAL -7','INFO WINRATE 0.49','INFO BESTLINE 11,3 6,3 8,8','INFO PV DONE','11,3 6,3'])current.onmessage({data:{t:'out',d:line}});
  const pair=await pairResult;assert.deepEqual(JSON.parse(JSON.stringify(pair.moves)),[{x:11,y:3},{x:6,y:3}]);assert.equal(client.pending,null);assert.equal(client.info.done,true);
  const incomplete=client.think({cells:new Uint8Array(225),timeMs:1000,tag:9,kind:'balance',balanceCount:2}).then(()=>false,()=>true);
  current.onmessage({data:{t:'out',d:'11,3'}});assert.equal(await incomplete,true,'a one-coordinate reply cannot masquerade as a full two-ply pair');
  client.destroy();console.log('PASS: real worker termination, cache-only recovery, stale worker rejection');
})().catch(e=>{console.error(e);process.exitCode=1;});
