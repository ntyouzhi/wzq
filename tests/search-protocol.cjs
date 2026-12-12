const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('wzq.html','utf8');
const glue=html.slice(html.indexOf('  var GLUE = ['),html.indexOf('  function b64ToBuffer'));
const commands=[],c={self:{postMessage(){}},WebAssembly};vm.createContext(c);vm.runInContext(glue,c);vm.runInContext(c.GLUE,c);c.ENG={sendCommand:s=>commands.push(s)};
c.runOne({cells:new Uint8Array(225),history:[{x:7,y:7,c:1}],rule:2,strength:100,hashMB:128,maxNodes:10000000,caution:4,depth:255,timeMs:30000,kind:'analysis',multipv:4});
for(const command of ['INFO HASH_SIZE 131072','INFO MAX_NODE 10000000','INFO CAUTION_FACTOR 4','INFO THREAD_NUM 1','INFO PONDERING 0','INFO MAX_DEPTH 255','INFO TIMEOUT_TURN 30000','YXNBEST 4'])assert.ok(commands.includes(command),command);
assert.ok(commands.indexOf('INFO CAUTION_FACTOR 4')<commands.indexOf('START 15'),'candidate range is set before creating the board');
c.self.onmessage({data:{type:'clearHash'}});assert.equal(commands.at(-1),'YXHASHCLEAR');
// Foreground searches all obtain the current settings at request time.
const start=html.indexOf('  function createFast(options)'),end=html.indexOf('  global.RapfiKit',start);
let captured,config={hashMB:64,maxNodes:1000000,caution:3,depth:8};
const core={think:req=>{captured=req;return Promise.resolve({x:7,y:7});},clearHash:()=>Promise.resolve(),stop:()=>Promise.resolve()};
const f={setTimeout,clearTimeout};vm.createContext(f);vm.runInContext(html.slice(start,end),f);
const client=f.createFast({createClient:()=>core,getSearchOptions:()=>config});
(async()=>{await client.think({depth:64,tag:12,kind:'move'});assert.equal(captured.depth,8);assert.equal(captured.hashMB,64);assert.equal(captured.maxNodes,1000000);assert.equal(captured.tag,12);
 config={hashMB:128,maxNodes:0,caution:5,depth:128};await client.think({depth:20,tag:13,kind:'balance'});assert.equal(captured.depth,20);assert.equal(captured.maxNodes,0);assert.equal(captured.caution,5);
 console.log('PASS: native commands and units, range ordering, cache clear, request-time settings, zero-node reset and shared AI depth cap');
})().catch(e=>{console.error(e);process.exitCode=1;});
