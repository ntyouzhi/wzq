const assert=require('node:assert/strict'),fs=require('fs'),zlib=require('zlib'),vm=require('vm');
const {database,parseMoves,notation,canonical,maps}=require('../scripts/live/core');
const moves=parseMoves('H8H7G9F9I8G8E10I7J7F7F6H6G7I9G5H9I10E8E7D8F8D6D7H10J5J8G11H5G6K6K7H4H3G12I12L7L10J12E11F10I11H11H13G13J6');
const bytes=fs.readFileSync('pages-release/live/moves.bin'),db=database(zlib.gunzipSync(bytes));
assert.ok(db.count>=110717);
assert.throws(()=>parseMoves('A1A1'));assert.throws(()=>parseMoves('B16'));
const data=JSON.parse(zlib.gunzipSync(fs.readFileSync('pages-release/live/games.bin')));
assert.equal(db.count,data.data.length);
const exclusion=require('../scripts/live/policy.cjs');
for(const [score,n,drop] of [['1-0',15,true],['0-1',16,false],['1/2-1/2',20,true],['1/2-1/2',21,false],['*',10,false]])
  assert.equal(!!exclusion('RIF',score,n),drop);
for(const rule of ['Swap2','Gomoku - Swap 2','SWAP-2'])assert.ok(exclusion(rule,'*',40));
assert.equal(exclusion('Swap-5 free','1-0',40),'');
data.data.forEach((row,k)=>assert.equal(exclusion(data.text[row[5]],['1-0','1/2-1/2','0-1','*'][db.score(k)],db.line(k).length),'',row[0]));
const original=k=>data.data[k][0].startsWith('renjunet:');
assert.equal(db.search({moves:[]},original).hits.length,104194);
for(const t of maps){
  const rotated=moves.map(i=>t[i]);assert.equal(canonical(rotated),canonical(moves));
  const six=rotated.slice(0,6),r=db.search({moves:six},original);
  assert.equal(r.hits.length,226);assert.equal(db.search({moves:six,strict:true},original).hits.length,17);
  assert.deepEqual(r.rows.map(x=>[x.i,x.count]),[[t[moves[6]],201],[t[parseMoves('I6')[0]],25]]);
  assert.equal(db.search({moves:rotated.slice(0,10)},original).hits.length,204);
}
const html=fs.readFileSync('pages-release/index.html','utf8');
assert.doesNotMatch(html,/dbTabAdd|dbNew|dbEntry|dbBatch|dbFull|renjuDownload|renjunet-26\.lib|live\/search\.js|github\.com\/ntyouzhi\/wzq\/new/);
assert.ok(!fs.readdirSync('pages-release').some(f=>/\.lib$|admin-local/i.test(f)));
const admin=require('../scripts/live/render.cjs')(html,'test',true);
assert.match(admin,/dbTabAdd/);
const requests=[];
let respond;
function init(page,delay,sendTo){
  const fn=page.slice(page.indexOf('function createSearch('),page.indexOf('function setupLive()'));
  const env={URL,Uint8Array,Response,DecompressionStream,fetch:async url=>{
    requests.push(url.pathname);
    if(delay)await delay(url.pathname);
    assert.equal(url.origin,'https://code.ntcyz.cn');
    assert.match(url.pathname,/^\/wzq\/live\/(moves|games|openings)\.bin$/);
    return new Response(fs.readFileSync('pages-release/live/'+url.pathname.split('/').pop()));
  }};
  const factory=vm.runInNewContext('('+fn+')',env);
  const send=sendTo||(x=>respond(x));
  const direct=factory('https://code.ntcyz.cn/wzq/live/',send);
  const threaded=vm.runInNewContext('('+factory.toString()+')',env)('https://code.ntcyz.cn/wzq/live/',send);
  if(delay)return threaded;
  return async event=>{await direct(event);await threaded(event)};
}
let handle=init(html);

let serial=0;
async function run(type,args){
  let result;respond=x=>result=x;
  await handle({data:{serial:++serial,type,...args}});
  assert.ok(result);assert.ok(!result.error,result.error);return result;
}
(async()=>{
 // Keep both large files blocked while the opening and subsequent moves are played.
 let releaseMoves,releaseGames;
 const moveGate=new Promise(resolve=>releaseMoves=resolve),gameGate=new Promise(resolve=>releaseGames=resolve);
 const messages=[];
 const slow=init(html,path=>path.endsWith('moves.bin')?moveGate:path.endsWith('games.bin')?gameGate:null,m=>messages.push(m));
 const warm=slow({data:{type:'warm',serial:1,notify:true}});
 const files=['/wzq/live/openings.bin','/wzq/live/moves.bin','/wzq/live/games.bin'];
 assert.deepEqual(requests,files);
 const play=n=>slow({data:{type:'search',serial:n,moves:moves.slice(0,n),filters:{},withNames:true,quick:n===3}});
 await play(3);
 assert.equal(messages.length,1);
 assert.equal(messages[0].total,db.search({moves:moves.slice(0,3)}).hits.length);
 const fourth=play(4),fifth=play(5);
 releaseMoves();
 await fourth;
 releaseGames();
 await Promise.all([warm,fifth]);
 assert.equal(messages.find(m=>m.type==='warm').ready,true);
 assert.deepEqual(messages.filter(m=>m.type!=='warm').map(m=>m.serial),[3,5,5]);
 assert.equal(messages.filter(m=>m.type!=='warm').at(-1).type,'info');
 assert.deepEqual(requests,files);
 requests.length=0;
 const packed=fs.readFileSync('pages-release/live/openings.bin');
 const index=JSON.parse(zlib.gunzipSync(packed));
 assert.equal(Object.keys(index.positions).length,368);
 assert.ok(packed.length<bytes.length/10);
 const opening=moves.slice(0,3);
 for(const strict of [false,true])for(const t of maps){
   const line=opening.map(i=>t[i]),actual=await run('search',{moves:line,quick:true,strict,filters:{},withNames:true});
   const expected=db.search({moves:line,strict});
   assert.deepEqual(JSON.parse(JSON.stringify(actual.rows)),expected.rows);
   assert.deepEqual(Array.from(actual.games,g=>g.hit),expected.hits.slice(0,4));
   assert.equal(actual.total,expected.hits.length);
 }
 assert.deepEqual(requests,['/wzq/live/openings.bin','/wzq/live/openings.bin']);
 const preview=await run('search',{moves:opening,quick:true,filters:{},withNames:true});
 const list=await run('page',{offset:0,next:null});
 assert.equal(list.total,preview.total);
 assert.equal(list.list[0].id,preview.games[0].id);
 assert.equal((await run('previous',{moves:opening,openingFloor:true,filters:{}})).cursor,2);
 const filters={player:'祁观',from:'2017',to:'2017',opening:'丘月',event:'World Championship'};
 await run('search',{moves,filters});
 const p=await run('page',{offset:0,next:-1});
 const match=p.list.find(g=>g.id==='renjunet:71434');assert.ok(match);assert.equal(match.result,'黑胜');
 assert.equal(match.category,'世界');
 assert.equal(match.event,'第15届世界连珠锦标赛');
 for(const category of ['世界','地方']){
   const q=await run('search',{moves,filters:{category,event:'世界连珠锦标赛'},withNames:true});
   assert.equal(q.games.some(g=>g.id===match.id),category==='世界');
 }
 assert.ok(match.white.includes('中村茂'));
 assert.equal(notation((await run('game',{hit:match.hit})).moves),notation(moves));
const choose=async(n,strict=false)=>run('advance',{moves:moves.slice(0,n),strict,filters:{}});
const atFork=await choose(6);
assert.equal(atFork.path.length,0);
assert.equal(atFork.terminal,false);
const previous=async(n,filters={})=>(await run('previous',{moves:moves.slice(0,n),strict:false,filters})).cursor;
assert.equal(await previous(1),0);
assert.equal(await previous(45,filters),0);
const prior=await previous(45);
assert.ok(prior>0&&prior<25);
const forward=await run('advance',{moves:moves.slice(0,prior),first:moves[prior],filters:{}});
assert.deepEqual([...forward.path],moves.slice(prior));
assert.equal(await previous(14),await previous(13));
const before=await choose(13);
assert.deepEqual([...before.path],moves.slice(13,14));
assert.equal(before.terminal,false);
const tail=await choose(25);
assert.deepEqual([...tail.path],moves.slice(25));
assert.equal(tail.terminal,true);
assert.equal((await choose(45)).path.length,0);
await run('search',{moves:moves.slice(0,30),filters:{},withNames:true});
const info=await run('search',{moves:moves.slice(0,30),filters:{},withNames:true});
assert.equal(info.games[0].id,'renjunet:71434');
assert.ok(info.games[0].white.includes('中村茂'));
const many=await run('search',{moves:moves.slice(0,6),filters:{},withNames:true});
assert.equal(many.games.length,4);
for(const g of many.games){
  const game=await run('game',{hit:g.hit});
  assert.equal(game.moves.length,g.length);
  assert.equal(game.game.id,g.id);
  assert.deepEqual([...game.moves].slice(0,6).map((i,j)=>i*2+j%2).sort(),moves.slice(0,6).map((i,j)=>i*2+j%2).sort());
}
// Historical free openings include valid corner starts, e.g. the Beijing Christmas challenge.
const corner=await run('search',{moves:[0],filters:{},withNames:true});
assert.ok(corner.total>=4);
assert.equal(corner.total,db.search({moves:[0]}).hits.length);
assert.equal((await run('search',{moves:[0],filters:{category:'世界',from:'1962',to:'1962'},withNames:true})).total,0);


 const early=await run('search',{moves:[],filters:{from:'1962',to:'1962',category:'日本',event:'第1期全日本连珠名人战',player:'新井华石'},withNames:true});
 assert.ok(early.games.some(g=>g.id==='local-lj-6e9e8dac24f678'&&g.sourceUrl.endsWith('mei1ear2.htm')));
 const additions=data.data.filter(r=>r[0].startsWith('local-lj-'));
 assert.ok(additions.filter(r=>r[4]<2017).length>=4083);
 assert.ok(additions.filter(r=>r[4]>=2017).length>=2440);
 const selection={from:'2017',to:'2017',category:'世界',event:'第15届世界连珠锦标赛'};
 const choices=await run('choices',{selection});
 assert.ok(choices.years.includes(2017)&&choices.categories.includes('世界'));
 assert.ok(choices.events.includes(selection.event));
 const player=choices.players.find(v=>v.includes('祁观'));
 const op=choices.openings.find(v=>v.includes('丘月'));
 assert.ok(player&&op);
 const scoped=await run('search',{moves:[],filters:{...selection,opening:op,player,exact:['event','player','opening','category']},withNames:true});
 assert.ok(scoped.total>0);
 const filtered=await run('page',{offset:0,next:null});
 assert.ok(filtered.list.some(g=>g.id==='renjunet:71434'));
 assert.ok(filtered.list.every(g=>g.year===2017&&g.category==='世界'&&g.event===selection.event&&g.opening===op&&[g.black,g.white].includes(player)));
 assert.match(html,/id="dbFind"/);
 assert.match(html,/list="livePlayers"/);
 handle=init(admin);
 assert.ok((await run('batch',{lines:[moves,moves]})).errors.length>=2);
 assert.equal((await run('batch',{lines:[[0,1,2,3]]})).errors.length,0);
 assert.ok((await run('duplicate',{moves})).game);
 console.log('PASS: live games, all symmetries, transpositions, strict sequence, statistics, filters, terminal game replay and duplicates');
})().catch(e=>{console.error(e);process.exitCode=1});
