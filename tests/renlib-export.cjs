const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const reader=require('../scripts/renlib-reader'),{harness,drain}=require('./ai-controls.cjs');
const html=fs.readFileSync('wzq.html','utf8'),sample=fs.readFileSync('tests/fixtures/2011-five-moves.lib');
function tree(book){const rows=[],stack=[{n:book.root,path:''}];while(stack.length){const {n,path}=stack.pop();rows.push({path,i:n.i,isMove:n.isMove,comment:n.comment,boardText:n.boardText,mark:!!n.mark,start:!!n.start});for(let i=n.children.length-1;i>=0;i--)stack.push({n:n.children[i],path:path+'/'+i});}return rows;}
const book=reader.parse(sample),before=tree(book),exported=reader.serialize(book);
assert.deepEqual(tree(reader.parse(exported)),before,'every node, sibling order, coordinate, comment and label round-trips');
assert.equal(exported.length,sample.length);assert.deepEqual([...exported.slice(0,10)],[255,82,101,110,76,105,98,255,3,4]);
// The supplied legacy Chinese payloads remain byte-for-byte GBK, readable by
// old Windows RenLib (not merely by our own UTF-8 reader).
assert.deepEqual(Buffer.from(exported.slice(24)),sample.slice(24));
assert.deepEqual(tree(book),before,'export never mutates the source tree');
for(const comment of ['直指','甲\n第二行\n第三行','新变化：黑胜 ✓ 🌟','A <b> & "quote"']){const b=reader.fromRecord([{i:112,color:1}],2);Object.assign(b.nodes[1],{comment,boardText:'甲',mark:true,start:true});assert.deepEqual(tree(reader.parse(reader.serialize(b))),tree(b));}
const nonalternating=[{i:7,color:2},{i:224,color:2},{i:112,color:1}],colored=reader.fromRecord(nonalternating,1),decoded=reader.parse(reader.serialize(colored));let turn=1;const moves=[];for(const n of decoded.nodes)if(n!==decoded.root&&n.isMove){if(n.i!==null)moves.push({i:n.i,color:turn});turn=3-turn;}assert.deepEqual(moves,nonalternating);assert.equal(turn,1,'explicit final player survives pass moves');
assert.equal(reader.parse(reader.serialize(reader.fromRecord([],1))).stats.nodes,0);
const invalid=reader.fromRecord([{i:112,color:1},{i:112,color:2}],1);assert.throws(()=>reader.serialize(invalid),/重复/);
const cycle=reader.fromRecord([],1);cycle.root.children.push(cycle.root);assert.throws(()=>reader.serialize(cycle),/结构/);
function setup(){const h=harness(),c=h.c;c.RenLibReader=reader;const el=c.$;c.$=id=>{const e=el(id);e.appendChild=()=>{};e.showModal=function(){this.open=true;};e.close=function(){this.open=false;};return e;};c.document.createElement=()=>({});c.syncUI=()=>c.syncReplayControls();return h;}
const plain=x=>JSON.parse(JSON.stringify(x));
(async()=>{
 const h=setup(),c=h.c;c.openLibBook(reader.parse(sample),'2011.lib');c.selectLibNode(h.get('libBook.nodes[2]'));const original=tree(h.get('libBook'));
 c.changeAIControl(0,true);c.placeStone(0);c.beginInlineComment();h.dom.libComment.value='新增分支\n中文注释';c.saveInlineComment();c.openLibNoteEditor();h.dom.libNoteLabel.value='新';h.dom.libNoteMark.checked=true;assert.equal(c.applyLibNotes(),true);
 c.jumpReplay(1);const snapshot=JSON.stringify({history:c.state.history,board:[...c.state.board],turn:c.state.turn,version:c.state.version,score:c.state.score});
 const round=reader.parse(c.exportLibraryBytes());assert.equal(round.stats.nodes,1371);assert.equal(round.stats.branches,374);assert.equal(round.stats.comments,33);assert.equal(round.stats.texts,1368);assert.equal(round.stats.marks,1);
 assert.ok(round.nodes.some(n=>n.i===0&&n.comment==='新增分支\n中文注释'&&n.boardText==='新'&&n.mark));
 assert.equal(JSON.stringify({history:c.state.history,board:[...c.state.board],turn:c.state.turn,version:c.state.version,score:c.state.score}),snapshot,'save at an earlier cursor keeps position, score, AI state and all future branches');
 const existing=tree(round).filter(n=>!(n.i===0&&n.comment==='新增分支\n中文注释'));assert.deepEqual(existing,original);
 // No library loaded: export the full replay including its unseen tail.
 c.resetReplay();c.state.history=[{i:112,color:1},{i:127,color:2},{i:128,color:1}];c.state.board.fill(0);c.state.history.forEach(m=>c.state.board[m.i]=m.color);c.state.turn=2;c.jumpReplay(1);assert.equal(reader.parse(c.exportLibraryBytes()).stats.nodes,3);
 c.openLibNoteEditor();h.dom.libNoteLabel.value='取消的标记';c.closeLibNoteEditor();assert.equal(h.get('libCursor.boardText'),'');
 c.openLibNoteEditor();h.dom.libNoteLabel.value='迟到的标记';c.state.version++;assert.equal(c.applyLibNotes(),false);assert.equal(h.get('libCursor.boardText'),'');
 // New notes create a tree without rewriting colors, records or quiz answers.
 c.beginInlineComment();h.dom.libComment.value='保留原后续';c.saveInlineComment();c.openLibNoteEditor();h.dom.libNoteLabel.value='A';h.dom.libNoteMark.checked=true;assert.equal(c.applyLibNotes(),true);const b=reader.parse(c.exportLibraryBytes());assert.equal(b.stats.nodes,3);assert.equal(b.nodes[1].comment,'保留原后续');
 const old=plain(c.state.history);c.state.mode='quiz';c.openLibNoteEditor();assert.deepEqual(plain(c.state.history),old);assert.equal(h.get('libNoteSession'),null);assert.equal(reader.parse(c.exportLibraryBytes()).stats.nodes,1,'quiz export is only the current quiz position, never an unrelated imported tree');
 // Opening the editor cancels pending AI; old successes cannot add a branch.
 const late=setup();late.c.changeAIControl(1,false);late.tick();const req=late.requests.at(-1);late.c.openLibNoteEditor();req.resolve({x:7,y:7});await drain();assert.equal(late.c.state.history.length,0);assert.equal(late.get('libBook.nodes.length'),1);
 // Exercise the actual download handler with a binary Blob, checking extension
 // and source tree rather than only the serialization helper.
 c.state.mode='pve';c.Blob=Blob;c.Date=Date;let blob,link;c.URL={createObjectURL:b=>{blob=b;return 'blob:lib';},revokeObjectURL(){}};c.document.body={appendChild(){}};c.document.createElement=()=>link={click(){this.clicked=true;},remove(){}};
 const a=html.indexOf('  function savePositionFile(){'),z=html.indexOf("  $('copyRecord').addEventListener",a);vm.runInContext(html.slice(a,z),c);c.savePositionFile();assert.match(link.download,/\.lib$/);assert.equal(link.clicked,true);assert.equal(blob.type,'application/octet-stream');assert.equal(reader.parse(new Uint8Array(await blob.arrayBuffer())).stats.nodes,3);assert.doesNotMatch(html,/link\.download=.*\.wzq/);
 console.log('PASS: lossless full sample round-trip and legacy GBK payloads; new branches/comments/labels/marks; explicit colors/pass/final turn; replay tail; cancel/stale edits and late AI; binary .lib download; quiz isolation');
})().catch(e=>{console.error(e);process.exitCode=1;});
