const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {harness,drain,snapshot}=require('./ai-controls.cjs');
const html=fs.readFileSync('wzq.html','utf8'),part=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
function make(){
 const h=harness(),c=h.c;Object.assign(c.state,{thinkMs:3000,maxDepth:64,scanCount:8,scanFormat:'score',hashMB:64,nodeLimit:0,caution:1,threads:4,ponderEnabled:false});
 c.navigator={hardwareConcurrency:16,maxTouchPoints:0};c.document.addEventListener=(type,fn)=>{h.events['document:'+type]=fn;};
 c.localStorage={values:{},setItem(k,v){this.values[k]=String(v);}};
 vm.runInContext(part('  function threadLimit()','  const scanBtnEl')+part("  ['difficultyRange','thinkRange'","  $('posCode').addEventListener('input'"),c);
 return h;
}
(async()=>{
 // A setting draft cannot change a running position, and cancelling discards it.
 let h=make(),c=h.c;c.state.history=[{i:112,color:1}];c.state.board[112]=1;c.state.turn=2;const original=snapshot(c);
 c.canvas={hasPointerCapture:()=>false};vm.runInContext('pointGesture={id:1,version:state.version,mode:state.mode,side:state.turn}',c);
 c.openSettings();assert.equal(h.get('pointGesture'),null,'settings cancel a held touch before it can place');assert.equal(snapshot(c),original);assert.equal(c.state.aiPaused,true);assert.equal(c.scanMarks,null);assert.equal(c.hintCell,null);
 h.dom.thinkRange.value=30;h.events['thinkRange:input']();assert.equal(c.state.thinkMs,3000);assert.equal(h.get('settingsDraft.thinkMs'),30000);
 c.settingsPage(true);assert.equal(h.get('settingsDraft.thinkMs'),30000,'switching tabs preserves draft');
 c.closeSettings();assert.equal(c.state.thinkMs,3000);c.openSettings();assert.equal(h.dom.thinkRange.value,3,'cancelled values are discarded');
 h.dom.touchPrecision.checked=false;h.events['touchPrecision:change'].call(h.dom.touchPrecision);
 h.dom.themeMode.value='dark';h.events['themeMode:change'].call(h.dom.themeMode);
 h.dom.hashRange.value=3;h.dom.nodeRange.value=2;h.dom.cautionRange.value=5;h.events['hashRange:input']();
 h.dom.depthRange.value=255;h.dom.thinkRange.value=30;h.dom.countRange.value=4;h.dom.scanFormat.value='rate';h.events['depthRange:input']();
 h.dom.threadRange.value=3;h.dom.ponderSwitch.checked=true;h.events['threadRange:input']();
 c.applySettings();assert.equal(c.state.themeMode,'dark');assert.equal(snapshot(c),original);assert.equal(c.state.hashMB,256);assert.equal(c.state.nodeLimit,10000000);assert.equal(c.state.caution,5);assert.equal(c.state.maxDepth,255);assert.equal(c.state.thinkMs,30000);assert.equal(c.state.scanCount,4);assert.equal(c.state.scanFormat,'rate');assert.equal(c.state.threads,3);assert.equal(c.state.ponderEnabled,true);assert.equal(h.events['coordinateDirection:change'],undefined);assert.equal(c.state.touchPrecision,false);assert.deepEqual(JSON.parse(c.localStorage.values.gomoku_board_view_v1),{touchPrecision:false});
 assert.deepEqual(JSON.parse(c.localStorage.values.gomoku_search_v1),{hashMB:256,nodeLimit:10000000,caution:5,threads:3,ponderEnabled:true});assert.equal(c.localStorage.values.gomoku_depth,'255');
 // An AI result that arrives after opening/applying settings cannot land or fall back.
 for(const outcome of ['resolve','reject']){
  h=make();c=h.c;c.changeAIControl(1,false);h.tick();const req=h.requests[0];c.openSettings();c.applySettings();
  outcome==='resolve'?req.resolve({x:7,y:7}):req.reject();await drain();assert.equal(c.state.history.length,0);assert.equal(c.fallbackCalls||0,0);assert.equal(c.state.aiPaused,true);
  h.tick();assert.equal(h.requests.length,1,'applying settings never silently resumes autoplay');
 }
 // A queued automatic ply is cancelled before it can even create a request.
 h=make();h.c.changeAIControl(3,false);h.c.openSettings();h.tick();assert.equal(h.requests.length,0);
 // Reset creates a draft; it is persisted only when Apply is clicked.
 h=make();h.c.state.nodeLimit=50000000;h.c.openSettings();h.events['settingsReset:click']();assert.equal(h.c.state.nodeLimit,50000000);h.c.applySettings();assert.equal(h.c.state.nodeLimit,0);
 h=make();let hiddenStops=0;h.c.RAPFI.pondering=true;h.c.RAPFI.stop=function(){hiddenStops++;this.pondering=false;return Promise.resolve();};h.c.document.visibilityState='hidden';h.events['document:visibilitychange']();assert.equal(hiddenStops,1,'hidden pages stop native pondering');assert.equal(h.c.scanMarks,null);
 console.log('PASS: settings draft/apply/cancel/reset, tab preservation, persistence, AI/queued cancellation, stale success/failure and preserved position');
})().catch(e=>{console.error(e);process.exitCode=1;});
