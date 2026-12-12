const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const {harness,drain}=require('./ai-controls.cjs');
const html=fs.readFileSync('wzq.html','utf8'),reader=require('../scripts/renlib-reader');
assert.equal(html.match(/<script id="renlib-reader">\n([\s\S]*?)\n<\/script>/)[1],fs.readFileSync('scripts/renlib-reader.js','utf8'));
const bytes=fs.readFileSync('tests/fixtures/2011-five-moves.lib');
const book=reader.parse(bytes);
assert.deepEqual(book.stats,{nodes:1370,comments:32,texts:1367,marks:0,branches:374});
assert.equal(book.nodes[1].comment,'五手两打谱-爱五子棋网2011年制做');
assert.equal(book.nodes[2].comment,'直指');assert.equal(book.nodes[3].comment,'寒星');
assert.deepEqual(book.nodes[1].children.map(n=>n.i),[127,128]);
// Independent byte walk checks every pair/text payload boundary in the sample.
let p=20,count=0,extCount=0,commentCount=0;while(p<bytes.length){const pos=bytes[p++],info=bytes[p++];let ext=0;if(info&1){ext=bytes[p++]*256+bytes[p++];extCount++;}for(const flag of [(info&8)||(info&32),ext&1])if(flag){commentCount++;let a,b;do{a=bytes[p++];b=bytes[p++];}while(a&&b);}count++;}assert.equal(p,bytes.length);assert.equal(count,1371);assert.equal(extCount,1367);assert.equal(commentCount,1399);
function setup(){const h=harness();h.c.RenLibReader=reader;h.c.TextDecoder=TextDecoder;h.c.document.createElement=()=>({});const old=h.c.$;h.c.$=id=>{const e=old(id);e.appendChild=function(n){(this.options||=[]).push(n);};return e;};h.c.syncUI=()=>{h.c.syncReplayControls();};h.c.loadQuiz=()=>h.c.resetReplay();return h;}
const plain=x=>JSON.parse(JSON.stringify(x));
function data(...pairs){return Uint8Array.from([...bytes.subarray(0,20),...pairs.flat()]);}
// Root -> H8; current node marked, then sibling non-move label. Extension bytes
// precede null-terminated, even-padded text. Literal HTML remains plain data.
const synthetic=data([0,0],[0x78,0x91,0,1,65,0],[0x79,0x43,0,1,60,98,62,0]);
const special=reader.parse(synthetic);assert.equal(special.nodes[1].mark,true);assert.equal(special.nodes[1].boardText,'A');assert.equal(special.nodes[2].isMove,false);assert.equal(special.nodes[2].boardText,'<b>');
assert.throws(()=>reader.parse(bytes.subarray(0,bytes.length-1)),/不完整/);
assert.throws(()=>reader.parse(data([0,0],[0xF8,64])),/越界/);
assert.throws(()=>reader.parse(data([0,0],[0x78,0],[0x78,64])),/重复/);
assert.throws(()=>reader.parse(data([0,0],[0x78,128])),/截断/);
assert.throws(()=>reader.parse(data([0,0],[0x78,1,1,0])),/扩展/);
// A null move changes the player but contributes no stone to the history.
const pass=reader.parse(data([0,0],[0x78,0],[0,0],[0x79,64]));
(async()=>{
 const h=setup(),c=h.c;vm.runInContext(html.slice(html.indexOf('  function parsePositionCode('),html.indexOf('  let codeDirty = false;',html.indexOf('  function parsePositionCode('))),c);
 c.openLibBook(reader.parse(bytes),'sample.lib');assert.equal(c.state.history.length,1);assert.equal(c.state.aiPaused,true);assert.equal(c.state.board[112],1);
 c.selectLibNode(h.get('libBook.nodes[2]'));assert.equal(h.dom.libComment.value,'直指');assert.equal(c.libCurrentLabels().length,13);assert.equal(c.state.board[127],2);
 const line=plain(c.studyRecord());c.jumpReplay(5);assert.equal(c.state.history.length,5);c.jumpReplay(2);assert.deepEqual(plain(c.state.history),line.slice(0,2));
 c.selectLibNode(h.get('libBook.nodes[3]'));assert.equal(h.dom.libComment.value,'寒星');assert.equal(h.get('libCursor.boardText'),'a','board labels remain in the tree, outside the comment body');
 c.previousLibBranch();assert.equal(c.state.history.length,2);
 // Add a new variation, retain all imported nodes, then return to original line.
 c.changeAIControl(0,true);c.placeStone(0);assert.equal(h.get('libBook.stats.nodes'),1371);assert.equal(c.state.history.at(-1).i,0);c.previousLibBranch();assert.equal(c.state.history.length,2);assert.equal(h.get('libCursor.children.length'),14);
 c.selectLibNode(h.get('libBook.nodes[3]'));const original=h.get('libBook.nodes.map(n=>n.i)');c.transformPosition('rotate');assert.notDeepEqual(h.get('libBook.nodes.map(n=>n.i)'),original);c.undoPositionTransform();assert.deepEqual(h.get('libBook.nodes.map(n=>n.i)'),original);
 c.selectLibNode(h.get('libBook.root'));assert.equal(c.transformPosition('left'),false,'all branches, including the added edge node, constrain translations');
 c.openLibBook(pass,'pass.lib');c.selectLibNode(h.get('libBook.nodes[3]'));assert.deepEqual(plain(c.state.history),[{i:112,color:1},{i:113,color:1}]);assert.equal(c.state.turn,2);
 c.openLibBook(special,'mark.lib');c.selectLibNode(h.get('libBook.nodes[1]'));assert.equal(c.libCurrentLabels()[0].mark,true);assert.equal(h.dom.libComment.value,h.get('libCursor.comment')||'','marked and annotation-only nodes display only their own comment');c.closeLibBook();assert.equal(c.libCurrentLabels().length,0);assert.equal(c.state.history.length,1);
 // An import or branch change during a running AI turn cancels late callbacks.
 const late=setup();late.c.changeAIControl(1,false);late.tick();const request=late.requests.at(-1);late.c.openLibBook(reader.parse(bytes),'sample.lib');request.resolve({x:0,y:0});await drain();assert.equal(late.c.state.history.length,1);assert.equal(late.c.scanMarks,null);assert.equal(late.c.analysisRoute,null);assert.equal(late.c.hintCell,null);
 late.c.selectLibNode(late.get('libBook.nodes[2]'));const version=late.c.state.version;late.c.updateRouteCandidates({tag:version-1,pvs:[{eval:500,bestline:[[1,1]]}]},1);assert.equal(late.get('routeLines.length'),0);
 late.mode('quiz');assert.equal(late.get('libBook'),null);assert.equal(late.c.libCurrentLabels().length,0);
 // Async file read cannot overwrite an intervening move or mode change.
 let resolve;const reading=c.openRecordFile({size:bytes.length,name:'sample.lib',arrayBuffer:()=>new Promise(r=>resolve=r)});c.state.version++;resolve(bytes);assert.equal(await reading,false);
 const score=JSON.stringify(c.state.score);await c.openRecordFile({size:bytes.length,name:'sample.lib',arrayBuffer:async()=>bytes});assert.equal(c.state.history.length,1);assert.equal(JSON.stringify(c.state.score),score);
 console.log('PASS: supplied RenLib file (all 1370 nodes, 374 branch points, 32 GBK comments, 1367 board labels); annotations/mark bits/non-moves/pass; truncation and malformed input; replay, branch extension, whole-tree transforms; late AI/file/analysis rejection and mode cleanup');
})().catch(e=>{console.error(e);process.exitCode=1;});
