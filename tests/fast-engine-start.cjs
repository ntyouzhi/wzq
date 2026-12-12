const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('wzq.html','utf8');
const a=html.indexOf('  function createFast(options)'),b=html.indexOf('  global.RapfiKit',a);
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject,settled:false};}
function harness(){
  const kits={},timers=new Map(),events=[],infoFrames=[];let id=0,blocked=false,activations=0,applied=false;
  function factory(options){
    const kind=options.fallbackInline===false?'full':'light';
    const kit=kits[kind]={options,ready:false,mode:kind==='full'?'nnue':'inline',pending:null,info:null,initCount:0,liteCount:0,destroyCount:0,
      destroy(){this.destroyCount++;this.ready=false;if(this.boot&&!this.boot.settled){this.boot.settled=true;this.boot.reject(Object.assign(new Error('cancelled'),{name:'AbortError'}));}},
      init(){this.initCount++;this.loadInfo={startedAt:this.initCount,phase:'download',resources:[],loaded:0,total:100,percent:0};options.onStatus('download');this.boot=deferred();return this.boot.promise;},
      initInline(){this.liteCount++;return Promise.resolve().then(()=>{this.ready=true;this.mode='inline';options.onStatus('light ready');return {mode:'inline'};});},
      think(req){this.info={tag:req.tag};this.search=deferred();this.pending=this.search;return this.search.promise;},
      stop(){if(this.search&&!this.search.settled){this.search.settled=true;this.pending=null;this.search.reject(Object.assign(new Error('stopped'),{name:'AbortError'}));}return Promise.resolve(this);}
    };return kit;
  }
  const c={setTimeout:fn=>{timers.set(++id,fn);return id;},clearTimeout:n=>timers.delete(n)};vm.createContext(c);vm.runInContext(html.slice(a,b),c);
  const client=c.createFast({createClient:factory,canActivate:()=>!blocked,onStatus:(text,mode,info)=>events.push({text,mode,info:{...info}}),onInfo:x=>infoFrames.push(x),onActivated:()=>{activations++;}});
  return {client,kits,events,infoFrames,get activations(){return activations;},block:v=>blocked=v,tick:()=>{const fns=[...timers.values()];timers.clear();fns.forEach(f=>f());},
    fullReady(){const full=kits.full;full.ready=true;full.loadInfo.phase='ready';full.loadInfo.percent=100;full.options.onStatus('full ready');full.boot.settled=true;full.boot.resolve({mode:'nnue'});},
    fullFail(){const full=kits.full;full.loadInfo.phase='error';full.loadInfo.error='HTTP 503';full.options.onStatus('failed');full.boot.settled=true;full.boot.reject(new Error('HTTP 503'));}
  };
}
(async()=>{
  let h=harness();const loading=h.client.init();await Promise.resolve();
  assert.equal(h.client.ready,true,'foreground is ready before the full resource promise resolves');assert.equal(h.client.mode,'inline');
  assert.equal(h.kits.light.liteCount,1);assert.equal(h.kits.light.initCount,0,'foreground requires no network init');
  assert.equal(h.client.loadInfo.activeMode,'inline');assert.equal(h.client.loadInfo.phase,'download');
  h.kits.light.options.onInfo({tag:1});h.kits.full.options.onInfo({tag:2});assert.equal(h.infoFrames.length,1);
  let applied=false;const move=h.client.think({tag:3}).then(()=>{applied=true;});
  h.fullReady();await loading;h.tick();assert.equal(h.client.mode,'inline','a live foreground request is never replaced');assert.equal(h.client.loadInfo.phase,'awaiting');
  h.kits.light.pending=null;h.kits.light.search.settled=true;h.kits.light.search.resolve({x:7,y:7});await move;
  h.tick();assert.equal(applied,true);assert.equal(h.client.mode,'nnue');assert.equal(h.activations,1);assert.equal(h.kits.light.destroyCount,1);
  h.kits.light.options.onInfo({tag:4});h.kits.full.options.onInfo({tag:5});assert.deepEqual(h.infoFrames.map(x=>x.tag),[1,5],'old engine frames cannot repaint after handover');h.client.destroy();
  // A preview or other UI work can postpone the upgrade even between searches.
  h=harness();const waiting=h.client.init();await Promise.resolve();h.block(true);h.fullReady();await waiting;h.tick();assert.equal(h.client.mode,'inline');
  h.block(false);h.tick();assert.equal(h.client.mode,'nnue');assert.equal(h.activations,1);h.client.destroy();
  // Full-engine failure leaves the ready light worker available for the next move.
  h=harness();const failed=h.client.init();await Promise.resolve();h.fullFail();const r=await failed;
  assert.equal(r.mode,'inline');assert.equal(h.client.ready,true);assert.equal(h.client.mode,'inline');assert.equal(h.client.loadInfo.phase,'inline');
  assert.equal(h.kits.light.destroyCount,0);assert.equal(h.kits.light.liteCount,1);
  const retry=h.client.init(true);assert.equal(h.client.ready,true,'retry keeps the foreground worker');h.fullReady();await retry;h.tick();assert.equal(h.client.mode,'nnue');h.client.destroy();
  // Cancelling an old background attempt cannot downgrade the new one or touch foreground work.
  h=harness();const old=h.client.init().then(()=>'',e=>e.name);await Promise.resolve();const fresh=h.client.init(true);
  assert.equal(await old,'AbortError');assert.equal(h.client.mode,'inline');assert.equal(h.kits.light.liteCount,1);
  h.fullReady();await fresh;h.tick();assert.equal(h.client.mode,'nnue');assert.equal(h.client.loadInfo.phase,'ready');h.client.destroy();
  console.log('PASS: immediate offline light worker, full progress while playing, safe pending/preview handover, old-frame isolation, failed background load, foreground-preserving retry and stale attempt cancellation');
})().catch(e=>{console.error(e);process.exitCode=1;});
