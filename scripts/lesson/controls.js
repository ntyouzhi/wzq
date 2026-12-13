let lessonLib=null, suspendedAt=null, resumePlayback=false, fileRequest=0;
function setRecording(active){
  if(!active && suspendedAt===null)suspendedAt=Date.now();
  if(active && suspendedAt!==null){
    if(rec.started)rec.t0+=Date.now()-suspendedAt;
    suspendedAt=null;
  }
}
const recording=()=>$('#viewRec').classList.contains('on');
window.lessonSession={
  refresh(){fitAll();player.paint();recRepaint()},
  suspend(){
    resumePlayback=player.playing&&!recording();
    player.pause();setRecording(false);
    rec.drag=null;recDown=null;
  },
  resume(){
    setRecording(recording());
    fitAll();player.paint();recRepaint();
    if(resumePlayback&&!recording())player.play();
    resumePlayback=false;
  }
};
$('#study').onclick=async()=>{
  const {seq,turn}=visiblePosition();
  window.lessonSession.suspend();
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    parent.startLessonStudy(seq,turn);
  }catch(e){window.lessonSession.resume();toast(e.message)}
};

// The tree stays in this window. Only concrete, visible moves enter the event log.
function pathTo(node){
  const seq=[];let turn=0,line=[];
  for(let n=node;n?.parent;n=n.parent)line.push(n);
  for(const n of line.reverse())if(n.isMove){
    if(n.i!==null)seq.push({x:n.i%15,y:Math.floor(n.i/15),color:turn});
    turn=1-turn;
  }
  return {seq:seq.map(m=>mappedPoint(m,rec.viewSteps||[])),turn};
}
function onPath(){
  const {seq}=pathTo(lessonLib.node);
  return seq.length===rec.st.pos&&seq.every((m,i)=>{
    const a=rec.st.moves[i];return a.x===m.x&&a.y===m.y&&a.color===m.color;
  });
}
function branches(n){return n.children.filter(c=>c.isMove||c.children.length)}
function runToFork(n){
  while((!n.parent||!n.comment)&&branches(n).length===1)n=branches(n)[0];
  return n;
}
function visit(n){
  if(!n||!lessonLib)return;
  const {seq,turn}=pathTo(n);
  if(!seq.every(fits))return toast("该变化超出棋盘，请先撤销平移");
  const t=recNow();
  recDropMarks(t);
  rec.events.push({t,type:'201',lib:true,seq,total:seq.length,turn});
  rec.st.moves=seq.map(m=>({...m}));rec.st.pos=seq.length;rec.turn=turn;
  lessonLib.node=n;
  updateBranches(n);recBoardRebuild();recRepaint();
}
function updateBranches(n){
  const {seq}=pathTo(n);
  const options=branches(n),menu=$('#libMoves');
  menu.replaceChildren(...options.map((c,i)=>{
    const p=branchPoint(c),point=!p?'交换 / 跳过':fits(p)?ptLabel(p.x,p.y):'超出边界';
    return new Option(point+(c.boardText?' · '+c.boardText:''),String(i));
  }));
  if(!options.length)menu.add(new Option('已到末尾',''));
  menu.disabled=$('#libNext').disabled=$('#libFork').disabled=!options.length;
  $('#libPrev').disabled=$('#libHome').disabled=!n.parent;
  $('#libInfo').textContent=[lessonLib.name,seq.length+' 手',options.length+' 个续着',n.comment].filter(Boolean).join(' · ');
}
function followLib(x,y){
  if(!lessonLib||!onPath()||rec.turn!==pathTo(lessonLib.node).turn||$('#sameColor').checked)return false;
  const next=branches(lessonLib.node).find(c=>{const p=branchPoint(c);return c.isMove&&p&&p.x===x&&p.y===y});
  if(!next)return false;
  visit(next);return true;
}
function closeLib(){
  fileRequest++;lessonLib=null;$('#libNav').hidden=true;
  $('#libMoves').replaceChildren();$('#libInfo').textContent='';
}
function selectedBranch(){return branches(lessonLib.node)[$('#libMoves').selectedIndex]}
$('#libHome').onclick=()=>visit(lessonLib.root);
$('#libPrev').onclick=()=>visit(onPath()?lessonLib.node.parent:lessonLib.node);
$('#libNext').onclick=()=>visit(selectedBranch());
$('#libFork').onclick=()=>visit(runToFork(selectedBranch()));
$('#libClose').onclick=()=>{closeLib();recRepaint()};
$('#openLib').onclick=()=>$('#libInput').click();
$('#libInput').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  const id=++fileRequest;
  try{
    toast('正在本机读取棋谱…');
    const {root}=await readLessonBook(file);
    if(id!==fileRequest||!recording()||suspendedAt!==null)return;

    rec.viewSteps=[];lessonLib={root,node:root,name:file.name};
    rec.tool=null;syncToolUI();$('#sameColor').checked=false;
    $('#libNav').hidden=false;visit(runToFork(root));
    toast('只记录展示的盘面，分支和原谱注释仅供老师查看');
  }catch(err){toast('打开棋谱失败 · '+err.message)}
};

// Playback changes only the view. Recording commits the transformed visible
// stones and marks as normal course events, keeping the source tree private.
function mappedPoint(point,steps){
  const map=(x,y)=>{for(const kind of steps)[x,y]=parent.mapLessonPoint(kind,x,y);return [x,y]};
  const [x,y]=map(point.x,point.y),p={...point,x,y};
  if(point.x2!=null&&point.y2!=null)[p.x2,p.y2]=map(point.x2,point.y2);
  return p;
}
function fits(p){return [p.x,p.y,p.x2,p.y2].every(v=>v==null||(v>=0&&v<15))}
function transformed(st,steps){
  const moves=[...st.board.values()].map(m=>mappedPoint(m,steps));
  const marks=st.marks.map(m=>mappedPoint(m,steps));
  if(!moves.every(fits)||!marks.every(fits))return null;
  return {moves,board:new Map(moves.map(m=>[m.x*15+m.y,m])),last:moves.at(-1),marks,pos:moves.length};
}
function playView(){
  if(!player.viewSteps?.length)return player.st;
  const view=transformed(player.st,player.viewSteps);
  if(view)return view;
  player.viewSteps=[];toast('后续变化超出棋盘，已恢复课件原方向');
  return player.st;
}
function visiblePosition(){
  const st=recording()?rec.st:playView();
  const seq=[...st.board.values()].map(({x,y,color})=>({x,y,color}));
  const turn=recording()?rec.turn:(player.st.pos===player.st.moves.length&&player.st.turn!=null?player.st.turn:seq.length?1-seq.at(-1).color:0);
  return {seq,turn};
}
function changeView(kind){
  const owner=recording()?rec:player,steps=owner.viewSteps||[];
  if(!kind&&!steps.length)return toast('暂无可撤销的变换');
  if(!recording())player.pause();
  const next=kind?[...steps,kind]:steps.slice(0,-1);
  const inverse={rotate:'rotateBack',rotateBack:'rotate',up:'down',down:'up',left:'right',right:'left'};
  const last=steps.at(-1);
  const view=transformed(owner.st,recording()?[kind||inverse[last]||last]:next);
  if(!view)return toast('棋子或标记已到边界，无法变换');
  owner.viewSteps=next;
  if(!recording()){player.paint();return}
  const t=recNow();
  recDropMarks(t);
  const seq=view.moves.map(({x,y,color})=>({x,y,color}));
  rec.events.push({type:'201',t,seq,total:seq.length,turn:rec.turn});
  rec.st.moves=view.moves;rec.st.pos=seq.length;rec.st.marks=view.marks;
  for(const m of view.marks)rec.events.push({...m,t,type:'MK'});
  recBoardRebuild();if(lessonLib)updateBranches(lessonLib.node);recRepaint();
}
let viewToolsTouched=false,lastToolKey='';
function foldViewTools(folded){
  $('#lessonBoardTools').classList.toggle('folded',folded);
  const b=$('#toggleViewTools');b.setAttribute('aria-expanded',String(!folded));b.textContent=folded?'展开':'收起';
}
$('#toggleViewTools').onclick=()=>{viewToolsTouched=true;foldViewTools(!$('#lessonBoardTools').classList.contains('folded'))};
function syncViewTools(st){
  const owner=recording()?rec:player;
  const points=[...st.board.values(),...st.marks];
  const key=[recording(),owner.st.moves.length,owner.viewSteps?.length,points.map(p=>[p.x,p.y,p.x2,p.y2].join(',')).join(';')].join('/');
  if(key===lastToolKey)return;lastToolKey=key;
  const total=recording()?owner.st.moves.length:Math.max(owner.st.moves.length,player.data?.maxMoves||0);
  $('#viewCount').textContent='当前 '+st.board.size+' / 共 '+total+' 手';
  $('#viewScope').textContent=recording()?'棋子与标记同步变换，变换结果记入课件。':'棋子与标记同步变换，原课件保持不变。';
  $('#undoView').disabled=!owner.viewSteps?.length;
  for(const btn of $('#lessonBoardTools').querySelectorAll('[data-xf]')){
    btn.disabled=!points.length||(['left','right','up','down'].includes(btn.dataset.xf)&&points.some(p=>!fits(mappedPoint(p,[btn.dataset.xf]))));
  }
}
$('#lessonBoardTools').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.id==='shotBtn'){
    const canvas=$(recording()?'#boardRec':'#boardPlay');
    canvas.toBlob(blob=>{if(blob)parent.saveLessonBlob(blob,'爱五子棋_教学_'+Date.now()+'.png')});
  }else if(b.id==='btnNum'){
    const owner=recording()?rec:player;owner.numbers=!owner.numbers;
    b.classList.toggle('on',owner.numbers);
    if(recording())recRepaint();else player.paint();
  }else if(b.dataset.xf||b.id==='undoView')changeView(b.dataset.xf);
  else if(b.dataset.file){
    if(!recording())player.pause();
    const {seq,turn}=visiblePosition(),ext=b.dataset.file;
    if(!seq.length)return toast('当前棋盘为空');
    try{
      const data=parent.lessonFile(seq,turn,ext);
      const name=(recording()?courseFileName():$('#mFile').textContent.replace(/\.[^.]+$/,'')).replace(/[\\/:*?"<>|]/g,'_');
      parent.saveLessonBlob(new Blob([data],{type:'application/octet-stream'}),name+'_'+seq.length+'手.'+ext);
      toast('已导出 '+seq.length+' 手 · '+ext.toUpperCase());
    }catch(err){toast('保存棋谱失败 · '+err.message)}
  }
};
function branchPoint(c){
  return c.i==null?null:mappedPoint({x:c.i%15,y:Math.floor(c.i/15)},rec.viewSteps||[]);
}
