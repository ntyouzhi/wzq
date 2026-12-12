const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const {harness,drain}=require('./ai-controls.cjs'),reader=require('../scripts/renlib-reader');
const source=fs.readFileSync('wzq.html','utf8'),a=source.indexOf('  /* ---------------- 局面保存与清空恢复'),z=source.indexOf('  function encodeLegacyPositionCode()',a);
function setup(store=new Map()){
 const h=harness(),c=h.c,el=c.$;c.$=id=>{const e=el(id);e.showModal=function(){this.open=true;};e.close=function(){this.open=false;};return e;};
 c.localStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 c.QUIZ_BANK=[{id:'one',group:'g',setup:[{x:5,y:6,c:'b'},{x:8,y:8,c:'w'}],side:'b',answer:[]}];c.fillQuizPickers=()=>{};c.updateQuizInfo=()=>{};
 vm.runInContext(source.slice(a,z),c);c.initializePositionStorage();h.store=store;return h;
}
const plain=x=>JSON.parse(JSON.stringify(x));
(async()=>{
 const h=setup(),c=h.c;c.openLibBook(reader.parse(fs.readFileSync('tests/fixtures/native-renjusolver-20261209.lib')),'中文分支.lib');c.selectLibNode(h.get('libBook.nodes[2]'));c.placeStone(1);
 c.beginInlineComment();h.dom.libComment.value='新增恢复检查\n第二行注释';c.saveInlineComment();c.openLibNoteEditor();h.dom.libNoteLabel.value='乙';h.dom.libNoteMark.checked=true;c.applyLibNotes();
 const save=[...h.timers.values()].find(fn=>fn===c.savePositionNow);assert.ok(save,'applying an annotation schedules persistence even with no subsequent move');save();
 const expected=c.exportLibraryBytes(),snapshot=plain(c.capturePositionSnapshot());assert.ok(snapshot.library);assert.equal(snapshot.library.nodes.length,1373);
 const refresh=setup(new Map(h.store));assert.deepEqual(refresh.c.exportLibraryBytes(),expected);assert.equal(refresh.c.state.history.length,3);assert.equal(refresh.get('libCursor.comment'),'新增恢复检查\n第二行注释');assert.equal(refresh.get('libCursor.boardText'),'乙');assert.equal(refresh.get('libCursor.mark'),true);assert.equal(refresh.get('libBook.name'),'中文分支.lib');assert.equal(refresh.c.state.aiPaused,true);
 refresh.c.requestClearBoard();refresh.c.requestClearBoard();assert.equal(refresh.get('libBook'),null);refresh.c.restoreClearedPosition();assert.deepEqual(refresh.c.exportLibraryBytes(),expected,'undo clear restores all branches and annotations, not just the selected line');
 const again=setup(new Map(refresh.store));assert.deepEqual(again.c.exportLibraryBytes(),expected);
 // The exact selected annotation-only node and its chosen continuation survive.
 const labels=setup();labels.c.openLibBook(reader.parse(fs.readFileSync('tests/fixtures/2011-five-moves.lib')),'labels.lib');const label=labels.get('libBook.nodes.find(n=>!n.isMove&&n.i!==null)');labels.c.selectLibNode(label);labels.c.savePositionNow();const restoredLabel=setup(new Map(labels.store));assert.equal(restoredLabel.get('libCursor.isMove'),false);assert.equal(restoredLabel.get('libCursor.boardText'),label.boardText);assert.deepEqual(restoredLabel.c.exportLibraryBytes(),labels.c.exportLibraryBytes());
 // Rejected corrupt trees are atomic: no version, board, or book mutation.
 for(const mutate of [v=>v.library.nodes[2][0]=2,v=>v.library.line.reverse(),v=>v.library.nodes[2][5]='yes',v=>v.library.cursor=999999,v=>v.library.nodes[1][3]='bad\u0000text',v=>v.record.pop()]){const bad=plain(snapshot);mutate(bad);const version=c.state.version;assert.equal(c.restorePositionSnapshot(bad),false);assert.equal(c.state.version,version);assert.deepEqual(c.exportLibraryBytes(),expected);}
 // A callback from the position before restore cannot move or mark the new one.
 c.changeAIControl(3,false);for(let i=0;i<10&&!h.requests.length;i++)h.tick();const stale=h.requests.at(-1);assert.ok(stale);const tag=c.state.version;c.restorePositionSnapshot(snapshot);stale.resolve({x:2,y:0});await drain();c.updateRouteCandidates({tag,pvs:[{eval:500,bestline:[[2,0]]}]},1);assert.deepEqual(c.exportLibraryBytes(),expected);assert.equal(c.scanMarks,null);assert.equal(c.hintCell,null);assert.equal(c.window.engineBest,null);assert.equal(h.get('routeLines.length'),0);
 // Inline edits bind to the focused node and cannot leak into a new branch.
 const inline=setup();inline.c.openLibBook(reader.parse(fs.readFileSync('tests/fixtures/web-full-audit-20261209.lib')),'inline.lib');inline.c.selectLibNode(inline.get('libBook.nodes.find(n=>n.boardText==="乙")'));inline.c.beginInlineComment();inline.dom.libComment.value='直接编辑中文注释\n第二行';assert.equal(inline.c.saveInlineComment(),true);inline.c.savePositionNow();const inlineReload=setup(new Map(inline.store));assert.equal(inlineReload.get('libCursor.comment'),'直接编辑中文注释\n第二行');assert.equal(inlineReload.get('libCursor.boardText'),'乙');assert.equal(inlineReload.get('libCursor.mark'),true);assert.equal(reader.parse(inline.c.exportLibraryBytes()).nodes.find(n=>n.boardText==='乙').comment,'直接编辑中文注释\n第二行');inline.c.selectLibNode(inline.get('libBook.nodes[2]'));inline.dom.libComment.value='迟到输入';assert.equal(inline.c.saveInlineComment(),false);assert.equal(inline.get('libCursor.comment'),'直指');inline.c.beginInlineComment();inline.dom.libComment.value='';assert.equal(inline.c.saveInlineComment(),true);assert.equal(inline.get('libCursor.comment'),'');
 // Snapshots made before .lib support still load without a library field.
 const legacy=plain(snapshot);delete legacy.library;assert.equal(c.restorePositionSnapshot(legacy),true);assert.equal(h.get('libBook'),null);assert.equal(c.state.history.length,3);
 console.log('PASS: full-tree refresh and clear/undo recovery, exact cursor/continuation and annotation-only nodes, comment-only autosave, atomic corrupt-tree rejection, legacy snapshots and stale AI/analysis rejection');
})().catch(e=>{console.error(e);process.exitCode=1;});
