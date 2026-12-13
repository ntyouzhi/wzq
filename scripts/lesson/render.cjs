const fs=require('fs');
const read=file=>fs.readFileSync('scripts/lesson/'+file,'utf8').replace(/^\uFEFF/,'');
module.exports=html=>{
  const core=fs.readFileSync('scripts/local-library-core.js','utf8');
  const decoder=core.slice(core.indexOf(' function payload('),core.indexOf(' function metadata('));
  if(!decoder.includes('function row('))throw Error('RenLib decoder unavailable');
  const tools="const RenLibCoreForLesson=(()=>{const fail=m=>{throw Error(m)};"+decoder+";return {row,payload,text,failSource:'const fail=m=>{throw Error(m)};'};})();";
  const grid=html.match(/<div class="transformGrid"[^>]*>([\s\S]*?)<\/div>/)?.[1];
  if(!grid||grid.match(/data-transform=/g)?.length!==9)throw Error('Missing transform controls');
  const page=read('classroom.html').replace('<!-- TRANSFORM_BUTTONS -->',grid.replaceAll('data-transform=', 'data-xf=')).replace('/* LESSON_CONTROLS */',()=>[tools,read('lib.js'),read('controls.js')].join('\n'));
  for(const [,js] of page.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(js);
  const source=Buffer.from(page).toString('base64');
  return html.replace(/<!-- CLASSROOM -->[\s\S]*?<!-- END_CLASSROOM -->/,()=>`<!-- CLASSROOM -->
<style>

.appHeader .topModeNav #modeSeg button{flex:1 1 0;min-width:0;padding-inline:2px}
@media(min-width:581px){.appHeader .topModeNav #modeSeg{width:clamp(238px,31vw,364px)}}
@media(min-width:581px) and (max-width:760px){.appHeader{grid-template-columns:auto minmax(0,1fr) auto;gap:4px}.appHeader .brand .sub{display:none}}
@media(max-width:580px) and (max-height:650px){body:not(.lessonStudy) .app{grid-template-rows:54px minmax(0,1fr) 10px}body:not(.lessonStudy) .appHeader{height:54px;grid-template-rows:26px 26px;grid-template-columns:1fr auto}body:not(.lessonStudy) .appHeader .brand{display:flex}body:not(.lessonStudy) .appHeader .headerRight{grid-column:2}body:not(.lessonStudy) .appHeader .topModeNav{grid-area:2/1/3/-1}.appHeader #modeSeg button{font-size:11px}}
#quizReview{grid-column:1/-1}
#quizBox .quizGrid #quizReview,#quizBox .quizGrid #quizSubmit{background:#126950;color:white;border-color:#126950}
body.quizBlind .analysisCard>:not(.cardHead),body.quizBlind #scoreHelpBtn,body.quizBlind #quizHint,body.quizBlind #quizReview,body:not(.quizBlind) #quizSubmit{display:none!important}
body.quizBlind .analysisCard:after{content:"独立作答中，交卷后可查看提示和研究变化。";font-size:12px;line-height:1.6}
body.quizBlind .winbar{visibility:hidden}

body.teaching #modeSeg button:not(#lessonMode){background:transparent;color:inherit;box-shadow:none}
body.teaching #modeSeg #lessonMode,#lessonTools button[aria-pressed=true],#lessonReturn{background:#126950;color:white;box-shadow:none}
body.teaching .app>main{visibility:hidden;grid-area:2/1}
.app>main .boardControls{height:28px;margin-top:5px!important}
@media(max-width:580px),(max-height:500px){.app>main .boardControls{height:24px;margin-top:3px!important}}
@media(max-width:580px){
  .app>main{grid-template-rows:min(100vw + 3px,55%) minmax(0,1fr);align-content:start}
  .app>main>aside{min-height:0;max-height:100%;overflow-y:auto;overscroll-behavior:contain}
}
#lessonFrame[hidden],#lessonTools[hidden],body.lessonStudy #modeSeg,body.lessonStudy #openRecord,body.lessonStudy #localLibraryBtn,body.teaching #engineLoadPanel{display:none!important}
#lessonFrame{grid-area:2/1;z-index:1;width:100%;height:100%;min-height:0;min-width:0;border:0;border-radius:10px}
#lessonTools{display:flex;gap:3px;align-items:center;justify-content:center}
#lessonTools button{border-radius:6px;border:1px solid #b8d4c8;cursor:pointer;padding:4px 7px;font-size:12px;white-space:nowrap}
#lessonTools button:not([aria-pressed=true]):not(#lessonReturn){background:#edf6f1;color:#214f40}
@media(max-width:960px){body.lessonStudy .topModeNav{width:100%;max-width:none}body.lessonStudy .appHeader{display:flex;justify-content:center}body.lessonStudy .appHeader>.brand,body.lessonStudy .headerRight{display:none}#lessonTools button{padding:4px;font-size:11px}}
</style>
<script id="lessonSource" type="application/json">"${source}"</script>
<!-- END_CLASSROOM -->`).replace(/  \/\* LESSON_HOST \*\/[\s\S]*?  \/\* END_LESSON_HOST \*\//,()=> '  /* LESSON_HOST */\n'+read('host.js')+'\n  /* END_LESSON_HOST */');
};
