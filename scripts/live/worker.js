
let openingData,openingQuery,db,meta,matches=[],last,queues={},recent=-1;
async function load(name){
  const r=await fetch(new URL(name+'.bin?v='+version,baseURL));
  if(!r.ok)throw Error('数据请求失败 '+r.status);
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip')));
}
function ready(name){
  if(!queues[name])queues[name]=load(name).then(async r=>{
    if(name==='moves')db=database(new Uint8Array(await r.arrayBuffer()));
    else if(name==='openings')openingData=await r.json();
    else meta=await r.json();
  }).catch(e=>{delete queues[name];throw e});
  return queues[name];
}
const describe=hit=>describeHit(db,meta,hit);
function filters(f){
  if(!Object.values(f).some(Boolean))return ()=>true;
  const keys=Object.fromEntries(['player','event','category','rule','opening'].map(a=>[a,f[a]?new Set(meta.text.flatMap((s,i)=>(f.exact?.includes(a)?(s===f[a]||a==='player'&&s.split(' / ').includes(f[a])):s.toLowerCase().includes(f[a].toLowerCase()))?[i]:[])):null]));
  return k=>{
    const row=meta.data[k],[,b,w,e,y,r,o]=row;
    return (!keys.player||keys.player.has(b)||keys.player.has(w))&&(!keys.event||keys.event.has(e)||keys.event.has(row[14])||keys.event.has(row[15]))&&(!keys.category||keys.category.has(row[13]))&&(!keys.rule||keys.rule.has(r))&&(!keys.opening||keys.opening.has(o))&&(!f.from||y>=+f.from)&&(!f.to||y&&y<=+f.to);
  };
}
return async({data:q})=>{
  const {serial,type}=q,send=x=>postMessage({serial,type,...x});
  try{
    if(type==='choices'){
      await ready('games');
      const {from,to,category,event}=q.selection,years=new Set(),categories=new Set(),events=new Set(),players=new Set(),openings=new Set(),rules=new Set();
      const t=meta.text,term=event.toLowerCase(),ordered=items=>[...items].filter(Boolean).sort(new Intl.Collator('zh-CN',{numeric:true}).compare);
      for(const row of meta.data){
        const [,b,w,e,y,r,o]=row,c=t[row[13]];
        if(y)years.add(y);
        if(from&&y<+from||to&&(!y||y>+to))continue;
        categories.add(c);
        if(category&&category!==c)continue;
        events.add(t[e]);
        if(term&&![e,row[14],row[15]].some(i=>(t[i]||'').toLowerCase().includes(term)))continue;
        players.add(t[b]);players.add(t[w]);openings.add(t[o]);rules.add(t[r]);
      }
      send({years:[...years].sort((a,b)=>b-a),categories:ordered(categories),events:ordered(events),players:ordered(players),openings:ordered(openings),rules:ordered(rules)});
      return;
    }
    if(type==='warm'){
      // Share the in-flight downloads with later searches. Only foreground requests report errors.
      await Promise.allSettled(['openings','moves','games'].map(ready));
      return;
    }
    if(type==='search'){
      recent=serial;
      if(q.quick&&q.moves.length===3&&!Object.values(q.filters||{}).some(Boolean)&&(!db||openingData)){
        try{const small=ready('openings');await (queues.moves?Promise.any([small,queues.moves]):small)}catch{/* Older deployments can still use the full database. */}
        if(recent!==serial)return;
        const record=openingData?.positions[[...q.moves,+!!q.strict].join(',')];
        if(record){
          const [results,rows,hits]=record;
          openingQuery=q;matches=[];last=3;
          send({results,total:results.reduce((a,b)=>a+b,0),
            rows:rows.map(([i,count,...scores])=>({i,count,scores})),
            games:hits.map(hit=>({...openingData.games[hit>>3],hit}))});
          return;
        }
      }
    }
    const needGames=!['search','advance','previous'].includes(type)||Object.values(q.filters||{}).some(Boolean);
    if(needGames)await Promise.all([ready('moves'),ready('games')]);
    else await ready('moves');
    if(type==='names'){
      const values=col=>[...new Set(meta.data.map(r=>meta.text[r[col]]))];
      send({lists:{dbNames:[...new Set([...values(1),...values(2)])],dbEvents:values(3),dbRules:values(5)}});
    }else if(type==='search'){
      if(recent!==serial)return;
      const r=db.search(q,filters(q.filters));
      openingQuery=null;matches=r.hits;last=q.moves.length;
      const sample=matches.slice(0,4);
      send({rows:r.rows,total:matches.length,results:r.results,games:q.withNames&&meta?sample.map(describe):undefined});
      if(q.withNames&&!meta&&sample.length){
        try{
          await ready('games');
          if(recent===serial)send({type:'info',games:sample.map(describe)});
        }catch(e){if(recent===serial)send({type:'info',error:e.message})}
      }
    }else if(type==='previous'){
      const moves=q.moves.slice(),allow=filters(q.filters);
      while(moves.length){
        moves.pop();
        if(q.openingFloor&&moves.length<3)break;
        if(!moves.length||db.search({moves,strict:q.strict},allow).rows.filter(r=>r.i>=0).length>1)break;
      }
      send({cursor:moves.length});
    }else if(type==='advance'){
      // A transposition may add games at any later ply. Re-query each position.
      const moves=q.moves.slice(),path=[],allow=filters(q.filters);
      let terminal=false;
      while(moves.length<=225){
        const choices=db.search({moves,strict:q.strict},allow).rows.filter(r=>r.i>=0);
        const chosen=!path.length&&choices.length>1?choices.find(r=>r.i===q.first):null;
        if(!chosen&&choices.length!==1){terminal=!choices.length;break}
        const i=(chosen||choices[0]).i;
        if(moves.includes(i))throw Error('实战路线包含重复坐标');
        moves.push(i);path.push(i);
      }
      send({path,terminal});
    }else if(type==='page'){
      if(openingQuery){matches=db.search(openingQuery).hits;openingQuery=null}
      const hits=q.next==null?matches:matches.filter(h=>(maps[h&7][db.line(h>>3)[last]]??-1)===q.next);
      const rank=(cols,year=false)=>{
        const counts=new Map();
        for(const h of hits)for(const col of cols){
          const v=meta.data[h>>3][col],name=year?v:meta.text[v];
          if(name)counts.set(name,(counts.get(name)||0)+1);
        }
        return [...counts].sort((a,b)=>year?b[0]-a[0]:b[1]-a[1]).slice(0,5).map(([key,n])=>key+' ('+n+')').join('、');
      };
      const trends=['棋手 · '+rank([1,2]),'赛事 · '+rank([3]),'开局 · '+rank([6]),'近年 · '+rank([4],true)].join('\n');
      send({trends,total:hits.length,list:hits.slice(q.offset,q.offset+30).map(describe)});
    }else if(type==='game'){
      send({game:describe(q.hit),moves:Array.from(db.line(q.hit>>3),i=>maps[q.hit&7][i])});
    }else if(type==='batch'){
      const index=new Map(),errors=[];
      q.lines.forEach((m,i)=>{const key=canonical(m);if(index.has(key))errors.push('第 '+(i+1)+' 行与第 '+index.get(key)+' 行重复');else index.set(key,i+1)});
      const lengths=new Set(q.lines.map(m=>m.length));
      for(let k=0;k<db.count;k++){
        const line=db.line(k);if(!lengths.has(line.length))continue;
        const row=index.get(canonical(line));if(row)errors.push('第 '+row+' 行已有实战 '+meta.data[k][0]);
      }
      send({errors,revision:q.revision});
    }else if(type==='duplicate'){
      const key=canonical(q.moves);
      for(let k=0;k<db.count;k++)if(db.line(k).length===q.moves.length&&canonical(db.line(k))===key)return send({game:describe(k*8)});
      send({game:null});
    }
  }catch(e){send({error:e.message})}
};
