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
  const st=recording()?rec.st:player.st;
  const seq=[...st.board.values()].map(({x,y,color})=>({x,y,color}));
  const turn=recording()?rec.turn:(player.st.pos===player.st.moves.length&&player.st.turn!=null?player.st.turn:seq.length?1-seq.at(-1).color:0);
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
  return {seq,turn};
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
  const t=recNow();
  recDropMarks(t);
  rec.events.push({t,type:'201',lib:true,seq,total:seq.length,turn});
  rec.st.moves=seq.map(m=>({...m}));rec.st.pos=seq.length;rec.turn=turn;
  lessonLib.node=n;
  const options=branches(n),menu=$('#libMoves');
  menu.replaceChildren(...options.map((c,i)=>{
    const point=c.i===null?'交换 / 跳过':ptLabel(c.i%15,Math.floor(c.i/15));
    return new Option(point+(c.boardText?' · '+c.boardText:''),String(i));
  }));
  if(!options.length)menu.add(new Option('已到末尾',''));
  menu.disabled=$('#libNext').disabled=$('#libFork').disabled=!options.length;
  $('#libPrev').disabled=$('#libHome').disabled=!n.parent;
  $('#libInfo').textContent=[lessonLib.name,seq.length+' 手',options.length+' 个续着',n.comment].filter(Boolean).join(' · ');
  recBoardRebuild();recRepaint();
}
function followLib(x,y){
  if(!lessonLib||!onPath()||rec.turn!==pathTo(lessonLib.node).turn||$('#sameColor').checked)return false;
  const next=branches(lessonLib.node).find(c=>c.isMove&&c.i===y*15+x);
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

    lessonLib={root,node:root,name:file.name};
    rec.tool=null;syncToolUI();$('#sameColor').checked=false;
    $('#libNav').hidden=false;visit(runToFork(root));
    toast('只记录展示的盘面，分支和原谱注释仅供老师查看');
  }catch(err){toast('打开棋谱失败 · '+err.message)}
};
