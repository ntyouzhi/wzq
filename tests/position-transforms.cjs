const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('wzq.html','utf8');
const slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
function harness(){
  const dom={},timers=[];let resolveSearch,stops=0;
  const element=id=>dom[id]||={textContent:'',innerHTML:'',value:'',setAttribute(){},classList:{add(){},toggle(){}}};
  const c={N:15,BLACK:1,WHITE:2,EMPTY:0,state:{mode:'free',turn:2,version:3,thinking:false,showNumbers:false,history:[],board:new Uint8Array(225),scanFormat:'score',thinkMs:1000,scanCount:3,score:{black:5,white:8}},
    $:element,idx:(x,y)=>y*15+x,inb:(x,y)=>x>=0&&x<15&&y>=0&&y<15,other:x=>3-x,
    document:{documentElement:{clientWidth:390},getElementById:element},window:{engineBest:null},
    aiSeq:0,recordPage:-1,codeDirty:false,hover:null,scanMarks:null,analysisRoute:null,hintCell:null,anaColor:1,anaLast:null,anaRoute:'',analyzeTimer:null,
    clearTimeout(){},setTimeout(fn){timers.push(fn);},startCountdown(){},stopCountdown(){},hideWinBanner(){},resetBars(){},hideMate(){},draw(){},toast(){},
    renderMoveList(){},syncUI(){c.syncReplayControls();},updateCodeBox(){element('posCode').value=c.state.history.map(h=>String.fromCharCode(65+h.i%15)+(Math.floor(h.i/15)+1)).join('');},
    evalForBlack:(v,side)=>side===1?String(v):String(-Number(v)),
    RAPFI:{ready:true,pending:false,think(req){this.pending=true;this.info={tag:req.tag,kind:req.kind};return new Promise(r=>resolveSearch=r);},stop(){this.pending=false;stops++;return Promise.resolve();}}
  };
  c.window.RAPFI=c.RAPFI;
  vm.createContext(c);
  vm.runInContext(slice('  let replayRecord = null','  /* ---------------- 工具')+'\n'+slice('  var interactiveJob = null','  /* ---------------- 胜率条')+'\n'+slice('  function resetAnalyzer()','  function hideMate()')+'\n'+slice('function renderAnalysis(info)','  var RAPFI_LEVELS'),c);
  return {c,dom,timers,get:s=>vm.runInContext(s,c),resolve:()=>resolveSearch({x:5,y:6}),stops:()=>stops};
}
function setup(h,record,turn=2){h.c.resetReplay();h.c.state.history=structuredClone(record);h.c.state.board.fill(0);record.forEach(p=>h.c.state.board[p.i]=p.color);h.c.state.turn=turn;}
const plain=x=>JSON.parse(JSON.stringify(x));
(async()=>{
  const h=harness(),c=h.c;
  const board=Array.from({length:225},(_,i)=>({i,color:i%3?1:2,note:'move '+i}));
  const mappings={rotate:(x,y)=>[14-y,x],mirrorX:(x,y)=>[14-x,y],mirrorY:(x,y)=>[x,14-y],main:(x,y)=>[y,x],anti:(x,y)=>[14-y,14-x]};
  for(const [kind,map] of Object.entries(mappings)){
    const transformed=c.mapPositionRecord(kind,board);
    assert.equal(new Set(transformed.map(p=>p.i)).size,225);
    transformed.forEach((p,k)=>{const [x,y]=map(k%15,Math.floor(k/15));assert.equal(p.i,y*15+x);assert.equal(p.color,board[k].color);assert.equal(p.note,board[k].note);});
    assert.deepEqual(board.map(p=>p.i),Array.from({length:225},(_,i)=>i),'mapping never mutates source');
  }
  const record=[{i:33,color:2},{i:98,color:2},{i:173,color:1},{i:180,color:1}];
  setup(h,record,2);
  for(let i=0;i<4;i++)assert.equal(c.transformPosition('rotate'),true);
  assert.deepEqual(plain(c.state.history),record);assert.equal(c.state.turn,2);assert.deepEqual(c.state.score,{black:5,white:8});
  for(const kind of ['mirrorX','mirrorY','main','anti']){c.transformPosition(kind);c.transformPosition(kind);assert.deepEqual(plain(c.state.history),record);}
  setup(h,[{i:112,color:2},{i:129,color:1}],1);
  for(const [a,b] of [['left','right'],['up','down']]){const before=plain(c.state.history);c.transformPosition(a);c.transformPosition(b);assert.deepEqual(plain(c.state.history),before);}
  // Every edge rejects atomically, including off-screen moves in a replay tail.
  for(const [kind,i] of [['up',7],['down',217],['left',105],['right',119]]){
    setup(h,[{i:112,color:1},{i,color:2}],1);c.jumpReplay(1);
    c.scanMarks=[{x:5,y:5,text:'M5'}];const v=c.state.version,history=plain(c.state.history),all=plain(c.studyRecord());
    assert.equal(c.transformPosition(kind),false);assert.equal(c.state.version,v);
    assert.deepEqual(plain(c.state.history),history);assert.deepEqual(plain(c.studyRecord()),all);
    assert.equal(c.scanMarks.length,1,'a rejected no-op retains valid current analysis');
    c.syncPositionTools();const id=h.get('positionTransforms[displayTransformKind('+JSON.stringify(kind)+')].id');assert.equal(h.dom[id].disabled,true);
  }
  setup(h,record,2);c.jumpReplay(2);const turn=c.state.turn;
  c.transformPosition('rotate');assert.equal(c.state.history.length,2);assert.equal(c.studyRecord().length,4);assert.equal(c.state.turn,turn);
  const transformed=plain(c.studyRecord());c.jumpReplay(4);assert.deepEqual(plain(c.state.history),transformed);assert.equal(c.state.turn,2,'explicit final turn preserved');
  c.undoPositionTransform();assert.deepEqual(plain(c.state.history),record);assert.equal(c.state.history.length,4,'undo transform preserves current replay cursor');
  // At move zero, transform the saved game without adding visible stones.
  c.jumpReplay(0);c.transformPosition('mirrorX');assert.equal(c.state.history.length,0);assert.equal(c.state.board.some(Boolean),false);
  c.jumpReplay(4);assert.deepEqual(plain(c.state.history),plain(c.mapPositionRecord('mirrorX',record)));
  setup(h,record,2);for(let i=0;i<40;i++)c.transformPosition('rotate');assert.equal(h.get('transformUndoStack.length'),32);
  c.resetReplay();assert.equal(h.get('transformUndoStack.length'),0,'new games and imports discard transformation undo');
  setup(h,[],1);const v=c.state.version;assert.equal(c.transformPosition('rotate'),false);assert.equal(c.state.version,v);
  // Transform during a real interactive controller request; late results must not reappear.
  const active=harness();setup(active,[{i:112,color:1},{i:128,color:2}],1);
  active.c.toggleInteractiveAnalysis('analysis');const oldTag=active.c.state.version;
  active.c.updateRouteCandidates({tag:oldTag,pvs:[{eval:200,bestline:[[5,6],[6,6]]}]},1);
  active.c.selectStudyRoute('5,6',true);active.c.scanMarks=[{x:5,y:6,text:'200'}];active.c.window.engineBest={x:5,y:6};active.c.hintCell={x:5,y:6};
  assert.equal(active.c.transformPosition('rotate'),true);assert.equal(active.stops(),1);
  assert.equal(active.get('routePreview'),null);assert.equal(active.get('routeLines.length'),0);
  assert.equal(active.c.scanMarks,null);assert.equal(active.c.window.engineBest,null);assert.equal(active.c.hintCell,null);assert.equal(active.get('interactiveJob'),null);
  active.resolve();await Promise.resolve();active.timers.forEach(fn=>fn());
  active.c.renderAnalysis({tag:oldTag,depth:30,pvs:[{eval:999,bestline:[[5,6]]}],bestline:[[5,6]],kind:'analysis'});
  assert.equal(active.c.scanMarks,null);assert.equal(active.get('routeLines.length'),0);assert.equal(active.c.window.engineBest,null);
  console.log('PASS: 225-point symmetry maps, four-rotation/two-mirror identities, inverse translations, color/order/turn preservation, full-record edge rejection, replay tail/cursor and empty-board transforms, undo, active search cancellation and stale results');
})().catch(e=>{console.error(e);process.exitCode=1;});
