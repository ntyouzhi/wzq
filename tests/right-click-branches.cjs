const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const {harness,drain}=require('./ai-controls.cjs'),reader=require('../scripts/renlib-reader');
const html=fs.readFileSync('wzq.html','utf8'),start=html.indexOf('  // 右键点棋盘'),end=html.indexOf('  /* ---------------- UI 同步',start);
const moves=[{i:112,color:1},{i:127,color:2},{i:142,color:1},{i:143,color:2}];
function setup(){const h=harness();h.c.state.history=structuredClone(moves);h.c.state.board.fill(0);moves.forEach(m=>h.c.state.board[m.i]=m.color);h.c.state.turn=1;h.c.canvas={addEventListener:(name,fn)=>h.events['canvas:'+name]=fn};vm.runInContext(html.slice(start,end),h.c);h.back=()=>{let prevented=false;h.events['canvas:contextmenu']({preventDefault(){prevented=true;}});assert.equal(prevented,true);};return h;}
function paths(book){const out=[],stack=[{n:book.root,line:[],turn:1}];while(stack.length){const {n,line,turn}=stack.pop();if(!n.children.length)out.push(line);for(const c of n.children)stack.push({n:c,line:c.isMove&&c.i!==null?[...line,{i:c.i,color:turn}]:line,turn:c.isMove?3-turn:turn});}return out;}
function contains(book,line){return paths(book).some(p=>JSON.stringify(p)===JSON.stringify(line));}
(async()=>{
 for(const mask of [0,1,2,3]){const h=setup(),c=h.c;c.state.aiMask=mask;const score=JSON.stringify(c.state.score);h.back();assert.equal(c.state.history.length,3,'right click means exactly one replay ply, independent of AI ownership');assert.equal(c.studyRecord().length,4);assert.equal(c.state.aiPaused,!!mask);assert.equal(c.scanMarks,null);assert.equal(c.analysisRoute,null);assert.equal(c.hintCell,null);
   c.placeStone(0);let b=reader.parse(c.exportLibraryBytes());assert.equal(b.stats.nodes,5);assert.ok(contains(b,moves));assert.ok(contains(b,[...moves.slice(0,3),{i:0,color:2}]));assert.equal(JSON.stringify(c.state.score),score);
   h.back();const count=h.get('libBook.nodes.length');c.placeStone(143);assert.equal(h.get('libBook.nodes.length'),count,'right click then same move follows the old branch');
   for(let i=0;i<4;i++)h.back();assert.equal(c.state.history.length,0);const version=c.state.version;h.back();assert.equal(c.state.version,version,'right-clicking empty board is a no-op');assert.equal(reader.parse(c.exportLibraryBytes()).stats.nodes,5);
 }
 // Starting inside an imported book must never reset its tree or annotations.
 const imported=setup(),book=reader.parse(fs.readFileSync('tests/fixtures/native-renjusolver-20261209.lib'));imported.c.openLibBook(book,'annotated.lib');imported.c.selectLibNode(book.nodes[2]);const original=reader.serialize(book);imported.back();assert.equal(imported.c.state.history.length,1);assert.deepEqual(imported.c.exportLibraryBytes(),original);
 imported.c.followLibPoint(127);imported.c.placeStone(1);const b=reader.parse(imported.c.exportLibraryBytes());assert.equal(b.stats.nodes,1372);assert.equal(b.stats.comments,32);assert.equal(b.stats.texts,1368);assert.equal(b.stats.marks,1);assert.equal(b.nodes[2].comment,'直指\n本地导出验证：新增注释');assert.ok(b.nodes[2].children.some(n=>n.i===0));assert.ok(b.nodes[2].children.some(n=>n.i===1));
 // Thinking no longer blocks a safe replay backstep. Its late result is dead.
 const late=setup();late.c.changeAIControl(1,false);late.tick();const req=late.requests.at(-1);late.back();assert.equal(late.c.state.history.length,3);req.resolve({x:0,y:0});await drain();assert.equal(late.c.state.history.length,3);assert.equal(late.c.scanMarks,null);assert.equal(late.c.state.aiPaused,true);
 // A finished game's result is still available when returning to its endpoint.
 const terminal=setup();Object.assign(terminal.c.state,{over:true,winner:2,winLine:[{x:0,y:0},{x:4,y:0}]});terminal.back();assert.equal(terminal.c.state.over,false);terminal.c.jumpReplay(4);assert.equal(terminal.c.state.over,true);assert.equal(terminal.c.state.winner,2);
 // Keep the existing quiz behavior: right-click does not retreat into setup.
 const q=setup();q.c.state.mode='quiz';q.c.state.quizBase=4;const snapshot=JSON.stringify(q.c.state);q.back();assert.equal(JSON.stringify(q.c.state),snapshot);
 for(const humanColor of [1,2]){
   const quiz=setup(),c=quiz.c;Object.assign(c.state,{mode:'quiz',quizBase:2,humanColor,turn:humanColor,over:true,winner:humanColor});
   c.state.history=[...structuredClone(moves.slice(0,2)),{i:0,color:humanColor},{i:1,color:3-humanColor}];c.state.board.fill(0);c.state.history.forEach(m=>c.state.board[m.i]=m.color);const original=JSON.stringify(c.state.history.slice(0,2));
   quiz.back();assert.equal(c.state.history.length,2);assert.equal(JSON.stringify(c.state.history),original);assert.equal(c.state.turn,humanColor);assert.equal(c.state.over,false);assert.equal(c.state.board[0],0);assert.equal(c.state.board[1],0);assert.equal(c.scanMarks,null);assert.equal(c.hintCell,null);assert.equal(c.window.engineBest,null);
   const version=c.state.version;for(let i=0;i<5;i++)quiz.back();assert.equal(c.state.version,version,'the puzzle setup is a hard floor');
   c.state.history.push({i:0,color:humanColor});c.state.board[0]=humanColor;c.state.thinking=true;quiz.back();assert.equal(c.state.history.length,2);assert.equal(c.state.thinking,false);assert.equal(c.state.turn,humanColor);
 }
 const quizLate=setup();quizLate.c.changeAIControl(1,false);quizLate.tick();const quizReq=quizLate.requests.at(-1);Object.assign(quizLate.c.state,{mode:'quiz',humanColor:1,quizBase:2});quizLate.back();quizReq.resolve({x:0,y:0});await drain();assert.equal(quizLate.c.state.history.length,2);assert.equal(quizLate.c.state.board[0],0);
 console.log('PASS: actual contextmenu handler; one-ply rewind with all four AI assignments, original/new/same branches, repeated and empty rewind, full .lib annotations/labels/MARK round-trip, pending AI cancellation, terminal results and quiz isolation');
})().catch(e=>{console.error(e);process.exitCode=1;});
