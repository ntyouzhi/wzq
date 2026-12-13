// Coordinates are 0..224, with A1 at zero. Each match contributes exactly once.
const maps=Array.from({length:8},(_,k)=>Uint8Array.from({length:225},(_,i)=>{
  let x=i%15,y=Math.floor(i/15);
  if(k&1)x=14-x;
  if(k&2)y=14-y;
  return k&4?x*15+y:y*15+x;
}));
const point=i=>String.fromCharCode(65+i%15)+(Math.floor(i/15)+1);
const notation=m=>Array.from(m,point).join('');
function parseMoves(text){
  const s=String(text||'').replace(/\s/g,'').toUpperCase();
  if(!/^(?:[A-O](?:1[0-5]|[1-9])){1,225}$/.test(s))throw Error('请用 A1 至 O15 的连续坐标');
  const moves=s.match(/[A-O]\d+/g).map(p=>p.charCodeAt(0)-65+15*(+p.slice(1)-1));
  if(new Set(moves).size!==moves.length)throw Error('棋谱有重复落点');
  return moves;
}
function canonical(moves){
  return maps.map(t=>String.fromCharCode(...Array.from(moves,i=>t[i]))).sort()[0];
}
function database(bytes){
  const offsets=[];
  for(let i=0;i<bytes.length;i+=2+bytes[i]){
    if(!bytes[i]||i+2+bytes[i]>bytes.length)throw Error('走法包不完整');
    offsets.push(i);
  }
  const line=k=>bytes.subarray(offsets[k]+2,offsets[k]+2+bytes[offsets[k]]);
  function search({moves,strict=false},allow=()=>true){
    const n=moves.length,mask=new Uint8Array(225),hits=[],next=new Map();
    moves.forEach((i,j)=>mask[i]=strict?j+1:1+j%2);
    const results=[0,0,0,0];
    for(let k=0;k<offsets.length;k++){
      const p=offsets[k],len=bytes[p];
      if(len<n||!allow(k))continue;
      outer:for(let a=0;a<8;a++){
        const t=maps[a];
        for(let j=0;j<n;j++)if(mask[t[bytes[p+2+j]]]!== (strict?j+1:1+j%2))continue outer;
        const i=n===len?-1:t[bytes[p+2+n]],r=bytes[p+1];
        hits.push(k*8+a);results[r]++;
        if(!next.has(i))next.set(i,{i,count:0,scores:[0,0,0,0]});
        const row=next.get(i);row.count++;row.scores[r]++;
        break;
      }
    }
    return {hits,results,rows:[...next.values()].sort((a,b)=>b.count-a.count||a.i-b.i)};
  }
  return {search,line,score:k=>bytes[offsets[k]+1],count:offsets.length};
}
function describeHit(db,meta,hit){
  const k=hit>>3,[id,b,w,e,year,r,o,round,start,end,date,comment,source,category,originalEvent,group,eventUrl,sourceUrl,board]=meta.data[k],t=meta.text;
  return {id,hit,black:t[b],white:t[w],event:t[e],category:t[category],originalEvent:t[originalEvent],group:t[group],eventUrl:t[eventUrl],sourceUrl:t[sourceUrl],board,year,rule:t[r],opening:t[o],round:t[round],start:t[start],end:t[end],date,comment,source,
    result:['黑胜','和棋','白胜','未知'][db.score(k)],length:db.line(k).length};
}

if(typeof module!=='undefined')module.exports={database,describeHit,maps,parseMoves,notation,canonical};
