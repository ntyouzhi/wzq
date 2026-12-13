const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),Reader=require('../scripts/renlib-reader');
const html=fs.readFileSync('wzq.html','utf8');
const page=Buffer.from(html.match(/id="lessonSource"[^>]*>"([^"]+)"/)[1],'base64').toString();
const js=page.match(/<script>([\s\S]*?)<\/script>/)[1];
const fields=new Map();
function element(id){
  if(!fields.has(id))fields.set(id,{value:'',selectedIndex:0,style:{},classList:{contains:()=>id==='#viewRec',toggle(){},add(){},remove(){}},querySelectorAll:()=>[],addEventListener(){},replaceChildren(...items){this.items=items},add(){},focus(){}});
  return fields.get(id);
}
let now=100000,position;
class Clock extends Date{static now(){return now}}
const ctx={window:{},Date:Clock,document:{querySelector:element},parent:{startLessonStudy(seq,turn){position={seq,turn}}},TextDecoder,TextEncoder,Option:class{},performance,requestAnimationFrame:()=>1,cancelAnimationFrame(){},setTimeout(){},clearTimeout(){},console};
vm.createContext(ctx);
function run(x){return vm.runInContext(x,ctx)}
function part(a,b){const start=js.indexOf(a),end=js.indexOf(b,start);assert.ok(start>=0&&end>start,a);return js.slice(start,end)}
run("const $=s=>document.querySelector(s);let recDown=null;function fitAll(){}function toast(){}function syncToolUI(){}function playStoneSound(){}function clockNowStr(){return '00:00:00'}function ymd(){return '2026-12-13'}function ptLabel(x,y){return x+','+y}");
run(part('const CORE_EV','function openEventModal()'));
run(part('const rec = {','function recRepaint()')+'function recRepaint(){}');
run(part('function recPlace(','function recClearMarks('));
run(part('function buildIWZQ()','function previewRec()'));
run(part('const RenLibCoreForLesson=','/* 启动 */'));
run('player.paint=()=>{};player.syncUI=()=>{}');
const book=Reader.fromRecord([{i:112,color:1},{i:97,color:2}],1);
const first=book.root.children[0];
first.children.push({...first.children[0],i:224,comment:'UNSEEN_PRIVATE_NOTE'});
ctx.bytes=Reader.serialize(book);
run('const core=RenLibCoreForLesson;const {root}=lazyLessonBook(bytes,indexLessonBook(bytes,core.row),core);lessonLib={root,node:root,name:"secret.lib"};visit(runToFork(root))');
assert.equal(run('rec.st.pos'),1);
assert.equal(run('branches(lessonLib.node).length'),2);
now+=2250;
run('recPlace(7,6)');
assert.equal(run('rec.st.pos'),2);
run("$('#study').onclick()");
assert.equal(position.seq.length,2);
assert.equal(position.turn,0);
now+=120000;
run('window.lessonSession.resume();recUndo();recPlace(3,4)');
const course=run('buildIWZQ()'),events=JSON.parse(course).events;
assert.equal(events.at(-1).t,2.25);
assert.doesNotMatch(course,/UNSEEN|secret\.lib|children|boardText|"x": 14/);
run('closeLib();player.events=parseIWZQ(buildIWZQ(),"test.iwzq").events;player.rebuild(3)');
assert.equal(run('player.st.pos'),2);
assert.equal(run('player.st.last.x'),3);
assert.equal(run('player.st.last.color'),1);
element('#viewRec').classList.contains=()=>false;
run('player.t=1;player.duration=5;player.play();window.lessonSession.suspend()');
assert.equal(run('player.playing'),false);
run('window.lessonSession.resume()');
assert.equal(run('player.playing'),true);assert.equal(run('player.t'),1);
run('player.pause();window.lessonSession.suspend();window.lessonSession.resume()');
assert.equal(run('player.playing'),false);
console.log('PASS: lesson LIB branches, visible-only export, replay without source file, recording clock and playback pause/resume');
