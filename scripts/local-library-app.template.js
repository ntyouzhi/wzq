  let localLibraryUI=null,localGameContext=null,localLibraryLoading=false,localTreeContext=null,localTreeBusy=false,localTreeRequest=0;
  const localGameOwners=new WeakMap();let localInteractionEpoch=0;
  document.addEventListener('pointerdown',()=>localInteractionEpoch++,true);document.addEventListener('keydown',()=>localInteractionEpoch++,true);
  function localNodePath(node){const out=[];for(let n=node;n?.parent;n=n.parent)out.push(n.parent.children.indexOf(n));return out.reverse();}
  function localResolvePath(book,path){let node=book.root;for(const i of path||[]){if(!Number.isInteger(i)||i<0||!node.children[i])throw Error('研究路线无法恢复');node=node.children[i];}return node;}
  function localCurrentView(){return{cursor:localNodePath(libCursor),line:localNodePath(libLine.at(-1)||libCursor),turn:state.turn,rule:state.rule,outcome:copyOutcome(state),endOutcome:copyOutcome(replayEndState),showNumbers:state.showNumbers};}
  function localEdit(ctx){return{datasetId:ctx.datasetId,meta:ctx.meta,bytes:RenLibReader.serialize(ctx.book),view:ctx.view};}
  function persistLocalContext(ctx){if(!localLibraryUI||!ctx)return;try{const task=localLibraryUI.persist(localEdit(ctx));task.catch(()=>{});}catch(e){toast('本地研究未保存：'+e.message,5000);}}
  function queueLocalLibrarySave(){
    if(localLibraryLoading)return true;
    if(localTreeContext){localLibraryUI?.rememberTree(localTreeContext.datasetId,libCursor._catalogNode??localTreeContext.node);return true;}
    if(!localGameContext||localGameContext.book!==libBook||state.mode==='quiz')return false;
    localGameContext.view=localCurrentView();persistLocalContext(localGameContext);return true;
  }
  function leaveLocalLibraryGame(){
    if(localLibraryLoading)return;localTreeBusy=false;localTreeRequest++;if(localTreeContext){localLibraryUI?.deactivate({datasetId:localTreeContext.datasetId,meta:{key:''}});localTreeContext=null;}if(!localGameContext)return;
    if(localGameContext.book===libBook){localGameContext.view=localCurrentView();persistLocalContext(localGameContext);}
    localLibraryUI?.deactivate(localGameContext);localGameContext=null;
  }
  function saveDetachedLocalComment(session,value){
    const ctx=localGameOwners.get(session?.book);if(!ctx)return false;
    const comment=String(value).replace(/\r\n?/g,'\n');if(/[\0\x08]/.test(comment)||comment.length>1048576||typeof comment.isWellFormed==='function'&&!comment.isWellFormed())return false;
    ctx.book.stats.comments+=Number(!!comment)-Number(!!session.node.comment);session.node.comment=comment;persistLocalContext(ctx);return true;
  }
  function captureLocalLibraryRef(){if(localTreeContext)return{datasetId:localTreeContext.datasetId,meta:{key:'tree:'+localTreeContext.node},treeNode:localTreeContext.node,mapping:libBook.nodes.filter(n=>Number.isInteger(n._catalogNode)).map(n=>[localNodePath(n),n._catalogNode])};return localGameContext&&localGameContext.book===libBook?{datasetId:localGameContext.datasetId,meta:localGameContext.meta}:null;}
  function restoreLocalLibraryRef(saved){
    if(!saved.catalog||!libBook||state.mode==='quiz')return;
    if(Number.isInteger(saved.catalog.treeNode)){for(const [path,id]of saved.catalog.mapping||[])localResolvePath(libBook,path)._catalogNode=id;localTreeContext={datasetId:saved.catalog.datasetId,node:saved.catalog.treeNode};localGameContext=null;localLibraryUI?.rememberTree(localTreeContext.datasetId,localTreeContext.node);return;}
    localGameContext={...saved.catalog,book:libBook,view:localCurrentView()};localGameOwners.set(libBook,localGameContext);localLibraryUI?.remember(localGameContext).catch(()=>{});
  }
  function syncLocalLibraryButton(){
    const active=localGameContext?.book===libBook&&state.mode!=='quiz',tree=!!localTreeContext;
    if($('localLibraryBrowse'))$('localLibraryBrowse').disabled=!localLibraryUI?.currentFileId;
    if(tree){$('copyRecord').textContent='保存整库';$('localLibraryBtn').textContent='搜索对局';$('localLibraryBtn').title='可按棋手、赛事、年份、规则搜索，也可直接点盘面分支';return;}
    $('copyRecord').textContent=active?'保存整库':'保存棋谱';$('copyRecord').title=active?'保存原始整库及各场比赛的全部修改':'保存完整 .lib 棋谱，保留全部分支、注释和棋盘标记';
    $('localLibraryBtn').textContent=active?(localGameContext.meta.rule||'棋谱库')+' · '+localGameContext.meta.key.replace(/^renjunet:/,'#'):'本地棋谱库';
    $('localLibraryBtn').title=active?[localGameContext.meta.black+' / '+localGameContext.meta.white,localGameContext.meta.event,localGameContext.meta.year,localGameContext.meta.rule].join(' · '):'从本机LIB搜索棋手、赛事、年份与规则';
  }
  function localLoadToken(){return{version:state.version,mode:state.mode,book:libBook,interaction:localInteractionEpoch,record:JSON.stringify(state.history),turn:state.turn,rule:state.rule};}
  function beginLocalGameLoad(){
    queueLocalLibrarySave();cancelAIWork();aiSeq++;state.version++;state.aiPaused=!!state.aiMask;resetAnalyzer();syncUI();return localLoadToken();
  }
  function applyLocalCatalogGame(payload,ref,token,automatic=false){
    if(token.mode!==state.mode||token.book!==libBook)return false;
    if(automatic){if(token.interaction!==localInteractionEpoch||token.record!==JSON.stringify(state.history)||token.turn!==state.turn||token.rule!==state.rule)return false;}else if(token.version!==state.version)return false;
    const book=RenLibReader.parse(payload.bytes),view=payload.view;let cursor=null,tail=null;
    if(view){cursor=localResolvePath(book,view.cursor);tail=localResolvePath(book,view.line);}
    queueLocalLibrarySave();localLibraryLoading=true;localTreeContext=null;
    try{
      const rule=view?.rule||((payload.meta.category===2||/^Gomoku\b/i.test(payload.meta.rule))?'standard':'renju');if(['free','standard','renju'].includes(rule))state.rule=rule;
      openLibBook(book,(payload.meta.black+' — '+payload.meta.white+' · '+(payload.meta.year||'')).slice(0,250));
      if(view){libLine=libPath(tail);selectLibNode(cursor,true);Object.assign(state,copyOutcome(view.outcome));replayEndState=copyOutcome(view.endOutcome);state.showNumbers=!!view.showNumbers;if([BLACK,WHITE].includes(view.turn)&&view.turn===libRecord(libPath(cursor)).turn)state.turn=view.turn;}
      state.aiPaused=!!state.aiMask;state.thinking=false;localGameContext={...ref,book,view:localCurrentView()};localGameOwners.set(book,localGameContext);codeDirty=false;hover=null;resetAnalyzer();syncUI();updateCodeBox(true);draw();
    }finally{localLibraryLoading=false;}
    queueLocalLibrarySave();syncLocalLibraryButton();draw();toast('已载入本地棋谱 · AI保持暂停',2600);return true;
  }
  function saveActiveLocalLibrary(){
    if(localTreeContext&&localLibraryUI){localLibraryUI.exportFile(localTreeContext.datasetId).catch(e=>toast(e.message,5000));return true;}
    if(!localGameContext||localGameContext.book!==libBook||!localLibraryUI)return false;
    const id=localGameContext.datasetId;localLibraryUI.exportFile(id).then(()=>toast('已保存完整LIB · 原有分支与各局修改均已保留',3000)).catch(e=>toast('整库未保存：'+e.message,5000));return true;
  }
  function initializeLocalLibrary(){
    if(!window.WZQLocalLibrary)return;
    localLibraryUI=WZQLocalLibrary.create({persistActive:queueLocalLibrarySave,beginLoad:beginLocalGameLoad,restoreToken:localLoadToken,apply:applyLocalCatalogGame,applyTree:applyLocalCatalogTree,focusBoard:()=>{canvas.focus?.({preventScroll:true});draw();},warn:m=>toast(m,4500)});
    $('renjuOnline').addEventListener('click',openRenjuNet);
    localLibraryUI.boot().catch(e=>toast('本地棋谱库：'+e.message,4500));
  }

  function applyLocalCatalogTree(payload,ref,token,automatic=false){
    if(token.mode!==state.mode||token.book!==libBook||(!automatic&&token.version!==state.version)||automatic&&(token.interaction!==localInteractionEpoch||token.record!==JSON.stringify(state.history)||token.turn!==state.turn||token.rule!==state.rule))return false;
    const book=RenLibReader.parse(payload.bytes);for(const [path,id]of payload.mapping)localResolvePath(book,path)._catalogNode=id;
    const cursor=localResolvePath(book,payload.cursor);queueLocalLibrarySave();localLibraryLoading=true;
    try{localTreeContext=null;localGameContext=null;openLibBook(book,'整库分支 · '+payload.games.toLocaleString()+' 场相关对局');selectLibNode(cursor);localTreeContext={datasetId:ref.datasetId,node:payload.node,meta:payload.meta};state.aiPaused=!!state.aiMask;state.thinking=false;resetAnalyzer();syncUI();draw();}finally{localLibraryLoading=false;}
    queueLocalLibrarySave();syncLocalLibraryButton();toast('整库分支已显示 · 点候选点继续，右键回退；搜索可选',3000);return true;
  }
  function followLocalTreeNode(node,options={}){
    if(!localTreeContext||localLibraryLoading||!Number.isInteger(node?._catalogNode))return false;
    if(localTreeBusy)return true;const request=++localTreeRequest;localTreeBusy=true;draw();localLibraryUI.browseTree(node._catalogNode,localTreeContext.datasetId,null,false,options).finally(()=>{if(request===localTreeRequest){localTreeBusy=false;syncReplayControls();draw();}});return true;
  }
  function beginLocalTreeStudy(){
    if(!localTreeContext)return;
    const ctx=localTreeContext,source=ctx.meta||{},path=libPath(libCursor),prior=localLibraryUI.studyEdit?.(ctx.datasetId,ctx.node),book=prior?RenLibReader.parse(prior.bytes):RenLibReader.fromRecord([],BLACK);if(!prior)book.root.comment=libBook.root.comment;let parent=book.root;
    for(const old of path){const found=prior&&parent.children.find(n=>n.i===old.i&&n.isMove===old.isMove);if(found){parent=found;continue;}const node={...old,id:book.nodes.length,parent,children:[]};delete node._catalogNode;parent.children.push(node);book.nodes.push(node);parent=node;}
    const meta=prior?.meta||{key:'study:'+ctx.node,black:source.black||'自主研究',white:source.white||'',event:'自主研究 · 整库分支',year:source.year||0,rule:source.rule||ruleName(state.rule),category:source.category||0,playable:true};
    localTreeContext=null;libBook=book;libCursor=parent;libLine=libPath(parent);book.name='自主研究 · 原始整库保留';localGameContext={datasetId:ctx.datasetId,meta,book,view:localCurrentView()};localGameOwners.set(book,localGameContext);localLibraryUI.remember(localGameContext).catch(()=>{});queueLocalLibrarySave();syncLibUI();toast('已建立独立研究路线 · 原库全部分支保留',2800);
  }

  async function openRenjuNet(){
    const id='330b74225db3b1cb50cdfb794dff4d48846201c9af923232a1b678a714567f75',dialog=$('renjuDownload'),meter=$('renjuMeter'),info=$('renjuInfo');
    if(dialog.open)return;
    const controller=new AbortController(),signal=controller.signal;
    dialog.onclose=()=>controller.abort();
    $('renjuCancel').textContent='取消';
    info.textContent='正在检查本机缓存…';
    meter.hidden=false;meter.removeAttribute('value');dialog.showModal();
    try{
      const cached=await localLibraryUI.store.get('files',id).catch(()=>null);
      signal.throwIfAborted();
      let file=cached?.file;
      if(!file){
        info.textContent='正在下载终局注释版 · 56.8 MB';
        const res=await fetch('./renjunet-26.lib',{signal});
        if(!res.ok)throw Error('下载失败 HTTP '+res.status);
        const reader=res.body.getReader(),chunks=[];
        meter.value=0;
        for(;;){
          const {done,value}=await reader.read();
          if(done)break;
          chunks.push(value);meter.value+=value.length;
          info.textContent='正在下载 · '+(meter.value/1e6).toFixed(1)+' / 56.8 MB';
        }
        file=new File(chunks,'RenjuNet标准26开局_终局注释版.lib');
      }
      signal.throwIfAborted();
      if(!dialog.open)return;
      dialog.close();
      $('localLibraryFamily').value='renju';
      await localLibraryUI.importFile(file,id,!cached);
    }catch(e){
      if(signal.aborted)return;
      meter.hidden=true;info.textContent='无法载入棋谱，请检查网络后重试。'+e.message;
      $('renjuCancel').textContent='关闭';
    }
  }
