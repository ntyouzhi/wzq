const fs=require('fs'),zlib=require('zlib'),crypto=require('crypto');
const {Catalog}=require('../local-library-core'),{classify}=require('../renju-openings.cjs');
const {canonical,parseMoves,notation}=require('./core');
const dest='pages-release/live/';
fs.mkdirSync(dest,{recursive:true});
const catalog=new Catalog(fs.readFileSync('renjunet-26.lib'));
const stats=catalog.scan();
const text=[],ids=new Map(),data=[],chunks=[],known=new Set(),keys=new Set();
const intern=s=>{s=String(s||'');if(!ids.has(s)){ids.set(s,text.length);text.push(s)}return ids.get(s)};
function add(m,moves,custom=false){
  if(!moves.length||moves.length>225||moves.some(i=>i<0||i>=225)||new Set(moves).size!==moves.length)throw Error('非法走法 '+m.id);
  if(keys.has(m.id))throw Error('重复编号 '+m.id);
  keys.add(m.id);
  const key=canonical(moves);
  if(custom&&known.has(key))throw Error('已有相同棋谱或旋转镜像 '+m.id);
  known.add(key);
  chunks.push(Buffer.from([moves.length,m.result,...moves]));
  data.push([m.id,intern(m.black),intern(m.white),intern(m.event),m.year,intern(m.rule),intern(m.opening),intern(m.round),intern(m.start),intern(m.end),m.date||'',m.comment||'',m.source||'RenjuNet']);
}
for(let k=0;k<catalog.records.length;k++){
  const m=catalog.detail(catalog.records[k]),moves=[];
  for(let n=catalog.columns[0][k];n;n=catalog.parents[n]){
    const p=catalog.positions[n];if(p)moves.push(15*(14-(p>>4))+(p&15)-1);
  }
  add({...m,id:m.key,result:({'1':0,'0.5':1,'0':2})[m.result]??3,round:m.attrs.round,comment:m.extra},moves.reverse());
}
if(data.length!==stats.playable)throw Error('对局数量不符');
for(const file of fs.readdirSync('database/inbox').sort().filter(x=>x.endsWith('.json'))){
  const input=JSON.parse(fs.readFileSync('database/inbox/'+file,'utf8').replace(/^\uFEFF/,''));
  for(const m of [].concat(input)){
    for(const field of ['id','black','white','rule','event','moves','result'])if(typeof m[field]!=='string'||!m[field].trim())throw Error(file+' 缺少 '+field);
    for(const field of ['comment','source','opening','date'])if(m[field]!=null&&typeof m[field]!=='string')throw Error(file+' 字段格式错误 '+field);
    const result=['1-0','1/2-1/2','0-1','*'].indexOf(m.result);
    if(result<0||!/^local-[\w-]+$/.test(m.id))throw Error(file+' 结果或编号无效');
    if(m.date&&(!/^\d{4}-\d\d-\d\d$/.test(m.date)||new Date(m.date).toISOString().slice(0,10)!==m.date))throw Error(file+' 日期无效');
    const moves=parseMoves(m.moves),op=classify(moves);
    add({...m,year:Number(m.date?.slice(0,4)||m.year)||0,start:m.eventStart,end:m.eventEnd,
      source:m.source||'手工录入',opening:op?op.code+' '+op.name:m.opening||'其他',result},moves,true);
  }
}
const digest=crypto.createHash('sha256');
function pack(name,b){
  const zipped=zlib.gzipSync(b,{level:8});
  digest.update(zipped);fs.writeFileSync(dest+name,zipped);
  console.log(name,zipped.length);
}
pack('moves.bin',Buffer.concat(chunks));
pack('games.bin',Buffer.from(JSON.stringify({text,data})));
const source=fs.readFileSync('scripts/live/core.js','utf8')+'\n'+fs.readFileSync('scripts/live/worker.js','utf8');
fs.writeFileSync(dest+'search.js',source);
const version=digest.update(source).digest('hex').slice(0,16);
console.log('Games',data.length,version);
module.exports=version;
