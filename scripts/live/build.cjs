const fs=require('fs'),zlib=require('zlib'),crypto=require('crypto');
const {classify}=require('../renju-openings.cjs');
const {canonical,parseMoves,database,describeHit}=require('./core');
const dest='pages-release/live/';
fs.mkdirSync(dest,{recursive:true});
const hashes={
  "moves.bin": "353715bf1171762a29b302bb4668e889ea44bc33ebd6ff58508017deb0576ea2",
  "games.bin": "8be86b6286b049d34f883baf1d4e97c45ab2469b2a264f1b086ca1b54486662b"
};
function base(name){
  const b=fs.readFileSync('database/base/'+name);
  if(crypto.createHash('sha256').update(b).digest('hex')!==hashes[name])throw Error('基础数据校验失败 '+name);
  return zlib.gunzipSync(b);
}
const raw=base('moves.bin'),games=database(raw),{text,data}=JSON.parse(base('games.bin'));
if(games.count!==110717||data.length!==games.count)throw Error('基础库对局数不符');
const ids=new Map(text.map((s,i)=>[s,i])),chunks=[raw],known=new Set(),keys=new Set(data.map(row=>row[0]));
const submissions=fs.readdirSync('database/inbox').sort().filter(x=>x.endsWith('.json'));
if(submissions.length){
  if(process.env.GITHUB_ACTIONS==='true' && process.env.GITHUB_ACTOR!=='ntyouzhi')throw Error('新增棋谱须由 ntyouzhi 审核并触发发布');
  for(let k=0;k<games.count;k++)known.add(canonical(games.line(k)));
}
const intern=s=>{s=String(s||'');if(!ids.has(s)){ids.set(s,text.length);text.push(s)}return ids.get(s)};
function add(m,moves){
  const reason=require('./policy.cjs')(m.rule,['1-0','1/2-1/2','0-1','*'][m.result],moves.length);
  if(reason)throw Error(m.id+' '+reason);
  if(!moves.length||moves.length>225||moves.some(i=>i<0||i>=225)||new Set(moves).size!==moves.length)throw Error('非法走法 '+m.id);
  if(keys.has(m.id))throw Error('重复编号 '+m.id);
  keys.add(m.id);
  const key=canonical(moves);
  if(known.has(key))throw Error('已有相同棋谱或旋转镜像 '+m.id);
  known.add(key);
  chunks.push(Buffer.from([moves.length,m.result,...moves]));
  data.push([m.id,intern(m.black),intern(m.white),intern(m.event),m.year,intern(m.rule),intern(m.opening),intern(m.round),intern(m.start),intern(m.end),m.date||'',m.comment||'',m.source||'RenjuNet',intern(m.category),intern(m.originalEvent),intern(m.group),intern(m.eventUrl)]);
}
for(const file of submissions){
  const input=JSON.parse(fs.readFileSync('database/inbox/'+file,'utf8').replace(/^\uFEFF/,''));
  for(const m of [].concat(input)){
    for(const field of ['id','black','white','rule','event','moves','result'])if(typeof m[field]!=='string'||!m[field].trim())throw Error(file+' 缺少 '+field);
    for(const field of ['comment','source','opening','date','category','originalEvent','group','eventUrl'])if(m[field]!=null&&typeof m[field]!=='string')throw Error(file+' 字段格式错误 '+field);
    const result=['1-0','1/2-1/2','0-1','*'].indexOf(m.result);
    if(result<0||!/^local-[\w-]+$/.test(m.id))throw Error(file+' 结果或编号无效');
    if(m.date&&(!/^\d{4}-\d\d-\d\d$/.test(m.date)||new Date(m.date).toISOString().slice(0,10)!==m.date))throw Error(file+' 日期无效');
    const moves=parseMoves(m.moves),op=classify(moves);
    add({...m,year:Number(m.year||m.date?.slice(0,4))||0,start:m.eventStart,end:m.eventEnd,
      source:m.source||'手工录入',opening:op?op.code+' '+op.name:m.opening||'其他',result},moves);
  }
}
const digest=crypto.createHash('sha256');
function pack(name,b){
  const zipped=zlib.gzipSync(b,{level:8});
  digest.update(zipped);fs.writeFileSync(dest+name,zipped);
  console.log(name,zipped.length);
}
const all=Buffer.concat(chunks);
pack('moves.bin',all);
pack('games.bin',Buffer.from(JSON.stringify({text,data})));
// Keep every orientation: symmetric openings can break ties differently in search().
const db=database(all),index={positions:{},games:{}};
for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
  if(!dx&&!dy)continue;
  for(let x=-2;x<=2;x++)for(let y=-2;y<=2;y++){
    const moves=[112,112+dx+15*dy,112+x+15*y];
    if(!classify(moves))continue;
    for(const strict of [false,true]){
      const {hits,results,rows}=db.search({moves,strict}),sample=hits.slice(0,4);
      index.positions[[...moves,+strict].join(',')]=[results,rows.map(r=>[r.i,r.count,...r.scores]),sample];
      for(const h of sample)index.games[h>>3]=describeHit(db,{text,data},h);
    }
  }
}
pack('openings.bin',Buffer.from(JSON.stringify(index)));
const version=digest.digest('hex').slice(0,16);
console.log('Games',data.length,version);
module.exports=version;
