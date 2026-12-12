const fs=require('fs'),assert=require('assert/strict');
const {harness,drain}=require('./ai-controls.cjs'),reader=require('../scripts/renlib-reader');
(async()=>{
 const h=harness(),c=h.c;const book=reader.parse(fs.readFileSync('tests/fixtures/web-full-audit-20261209.lib'));
 c.openLibBook(book,'分支导航.lib');const bytes=c.exportLibraryBytes();
 c.selectLibNode(book.nodes.find(n=>n.boardText==='乙'));c.beginInlineComment();h.dom.libComment.value='乙分支独立注释';c.saveInlineComment();
 assert.equal(c.navigateLibBranch(1),true);assert.equal(h.get('libCursor.boardText'),'丙');assert.match(h.dom.libComment.value,/回放新增分支/);assert.equal(c.libBranchTarget(1),null);
 h.dom.libComment.value='迟到输入';assert.equal(c.saveInlineComment(),false);assert.equal(h.get('libCursor.boardText'),'丙');
 assert.equal(c.navigateLibBranch(-1),true);assert.equal(h.get('libCursor.boardText'),'乙');assert.equal(h.dom.libComment.value,'乙分支独立注释');
 let count=0;while(c.navigateLibBranch(-1))count++;assert.equal(count,13);assert.equal(h.get('libCursor.comment'),'寒星');assert.equal(c.libBranchTarget(-1),null);
 for(let i=0;i<14;i++)assert.equal(c.navigateLibBranch(1),true);assert.equal(h.get('libCursor.boardText'),'丙');assert.equal(c.navigateLibBranch(1),false);
 c.jumpReplay(0);assert.ok(c.libBranchTarget(1),'the opening can navigate the first fork in the chosen continuation');c.navigateLibBranch(1);assert.equal(h.get('libCursor.comment'),'斜指');
 book.nodes.find(n=>n.boardText==='乙').comment='右键新增分支\n刷新、撤销清空和保存后应完整保留。';assert.deepEqual(c.exportLibraryBytes(),bytes,'navigation never rewrites any variation or note');
 c.selectLibNode(book.nodes.find(n=>n.boardText==='乙'));c.changeAIControl(3,false);for(let i=0;i<10&&!h.requests.length;i++)h.tick();const req=h.requests.at(-1);assert.ok(req);c.navigateLibBranch(1);const length=c.state.history.length;req.resolve({x:3,y:0});await drain();assert.equal(c.state.history.length,length);assert.equal(c.scanMarks,null);assert.equal(c.hintCell,null);assert.equal(c.state.aiPaused,true);
 c.resetReplay();assert.equal(c.navigateLibBranch(1),false);assert.equal(c.libBranchTarget(-1),null);
 const html=fs.readFileSync('wzq.html','utf8');assert.doesNotMatch(html,/id="replayRange"|id="replayPrev"|id="replayNext"/);
 console.log('PASS: previous/next sibling variations and boundaries, opening fork, inline comment isolation, complete .lib preservation, plain-record controls, analysis cleanup and late AI cancellation');
})().catch(e=>{console.error(e);process.exitCode=1;});
