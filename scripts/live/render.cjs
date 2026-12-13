const fs=require('fs');
const read=f=>fs.readFileSync('scripts/'+f,'utf8');
module.exports=function render(html,version,admin=false){
  let panel=read('live/panel.html'),ui=read('live/app.js'),worker=read('live/worker.js');
  if(!admin){
    panel=panel.replace(/<section id="dbAdd"[\s\S]*?<\/section>/,'').replace(/<button id="dbTabAdd">.*?<\/button>/,'');
    ui=ui.replace(/<button id="dbNew">.*?<\/button>/,'')
      .replace(",entry=$('dbEntry')",'').replace(',stored,revision=0','')
      .replace("text('dbEntryMsg',s);",'').replace("'Add',",'').replace(",'Add'",'')
      .replace(/^    \$\('dbBrowse'\).*?\n/m,'')
      .replace(/    if\(t==='Add'\).*\n    else if\(result\)/,'    if(result)')
      .replace(/      if\(dialog.open&&tab==='Add'\)[\s\S]*?(?=    \}else if\(d.type==='page'\))/,'')
      .replace(/    \}else if\(d.type==='batch'\)[\s\S]*?(?=  bind\('renjuOnline')/,'    }\n  }\n')
      .replace("bind('dbNew',()=>show('Add'));",'');
    worker=worker.replace(/    if\(type==='names'\)[\s\S]*?else if\(type==='search'\)/,"    if(type==='search')")
      .replace(/    \}else if\(type==='batch'\)[\s\S]*?(?=  \}catch\(e\))/,'    }\n');
  }
  const search="function createSearch(baseURL,postMessage){\nconst version='"+version+"';\n"+read('live/core.js')+'\n'+worker+'\n}\n';
  if(admin)ui=ui.replace('function setupLive(){',()=> 'function setupLive(){\n'+require('./policy.cjs').toString());
  const openings=read('renju-openings.cjs').split('module.exports=')[0];
  return html.replace(/<!-- LIVE_PANEL -->[\s\S]*?<!-- END_LIVE_PANEL -->/,()=> '<!-- LIVE_PANEL -->\n'+panel+'<!-- END_LIVE_PANEL -->')
    .replace(/  \/\* LIVE_APP \*\/[\s\S]*?  \/\* END_LIVE_APP \*\//,()=> '  /* LIVE_APP */\n  var livePaint=(()=>{\n'+openings+search+ui+'\nreturn setupLive();})();\n  /* END_LIVE_APP */');
};
