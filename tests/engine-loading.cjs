const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('wzq.html','utf8');
const extract=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const readerSource=extract('  function readWithProgress(', '  function create(options)');
function response(chunks,headers={}){
  let i=0;
  return {ok:true,headers:{get:k=>headers[k]||null},body:{getReader:()=>({read:async()=>i<chunks.length?{done:false,value:new Uint8Array(chunks[i++])}:{done:true}})}};
}
function harness(fetcher,{delayFirstWorker=false}={}){
  const workers=[],events=[],intervals=new Map();let now=100,nextInterval=0,fetches=0,revokes=0;
  class Clock extends Date{static now(){return now;}}
  class FakeWorker{
    constructor(){workers.push(this);}
    postMessage(d){if(d.type==='init'&&!(delayFirstWorker&&workers.length===1))queueMicrotask(()=>this.onmessage({data:{t:'ready'}}));}
    terminate(){this.terminated=true;}
  }
  const window={};
  vm.runInNewContext(extract('/* ===== Rapfi 引擎客户端','</script>'),{
    window,Date:Clock,Worker:FakeWorker,Blob:class{},URL:{createObjectURL:()=>'',revokeObjectURL(){revokes++;}},
    fetch:(...args)=>{fetches++;return fetcher(...args);},setTimeout,clearTimeout,
    setInterval:fn=>{intervals.set(++nextInterval,fn);return nextInterval;},clearInterval:id=>intervals.delete(id),
    AbortController,TextDecoder,atob,console
  });
  const client=window.RapfiKit.create({loadSlowAfterMs:10,loadIdleTimeoutMs:30,onStatus:(text,mode,info)=>events.push({text,mode,info:info&&JSON.parse(JSON.stringify(info))})});
  return {client,workers,events,intervals,tick:ms=>{now+=ms;[...intervals.values()].forEach(fn=>fn());},fetches:()=>fetches,revokes:()=>revokes};
}
const pendingOnAbort=(_,opts)=>new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(Object.assign(new Error('aborted'),{name:'AbortError'})),{once:true}));
(async()=>{
  // Missing length and gzip headers still stream every byte. Header length is
  // compressed; stream bytes are decoded, so they must not share a denominator.
  for(const headers of [{},{'content-length':'2','content-encoding':'gzip'}]){
    const reports=[],context={fetch:async()=>response([[1,2,3],[4,5,6],[7,8]],headers)};
    vm.createContext(context);vm.runInContext(readerSource,context);
    const result=await context.readWithProgress('data',p=>reports.push(p),{expectedBytes:8});
    assert.equal(result.byteLength,8);
    assert.deepEqual(reports.filter(x=>!x.done).map(x=>x.loaded),[0,3,6,8]);
    assert.ok(reports.every(x=>x.total===8));assert.equal(reports.at(-1).done,true);
  }
  const unknown=[],context={fetch:async()=>response([[1,2],[3,4]])};vm.createContext(context);vm.runInContext(readerSource,context);
  await context.readWithProgress('unknown',p=>unknown.push(p));
  assert.ok(unknown.slice(0,-1).every(p=>p.total===0),'unknown totals stay unknown until EOF');
  const noStream=[];context.fetch=async()=>({ok:true,headers:{get:()=>null},arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer});
  await context.readWithProgress('fallback',p=>noStream.push(p),{expectedBytes:3});assert.equal(noStream.at(-1).loaded,3);assert.equal(noStream.at(-1).done,true);
  let h=harness(async()=>response([[1,2,3],[4,5,6]]));
  const init=h.client.init();assert.equal(h.client.init(),init,'duplicate init shares one request');
  await init;assert.equal(h.fetches(),3);assert.equal(h.client.loadInfo.phase,'ready');assert.equal(h.client.loadInfo.percent,100);
  assert.ok(h.events.some(e=>e.info?.phase==='download'));assert.ok(h.events.some(e=>e.info?.phase==='initializing'));
  assert.equal(h.intervals.size,0);h.client.destroy();
  // The idle watchdog explains a stall, then falls back instead of waiting forever.
  h=harness(pendingOnAbort);const stalled=h.client.init();h.tick(15);assert.equal(h.client.loadInfo.slow,true);
  assert.match(h.events.at(-1).text,/暂无进展/);h.tick(20);const fallback=await stalled;
  assert.equal(fallback.mode,'inline');assert.equal(h.client.loadInfo.phase,'inline');assert.match(h.client.loadInfo.error,/没有进展/);
  assert.equal(h.intervals.size,0);h.client.destroy();
  // Retry aborts the previous network attempt. Its rejection cannot start a stale fallback.
  let calls=0;
  h=harness((url,opts)=>++calls<=3?pendingOnAbort(url,opts):Promise.resolve(response([[4,5,6]])));
  const first=h.client.init().then(()=>'',e=>e.name);const second=h.client.init(true);
  assert.equal(await first,'AbortError');await second;assert.equal(h.workers.length,1);assert.equal(h.client.mode,'nnue');
  assert.equal(h.client.loadInfo.phase,'ready');h.client.destroy();
  // Retry can also cancel an initialization worker, without leaked workers/URLs.
  h=harness(async()=>response([[7,8,9]]),{delayFirstWorker:true});
  const compiling=h.client.init().then(()=>'',e=>e.name);
  for(let i=0;i<30&&!h.workers.length;i++)await Promise.resolve();
  assert.equal(h.workers.length,1);assert.equal(h.client.loadInfo.phase,'initializing');
  await h.client.init(true);assert.equal(await compiling,'AbortError');assert.equal(h.workers[0].terminated,true);
  assert.equal(h.workers.length,2);assert.equal(h.revokes(),2);h.client.destroy();
  // HTTP failures abort sibling downloads and remain clearly distinguishable from ready NNUE.
  h=harness(async(url,opts)=>url.includes('.wasm')?{ok:false,status:503}:pendingOnAbort(url,opts));
  await h.client.init();assert.equal(h.client.loadInfo.phase,'inline');assert.match(h.client.loadInfo.error,/503/);assert.equal(h.intervals.size,0);h.client.destroy();
  // The visible UI must expose progress rather than replace every update with
  // a generic loading message, and resource 100% must not imply engine-ready.
  const dom={},uiTimers=[];
  function element(id){if(dom[id])return dom[id];const classes=new Set();return dom[id]={textContent:'',innerHTML:'',style:{},dataset:{},attrs:{},contains:()=>false,setAttribute(k,v){this.attrs[k]=v;},classList:{toggle(k,on){if(on)classes.add(k);else classes.delete(k);},contains:k=>classes.has(k)}};}
  const ui={$:element,state:{thinking:false},document:{activeElement:{}},window:{RAPFI:{pending:null}},syncAnalysisButtons(){},clearTimeout(){},setTimeout:fn=>{uiTimers.push(fn);return uiTimers.length;}};
  ui.RAPFI=ui.window.RAPFI;
  vm.createContext(ui);vm.runInContext(extract('  /* ---------------- 引擎加载进度界面','  window.RAPFI=RapfiKit.createFast'),ui);
  const info={startedAt:1,phase:'download',activeMode:'inline',percent:42,loaded:42,total:100,elapsedMs:3000,resources:[{label:'棋力权重',loaded:42,total:100,connected:true,done:false}]};
  ui.renderEngineLoad('download','loading',info);assert.match(dom.engineStatusBtn.textContent,/轻量.*42%/);assert.equal(dom.engineLoadBar.attrs['aria-valuenow'],'42');
  ui.toggleEngineLoadPanel(false,true);ui.renderEngineLoad('download','loading',{...info,percent:55});assert.equal(dom.engineLoadPanel.classList.contains('hidden'),true,'updates respect a dismissed panel');
  ui.renderEngineLoad('initializing','loading',{...info,phase:'initializing',percent:100});assert.match(dom.engineStatusBtn.textContent,/初始化/);assert.match(dom.engineLoadStage.textContent,/初始化/);assert.doesNotMatch(dom.engineLoadTitle.textContent,/超级引擎已就绪/);
  ui.renderEngineLoad('awaiting','loading',{...info,phase:'awaiting',percent:100});assert.match(dom.engineStatusBtn.textContent,/待切换/);assert.equal(dom.engineLoadRetry.classList.contains('hidden'),true);
  ui.renderEngineLoad('ready','nnue',{...info,phase:'ready',activeMode:'nnue',percent:100});assert.equal(dom.engineStatusBtn.textContent,'超级引擎已就位');assert.equal(dom.engineLoadBar.attrs['aria-valuenow'],'100');
  ui.toggleEngineLoadPanel(true,true);uiTimers.forEach(fn=>fn());assert.equal(dom.engineLoadPanel.classList.contains('hidden'),false,'manual details remain open after ready');
  ui.renderEngineLoad('failed','inline',{...info,phase:'inline',error:'HTTP 503'});assert.match(dom.engineLoadHint.textContent,/503/);assert.equal(dom.engineStatusBtn.textContent,'轻量引擎');
  console.log('PASS: streaming without length, compressed byte accounting, arrayBuffer fallback, staged startup, duplicate init, stall detection/timeout, network/worker retry isolation, HTTP fallback and timer/URL cleanup');
})().catch(e=>{console.error(e);process.exitCode=1;});
