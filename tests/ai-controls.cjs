const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('wzq.html','utf8');
const part=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
function harness(){
 const dom={},events={},timers=new Map(),requests=[];let serial=0,modeHandler;
 const el=id=>dom[id]||={textContent:'',innerHTML:'',value:'',style:{},dataset:{},focus(){},appendChild(){},setAttribute(k,v){this[k]=v;},classList:{add(){},remove(){},toggle(){}},addEventListener(type,fn){events[id+':'+type]=fn;}};
 const c={N:15,BLACK:1,WHITE:2,EMPTY:0,state:{mode:'pve',aiMask:2,aiPaused:false,humanColor:1,version:0,turn:1,history:[],board:new Uint8Array(225),thinking:false,over:false,rule:'renju',difficulty:'normal',score:{black:0,white:0}},
  $:el,RenLibReader:require('../scripts/renlib-reader'),document:{getElementById:el,createElement:()=>({}),documentElement:{clientWidth:390}},window:{},els:{modeSeg:{addEventListener(_,fn){modeHandler=fn;}}},
  idx:(x,y)=>y*15+x,inb:(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<15&&y>=0&&y<15,other:c=>3-c,
  aiSeq:0,hover:null,codeDirty:false,recordPage:-1,analyzeTimer:null,anaLast:null,anaRoute:'',researchSnapshot:null,
  scanMarks:[{x:3,y:3,text:'M5'}],analysisRoute:[{}],hintCell:{},
  clearTimeout(id){timers.delete(id);},setTimeout(fn){timers.set(++serial,fn);return serial;},
  stopCountdown(){},startCountdown(){},toast(){},draw(){},hideWinBanner(){},showWinBanner(){},resetBars(){},hideMate(){},playStone(){},updateCodeBox(){},renderMoveList(){},
  forbiddenReason:()=>null,winLineAt:()=>null,getAIWorker:()=>null,localMove(){c.fallbackCalls=(c.fallbackCalls||0)+1;return {x:5,y:5};},
  syncUI(){c.syncAIControls();c.syncAnalysisButtons();},
  RAPFI_LEVELS:{normal:{timeMs:1000}},RAPFI:{ready:true,pending:null,info:null,restarting:null,stop(){this.pending=null;return Promise.resolve();}},
  rapfiThink(side){const req={side,version:c.state.version,board:c.state.board.slice()};requests.push(req);c.RAPFI.pending=req;c.RAPFI.info={tag:req.version};return new Promise((resolve,reject)=>{req.resolve=mv=>{if(c.RAPFI.pending===req)c.RAPFI.pending=null;resolve(mv);};req.reject=()=>{if(c.RAPFI.pending===req)c.RAPFI.pending=null;reject(Error('old worker'));};});}
 };
 c.window.RAPFI=c.RAPFI;vm.createContext(c);
 vm.runInContext([
  part('  let replayRecord = null','  /* ---------------- 工具'),
  part('  var interactiveJob = null','  /* ---------------- 胜率条'),
  part('  function resetAnalyzer()','  function hideMate()'),
  part('  function maybeAI()','  /* ---------------- 配置读写'),
  part('  function placeStone(i)','  /* ---------------- 交互'),
  part('  function humanAllowed()','  canvas.addEventListener'),
  part('  function newGame(','  function undo()'),
  part('  els.modeSeg.addEventListener','  els.ruleSeg.addEventListener')
 ].join('\n'),c);
 return {c,dom,events,requests,timers,mode:mode=>modeHandler({target:{closest:()=>({dataset:{mode}})}}),
  tick(){const entry=timers.entries().next().value;if(entry){timers.delete(entry[0]);entry[1]();}},get:expr=>vm.runInContext(expr,c)};
}
const drain=async()=>{for(let i=0;i<5;i++)await Promise.resolve();};
const snapshot=c=>JSON.stringify({board:[...c.state.board],history:c.state.history,turn:c.state.turn,score:c.state.score,over:c.state.over});
if(require.main===module)(async()=>{
 for(const mask of [0,1,2,3])for(const side of [1,2]){
  const h=harness();h.c.state.turn=side;h.c.state.board[0]=1;h.c.state.history=[{i:0,color:1}];const before=snapshot(h.c);
  h.c.changeAIControl(mask,false);assert.equal(snapshot(h.c),before,'changing AI preserves the entire position');
  assert.equal(h.c.scanMarks,null);assert.equal(h.c.analysisRoute,null);assert.equal(h.c.hintCell,null);
  h.tick();assert.equal(h.requests.length,mask&side?1:0,'only the assigned side starts a search');
  assert.equal(h.c.humanAllowed(),!(mask&side),'manual input follows independent assignments');
 }
 let h=harness();h.c.changeAIControl(3,false);h.tick();assert.equal(h.requests[0].side,1);
 h.requests[0].resolve({x:7,y:7});await drain();assert.equal(h.c.state.history.length,1);h.tick();assert.equal(h.requests[1].side,2);
 h.requests[1].resolve({x:8,y:6});await drain();assert.equal(h.c.state.history.length,2);
 h.c.changeAIControl(3,true);const paused=snapshot(h.c);h.tick();assert.equal(h.requests.length,2,'pause cancels the queued next ply');assert.equal(h.c.humanAllowed(),true);
 h.c.changeAIControl(3,false);h.tick();assert.equal(h.requests.length,3);h.c.changeAIControl(3,true);
 h.requests[2].resolve({x:6,y:6});await drain();assert.equal(snapshot(h.c),paused,'late success after pause cannot place a stone');assert.equal(h.dom.aiPauseBtn.textContent,'继续');
 h.c.changeAIControl(3,false);h.tick();const old=h.requests.at(-1);h.c.changeAIControl(0,false);old.reject();await drain();assert.equal(h.c.fallbackCalls||0,0,'late rejection cannot trigger fallback');assert.equal(snapshot(h.c),paused);assert.equal(h.c.state.aiPaused,false);
 // Switch ownership back to the same side before its old callback arrives.
 h.c.changeAIControl(1,false);h.tick();const stale=h.requests.at(-1);h.c.changeAIControl(0,false);h.c.changeAIControl(1,false);h.tick();stale.resolve({x:6,y:6});await drain();assert.equal(snapshot(h.c),paused);
 h.requests.at(-1).resolve({x:6,y:6});await drain();assert.equal(h.c.state.history.length,3,'only the latest request may land');
 // A mode switch while the AI is thinking remains usable and cancels the result.
 h=harness();h.c.changeAIControl(1,false);h.tick();const modeSearch=h.requests[0];h.mode('free');modeSearch.resolve({x:7,y:7});await drain();assert.equal(h.c.state.mode,'free');assert.equal(h.c.state.history.length,0);
 // Opening transforms pauses AI immediately, preserving the position and turn.
 h=harness();h.c.state.history=[{i:112,color:1},{i:98,color:2}];h.c.state.board[112]=1;h.c.state.board[98]=2;
 h.c.changeAIControl(3,false);h.tick();const transformSearch=h.requests[0],before=snapshot(h.c);
 h.c.openPositionTools();assert.equal(snapshot(h.c),before);
 assert.equal(h.c.transformPosition('rotate'),true);assert.equal(h.c.state.aiPaused,true);assert.equal(h.c.state.history[1].i,128);assert.equal(h.c.state.turn,1);
 transformSearch.resolve({x:6,y:6});await drain();assert.equal(h.c.state.history.length,2);
 h.c.closePositionTools(false);h.tick();assert.equal(h.requests.length,1,'closing tools leaves AI paused');
 h.c.changeAIControl(3,false);h.tick();assert.equal(h.requests[1].board[128],2,'resume searches the transformed position');
 h.requests[1].resolve({x:6,y:6});await drain();assert.equal(h.get('transformUndoStack.length'),0,'a later move invalidates transform undo');
 // Recovery defers a new assignment and rejects a stale recovery subscription.
 h=harness();let ready;h.c.RAPFI.restarting=new Promise(r=>ready=r);h.c.changeAIControl(1,false);h.c.changeAIControl(0,false);h.c.RAPFI.restarting=null;ready();await drain();h.tick();assert.equal(h.requests.length,0);
 // Cancelling also terminates the local fallback worker and rejects its frames.
 h=harness();const worker={postMessage(d){this.request=d;},terminate(){this.terminated=true;}};h.c.__aiReqId=0;h.c.getAIWorker=()=>{h.c.__aiWorker=worker;return worker;};h.c.RAPFI.ready=false;
 h.c.changeAIControl(1,false);h.tick();assert.equal(worker.request.color,1);h.c.changeAIControl(0,false);assert.equal(worker.terminated,true);
 worker.onmessage({data:{id:worker.request.id,x:7,y:7}});assert.equal(h.c.state.history.length,0,'terminated fallback frames cannot land');
 // An AI's own move keeps native pondering; the next position/control change stops it.
 h=harness();let ponderStops=0;h.c.RAPFI.stop=function(){ponderStops++;this.pondering=false;return Promise.resolve();};
 h.c.changeAIControl(1,false);h.tick();h.c.RAPFI.pondering=true;h.requests[0].resolve({x:7,y:7});await drain();
 assert.equal(h.c.state.history.length,1);assert.equal(ponderStops,0,'own move preserves background TT work');assert.equal(h.c.scanMarks,null);
 h.c.changeAIControl(0,false);assert.equal(ponderStops,1,'changing AI stops background work even without a pending move');
 console.log('PASS: 4 AI assignments × 2 turns, position preservation, marker reset, alternating autoplay, pause/resume, pending/queued cancellation, stale success/failure, mode changes, transforms and recovery');
})().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={harness,drain,snapshot};
