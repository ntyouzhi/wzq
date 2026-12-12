const version=location.search;
let db,meta,matches=[],last,queues={},recent=-1;
async function load(name){
  const r=await fetch(name+'.bin'+version);
  if(!r.ok)throw Error('数据请求失败 '+r.status);
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip')));
}
function ready(name){
  if(!queues[name])queues[name]=load(name).then(async r=>{
    if(name==='moves')db=database(new Uint8Array(await r.arrayBuffer()));
    else meta=await r.json();
  }).catch(e=>{delete queues[name];throw e});
  return queues[name];
}
function describe(hit){
  const k=hit>>3,[id,b,w,e,year,r,o,round,start,end,date,comment,source]=meta.data[k],t=meta.text;
  return {id,hit,black:t[b],white:t[w],event:t[e],year,rule:t[r],opening:t[o],round:t[round],start:t[start],end:t[end],date,comment,source,
    result:['黑胜','和棋','白胜','未知'][db.score(k)],length:db.line(k).length};
}

function filters(f){
  if(!Object.values(f).some(Boolean))return ()=>true;
  const keys=Object.fromEntries(['player','event','rule','opening'].map(a=>[a,f[a]?new Set(meta.text.flatMap((s,i)=>s.toLowerCase().includes(f[a].toLowerCase())?[i]:[])):null]));
  return k=>{
    const [,b,w,e,y,r,o]=meta.data[k];
    return (!keys.player||keys.player.has(b)||keys.player.has(w))&&(!keys.event||keys.event.has(e))&&(!keys.rule||keys.rule.has(r))&&(!keys.opening||keys.opening.has(o))&&(!f.from||y>=+f.from)&&(!f.to||y&&y<=+f.to);
  };
}
onmessage=async({data:q})=>{
  const {serial,type}=q,send=x=>postMessage({serial,type,...x});
  try{
    if(type==='search')recent=serial;
    await ready('moves');
    if(type!=='search'||Object.values(q.filters||{}).some(Boolean))await ready('games');
    if(type==='names'){
      const values=col=>[...new Set(meta.data.map(r=>meta.text[r[col]]))];
      send({lists:{dbNames:[...new Set([...values(1),...values(2)])],dbEvents:values(3),dbRules:values(5)}});
    }else if(type==='search'){
      if(recent!==serial)return;
      const r=db.search(q,filters(q.filters));
      matches=r.hits;last=q.moves.length;
      send({rows:r.rows,total:matches.length,results:r.results});
    }else if(type==='page'){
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
