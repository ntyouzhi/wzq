const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('wzq.html','utf8');
const slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const dom={};const element=id=>dom[id]||={value:'',innerHTML:'',textContent:'',setAttribute(){},classList:{toggle(){},add(){}}};
const c={N:15,BLACK:1,WHITE:2,EMPTY:0,state:{mode:'free',version:0,thinking:false,turn:1,history:[],board:new Uint8Array(225)},
  $:element,idx:(x,y)=>y*15+x,inb:(x,y)=>x>=0&&x<15&&y>=0&&y<15,other:c=>3-c,
  cancelAIWork(){},aiSeq:0,aiMoveTimer:null,codeDirty:false,recordPage:-1,hover:null,scanMarks:[{}],analysisRoute:[{}],hintCell:{},anaLast:null,anaRoute:'',interactiveJob:null,
  window:{engineBest:{}},clearTimeout(){},analyzeTimer:null,cancelInteractiveAnalysis(){},stopCountdown(){},resetBars(){},hideMate(){},
  document:{documentElement:{clientWidth:390}},
  hideWinBanner(){},syncUI(){c.syncReplayControls();},updateCodeBox(){},draw(){},evalForBlack:(v,side)=>side===1?String(v):String(-Number(v))};
vm.createContext(c);
vm.runInContext(slice('  let replayRecord = null','  /* ---------------- 工具')+'\n'+slice('  function resetAnalyzer()','  function hideMate()'),c);
const get=expr=>vm.runInContext(expr,c);
const moves=[{i:112,color:1},{i:113,color:2},{i:97,color:1},{i:114,color:2}];
c.state.history=structuredClone(moves);moves.forEach(h=>c.state.board[h.i]=h.color);
c.jumpReplay(1);
assert.equal(c.state.history.length,1);assert.equal(c.state.board[113],0);assert.equal(c.state.turn,2);
assert.equal(c.studyRecord().length,4,'future moves stay available');
assert.equal(c.scanMarks,null);assert.equal(c.window.engineBest,null);
assert.equal(dom.replayLast.disabled,false);assert.match(dom.replayHint.textContent,/新增分支/);
c.jumpReplay(0);assert.equal(c.state.turn,1);assert.equal(c.state.board.reduce((a,b)=>a+!!b,0),0);
c.jumpReplay(4);assert.deepEqual(JSON.parse(JSON.stringify(c.state.history)),moves);assert.equal(c.state.turn,1);
// Nonalternating WZQ1 setup and explicitly saved end-turn remain lossless.
c.resetReplay();c.state.history=[{i:4,color:2},{i:5,color:2}];c.state.turn=1;
c.jumpReplay(0);assert.equal(c.state.turn,2);c.jumpReplay(2);assert.equal(c.state.turn,1);
c.resetReplay();assert.equal(c.studyRecord(),c.state.history,'a new move can discard only the saved future');
c.state.history=[];c.state.board.fill(0);c.state.version=8;
const frame={tag:8,depth:12,pvs:[{eval:90,depth:11,bestline:[[7,7],[8,7],[8,8],[9,8]]},{eval:-35,depth:10,bestline:[[6,7],[5,7],[5,8]]}]};
c.updateRouteCandidates(frame,1);
assert.equal(get('routeLines.length'),2);assert.match(dom.routeSelect.innerHTML,/-35/);
c.selectStudyRoute('6,7',true);
const originalBoard=Array.from(c.state.board),originalHistory=JSON.stringify(c.state.history);
assert.equal(get('selectedRoute().key'),'6,7');assert.equal(get('routePreview.step'),3);
c.setPreviewStep(1);assert.equal(get('routePreview.step'),1);
assert.deepEqual(Array.from(c.state.board),originalBoard);assert.equal(JSON.stringify(c.state.history),originalHistory);
// Live PV reordering/changes cannot mutate the variation being previewed.
c.updateRouteCandidates({tag:8,depth:14,pvs:[{eval:99,bestline:[[6,7],[4,4]]},{eval:30,bestline:[[7,7],[9,9]]}]},1);
assert.deepEqual(JSON.parse(get('JSON.stringify(selectedRoute().line)')),[[6,7],[5,7],[5,8]]);
get('routePreview=null;renderRouteStudy()');assert.equal(get('selectedRoute().key'),'6,7');
assert.deepEqual(JSON.parse(get('JSON.stringify(selectedRoute().line)')),[[6,7],[4,4]]);
c.updateRouteCandidates({tag:7,depth:99,pvs:[{eval:999,bestline:[[0,0]]}]},1);
assert.equal(get('selectedRoute().key'),'6,7','stale frames rejected');
// Occupied or duplicate continuation is cut at the first invalid move.
c.state.board[9]=1;c.updateRouteCandidates({tag:8,pvs:[{eval:1,bestline:[[1,1],[2,2],[2,2],[3,3]]},{eval:2,bestline:[[9,0]]}]},1);
assert.equal(get('routeLines.length'),1);assert.equal(get('routeLines[0].line.length'),2);
c.state.thinking=true;c.renderRouteStudy();
assert.equal(dom.routePreviewBtn.disabled,true);assert.equal(dom.routeSelect.disabled,true);
c.selectStudyRoute('1,1',true);c.setPreviewStep(1);
assert.equal(get('routePreview'),null,'autoplay cannot be interrupted by a variation preview');
assert.equal(dom.routeMoves.innerHTML.includes('disabled data-route-step'),true);
c.state.thinking=false;
c.selectStudyRoute('1,1',true);c.resetAnalyzer();
assert.equal(get('routePreview'),null);assert.equal(get('routeLines.length'),0);
assert.equal(dom.routePreviewBtn.disabled,true);assert.equal(dom.routeMoves.innerHTML.includes('data-route-step'),false);
console.log('PASS: lossless replay, first/last/turn restoration, nonalternating setup, route selection, frozen preview without board mutation, live reorder, stale frames, invalid lines and reset');
