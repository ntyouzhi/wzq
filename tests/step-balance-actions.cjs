const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('wzq.html','utf8');
const part=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
function harness(mode='free'){
  const dom={},events={},timers=[];let resolveSearch,rejectSearch,request,stops=0;
  const el=id=>dom[id]||={textContent:'',innerHTML:'',value:'',style:{},dataset:{},classList:{add(){},toggle(){}},setAttribute(){},addEventListener(type,fn){events[id+':'+type]=fn;}};
  const c={N:15,BLACK:1,WHITE:2,EMPTY:0,state:{version:4,mode,turn:1,humanColor:1,thinking:false,over:false,rule:'renju',history:[],board:new Uint8Array(225),score:{black:0,white:0},thinkMs:1000,maxDepth:12,scanCount:8,scanFormat:'score',balanceCount:1},
    aiSeq:0,recordPage:-1,codeDirty:false,hover:null,scanMarks:null,analysisRoute:null,hintCell:null,analyzeTimer:null,anaLast:null,anaRoute:'',anaColor:1,
    $:el,document:{getElementById:el,documentElement:{clientWidth:390}},window:{engineBest:null},els:{},
    inb:(x,y)=>x>=0&&x<15&&y>=0&&y<15,idx:(x,y)=>y*15+x,other:x=>3-x,
    evalForBlack:(v,side)=>side===1?String(v):String(-Number(v)),updateBars(){},updateMate(){},hideMate(){},resetBars(){},
    draw(){},syncUI(){},toast(){},stopCountdown(){},startCountdown(){},clearTimeout(){},setTimeout(fn){timers.push(fn);return timers.length;},
    hideWinBanner(){},showWinBanner(){},playStone(){},maybeAI(){c.aiResponses=(c.aiResponses||0)+1;},
    winLineAt:()=>null,forbiddenReason:()=>c.rejectBlack?{msg:'禁手'}:null,
    RAPFI:{ready:true,pending:null,restarting:null,info:null,
      think(req){request=req;this.pending={};this.info={tag:req.tag,kind:req.kind,balanceCount:req.balanceCount,pvs:[],bestline:[],depth:0};return new Promise((a,b)=>{resolveSearch=a;rejectSearch=b;});},
      stop(){stops++;this.pending=null;rejectSearch?.(Object.assign(new Error('cancelled'),{name:'AbortError'}));return Promise.resolve();}}
  };
  c.window.RAPFI=c.RAPFI;vm.createContext(c);
  vm.runInContext([
    part('  let replayRecord = null','  /* ---------------- 工具'),
    part('  var interactiveJob = null','  /* ---------------- 胜率条'),
    part('  function resetAnalyzer()','  function hideMate()'),
    part('  function placeStone(i)','  /* ---------------- 交互'),
    part('  function newGame(','  function undo()'),
    part('function renderAnalysis(info)','  var RAPFI_LEVELS'),
    part("  $('previewApply').addEventListener", "  $('routePagePrev').addEventListener")
  ].join('\n'),c);
  return {c,dom,events,timers,get:s=>vm.runInContext(s,c),get request(){return request;},get stops(){return stops;},
    resolve(move){c.RAPFI.pending=null;resolveSearch(move);},
    frame(pvs){const info={...c.RAPFI.info,depth:10,eval:'120',winrate:.65,bestline:pvs[0]?.bestline||[],pvs};c.RAPFI.info=info;c.renderAnalysis(info);return info;}
  };
}
const pv={depth:10,eval:'120',winrate:.65,bestline:[[5,6],[6,6],[6,7]]};
(async()=>{
  const stats=harness();stats.c.renderAnalysis({tag:4,depth:10,seldepth:14,totalnodes:160000,time:2500,speed:64000,eval:'120',winrate:.65,bestline:[],pvs:[]});
  assert.ok(stats.dom.azStat.innerHTML.includes('10 / 14'));assert.ok(stats.dom.azStat.innerHTML.includes('64.0K/s'));assert.ok(stats.dom.azStat.innerHTML.includes('160.0K'));assert.ok(stats.dom.azStat.innerHTML.includes('2.50s'));
  stats.c.renderAnalysis({tag:4,depth:10,totalnodes:5000,time:1000,speed:0,eval:'120',bestline:[]});assert.ok(stats.dom.azStat.innerHTML.includes('5.0K/s'),'missing native NPS is derived using milliseconds');
  const shown=stats.dom.azStat.innerHTML;stats.c.state.version++;stats.c.renderAnalysis({tag:4,depth:99,totalnodes:999999,time:99,speed:999,eval:'M1'});assert.equal(stats.dom.azStat.innerHTML,shown,'late statistics are rejected');
  stats.c.resetAnalyzer();assert.equal(stats.dom.azStat.innerHTML.includes('5.0K'),false,'position changes clear speed and elapsed time too');
  let h=harness();h.c.toggleInteractiveAnalysis('step');assert.equal(h.request.multipv,1);assert.equal(h.dom.stepBtn.textContent,'停止');
  const oldTag=h.request.tag;h.frame([pv]);assert.equal(h.dom.routePreviewBtn.disabled,true);
  h.resolve({x:5,y:6});await Promise.resolve();assert.equal(h.c.state.history.length,1);assert.equal(h.c.state.board[95],1);assert.equal(h.c.state.turn,2);
  assert.equal(h.get('interactiveJob'),null);assert.equal(h.c.scanMarks,null);assert.equal(h.get('routeLines.length'),0);assert.equal(h.c.window.engineBest,null);
  h.c.renderAnalysis({tag:oldTag,depth:99,kind:'step',pvs:[pv],bestline:pv.bestline});assert.equal(h.c.scanMarks,null,'late stream after a real move is rejected');
  h.timers.forEach(fn=>fn());assert.equal(h.c.state.history.length,1,'one-step never starts another round');
  for(const action of ['stop','restart','manual','mode']){
    h=harness();h.c.toggleInteractiveAnalysis('step');const tag=h.request.tag;h.frame([pv]);
    if(action==='stop')h.c.stopInteractiveAnalysis();
    else if(action==='restart')h.c.newGame(true);
    else if(action==='manual')h.c.placeStone(3);
    else {h.c.state.mode='quiz';h.c.state.version++;h.c.resetAnalyzer();}
    h.resolve({x:5,y:6});await Promise.resolve();h.timers.forEach(fn=>fn());
    h.c.renderAnalysis({tag,depth:99,kind:'step',bestline:pv.bestline,pvs:[pv]});
    assert.equal(h.c.state.history.length,action==='manual'?1:0,action+': no deferred engine move');
    if(action!=='stop'){assert.equal(h.c.scanMarks,null);assert.equal(h.get('routeLines.length'),0);}
    assert.equal(h.stops,1);
  }
  for(const move of [{x:20,y:1},{x:1.5,y:2},{x:7,y:7}]){
    h=harness();if(move.x===7)h.c.state.board[112]=2;
    h.c.toggleInteractiveAnalysis('step');h.resolve(move);await Promise.resolve();assert.equal(h.c.state.history.length,0,'invalid/occupied engine move cannot land');
  }
  h=harness('pve');h.c.rejectBlack=true;h.c.toggleInteractiveAnalysis('step');h.resolve({x:5,y:6});await Promise.resolve();
  assert.equal(h.c.state.history.length,0,'computer-assisted forbidden move is rejected without losing the game');assert.equal(h.c.state.over,false);
  h=harness('pve');h.c.toggleInteractiveAnalysis('step');h.resolve({x:5,y:6});await Promise.resolve();assert.equal(h.c.state.history.length,1);assert.equal(h.c.aiResponses,1,'PVE opponent receives its normal reply turn');
  h=harness('quiz');h.c.toggleInteractiveAnalysis('step');assert.equal(h.request,undefined,'quiz never receives an automatic answer button action');
  // A balanced pair is one route with ordered black/white plies and a shared score.
  h=harness();h.c.state.balanceCount=2;h.c.toggleInteractiveAnalysis('balance');assert.equal(h.request.balanceCount,2);
  h.frame([pv]);assert.deepEqual(JSON.parse(JSON.stringify(h.c.scanMarks.map(m=>[m.x,m.y,m.order,m.color,m.text]))),[[5,6,1,1,'120'],[6,6,2,2,'120']]);
  assert.equal(h.c.scanMarks[1].routeKey,'5,6');h.c.selectStudyRoute(h.c.scanMarks[1].routeKey,true);assert.equal(h.dom.previewApply.textContent,'落两手');
  h.events['previewApply:click']();assert.equal(h.c.state.history.length,2);assert.equal(h.c.state.board[95],1);assert.equal(h.c.state.board[96],2);assert.equal(h.c.state.turn,1);
  assert.equal(h.c.scanMarks,null);assert.equal(h.get('routePreview'),null);assert.equal(h.get('routeLines.length'),0);assert.equal(h.stops,1);
  h=harness('pve');h.c.state.balanceCount=2;h.c.toggleInteractiveAnalysis('balance');h.frame([pv]);h.c.selectStudyRoute('5,6',true);
  assert.equal(h.dom.previewApply.textContent,'落此点');h.events['previewApply:click']();assert.equal(h.c.state.history.length,1,'PVE does not force the paired reply on behalf of the opponent');
  // Different final pair cannot inherit the previous pair's score.
  h=harness();h.c.state.balanceCount=2;h.c.toggleInteractiveAnalysis('balance');const info=h.frame([pv]);
  const changed={...info,resultMoves:[{x:3,y:3},{x:4,y:4}]};const normalized=h.c.normalizeBalanceInfo(changed,{kind:'balance',balanceCount:2});
  h.c.applyAnalysisPoints(normalized,{kind:'balance',balanceCount:2,version:h.c.state.version,side:1});
  assert.deepEqual(JSON.parse(JSON.stringify(h.c.scanMarks.map(m=>m.text))),['—','—']);
  h.c.state.board[4*15+4]=2;const before=h.c.scanMarks;h.c.applyAnalysisPoints(normalized,{kind:'balance',balanceCount:2,version:h.c.state.version,side:1});assert.equal(h.c.scanMarks,before,'incomplete/occupied pairs never partly replace marks');
  console.log('PASS: exactly one move, stop/restart/manual/mode cancellation, stale streams, illegal moves, PVE/quiz rules, ordered native pair, atomic adoption, shared score and final-pair score isolation');
})().catch(e=>{console.error(e);process.exitCode=1;});
