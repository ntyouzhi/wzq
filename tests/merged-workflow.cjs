const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');const {harness,drain}=require('./ai-controls.cjs');const html=fs.readFileSync('wzq.html','utf8');const part=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));const plain=x=>JSON.parse(JSON.stringify(x));
function position(h,moves){h.c.resetReplay();h.c.state.history=structuredClone(moves);h.c.state.board.fill(0);moves.forEach(m=>h.c.state.board[m.i]=m.color);h.c.state.turn=1;}
(async()=>{
 const h=harness(),moves=[{i:112,color:1},{i:98,color:2},{i:111,color:1},{i:128,color:2}];position(h,moves);
 h.c.changeAIControl(1,false);h.tick();const old=h.requests.at(-1);h.c.jumpReplay(1);assert.equal(h.c.state.aiPaused,true);assert.equal(h.c.state.history.length,1);assert.equal(h.c.studyRecord().length,4);assert.equal(h.c.scanMarks,null);
 old.resolve({x:3,y:3});await drain();assert.equal(h.c.state.history.length,1,'replay cancels a thinking AI and rejects its late move');
 h.c.transformPosition('rotate');assert.equal(h.c.studyRecord().length,4);h.c.jumpReplay(4);assert.deepEqual(plain(h.c.state.history),plain(h.c.mapPositionRecord('rotate',moves)));assert.equal(h.c.state.turn,1);
 h.c.jumpReplay(2);h.c.placeStone(0);assert.equal(h.c.studyRecord().length,3,'playing at an earlier move selects a new variation');assert.equal(h.c.state.history[2].i,0);assert.equal(h.c.RenLibReader.parse(h.c.exportLibraryBytes()).stats.nodes,5,'the original four-move route also remains in the exported tree');
 const q=harness();q.c.QUIZ_BANK=[{group:'test',title:'one',side:'b',setup:[{x:5,y:6,c:'b'},{x:8,y:8,c:'w'}],answer:[{x:0,y:0}]}];q.c.state.mode='quiz';q.c.state.humanColor=1;q.c.state.quizIndex=0;q.c.state.quizBase=2;position(q,[{i:95,color:1},{i:128,color:2}]);
 vm.runInContext(part('  function quizAnswer()','  /* ---------------- 打谱分析'),q.c);
 assert.equal(q.c.transformPosition('up'),false,'translation cannot push a saved answer outside the board');
 assert.equal(q.c.transformPosition('rotate'),true);assert.equal(q.c.state.history[0].i,83);assert.equal(q.c.state.quizBase,2);q.c.quizAnswer();assert.deepEqual(plain(q.c.analysisRoute),[{x:14,y:0}],'answer follows rotated puzzle');
 q.c.undoPositionTransform();q.c.quizAnswer();assert.deepEqual(plain(q.c.analysisRoute),[{x:0,y:0}]);assert.equal(q.c.state.history[0].i,95);
 q.c.fillQuizPickers=()=>{};q.c.updateQuizInfo=()=>{};q.c.scheduleAnalyze=()=>{};vm.runInContext(part('  function loadQuiz(index)','  function quizReset()'),q.c);q.c.transformPosition('mirrorX');q.c.loadQuiz(0);q.c.quizAnswer();assert.deepEqual(plain(q.c.analysisRoute),[{x:0,y:0}],'restarting a puzzle clears its previous orientation');
 assert.match(html,/id="lessonMode"[^>]*>课堂教学<.*?data-mode="quiz">习题测试<.*?data-mode="pve">摆谱研究<.*?id="renjuOnline"[^>]*>棋谱查询</);assert.doesNotMatch(html,/<button data-mode="free">/);assert.doesNotMatch(html,/id="researchBtn"/);assert.match(html,/id="positionTools" class="card positionTools" role="region"/);assert.match(html,/id="numberBtn"[^>]*aria-label="显示序号"/);
 assert.equal(q.c.state.quizReviewed,false,'new puzzle begins without hints');
 assert.match(html,/id="quizSubmit"/);assert.match(html,/id="quizReview"/);
 console.log('PASS: merged PVE replay, thinking-AI cancellation, transformed continuation, branching, puzzle answer/edge/undo/restart consistency and two-mode controls');
})().catch(e=>{console.error(e);process.exitCode=1;});
