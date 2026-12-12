const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const {setup}=require('./inline-comments.cjs'),{drain}=require('./ai-controls.cjs'),reader=require('../scripts/renlib-reader');
const html=fs.readFileSync('wzq.html','utf8'),plain=x=>JSON.parse(JSON.stringify(x));
function full(store=new Map(),bank){
 const h=setup(store,bank),c=h.c;c.syncUI=()=>{c.syncAIControls();c.syncAnalysisButtons();c.syncReplayControls();c.schedulePositionSave();};
 c.canvas={addEventListener:(name,fn)=>h.events['canvas:'+name]=fn};
 const a=html.indexOf('  // 右键点棋盘'),z=html.indexOf('  /* ---------------- UI 同步',a);vm.runInContext(html.slice(a,z),c);
 h.back=()=>h.events['canvas:contextmenu']({preventDefault(){}});h.note=text=>{h.focus();assert.equal(h.edit(text),true);};c.syncReplayControls();return h;
}
function rows(book){const out=[],stack=[{n:book.root,path:''}];while(stack.length){const {n,path}=stack.pop();out.push({path,i:n.i,colorNode:n.isMove,comment:n.comment,text:n.boardText,mark:!!n.mark,start:!!n.start});for(let i=n.children.length-1;i>=0;i--)stack.push({n:n.children[i],path:path+'/'+i});}return out;}
(async()=>{
 for(const mask of [0,1,2,3]){
  let h=full(),c=h.c;c.changeAIControl(mask,true);c.selectLibNode(h.node('丙'));const original=rows(h.get('libBook'));
  h.back();c.placeStone(3);h.note('新分支丁\n独立中文注释 '+mask);c.openLibNoteEditor();h.dom.libNoteLabel.value='丁';h.dom.libNoteMark.checked=true;assert.equal(c.applyLibNotes(),true);
  c.placeStone(4);h.note('丁的第一条后续：E1');h.back();assert.equal(h.get('libCursor.boardText'),'丁');c.placeStone(5);h.note('丁的第二条后续：F1');
  const count=h.get('libBook.nodes.length');assert.equal(c.navigateLibBranch(-1),true);assert.equal(h.dom.libComment.value,'丁的第一条后续：E1');assert.equal(c.navigateLibBranch(1),true);assert.equal(h.dom.libComment.value,'丁的第二条后续：F1');
  h.back();c.placeStone(4);assert.equal(h.get('libBook.nodes.length'),count,'replaying an existing continuation never duplicates it');h.back();c.placeStone(5);
  h.note('前后');h.compose(1);h.edit('前zhong后',{isComposing:true,inputType:'insertCompositionText'});c.navigateLibBranch(-1);h.finish('中文');assert.equal(h.get('libCursor.comment'),'丁的第一条后续：E1');
  assert.equal(h.get('libCursor.parent.children.find(n=>n.i===5).comment'),'前中文后');h.blur();
  const bytes=c.exportLibraryBytes(),expected=rows(reader.parse(bytes));h=full(new Map(h.store));c=h.c;assert.deepEqual(rows(reader.parse(c.exportLibraryBytes())),expected);assert.equal(h.get('libCursor.i'),4);assert.equal(h.dom.libComment.value,'丁的第一条后续：E1');
  c.navigateLibBranch(1);assert.equal(h.dom.libComment.value,'前中文后');c.jumpReplay(0);c.jumpReplay(c.studyRecord().length);assert.equal(h.dom.libComment.value,'前中文后');
  const originalAfter=rows(h.get('libBook')).filter(n=>!n.path.startsWith('/0/0/15'));assert.deepEqual(originalAfter,original,'all 1372 pre-existing nodes, branch order, notes and marks remain unchanged');
  c.savePositionNow();const snapshot=plain(c.capturePositionSnapshot());c.changeAIControl(3,false);for(let i=0;i<10&&!h.requests.length;i++)h.tick();const req=h.requests.at(-1);assert.ok(req);const tag=c.state.version;c.restorePositionSnapshot(snapshot);req.resolve({x:6,y:0});await drain();c.updateRouteCandidates({tag,pvs:[{eval:900,bestline:[[6,0]]}]},1);assert.deepEqual(c.exportLibraryBytes(),bytes);assert.equal(c.scanMarks,null);assert.equal(c.hintCell,null);assert.equal(h.get('routeLines.length'),0);
 }
 // Preserve explicit sides before/after pass nodes, including empty-board
 // rewind, intermediate repeated-color moves, and the final annotated node.
 const pass=full(),pc=pass.c,record=[{i:4,color:2},{i:5,color:2}];pc.openLibBook(reader.fromRecord(record,2),'换手.lib');pass.back();assert.equal(pc.state.history.length,1);assert.equal(pc.state.turn,2);pass.back();assert.equal(pc.state.history.length,0);assert.equal(pc.state.turn,2);pc.placeStone(0);assert.equal(pc.state.history[0].color,2);
 pc.navigateLibBranch(-1);pc.jumpReplay(1);assert.equal(pc.state.turn,2);pc.jumpReplay(2);assert.equal(pc.state.turn,2);assert.deepEqual(plain(pc.state.history),record);
 const book=pass.get('libBook'),tail=pass.get('libCursor'),label={id:book.nodes.length,i:5,isMove:false,parent:tail,children:[],comment:'结尾中文注释',boardText:'终',mark:true};tail.children.push(label);book.nodes.push(label);pc.selectLibNode(label);const passBytes=pc.exportLibraryBytes();pc.jumpReplay(0);assert.equal(pc.state.turn,2);assert.equal(pass.dom.replayLast.disabled,false);pc.jumpReplay(2);assert.equal(pass.get('libCursor.comment'),'结尾中文注释');assert.equal(pc.state.turn,2);pc.savePositionNow();const restored=full(new Map(pass.store));assert.equal(restored.c.state.turn,2);assert.equal(restored.get('libCursor.comment'),'结尾中文注释');assert.deepEqual(restored.c.exportLibraryBytes(),passBytes);
 const linear=full();linear.c.resetReplay();linear.c.state.history=structuredClone(record);linear.c.state.board.fill(0);record.forEach(m=>linear.c.state.board[m.i]=m.color);linear.c.state.turn=2;linear.c.jumpReplay(1);assert.equal(linear.c.state.turn,2);linear.c.placeStone(0);assert.equal(linear.c.state.history.at(-1).color,2);
 // Use the real puzzle loader, actual AI callback guards and persistence.
 for(const human of ['b','w']){
  const bank=[{id:'quiz-'+human,group:'g',title:'题面',side:human,setup:[{x:5,y:6,c:'b'},{x:8,y:8,c:'w'}],answer:[{x:0,y:0},{x:1,y:0}]}],q=full(new Map(),bank),c=q.c;c.scheduleAnalyze=()=>{};
  const a=html.indexOf('  function loadQuiz(index)'),z=html.indexOf('  function quizReset()',a);vm.runInContext(html.slice(a,z),c);c.loadQuiz(0);const setupRecord=plain(c.state.history),answers=JSON.stringify(bank[0].answer);c.placeStone(0);for(let i=0;i<10&&!q.requests.length;i++)q.tick();const stale=q.requests.at(-1);assert.ok(stale);q.back();assert.deepEqual(plain(c.state.history),setupRecord);stale.resolve({x:1,y:0});await drain();assert.deepEqual(plain(c.state.history),setupRecord);
  c.placeStone(0);const previous=q.requests.length;for(let i=0;i<10&&q.requests.length===previous;i++)q.tick();const fresh=q.requests.at(-1);assert.notEqual(fresh,stale);fresh.resolve({x:1,y:0});await drain();assert.equal(c.state.history.length,4);q.back();assert.deepEqual(plain(c.state.history),setupRecord);const version=c.state.version;q.back();assert.equal(c.state.version,version);assert.equal(JSON.stringify(bank[0].answer),answers);assert.equal(c.state.turn,human==='b'?1:2);c.savePositionNow();const refresh=full(new Map(q.store),bank);assert.deepEqual(plain(refresh.c.state.history),setupRecord);assert.equal(refresh.c.state.turn,human==='b'?1:2);assert.equal(refresh.get('libBook'),null);
 }
 console.log('PASS: 4 AI masks × rewind/new nested variations/Chinese comments/markers/sibling navigation/IME/refresh/export; every imported node preserved; pass and end-label replay sides; real black/white quiz retries, hard floor, refresh and stale AI/analysis rejection');
})().catch(e=>{console.error(e);process.exitCode=1;});
