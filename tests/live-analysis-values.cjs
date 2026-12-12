const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const s=fs.readFileSync('wzq.html','utf8');
const a=s.indexOf('  var interactiveJob = null'),b=s.indexOf('  /* ---------------- 胜率条',a);
const dom={};let draws=0;
const c={N:15,BLACK:1,state:{version:4,board:new Uint8Array(225),scanFormat:'score',thinking:false},
  $:id=>dom[id]||=( {textContent:'',setAttribute(){},classList:{toggle(){}}}),
  inb:(x,y)=>x>=0&&x<15&&y>=0&&y<15,
  evalForBlack:(v,side)=>side===1?String(v):String(-Number(v)),
  scanMarks:null,analysisRoute:null,draw:()=>draws++,window:{engineBest:null,RAPFI:{ready:true}},RAPFI:{ready:true}
};
vm.createContext(c);vm.runInContext(s.slice(a,b),c);
const frame={depth:8,bestline:[[3,4]],pvs:[
  {eval:'150',winrate:.7,bestline:[[3,4]]},
  {eval:'-80',winrate:.35,bestline:[[5,6]]},
  {eval:'900',winrate:.99,bestline:[[7,7]]}
]};
c.state.board[112]=1;
c.applyAnalysisPoints(frame,{version:4,side:1,kind:'scan'});
assert.deepEqual(JSON.parse(JSON.stringify(c.scanMarks)).map(p=>p.text),['150','-80']);
c.state.scanFormat='rate';c.applyAnalysisPoints(frame,{version:4,side:1,kind:'analysis'});
assert.deepEqual(JSON.parse(JSON.stringify(c.scanMarks)).map(p=>p.text),['70%','35%']);
c.applyAnalysisPoints(frame,{version:4,side:2,kind:'analysis'});
assert.deepEqual(JSON.parse(JSON.stringify(c.scanMarks)).map(p=>p.text),['30%','65%']);
c.applyAnalysisPoints(frame,{version:4,side:1,kind:'balance'},{x:8,y:9});
assert.equal(c.scanMarks.length,1);assert.equal(c.scanMarks[0].x,8);assert.equal(c.scanMarks[0].y,9);
const marks=c.scanMarks;
c.applyAnalysisPoints({bestline:[],pvs:[]},{version:4,side:1,kind:'scan'});
assert.equal(c.scanMarks,marks,'a new round must not wipe the last complete values');
c.applyAnalysisPoints(frame,{version:3,side:1,kind:'scan'});
assert.equal(c.scanMarks,marks,'stale frames cannot overwrite current marks');
vm.runInContext("interactiveJob={kind:'scan',version:4}",c);c.syncAnalysisButtons();
assert.equal(dom.scanBtn.textContent,'停止');assert.equal(dom.scanBtn.disabled,false);
assert.equal(dom.analyzeBtn.disabled,true);assert.equal(dom.balanceBtn.disabled,true);
console.log('PASS: distinct live point scores, black/white rates, balance coordinate, round retention, stale frame and Stop button');
