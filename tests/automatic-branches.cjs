const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const {harness,drain}=require('./ai-controls.cjs'),reader=require('../scripts/renlib-reader');
const html=fs.readFileSync('wzq.html','utf8');
const record=[{i:112,color:1},{i:127,color:2},{i:142,color:1},{i:143,color:2}];
const plain=x=>JSON.parse(JSON.stringify(x));
function setup(moves=record,turn=1){const h=harness();h.c.state.history=structuredClone(moves);h.c.state.board.fill(0);moves.forEach(m=>h.c.state.board[m.i]=m.color);h.c.state.turn=turn;h.c.state.aiMask=0;return h;}
function paths(book){const out=[],stack=[{n:book.root,line:[],turn:1}];while(stack.length){const {n,line,turn}=stack.pop();if(!n.children.length)out.push(line);for(const c of n.children){const next=c.isMove&&c.i!==null?[...line,{i:c.i,color:turn}]:line;stack.push({n:c,line:next,turn:c.isMove?3-turn:turn});}}return out;}
function contains(book,line){return paths(book).some(p=>JSON.stringify(p)===JSON.stringify(line));}
(async()=>{
 // Start with a normal game, never open the annotation editor. Fork at every
 // earlier cursor; save at the new tip and then at the common parent.
 for(const cursor of [0,1,2,3]){
   const h=setup(),c=h.c;c.jumpReplay(cursor);assert.equal(h.get('libBook'),null);
   const turn=c.state.turn,score=JSON.stringify(c.state.score);c.scanMarks=[{text:'M5'}];c.hintCell={x:1,y:1};c.placeStone(0);
   assert.ok(h.get('libBook'));assert.equal(c.state.history.length,cursor+1);assert.equal(c.state.history.at(-1).color,turn);
   let b=reader.parse(c.exportLibraryBytes());assert.equal(b.stats.nodes,5);assert.equal(b.stats.branches,1);
   assert.ok(contains(b,record));assert.ok(contains(b,[...record.slice(0,cursor),{i:0,color:turn}]));
   assert.equal(c.scanMarks,null);assert.equal(c.analysisRoute,null);assert.equal(c.hintCell,null);assert.equal(JSON.stringify(c.state.score),score);
   c.jumpReplay(cursor);assert.ok(contains(reader.parse(c.exportLibraryBytes()),record));
   c.placeStone(1);b=reader.parse(c.exportLibraryBytes());assert.equal(b.stats.nodes,6);assert.equal(b.stats.branches,1);assert.ok(contains(b,record));
   // Selecting the same existing move follows it without duplicate branches.
   c.jumpReplay(cursor);const count=h.get('libBook.nodes.length');c.placeStone(0);assert.equal(h.get('libBook.nodes.length'),count);
 }
 // An unchanged continuation also becomes a tree automatically and keeps its
 // unseen tail. Merely replaying without playing never converts the record.
 const same=setup();same.c.jumpReplay(2);same.c.placeStone(record[2].i);assert.equal(same.get('libBook.stats.nodes'),4);assert.deepEqual(plain(same.c.studyRecord()),record);assert.equal(same.c.state.history.length,3);
 const end=setup();end.c.placeStone(0);assert.equal(end.get('libBook'),null);assert.equal(end.c.state.history.length,5);
 const nested=setup();nested.c.jumpReplay(1);nested.c.placeStone(0);nested.c.placeStone(1);nested.c.jumpReplay(2);nested.c.placeStone(2);const nb=reader.parse(nested.c.exportLibraryBytes());assert.equal(nb.stats.nodes,7);assert.equal(nb.stats.branches,2);assert.ok(contains(nb,record));assert.ok(contains(nb,[record[0],{i:0,color:2},{i:1,color:1}]));assert.ok(contains(nb,[record[0],{i:0,color:2},{i:2,color:1}]));
 // Nonalternating legacy setup: a leading White move needs a null pass in
 // RenLib, including on a newly forked route at the empty board.
 const white=[{i:4,color:2},{i:5,color:2}],w=setup(white,1);w.c.jumpReplay(0);w.c.placeStone(0);const wb=reader.parse(w.c.exportLibraryBytes());assert.ok(contains(wb,white));assert.ok(contains(wb,[{i:0,color:2}]));assert.equal(w.c.state.history[0].color,2);
 // Already annotated/imported trees remain intact; only one fresh node is
 // added. Current and sibling notes, labels, MARK and non-move bits survive.
 const original=reader.parse(fs.readFileSync('tests/fixtures/2011-five-moves.lib'));
 Object.assign(original.nodes[2],{comment:'直指\n新增说明',boardText:'甲',mark:true});
 const a=setup();a.c.openLibBook(original,'annotated.lib');a.c.selectLibNode(original.nodes[2]);a.c.placeStone(0);
 const round=reader.parse(a.c.exportLibraryBytes());assert.equal(round.stats.nodes,1371);assert.equal(round.nodes[2].comment,'直指\n新增说明');assert.equal(round.nodes[2].boardText,'甲');assert.equal(round.nodes[2].mark,true);assert.equal(round.nodes.filter(n=>!n.isMove&&n.i!==null).length,9);assert.equal(round.nodes[2].children.length,14);
 a.c.jumpReplay(2);a.c.previousLibBranch();assert.equal(a.c.state.history.length,1);a.c.followLibPoint(128);assert.equal(a.c.state.board[128],2,'original sibling variation remains playable');
 // An AI continuing after replay creates the same kind of fork. An older AI
 // result arriving after that fork cannot append another move or analysis.
 const late=setup();late.c.changeAIControl(1,false);late.tick();const stale=late.requests.at(-1);late.c.jumpReplay(2);late.c.changeAIControl(1,false);late.tick();const fresh=late.requests.at(-1);fresh.resolve({x:0,y:0});await drain();assert.equal(late.c.state.history.length,3);stale.resolve({x:1,y:1});await drain();assert.equal(late.c.state.history.length,3);assert.ok(contains(reader.parse(late.c.exportLibraryBytes()),record));assert.equal(late.c.scanMarks,null);
 // Quiz moves and answers keep their existing workflow, never making a book.
 const q=setup();q.c.state.mode='quiz';q.c.state.humanColor=1;q.c.state.quizBase=4;q.c.scheduleAnalyze=()=>{};q.c.placeStone(0);assert.equal(q.get('libBook'),null);assert.equal(q.c.state.history.length,5);
 assert.doesNotMatch(html,/落子将改写后续/);assert.match(html,/落不同一手自动新增分支/);
 console.log('PASS: automatic branching without annotation-editor entry at every replay cursor; existing/sibling/nested continuations, original annotations and labels, .lib round-trip, White-first setups, AI continuation and stale rejection, untouched quiz flow');
})().catch(e=>{console.error(e);process.exitCode=1;});
