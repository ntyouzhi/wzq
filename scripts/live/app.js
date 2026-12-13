function setupLive(){
  const dialog=$('dbDialog'),bar=document.createElement('div'),entry=$('dbEntry');
  bar.id='dbBar';bar.hidden=true;
  bar.innerHTML='<button id="dbSummary"></button><button id="dbFind">筛选</button><button id="dbShowList">对局</button><button id="dbNew">录入</button><button id="dbExit">退出</button>';
  document.querySelector('.boardControls').append(bar);
  const bind=(id,fn)=>$(id).addEventListener('click',fn);
  let active=false,worker,serial=0,stamp='',result,filters={},page=0,next=null,tab='Stats',timer,stored,revision=0;
  const pt=i=>coordinate([i%15,Math.floor(i/15)]);
  const text=(id,s)=>$(id).textContent=s;
  const button=(s,fn)=>{const b=document.createElement('button');b.textContent=s;b.onclick=fn;return b};
  const node=(tag,s)=>{const e=document.createElement(tag);e.textContent=s;return e};
  const label=()=>($('dbStrict').checked?'严格手顺':'同局面')+(filters.all?' · 全库':Object.values(filters).some(Boolean)?' · 已筛选':'');
  const scores=r=>'黑胜 '+r[0]+' · 和 '+r[1]+' · 白胜 '+r[2]+(r[3]?' · 未知 '+r[3]:'');
  function message(s){text('dbMessage',s);text('dbSummary',s)}
  function fail(s){
    busy=false;clearTimeout(timer);setNote(s);message(s+' · 点击重试');result=null;
    $('dbRows').replaceChildren();$('dbGames').replaceChildren();text('dbEntryMsg',s);
  }
  const sourceBase=new URL('./live/',document.baseURI).href;
  let pending=null,local,warmed=false;
  const form=$('dbFilterForm'),field=k=>form.elements.namedItem(k);
  let choiceId=0,choiceTimer,choices=null;
  function selection(){
    const f=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
    if(f.from&&!f.to)f.to=f.from;
    return f;
  }
  function options(k,values){
    const select=field(k),old=select.value;
    select.replaceChildren(select.options[0],...values.map(v=>new Option(v,v)));
    if(old&&values.some(v=>String(v)===old))select.value=old;
  }
  function suggest(k,id,values){
    const part=field(k).value.trim().toLowerCase();
    $(id).replaceChildren(...values.filter(v=>v.toLowerCase().includes(part)).slice(0,120).map(v=>new Option(v,v)));
  }
  function lookup(){
    const q={type:'choices',serial:++choiceId,selection:selection()};
    text('dbScope','正在读取选项…');
    if(local)local({data:q});else worker?.postMessage(q);
  }
  function updateChoices(d){
    if(d.serial!==choiceId)return;
    if(d.error){text('dbScope','选项读取失败，请重新展开筛选');return}
    choices=d;
    options('from',d.years);options('to',d.years.filter(y=>y>=+field('from').value));
    field('to').options[0].textContent=field('from').value?'同年':'不限';
    options('category',d.categories);options('opening',d.openings);options('rule',d.rules);
    suggest('event','liveEvents',d.events);suggest('player','livePlayers',d.players);
    text('dbScope','空盘查全库，有棋子时查当前局面。输入关键词可缩小候选范围。');
  }
  $('dbFilters').ontoggle=()=>{if($('dbFilters').open)lookup()};
  for(const k of ['from','to','category'])field(k).onchange=()=>{
    if(k==='from'){field('to').value='';field('to').options[0].textContent=field('from').value?'同年':'不限'}
    if(k!=='category')field('category').value='';
    for(const name of ['event','player','opening','rule'])field(name).value='';
    lookup();
  };
  field('event').oninput=()=>{
    for(const name of ['player','opening','rule'])field(name).value='';
    if(choices)suggest('event','liveEvents',choices.events);
    clearTimeout(choiceTimer);choiceId++;choiceTimer=setTimeout(lookup,200);
  };
  field('player').oninput=()=>{if(choices)suggest('player','livePlayers',choices.players)};

  function fallback(){
    worker?.terminate();worker=null;
    local=createSearch(sourceBase,receive);
    if(warmed)local({data:{type:'warm',serial:0,notify:true}});
    if(!active)return;
    if($('dbFilters').open)lookup();
    if(!pending||pending.type!=='search'){refresh(true);return}
    local({data:pending});
  }
  function ask(type,args={}){
    const request=type==='warm'?{type,serial:0,notify:true}:{type,serial:++serial,...args};
    if(type!=='warm')pending=request;
    if(type==='search')queryId=serial;
    if(type!=='warm'&&type!=='advance'&&type!=='previous'&&busy){busy=false;controls()}
    if(local){local({data:request});return}
    try{
      if(!worker){
        // Inherit the document's isolation policy, even on a static host.
        const source='self.onmessage=('+createSearch.toString()+')('+JSON.stringify(sourceBase)+',m=>self.postMessage(m));';
        const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
        try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
        worker.onmessage=({data})=>receive(data);
        worker.onerror=e=>{e.preventDefault();fallback()};
      }
      worker.postMessage(request);
    }catch{fallback()}
  }

  const badge=$('dbStatus');
  function warm(){
    if(warmed)return;
    warmed=true;badge.dataset.phase='loading';badge.textContent='谱库后台载入中…';
    ask('warm');
  }
  badge.onclick=()=>{if(!warmed)warm()};
  // The engine starts first. Opening the library immediately skips this delay.
  setTimeout(warm,650);
  // Keep the research tree, local-library context and unsaved input separate.
  let study=null,browse=null,pinned=null,note='',busy=false,queryId=0;
  const comment=$('libComment');
  const nav=document.createElement('div');
  nav.id='liveNav';nav.className='replayNav';
  nav.innerHTML='<button id="liveBack">到上一分叉</button><button id="livePrev">上一步</button><button id="liveNext">下一步</button><button id="liveJump" title="沿已选路线或唯一续着走到下一分叉或终局（End）">到下一分叉</button>';
  $('replayPanel').append(nav);
  const help=document.createElement('div');
  help.id='liveHelp';help.innerHTML='<button id="liveHome">开头</button><span id="liveHint"></span>';
  $('replayPanel').after(help);
  const backQuery=button('返回棋谱查询',()=>$('renjuOnline').click());backQuery.id='returnQuery';backQuery.hidden=true;
  const sendStudy=button('带入研究 →',transfer),restoreStudy=button('返回原研究局面',restorePrior);
  sendStudy.id='liveImport';restoreStudy.id='priorStudy';restoreStudy.hidden=true;
  help.after(sendStudy,backQuery,restoreStudy);
  let prior=null;
  function transfer(){
    if(!active||!state.history.length||routePreview)return;
    const code='WZQ1:'+state.history.map(m=>(m.color===BLACK?'b':'w')+m.i%N+','+Math.floor(m.i/N)).join(';')+':'+(state.turn===BLACK?'b':'w');
    const rule=state.rule,numbers=state.showNumbers;
    closeLive();
    prior=prior||hold();backQuery.hidden=false;
    restoreStudy.hidden=false;
    state.aiMask=0;state.rule=state.pveRule=rule;state.showNumbers=numbers;
    state.score={...state.score};clearBackup=null;researchSnapshot=null;libView='comment';
    loadPositionFromCode(code);layout();draw();savePositionNow();
    toast('已带入研究 · 第 '+state.history.length+' 手');
  }
  function restorePrior(){
    if(!prior||active)return;
    cancelAIWork();resetAnalyzer();resume(prior);prior=null;backQuery.hidden=true;restoreStudy.hidden=true;
    layout();draw();savePositionNow();
  }
  const matches=node('div','');matches.id='liveMatches';comment.after(matches);
  const back=button('返回原局面',()=>{
    const origin=pinned.origin;
    pinned=null;resume(origin);draw();
  });
  back.id='liveReturn';back.hidden=true;help.append(back);
  const atEnd=()=>selected()&&state.history.length===pinned.moves.length;
  function hold(){
    const {board,history,turn,rule,pveRule,score,aiMask,humanColor,showNumbers,quizBase,mode}=state;
    return {orientation:quizOrientation,position:{board,history,turn,rule,pveRule,score,aiMask,humanColor,showNumbers,quizBase,quizIndex:state.quizIndex,quizReviewed:state.quizReviewed,mode,...copyOutcome(state)},
      libBook,libCursor,libLine,libView,replayRecord,replayEndTurn,replayEndState,transformUndoStack,clearBackup,
      localGameContext,localTreeContext,researchSnapshot,codeDirty,code:$('posCode').value,recordPage,recordHistoryKey};
  }
  function resume(saved){
    quizOrientation=saved.orientation;Object.assign(state,saved.position);
    state.aiPaused=!!state.aiMask;state.thinking=false;state.version++;
    ({libBook,libCursor,libLine,libView,replayRecord,replayEndTurn,replayEndState,transformUndoStack,clearBackup,
      localGameContext,localTreeContext,researchSnapshot,codeDirty,recordPage,recordHistoryKey}=saved);
    $('posCode').value=saved.code;hover=null;hideWinBanner();syncUI();
  }
  function enterLive(){
    cancelAIWork();resetAnalyzer();savePositionNow();study=hold();
    localTreeRequest++;localTreeBusy=false;localGameContext=null;localTreeContext=null;
    active=true;bar.hidden=false;document.body.classList.add('liveMode');
    warm();
    $('renjuOnline').setAttribute('aria-pressed','true');
    comment.readOnly=true;comment.placeholder='实战对局信息';comment.setAttribute('aria-label','当前分支的实战对局');
    sendStudy.disabled=true;
    if(browse)resume(browse);
    else{
      researchSnapshot=null;clearBackup=null;state.score={black:0,white:0};state.aiMask=0;
      state.rule='renju';libView='comment';loadPositionFromCode('');
    }
    layout();draw();
  }
  function closeLive(){
    if(!active)return;
    cancelAIWork();resetAnalyzer();browse=hold();
    active=false;bar.hidden=true;stamp='';serial++;queryId=0;clearTimeout(timer);result=null;busy=false;
    if(dialog.open)dialog.close();
    document.body.classList.remove('liveMode');
    $('renjuOnline').setAttribute('aria-pressed','false');
    comment.readOnly=false;comment.placeholder='暂无注释，直接输入即可自动保存';comment.setAttribute('aria-label','当前棋谱节点的注释');
    resume(study);study=null;layout();draw();savePositionNow();
  }
  function setNote(value){
    matches.replaceChildren();note=value;
    if(active&&comment.value!==note){comment.value=note;comment.scrollTop=0}
  }
  function tournament(g){
    return [g.year||'',g.category,g.event,g.group].filter(Boolean).join(' · ');
  }
  function describeGame(g){
    return ['黑方：'+g.black,'白方：'+g.white,[tournament(g),g.round?'第 '+g.round+' 轮':''].filter(Boolean).join(' · '),
      [g.date||[g.start,g.end].filter(Boolean).join(' 至 ')||g.year,g.opening,g.rule,g.result,g.length+' 手'].filter(Boolean).join(' · '),
      [g.source,g.board?'第 '+g.board+' 谱':g.eventUrl?'赛事资料来自励精':'',g.id].filter(Boolean).join(' · '),g.comment].filter(Boolean).join('\n');
  }
  function selected(){
    return pinned&&libBook===pinned.book&&state.history.length<=pinned.moves.length&&state.history.every((h,j)=>h.i===pinned.moves[j]);
  }
  function shortName(name){
    const parts=String(name).split(' / ');
    return parts.find(p=>/[\u3400-\u9fff]/.test(p))||parts[0];
  }
  function annotate(games){
    if(atEnd())return setNote(describeGame(pinned.game));
    if(!result?.total)return setNote('当前局面没有匹配的实战。');
    if(!games?.length)return setNote('共 '+result.total+' 局 · 正在读取对局资料…');
    if(result.total===1){
      setNote(describeGame(games[0]));
      if(games[0].length>state.history.length){
        const end=button('查看终局 · '+games[0].length+' 手',()=>ask('game',{hit:games[0].hit}));
        end.className='liveEnd';matches.append(end);
      }
      return;
    }
    const pairs=games.map(g=>'黑 '+g.black+'  /  白 '+g.white+' · '+g.result);
    setNote(pairs.join('\n'));
    const head=node('div','点选看终局');
    head.append(button('全部 '+result.total.toLocaleString()+' 局 ›',()=>{next=null;page=0;show('List')}));
    matches.append(head);
    for(const g of games){
      const row=button('',()=>ask('game',{hit:g.hit}));
      if(selected()&&pinned.game.id===g.id)row.setAttribute('aria-current','true');
      row.append(node('span','黑 '+shortName(g.black)+'  /  白 '+shortName(g.white)),node('small',g.result+' · '+g.length+'手'));
      row.title=[g.black,g.white,tournament(g),g.date,g.result].filter(Boolean).join(' · ');
      matches.append(row);
    }
    matches.scrollTop=0;
  }
  // Before move three only use the standard diagrams. Free placement stays available.
  function openingGuide(moves){
    const n=moves.length,rows=[];
    if(!n)rows.push({i:112,mark:'天元'});
    else if(moves[0]===112){
      const radius=n===1?1:2;
      for(let x=-radius;x<=radius;x++)for(let y=-radius;y<=radius;y++){
        const i=112+x+15*y;
        if(moves.includes(i))continue;
        const mark=n===1?(x&&y?'斜':'直'):classify([...moves,i])?.name;
        if(mark)rows.push({i,mark});
      }
    }
    const hint=['首手落天元 H8','第二手选直指或斜指','第三手确定开局'][n];
    result={guide:true,rows,hint:rows.length?hint:'请继续落子'};
    message(result.hint+' · 满三手查实战');
    setNote(rows.length?'标准开局 · '+hint+'\n落满三手后显示实战续着和对局名单。':'自由局面 · 落满三手后开始检索实战。');
  }
  function unique(){
    const rows=result?.rows.filter(r=>r.i>=0)||[];
    return rows.length===1?rows[0].i:null;
  }
  function controls(){
    if(!active)return;
    const n=state.history.length,locked=busy||!!routePreview,one=unique()!==null;
    const forward=n<studyRecord().length,game=selected();
    $('liveHome').disabled=$('livePrev').disabled=locked||!n;
    $('liveNext').disabled=locked||atEnd()||(!forward&&!one);
    $('liveBack').disabled=locked||!n||!result;
    $('liveJump').disabled=locked||!canAdvance();
    back.hidden=!selected();back.disabled=locked;
    sendStudy.disabled=!n||locked;
    const count=result?.rows.filter(r=>r.i>=0).length;
    text('liveHint',busy?'正在查找分叉':result?.guide?result.hint:atEnd()?'已到终局':!result?'可继续落子':!result.total?'无匹配实战':!count?'已到终局':one?'唯一续着 · 可直达分叉或终局':count+(canAdvance()?' 种续着 · 可沿原谱前进':' 种续着 · 点棋盘选择'));
    text('compactPlayLabel','谱库');
    if(!state.over)els.status.textContent=atEnd()||result?.total&&!count?'实战终局 · 共 '+n+' 手':(result?.guide?'选择开局':game?'实战回放':'实战检索')+' · '+(state.turn===BLACK?'黑':'白')+'方第 '+(n+1)+' 手';
  }
  function step(){
    if(busy||routePreview||atEnd())return;
    const n=state.history.length;
    if(n<studyRecord().length)return jumpReplay(n+1);
    const i=unique();if(i!==null)placeStone(i);
  }
  function canAdvance(){
    if(atEnd())return false;
    const first=studyRecord()[state.history.length]?.i;
    return unique()!==null||result?.rows.some(r=>r.i===first);
  }
  function previous(){
    if(busy||routePreview||!result||!state.history.length)return;
    if(state.history.length<=3)return jumpReplay(state.history.length-1);
    busy=true;controls();
    ask('previous',{openingFloor:true,moves:state.history.map(h=>h.i),strict:$('dbStrict').checked,filters});
  }
  function advance(){
    if(busy||!canAdvance()||routePreview)return;
    if(result.guide)return step();
    busy=true;controls();
    ask('advance',{first:studyRecord()[state.history.length]?.i,moves:state.history.map(h=>h.i),strict:$('dbStrict').checked,filters});
  }
  function land(d){
    busy=false;
    if(!d.path.length){controls();return}
    const end=state.history.length+d.path.length;
    const line=studyRecord();
    if(d.path.every((i,j)=>line[state.history.length+j]?.i===i))jumpReplay(end);
    else{
      const code=state.history.map(h=>pt(h.i)).join('')+d.path.map(pt).join('');
      pinned=null;loadPositionFromCode(code);
    }
    toast('已到第 '+end+' 手 · '+(d.terminal?'终局':'请选择后续分支'),2200);
  }
  bind('liveBack',previous);
  bind('liveHome',()=>jumpReplay(0));
  bind('livePrev',()=>jumpReplay(state.history.length-1));
  bind('liveNext',step);bind('liveJump',advance);

  document.addEventListener('keydown',e=>{
    if(!active||dialog.open||e.defaultPrevented||e.isComposing||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||
       e.target.closest('input,textarea,select,[contenteditable="true"]')||document.querySelector('dialog[open]')||
       !$('settingsModal').classList.contains('hidden')||routePreview)return;
    if(e.key==='PageUp'){e.preventDefault();if(!e.repeat)previous();return}
    if(e.key==='End'||e.key==='ArrowRight'||(e.key==='Enter'&&!e.target.closest('button,a,summary'))){
      e.preventDefault();if(!e.repeat)e.key==='End'?advance():step();
    }
  },true);


  function refresh(force=false){
    if(!active)return;
    if(state.mode==='quiz'){closeLive();return}
    const moves=state.history.map(h=>h.i),key=moves.join(',')+'/'+state.turn+'/'+state.version;
    if(!force&&key===stamp)return;
    serial++;queryId=0;busy=false;stamp=key;result=null;next=null;page=0;clearTimeout(timer);
    $('dbRows').replaceChildren();$('dbGames').replaceChildren();text('dbPage','');text('dbTrends','');
    $('dbShowList').disabled=$('dbTabList').disabled=moves.length<3&&!Object.values(filters).some(Boolean);
    if(state.history.some((h,j)=>h.color!==1+j%2)||state.turn!==1+moves.length%2){
      fail('仅支持黑先、黑白交替的实战局面');return;
    }
    if(moves.length<3&&!Object.values(filters).some(Boolean)){openingGuide(moves);return}
    const opening=moves.length===3&&classify(moves);
    setNote(atEnd()?describeGame(pinned.game):opening?opening.name+' · 正在读取开局资料…':'正在匹配当前局面…');
    message((opening?opening.name+' · ':'')+'匹配中，可继续落子');
    timer=setTimeout(()=>ask('search',{moves,quick:!!opening,strict:$('dbStrict').checked,filters,withNames:true}),opening?0:40);
  }
  function paint(){
    if(!active)return;
    refresh();controls();
    if(atEnd()||!result||routePreview||scanMarks?.length||analysisRoute?.length||state.over)return;
    ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
    const top=result.rows.find(r=>r.i>=0);
    for(const row of result.rows){
      const i=row.i;if(i<0||state.board[i])continue;
      const x=px(i%15),y=py(Math.floor(i/15)),s=row.mark||String(row.count);
      ctx.beginPath();ctx.arc(x,y,geo.cell*.42,0,2*Math.PI);
      ctx.fillStyle=(!result.guide||result.rows.length===1)&&row===top?'#09634f':'#fffdf2';ctx.fill();ctx.strokeStyle='#156852';ctx.lineWidth=1;ctx.stroke();
      ctx.fillStyle=(!result.guide||result.rows.length===1)&&row===top?'white':'#155744';
      ctx.font='bold '+Math.max(7,Math.floor(geo.cell*Math.min(.43,(row.mark ? .76 : 1.18)/s.length)))+'px Arial';
      ctx.fillText(s,x,y+.5,geo.cell*.76);
    }
    ctx.restore();
  }
  function stats(){
    if(!result)return;
    if(result.guide){message(result.hint+' · 满三手查实战');return}
    const {rows,total,results}=result;
    const opening=state.history.length===3&&classify(state.history);
    message((opening?opening.name+' · ':'')+label()+' · '+total.toLocaleString()+' 局 · '+scores(results));
    const root=$('dbRows');root.replaceChildren();
    if(!total)root.append(node('p','没有匹配对局。可退一手、取消严格手顺或重置筛选。'));
    for(const row of rows){
      const {i,count}=row,pct=100*count/total;
      const line=node('div','');line.className='dbLine';
      const share=node('span',count+' 局 · '+pct.toFixed(1)+'%'),fill=node('i','');fill.style.width=pct+'%';share.append(fill);
      const move=button(i<0?'终局':pt(i),()=>{
        if(!humanAllowed()||state.board[i])return toast('请先停止计算或退出预览');
        dialog.close();placeStone(i);
      });move.disabled=i<0;
      const rates=node('span',scores(row.scores)+' · 黑胜率 '+(row.scores[0]*100/count).toFixed(1)+'%');
      line.append(move,share,rates,button('对局',()=>{next=i;page=0;show('List')}));root.append(line);
    }
  }
  function list(){
    if(!result||result.guide)return;
    $('dbNext').disabled=$('dbPrev').disabled=true;
    $('dbGames').replaceChildren();text('dbPage','读取对局资料…');text('dbTrends','');
    ask('page',{offset:page*30,next});
  }
  function show(t){
    tab=t;
    for(const x of ['Add','Stats','List']){
      $('db'+x).hidden=x!==t;$('dbTab'+x).setAttribute('aria-pressed',String(t===x));
    }
    $('dbBrowse').hidden=t==='Add';
    if(result)serial++;
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
    if(t==='List')list();
    if(t==='Add'){message('新增实战 · 大写或小写连续坐标均可');if(!entry.elements.moves.value)capture();if(result)ask('names')}
    else if(result)stats();
  }
  function receive(d){
    if(d.type==='warm'){
      warmed=!!d.ready;badge.dataset.phase=warmed?'ready':'error';
      badge.textContent=warmed?'谱库已就位':'谱库未就位 · 重试';
      badge.title=warmed?'棋谱、开局和对局资料已载入':'点击重新载入谱库';return;
    }
    if(!active)return;
    if(d.type==='choices'){updateChoices(d);return}
    if(d.type==='info'){
      if(d.serial===queryId&&result){
        if(d.error&&!atEnd())setNote('对局资料读取失败，请点“对局”重试');
        else annotate(d.games);
      }
      return;
    }
    if(d.serial!==serial)return;
    if(d.type==='advance'&&!d.error){land(d);return}

    if(d.error){fail(d.error);return}
    if(d.type==='previous'){
      busy=false;jumpReplay(d.cursor);
      toast(d.cursor?'上一分叉 · 第 '+d.cursor+' 手':'已到开头');return;
    }
    if(d.type==='search'){
      result=d;annotate(d.games);stats();draw();
      if(dialog.open&&tab==='List')list();
      if(dialog.open&&tab==='Add')ask('names');
    }else if(d.type==='names'){
      for(const [id,items] of Object.entries(d.lists))$(id).replaceChildren(...items.map(v=>new Option(v,v)));
    }else if(d.type==='page'){
      text('dbPage',(next==null?'全部':next<0?'终局':pt(next))+' · '+d.total+' 局 · '+(page+1)+' / '+Math.max(1,Math.ceil(d.total/30)));
      $('dbPrev').disabled=!page;$('dbNext').disabled=(page+1)*30>=d.total;$('dbAll').hidden=next==null;
      text('dbTrends',d.trends);
      const root=$('dbGames');root.replaceChildren();
      for(const g of d.list){
        const info=node('div',g.black+' vs '+g.white+' · '+g.result+' · '+g.length+' 手');
        info.append(node('small',[tournament(g),g.date,g.round?'第 '+g.round+' 轮':'',g.rule,g.opening].filter(Boolean).join(' · ')));
        const row=button('',()=>ask('game',{hit:g.hit}));
        row.className='dbMatch';row.append(info,node('span','看终局 ›'));root.append(row);
      }
      if(!d.total)root.append(node('p','无匹配对局'));
    }else if(d.type==='game'){
      if(dialog.open&&tab!=='List')return;
      const g=d.game,book=RenLibReader.fromRecord(d.moves.map((i,j)=>({i,color:j%2+1})),1+d.moves.length%2);
      const note=[g.black+'（黑） vs '+g.white+'（白）',tournament(g),g.round?'轮次 '+g.round:'',g.date||[g.start,g.end].filter(Boolean).join(' 至 ')||g.year,g.rule+' · '+g.opening+' · '+g.result,[g.source,g.board?'第 '+g.board+' 谱':g.eventUrl?'赛事资料来自励精':'',g.id].filter(Boolean).join(' · '),g.comment].filter(Boolean).join('\n');
      book.root.comment=book.moveNodes.at(-1).comment=note;book.stats.comments=2;
      pinned={book,game:g,moves:d.moves,origin:hold()};
      dialog.close();state.rule=/^Gomoku/i.test(g.rule)?'standard':'renju';openLibBook(book,g.black+' — '+g.white);
      selectLibNode(book.moveNodes.at(-1));
      toast('终局 · '+g.length+' 手 · '+g.black+' vs '+g.white+' · '+g.result,3800);
    }else if(d.type==='batch'){
      if(batchRevision!==d.revision)return;
      $('dbBatchDone').hidden=!!d.errors.length;
      text('dbBatchMsg',d.errors.length?d.errors.slice(0,8).join(' · '):batch.length+' 局校验通过，请下载后上传至 GitHub。');
    }else if(d.type==='duplicate'){
      if(stored?.revision!==revision)return;
      if(d.game){text('dbEntryMsg','已有相同棋谱（含旋转镜像） · '+d.game.black+' vs '+d.game.white+' · '+d.game.event);return}
      const s=JSON.stringify(stored.record,null,2),url='https://github.com/ntyouzhi/wzq/new/main/database/inbox?filename='+stored.record.id+'.json&value='+encodeURIComponent(s);
      $('dbSave').hidden=false;$('dbSubmit').href=url.length<6500?url:'https://github.com/ntyouzhi/wzq/upload/main/database/inbox';
      text('dbSubmit',url.length<6500?'在 GitHub 确认提交 ↗':'下载后到 GitHub 上传 ↗');text('dbEntryMsg','校验通过 · 当前实战库未找到重复棋谱。');
    }
  }
  function capture(){entry.elements.moves.value=state.history.map(h=>pt(h.i)).join('');update()}
  function update(){
    revision++;$('dbSave').hidden=true;text('dbEntryMsg','');
    const s=entry.elements.moves.value.trim();
    try{
      if(!s||s.includes(':'))throw Error();
      const h=parsePositionCode(s).history,o=classify(h);
      $('dbOpening').value=o?o.code+' '+o.name:'其他';text('dbLength',h.length+' 手');
    }catch{$('dbOpening').value='';text('dbLength',s?'请检查坐标':'')}
  }
  entry.oninput=update;
  entry.onsubmit=e=>{
    e.preventDefault();
    if(!$('dbOpening').value||!result)return text('dbEntryMsg','请检查坐标并等待实战库加载完毕');
    const m=Object.fromEntries([...new FormData(entry)].map(([k,v])=>[k,v.trim()]));
    if(!m.black||!m.white||!m.event||!m.rule)return text('dbEntryMsg','请填写必填项');
    const moves=parsePositionCode(m.moves).history.map(h=>h.i);
    const reason=exclusion(m.rule,m.result,moves.length);
    if(reason)return text('dbEntryMsg',reason);
    stored={revision,record:{...m,id:'local-'+crypto.randomUUID(),moves:moves.map(pt).join(''),opening:$('dbOpening').value}};
    text('dbEntryMsg','正在核对…');ask('duplicate',{moves});
  };
  function download(records,name){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(records,null,2)],{type:'application/json'}));
    a.download=name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  }
  bind('dbExport',()=>download(stored.record,stored.record.id));
  let batch=[],batchRevision=0;
  $('dbPaste').oninput=()=>{batchRevision++;$('dbBatchDone').hidden=true;text('dbBatchMsg','')};
  bind('dbBatchExport',()=>download(batch,'games-'+batch[0].id));
  bind('dbCheckBatch',()=>{
    const rows=$('dbPaste').value.split(/\r?\n/).filter(s=>s.trim());
    let line=0;
    try{
      if(!result)throw Error('请等待实战库加载完成');
      if(!rows.length||rows.length>500)throw Error('请粘贴 1 至 500 行');
      const lines=[];
      batch=rows.map(s=>{
        line++;
        const fields=s.split('\t').map(v=>v.trim());
        const [black,white,event,rule,score,raw,date='',round='']=fields;
        const result=new Map([['黑胜','1-0'],['白胜','0-1'],['和棋','1/2-1/2'],['未知','*']]).get(score)||score;
        if(fields.length>8||!black||!white||!event||!rule||!raw||raw.includes(':')||!['1-0','0-1','1/2-1/2','*'].includes(result))throw Error('请检查列顺序、必填项和结果');
        if(date&&(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))throw Error('日期无效');
        const moves=parsePositionCode(raw).history.map(h=>h.i),o=classify(moves);
        const reason=exclusion(rule,result,moves.length);
        if(reason)throw Error(reason);
        lines.push(moves);
        return {id:'local-'+crypto.randomUUID(),black,white,event,rule,result,date,round,moves:moves.map(pt).join(''),opening:o?o.code+' '+o.name:'其他'};
      });
      text('dbBatchMsg','查重中…');ask('batch',{lines,revision:batchRevision});
    }catch(e){text('dbBatchMsg',(line?'第 '+line+' 行 · ':'')+e.message)}
  });
  bind('dbCapture',capture);
  bind('renjuOnline',()=>{
    if(active){if(!result)refresh(true);show('Stats');return}
    if(state.mode==='quiz')els.modeSeg.querySelector('[data-mode="pve"]').click();
    enterLive();
  });
  els.modeSeg.addEventListener('click',e=>{if(active&&e.target.closest('[data-mode]'))closeLive()},true);
  bind('dbExit',closeLive);bind('dbClose',()=>dialog.close());
  dialog.onclose=()=>{if(active&&result){if(!busy)serial++;stats()}};
  bind('dbFind',()=>{show('Stats');$('dbFilters').open=true});
  bind('dbSummary',()=>{if(!result)refresh(true);show('Stats')});
  bind('dbShowList',()=>{next=null;page=0;show('List')});bind('dbNew',()=>show('Add'));
  for(const t of ['Stats','List','Add'])bind('dbTab'+t,()=>show(t));
  bind('dbPrev',()=>{if(page){page--;list()}});bind('dbNext',()=>{page++;list()});
  bind('dbAll',()=>{next=null;page=0;list()});
  $('dbStrict').onchange=()=>{pinned=null;refresh(true);draw()};
  $('dbFilterForm').onsubmit=e=>{
    e.preventDefault();const f=selection();
    if(f.from&&f.to&&f.from>f.to)return toast('起始年份应早于或等于截止年份');
    const exact=['category','rule','opening'].filter(k=>f[k]);
    if(choices?.events.includes(f.event))exact.push('event');
    if(choices?.players.includes(f.player))exact.push('player');
    if(exact.length)f.exact=exact;
    if(!Object.values(f).some(Boolean)&&state.history.length<3)f.all=true;
    filters=f;pinned=null;refresh(true);
    show(Object.values(f).some(Boolean)||state.history.length>=3?'List':'Stats');draw();
  };
  bind('dbReset',()=>{form.reset();filters={};pinned=null;refresh(true);show('Stats');lookup();draw()});
  let pausedQuiz=null;
  paint.pauseQuiz=()=>{pausedQuiz=hold()};
  paint.resumeQuiz=()=>{
    if(!pausedQuiz)return false;
    resetAnalyzer();resume(pausedQuiz);pausedQuiz=null;
    updateQuizInfo();layout();draw();maybeAI();return true;
  };
  paint.hold=hold;paint.resume=resume;
  paint.active=()=>active;
  paint.note=()=>note;
  return paint;
}
