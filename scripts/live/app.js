function setupLive(){
  const dialog=$('dbDialog'),bar=document.createElement('div'),entry=$('dbEntry');
  bar.id='dbBar';bar.hidden=true;
  bar.innerHTML='<button id="dbSummary"></button><button id="dbShowList">对局</button><button id="dbNew">录入</button><button id="dbExit">退出</button>';
  document.querySelector('.boardStage').before(bar);
  const bind=(id,fn)=>$(id).addEventListener('click',fn);
  let active=false,worker,serial=0,stamp='',result,filters={},page=0,next=null,tab='Stats',timer,stored,revision=0;
  const pt=i=>coordinate([i%15,Math.floor(i/15)]);
  const text=(id,s)=>$(id).textContent=s;
  const button=(s,fn)=>{const b=document.createElement('button');b.textContent=s;b.onclick=fn;return b};
  const node=(tag,s)=>{const e=document.createElement(tag);e.textContent=s;return e};
  const label=()=>($('dbStrict').checked?'严格手顺':'同局面')+(Object.values(filters).some(Boolean)?' · 已筛选':'');
  const scores=r=>'黑胜 '+r[0]+' · 和 '+r[1]+' · 白胜 '+r[2]+(r[3]?' · 未知 '+r[3]:'');
  function message(s){text('dbMessage',s);text('dbSummary',s)}
  function fail(s){
    clearTimeout(timer);message(s+' · 点击重试');result=null;
    $('dbRows').replaceChildren();$('dbGames').replaceChildren();text('dbEntryMsg',s);
  }
  const sourceBase=new URL('./live/',document.baseURI).href;
  let pending=null,local;
  function fallback(){
    worker?.terminate();worker=null;
    if(!active)return;
    local=createSearch(sourceBase,receive);
    if(!pending||pending.type!=='search'){refresh(true);return}
    local({data:pending});
  }
  function ask(type,args={}){
    pending={type,serial:++serial,...args};
    if(local){local({data:pending});return}
    try{
      if(!worker){
        // Inherit the document's isolation policy, even on a static host.
        const source='self.onmessage=('+createSearch.toString()+')('+JSON.stringify(sourceBase)+',m=>self.postMessage(m));';
        const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
        try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
        worker.onmessage=({data})=>receive(data);
        worker.onerror=e=>{e.preventDefault();fallback()};
      }
      worker.postMessage(pending);
    }catch{fallback()}
  }

  function closeLive(){
    active=false;bar.hidden=true;stamp='';serial++;clearTimeout(timer);result=null;
    if(dialog.open)dialog.close();
    $('renjuOnline').setAttribute('aria-pressed','false');layout();draw();
  }
  function refresh(force=false){
    if(!active)return;
    if(state.mode==='quiz'){closeLive();return}
    const moves=state.history.map(h=>h.i),key=moves.join(',')+'/'+state.turn+'/'+state.version;
    if(!force&&key===stamp)return;
    serial++;stamp=key;result=null;next=null;page=0;clearTimeout(timer);
    $('dbRows').replaceChildren();$('dbGames').replaceChildren();text('dbPage','');text('dbTrends','');
    if(state.history.some((h,j)=>h.color!==1+j%2)||state.turn!==1+moves.length%2){
      fail('仅支持黑先、黑白交替的实战局面');return;
    }
    message('正在匹配实战…');
    timer=setTimeout(()=>ask('search',{moves,strict:$('dbStrict').checked,filters}),40);
  }
  function paint(){
    if(!active)return;
    refresh();
    if(!result||routePreview||scanMarks?.length||analysisRoute?.length||state.over)return;
    ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
    const top=result.rows.find(r=>r.i>=0);
    for(const row of result.rows){
      const i=row.i;if(i<0||state.board[i])continue;
      const x=px(i%15),y=py(Math.floor(i/15)),s=String(row.count);
      ctx.beginPath();ctx.arc(x,y,geo.cell*.42,0,2*Math.PI);
      ctx.fillStyle=row===top?'#09634f':'#fffdf2';ctx.fill();ctx.strokeStyle='#156852';ctx.lineWidth=1;ctx.stroke();
      ctx.fillStyle=row===top?'white':'#155744';
      ctx.font='bold '+Math.max(7,Math.floor(geo.cell*Math.min(.43,1.18/s.length)))+'px Arial';
      ctx.fillText(s,x,y+.5,geo.cell*.76);
    }
    ctx.restore();
  }
  function stats(){
    if(!result)return;
    const {rows,total,results}=result;
    message(label()+' · '+total.toLocaleString()+' 局 · '+scores(results));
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
    if(!result)return;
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
    if(d.serial!==serial||!active)return;

    if(d.error){fail(d.error);return}
    if(d.type==='search'){
      result=d;stats();draw();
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
        const line=node('div',''),info=node('div',g.black+' vs '+g.white+' · '+g.result+' · '+g.length+' 手');line.className='dbMatch';
        info.append(node('small',[g.date||g.year||'',g.event,g.round?'第 '+g.round+' 轮':'',g.rule,g.opening].filter(Boolean).join(' · ')));
        line.append(info,button('回放',()=>ask('game',{hit:g.hit})));root.append(line);
      }
      if(!d.total)root.append(node('p','无匹配对局'));
    }else if(d.type==='game'){
      if(!dialog.open||tab!=='List')return;
      const g=d.game,book=RenLibReader.fromRecord(d.moves.map((i,j)=>({i,color:j%2+1})),1+d.moves.length%2);
      const note=[g.black+'（黑） vs '+g.white+'（白）',g.event,g.round?'轮次 '+g.round:'',g.date||[g.start,g.end].filter(Boolean).join(' 至 ')||g.year,g.rule+' · '+g.opening+' · '+g.result,g.source+' · '+g.id,g.comment].filter(Boolean).join('\n');
      book.root.comment=book.moveNodes.at(-1).comment=note;book.stats.comments=2;
      const n=state.history.length;
      dialog.close();state.rule=/^Gomoku/i.test(g.rule)?'standard':'renju';openLibBook(book,g.black+' — '+g.white);
      if(n)selectLibNode(book.moveNodes[n-1]);
      toast('已定位第 '+n+' 手 · '+g.black+' vs '+g.white+' · '+g.result,3800);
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
    cancelAIWork();state.aiPaused=!!state.aiMask;resetAnalyzer();active=true;bar.hidden=false;
    $('renjuOnline').setAttribute('aria-pressed','true');syncUI();layout();refresh(true);draw();
  });
  els.modeSeg.addEventListener('click',e=>{if(active&&e.target.closest('[data-mode]'))closeLive()},true);
  bind('dbExit',closeLive);bind('dbClose',()=>dialog.close());
  dialog.onclose=()=>{if(active&&result){serial++;stats()}};
  bind('dbSummary',()=>{if(!result)refresh(true);show('Stats')});
  bind('dbShowList',()=>{next=null;page=0;show('List')});bind('dbNew',()=>show('Add'));
  for(const t of ['Stats','List','Add'])bind('dbTab'+t,()=>show(t));
  bind('dbPrev',()=>{if(page){page--;list()}});bind('dbNext',()=>{page++;list()});
  bind('dbAll',()=>{next=null;page=0;list()});
  $('dbStrict').onchange=()=>{refresh(true);draw()};
  $('dbFilterForm').onsubmit=e=>{
    e.preventDefault();const f=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,v.trim()]));
    if(f.from&&f.to&&f.from>f.to)return toast('起始年份应早于或等于截止年份');
    filters=f;refresh(true);draw();
  };
  bind('dbReset',()=>{$('dbFilterForm').reset();filters={};refresh(true);draw()});
  return paint;
}
