const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const {harness,drain}=require('./ai-controls.cjs'),reader=require('../scripts/renlib-reader');
const source=fs.readFileSync('wzq.html','utf8');
function setup(store=new Map(),quizBank=[{id:'one',group:'g',setup:[],side:'b',answer:[]}],seedBook=null){
 const h=harness(),c=h.c,old=c.$;c.$=id=>{const el=old(id);el.showModal=function(){this.open=true;};el.close=function(){this.open=false;};return el;};
 c.localStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 c.QUIZ_BANK=quizBank;c.fillQuizPickers=()=>{};c.updateQuizInfo=()=>{};
 c.loadQuiz=()=>c.resetReplay();
 const a=source.indexOf('  /* ---------------- 局面保存与清空恢复'),z=source.indexOf('  function encodeLegacyPositionCode()',a);
 vm.runInContext(source.slice(a,z),c);c.initializePositionStorage();h.store=store;
 const bind=source.indexOf("  $('libComment').addEventListener('focus'");
 vm.runInContext(source.slice(bind,source.indexOf("  $('libEditNote').addEventListener",bind)),c);
 if(!store.size)c.openLibBook(seedBook||reader.parse(fs.readFileSync('tests/fixtures/web-full-audit-20261209.lib')),'注释检查.lib');
 h.node=text=>h.get('libBook.nodes.find(n=>n.boardText==='+JSON.stringify(text)+')');
 h.edit=(text,event={inputType:'insertText'})=>{h.dom.libComment.value=text;return h.events['libComment:input'](event);};
 h.focus=()=>h.events['libComment:focus']();h.blur=()=>h.events['libComment:blur']();
 h.compose=(start,end=start)=>{h.dom.libComment.selectionStart=start;h.dom.libComment.selectionEnd=end;h.events['libComment:compositionstart']();};
 h.finish=data=>h.events['libComment:compositionend']({data});
 return h;
}
module.exports={setup};
if(require.main===module)(async()=>{
 const h=setup(),c=h.c;c.selectLibNode(h.node('乙'));c.beginInlineComment();
 assert.equal(h.edit('分支乙：第一行\n中文第二行'),true);
 // A theme, engine-status or setting refresh changes the board generation,
 // but must not disable editing the very same node while the field has focus.
 c.state.version++;c.syncLibUI();
 assert.equal(h.edit('分支乙：设置切换后继续输入'),true,'same-node settings/engine refresh must not drop input');
 c.selectLibNode(h.node('丙'));assert.equal(h.edit('迟到的旧分支输入'),false);
 assert.equal(h.node('乙').comment,'分支乙：设置切换后继续输入');
 assert.equal(h.node('丙').comment,'回放新增分支\n中文注释与棋盘标记恢复检查。');
 // Clicking the canvas may keep the field focused: a genuine new keystroke
 // rebinds it to the visible node without accepting a late old input event.
 h.events['libComment:beforeinput']({inputType:'insertText'});assert.equal(h.edit('丙：保持焦点后的新输入'),true);assert.equal(h.node('丙').comment,'丙：保持焦点后的新输入');
 // Every edit is attached immediately; blur and page-exit persistence must
 // include it even when the debounced storage timer has not fired.
 h.focus();h.edit('分支丙\n单独保存');h.blur();const restored=setup(new Map(h.store));
 assert.equal(restored.node('乙').comment,'分支乙：设置切换后继续输入');assert.equal(restored.node('丙').comment,'分支丙\n单独保存');
 c.jumpReplay(0);h.focus();h.edit('整谱说明\n根节点注释');c.savePositionNow();const exitReload=setup(new Map(h.store));assert.equal(exitReload.get('libCursor.comment'),'整谱说明\n根节点注释');
 for(let pos=0;pos<=3;pos++){c.selectLibNode(h.node('乙'));c.jumpReplay(pos);const node=h.get('libCursor');h.focus();h.edit('回放节点 '+pos);c.jumpReplay(0);assert.equal(node.comment,'回放节点 '+pos);}
 // An IME refresh must neither erase the draft nor invalidate its owner.
 c.selectLibNode(h.node('乙'));h.focus();h.edit('前后');h.compose(1);h.edit('前zhong后',{isComposing:true,inputType:'insertCompositionText'});
 c.state.version++;c.syncLibUI();assert.equal(h.dom.libComment.value,'前zhong后');h.dom.libComment.value='前中文后';h.finish('中文');assert.equal(h.node('乙').comment,'前中文后');
 // If a replay action wins the race with compositionend, route the confirmed
 // Chinese text to the original node using its original selection range.
 h.compose(1,3);h.edit('前xin后',{isComposing:true,inputType:'insertCompositionText'});c.selectLibNode(h.node('丙'));const sibling=h.node('丙').comment;h.blur();h.focus();h.finish('新注释');
 assert.equal(h.node('乙').comment,'前新注释后');assert.equal(h.node('丙').comment,sibling);
 assert.equal(h.edit('迟到的合成输入',{inputType:'insertFromComposition'}),false);assert.equal(h.node('丙').comment,sibling);
 assert.equal(h.edit('丙的新输入'),true);h.blur();const imeReload=setup(new Map(h.store));assert.equal(imeReload.node('乙').comment,'前新注释后');assert.equal(imeReload.node('丙').comment,'丙的新输入');
 // A replaced tree and a puzzle cannot receive any late old composition.
 c.selectLibNode(h.node('乙'));h.focus();h.compose(0);h.edit('待确认',{isComposing:true});c.openLibBook(reader.fromRecord([{i:112,color:1}],2),'新棋谱.lib');h.finish('旧书中文');assert.equal(h.get('libCursor.comment'),'');
 h.focus();h.compose(0);h.edit('题外注释',{isComposing:true});h.mode('quiz');h.finish('迟到题外注释');assert.equal(h.get('libBook'),null);
 // Clearing a comment is a saved edit, not a fallback to its previous value.
 const empty=setup();empty.c.selectLibNode(empty.node('乙'));empty.focus();empty.edit('');empty.blur();assert.equal(setup(new Map(empty.store)).node('乙').comment,'');
 for(const text of ['无效\0注释','无效\b注释','无效\ud800']){empty.dom.libComment.value=text;empty.focus();assert.equal(empty.edit(text),false);assert.equal(empty.node('乙').comment,'');}
 empty.focus();assert.equal(empty.edit('第一行\r\n第二行\r第三行'),true);assert.equal(empty.node('乙').comment,'第一行\n第二行\n第三行');
 // The marker dialog cannot overwrite independently saved text with a stale
 // hidden copy. Text, label and star remain separate fields in the download.
 empty.c.openLibNoteEditor();empty.c.writeInlineComment({book:empty.get('libBook'),node:empty.node('乙')},'标记前后注释不变');empty.dom.libNoteLabel.value='甲';empty.dom.libNoteMark.checked=true;assert.equal(empty.c.applyLibNotes(),true);assert.equal(empty.node('甲').comment,'标记前后注释不变');
 const round=reader.parse(empty.c.exportLibraryBytes()),marked=round.nodes.find(n=>n.boardText==='甲');assert.equal(marked.comment,'标记前后注释不变');assert.equal(marked.mark,true);assert.equal(round.stats.nodes,1372);
 const original=reader.parse(fs.readFileSync('tests/fixtures/web-full-audit-20261209.lib'));
 round.nodes.forEach((n,i)=>{const old=original.nodes[i];assert.equal(n.i,old.i);assert.equal(n.isMove,old.isMove);assert.equal(n.children.length,old.children.length);if(old.boardText!=='乙'){assert.equal(n.comment,old.comment);assert.equal(n.boardText,old.boardText);assert.equal(n.mark,old.mark);}});
 // Focusing an editable note cancels a pending AI and clears analysis marks.
 const late=setup();late.c.changeAIControl(3,false);for(let i=0;i<10&&!late.requests.length;i++)late.tick();const req=late.requests.at(-1);assert.ok(req);late.focus();late.edit('思考中写注释');const history=JSON.stringify(late.c.state.history);req.resolve({x:0,y:0});await drain();assert.equal(JSON.stringify(late.c.state.history),history);assert.equal(late.c.scanMarks,null);assert.equal(late.c.hintCell,null);
 console.log('PASS: real focus/input/blur/composition handlers; same-node settings refresh, sibling and every replay cursor, exit/refresh persistence, IME replay race and late input isolation, replacement/quiz isolation, deletion/invalid text, independent markers, full-tree .lib round-trip and stale AI rejection');
})().catch(e=>{console.error(e);process.exitCode=1;});
