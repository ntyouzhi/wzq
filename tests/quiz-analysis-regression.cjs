const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync('wzq.html', 'utf8');
const extract = (start, end) => html.slice(html.indexOf(start), html.indexOf(end, html.indexOf(start)));
const source = [
  extract('  let replayRecord = null', '  /* ---------------- 工具'),
  extract('  function loadQuiz(index)', '  function quizReset()'),
  extract('  var interactiveJob = null', '  /* ---------------- 胜率条'),
  extract('  function resetAnalyzer()', '  function hideMate()'),
  extract('  function quizHint()', '  function quizAnswer()'),
  extract('  function scheduleAnalyze(', '  /* ---------------- 截图保存'),
  extract('  function newGame(', '  function resign()'),
  extract('  function startResearch()', '  try {\n    const savedMs'),
  extract('function renderAnalysis(info)', '  var RAPFI_LEVELS'),
  extract('  els.modeSeg.addEventListener', '  els.ruleSeg.addEventListener')
].join('\n');
function harness() {
  const timers = [];
  let resolveSearch;
  let rejectSearch;
  let modeHandler;
  const counts = {draw: 0, stop: 0, search: 0, sync: 0};
  const elements = {};
  const element = id => elements[id] ||= {textContent: '', innerHTML: '', style: {}, setAttribute(){}, classList: {add(){}, toggle(){}}};
  const noop = () => {};
  const context = {
    state: {version: 0, mode: 'free', turn: 1, board: new Uint8Array(225), history: [], thinkMs: 1000, scanCount: 2, quizIndex: 0, score: {black: 0, white: 0}},
    N: 15, BLACK: 1, WHITE: 2, EMPTY: 0, aiSeq: 0, anaColor: 1,
    scanMarks: [{x: 3, y: 4, text: 'M5'}], analysisRoute: [], hintCell: null,
    hover: null, analyzeTimer: null, anaLast: null, anaRoute: '', researchSnapshot: null,
    QUIZ_BANK: [
      {group: 'test', title: 'one', side: 'b', setup: [{x: 7, y: 7, c: 'b'}]},
      {group: 'test', title: 'two', side: 'w', setup: [{x: 8, y: 8, c: 'w'}]}
    ],
    idx: (x, y) => y * 15 + x,
    $: element, document: {getElementById: element},
    els: {modeSeg: {addEventListener: (_, fn) => {modeHandler = fn;}}},
    clearTimeout: noop, stopCountdown: () => {counts.stop++;}, startCountdown: noop,
    setTimeout: fn => {timers.push(fn);},
    draw: () => {counts.draw++;}, toast: noop, hideWinBanner: noop, resetBars: noop, hideMate: noop,
    fillQuizPickers: noop, syncUI: () => {counts.sync++;}, updateQuizInfo: noop, maybeAI: noop,
    evalForBlack: x => x, updateBars: noop, updateMate: noop, showWinBanner: noop,
    inb: (x,y) => x >= 0 && x < 15 && y >= 0 && y < 15, other: c => 3-c,
    window: {engineBest: {x: 3, y: 4}},
    RAPFI: {ready: true, pending: false, info: {pvs: [{bestline: [[3,4]], eval: 'M5', winrate: 1}]},
      stop: () => Promise.resolve(),
      think: req => {counts.search++; context.RAPFI.info.tag=req.tag; context.RAPFI.info.kind=req.kind||'move'; return new Promise((resolve, reject) => {resolveSearch = resolve; rejectSearch = reject;});}}
  };
  context.window.RAPFI = context.RAPFI;
  vm.createContext(context);
  vm.runInContext(source, context);
  return {c: context, timers, counts, elements, resolve: () => resolveSearch({x: 3, y: 4}), reject: () => rejectSearch(new Error('cancelled')), mode: mode => modeHandler({target: {closest: () => ({dataset: {mode}})}})};
}
(async () => {
  // A background puzzle evaluation has no interactiveJob. Changing positions
  // must still stop it and re-enable the controls after worker recovery.
  let recovery = harness(), finishRecovery, stopped = 0;
  recovery.c.RAPFI.pending = true;
  recovery.c.RAPFI.stop = function(){
    stopped++;this.pending=false;
    this.restarting=new Promise(resolve=>{finishRecovery=()=>{this.restarting=null;resolve();};});
    return this.restarting;
  };
  recovery.c.newGame(true);
  assert.equal(stopped,1,'a background request is cancelled on position reset');
  recovery.c.syncAnalysisButtons();assert.equal(recovery.elements.stepBtn.disabled,true);
  finishRecovery();await Promise.resolve();await Promise.resolve();await Promise.resolve();
  assert.equal(recovery.elements.stepBtn.disabled,false,'recovery restores controls despite stale search callbacks');
  assert.equal(recovery.elements.balanceCountBtn.disabled,false);
  let h = harness();
  h.c.loadQuiz(0);
  assert.equal(h.c.scanMarks, null, 'entering a puzzle clears existing M5 squares');
  assert.equal(h.c.window.engineBest, null);
  h.c.scanMarks = [{x: 3, y: 4, text: 'M5'}];
  h.c.loadQuiz(1);
  assert.equal(h.c.scanMarks, null, 'switching puzzles clears old overlays');
  assert.equal(h.c.state.board[8*15+8], 2, 'new puzzle replaces the board');
  assert.equal(h.c.state.board[7*15+7], 0);
  h = harness();
  h.c.scanAnalysis();
  h.c.loadQuiz(1);
  h.resolve();
  await Promise.resolve();
  h.timers.forEach(fn => fn());
  assert.equal(h.c.scanMarks, null, 'a late search cannot paint over a new puzzle');
  h = harness();
  h.c.scanAnalysis();
  h.resolve();
  await Promise.resolve();
  h.c.loadQuiz(1);
  h.timers.forEach(fn => fn());
  assert.equal(h.c.scanMarks, null, 'a queued scan render cannot paint over a new puzzle');
  h = harness();
  h.c.state.mode = 'quiz';
  h.c.RAPFI.think = () => {throw new Error('puzzle mode must not start a scan');};
  h.c.scanAnalysis();
  // Every mode transition uses the same new-position cleanup.
  for (const from of ['pve', 'free', 'quiz']) for (const to of ['pve', 'free', 'quiz']) {
    if(from===to)continue;
    h = harness(); h.c.state.mode = from;
    h.c.hintCell = {x: 2, y: 2}; h.c.analysisRoute = [{x: 2, y: 2}];
    h.mode(to);
    assert.equal(h.c.scanMarks, null, `${from} -> ${to}: scan`);
    assert.equal(h.c.hintCell, null, `${from} -> ${to}: hint`);
    assert.equal(h.c.analysisRoute, null, `${from} -> ${to}: route`);
    assert.equal(h.c.window.engineBest, null, `${from} -> ${to}: best move`);
  }
  // Undo in each mode, including a puzzle with an existing setup.
  for (const mode of ['pve', 'free', 'quiz']) {
    h = harness(); h.c.state.mode = mode; h.c.state.quizBase = 0;
    h.c.state.history = [{i: 112, color: 1}, {i: 113, color: 2}];
    h.c.state.board[112] = 1; h.c.state.board[113] = 2;
    h.c.hintCell = {x: 2,y: 2}; h.c.analysisRoute = [{x: 2,y: 2}];
    h.c.undo();
    assert.equal(h.c.scanMarks, null); assert.equal(h.c.hintCell, null);
    assert.equal(h.c.analysisRoute, null); assert.equal(h.c.window.engineBest, null);
  }
  h = harness(); h.c.state.mode = 'quiz'; h.c.state.quizIndex = 1;
  h.c.newGame(true);
  assert.equal(h.c.state.history.length, 1, 'restart restores the current puzzle setup');
  assert.equal(h.c.state.board[128], 2);
  for (const fail of [false, true]) {
    h = harness(); h.c.state.mode = 'quiz'; h.c.quizHint(); h.c.loadQuiz(1);
    const stop = h.counts.stop, sync = h.counts.sync;
    fail ? h.reject() : h.resolve(); await Promise.resolve();
    assert.equal(h.c.hintCell, null, 'late hint cannot mark the next puzzle');
    assert.equal(h.counts.stop, stop, 'late hint cannot stop a new timer');
    assert.equal(h.counts.sync, sync, 'late hint cannot change new controls');
  }
  for (const fail of [false, true]) {
    h = harness(); h.c.analyzePosition(1000, true); h.c.newGame(true);
    const stop = h.counts.stop;
    fail ? h.reject() : h.resolve(); await Promise.resolve();
    assert.equal(h.c.analysisRoute, null); assert.equal(h.counts.stop, stop);
  }
  h = harness(); h.c.scheduleAnalyze(300); const queued = h.timers.shift();
  h.c.newGame(true); queued();
  assert.equal(h.counts.search, 0, 'old scheduled analysis cannot start after restart');
  h = harness(); h.c.RAPFI.pending = true; h.c.scheduleAnalyze(300); h.timers.shift()();
  const retry = h.timers.shift(); h.c.newGame(true); h.c.RAPFI.pending = false; retry();
  assert.equal(h.counts.search, 0, 'busy-engine retry keeps its original position version');
  h = harness(); h.c.resetAnalyzer(); h.c.state.version++;
  h.c.renderAnalysis({tag: 0, depth: 10, winrate: 1, bestline: [[2,2]], eval: 'M5', done: true});
  assert.equal(h.c.window.engineBest, null, 'stale streamed search info cannot repaint');
  assert.equal(h.counts.draw, 0);
  for (const method of ['startResearch', 'endResearch']) {
    h = harness(); h.c.state.mode = 'pve'; h.c.startResearch();
    if (method === 'endResearch') {h.c.scanMarks = [{x: 3,y: 4,text: 'M5'}]; h.c.endResearch();}
    assert.equal(h.c.scanMarks, null); assert.equal(h.c.hintCell, null);
    assert.equal(h.c.analysisRoute, null); assert.equal(h.c.window.engineBest, null);
  }
  // Exercise asynchronous completions against all four requested actions.
  const transitions = {
    mode: h => h.mode('pve'),
    puzzle: h => h.c.loadQuiz(1),
    undo: h => h.c.undo(),
    restart: h => h.c.newGame(true)
  };
  for (const [name, transition] of Object.entries(transitions)) {
    for (const kind of ['scan', 'route']) for (const fail of [false, true]) {
      h = harness();
      h.c.state.history = [{i: 112, color: 1}, {i: 113, color: 2}];
      h.c.state.board[112] = 1; h.c.state.board[113] = 2;
      kind === 'scan' ? h.c.scanAnalysis() : h.c.analyzePosition(1000, true);
      transition(h);
      const stop = h.counts.stop;
      fail ? h.reject() : h.resolve(); await Promise.resolve();
      // Only flush queued scan rendering; puzzle auto-analysis is a new request.
      if (kind === 'scan' && h.c.state.mode !== 'quiz') h.timers.forEach(fn => fn());
      assert.equal(h.c.scanMarks, null, `${name}: stale ${kind} scan marks`);
      assert.equal(h.c.analysisRoute, null, `${name}: stale ${kind} route`);
      assert.equal(h.c.hintCell, null, `${name}: stale hint`);
      assert.equal(h.counts.stop, stop, `${name}: stale ${kind} timer`);
    }
  }
  console.log('PASS: 9 mode transitions; undo in 3 modes; puzzle restart; research round trip; stale scan/hint/route/stream/timer callbacks');
  console.log('PASS: 16 async scan/route success/failure cases across mode, puzzle, undo and restart');
})().catch(e => {console.error(e); process.exitCode = 1;});
