// The lesson keeps its document, recording clock and playback cursor while the
// main board borrows the existing analysis engine for a temporary study.
(function teaching(){
  const tab=$('lessonMode'),tools=$('lessonTools'),boardArea=document.querySelector('.app>main');
  if(!tab||!tools||!boardArea)return;
  let frame,saved=null,tool='play',origin;
  const session=()=>frame?.contentWindow?.lessonSession;
  const showing=()=>frame&&!frame.hidden;
  const stage=boardArea.querySelector('.boardStage');
  // Keep the underlying grid in flow so every mode shares its exact board slot.
  window.lessonLayout=()=>{
    const main=boardArea.getBoundingClientRect(),aside=boardArea.querySelector('aside').getBoundingClientRect();
    return {width:stage.clientWidth,height:stage.clientHeight,gap:Math.max(0,aside.left-main.left-stage.clientWidth),stacked:aside.left<main.left+stage.clientWidth-1};
  };
  window.mapLessonPoint=(kind,x,y)=>positionTransforms[kind==='rotateBack'?'rotate':displayTransformKind(kind)].map(x,y);
  window.saveLessonBlob=(blob,name)=>{
    const link=document.createElement('a'),url=URL.createObjectURL(blob);
    link.download=name;link.href=url;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  };
  window.lessonFile=(seq,turn,format)=>{
    const raw=code(seq,turn),position=parsePositionCode(raw);
    if(format==='lib')return RenLibReader.serialize(RenLibReader.fromRecord(position.history,position.turn));
    return raw;
  };
  window.paintLessonLabel=paintMoveLabel;
  window.paintLessonBoard=(ctx,size,stones,flip)=>{
    const pad=Math.round(size*.062),cell=(size-pad*2)/(N-1),grid={size,pad,cell};
    const x=i=>pad+i*cell,y=i=>x(N-1-i);
    paintGrid(ctx,grid,x,y,flip);
    for(const m of stones)paintStone(ctx,grid,x(flip?N-1-m.x:m.x),y(flip?N-1-m.y:m.y),m.color===0?BLACK:WHITE,1);
    return boardPalette().frame;
  };
  const refresh=()=>{if(showing())session()?.refresh()};
  new ResizeObserver(refresh).observe(stage);
  new MutationObserver(refresh).observe(document.documentElement,{attributes:true,attributeFilter:['style','data-theme']});
  function show(){
    if(showing())return;
    if(livePaint.active())$('dbExit').click();
    cancelAIWork();resetAnalyzer();savePositionNow();
    if(state.aiMask)state.aiPaused=true;
    if(!frame){
      frame=document.createElement('iframe');
      frame.id='lessonFrame';frame.title='课堂教学 · 课件播放与录制';
      frame.allow='fullscreen';
      const bytes=Uint8Array.from(atob(JSON.parse($('lessonSource').textContent)),c=>c.charCodeAt(0));
      frame.srcdoc=new TextDecoder().decode(bytes);
      boardArea.after(frame);
    }
    document.body.classList.add('teaching');
    boardArea.inert=true;frame.hidden=false;tab.setAttribute('aria-pressed','true');
    session()?.resume();
  }
  function leave(alreadyPaused=false){
    if(!showing())return;
    if(!alreadyPaused)session()?.suspend();
    frame.hidden=true;boardArea.inert=false;
    document.body.classList.remove('teaching');
    tab.setAttribute('aria-pressed','false');
    layout();syncUI();
    if(!alreadyPaused&&state.mode==="quiz")maybeAI();
  }
  tab.onclick=show;
  els.modeSeg.addEventListener('click',e=>{
    if(e.target.closest('button')&&e.target.closest('button')!==tab)leave();
  },true);
  function showTool(name){
    tool=name;
    for(const b of tools.querySelectorAll('[data-tool]'))b.setAttribute('aria-pressed',String(b.dataset.tool===name));
  }
  function code(seq,turn){
    return 'WZQ1:'+seq.map(m=>(m.color?'w':'b')+m.x+','+m.y).join(';')+':'+(turn?'w':'b');
  }
  function load(value){
    cancelAIWork();state.aiMask=0;state.aiPaused=true;
    loadPositionFromCode(value);layout();draw();
  }
  function finish(){
    if(!saved)return;
    cancelAIWork();resetAnalyzer();clearTimeout(positionSaveTimer);cancelClearConfirmation();
    const prev=saved;saved=null;
    document.body.classList.remove('lessonStudy');tools.hidden=true;
    quizOrientation=prev.orientation;
    livePaint.resume(prev);
    if(prev.source==='quiz'){
      updateQuizInfo();layout();draw();savePositionNow();return;
    }
    show();
  }
  $('quizReview').onclick=()=>{
    if(state.mode!=='quiz'||(!state.quizReviewed&&!state.over)||state.thinking||saved)return;
    const seq=state.history.map(m=>({x:m.i%N,y:Math.floor(m.i/N),color:m.color-1}));
    beginStudy(seq,state.turn-1,'quiz');
  };
  window.startLessonStudy=(seq,turn)=>{
    if(!showing()||saved)return;
    beginStudy(seq,turn,'lesson');
  };
  function beginStudy(seq,turn,source){
    origin=code(seq,turn);
    parsePositionCode(origin);
    if(source==='lesson')leave(true);
    cancelAIWork();resetAnalyzer();
    $('lessonReturn').textContent=source==='quiz'?'返回习题':'返回课堂';
    saved=livePaint.hold();saved.source=source;
    localTreeRequest++;localTreeBusy=false;localGameContext=null;localTreeContext=null;
    researchSnapshot=null;clearBackup=null;state.score={black:0,white:0};
    document.body.classList.add('lessonStudy');tools.hidden=false;
    showTool('play');load(origin);
    toast('临时研究 · 可计算分析或自由摆棋，退出后返回原处',2800);
  };
  tools.onclick=e=>{
    const b=e.target.closest('button');if(!saved||!b)return;
    if(b.dataset.tool)showTool(b.dataset.tool);
    if(b.id==='lessonRestore'){showTool('play');load(origin)}
    if(b.id==='lessonReturn')finish();
  };
  canvas.addEventListener('pointerdown',e=>{
    if(!saved||tool==='play'||e.button!==0)return;
    e.preventDefault();e.stopImmediatePropagation();
    const p=pointFromEvent(e);if(!p)return;
    const i=p.y*15+p.x,seq=state.history.filter(m=>m.i!==i).map(m=>({x:m.i%15,y:Math.floor(m.i/15),color:m.color-1}));
    if(tool!=='erase')seq.push({...p,color:tool==='black'?0:1});
    load(code(seq,tool==='erase'?state.turn-1:tool==='black'?1:0));
  },true);
  document.addEventListener('keydown',e=>{
    if(showing()&&!e.target.closest('button,input,select,textarea'))e.stopImmediatePropagation();
    if(saved&&e.key==='Escape'&&!document.querySelector('dialog[open]')&&$('settingsModal').classList.contains('hidden')){
      e.stopImmediatePropagation();finish();
    }
  },true);
})();
