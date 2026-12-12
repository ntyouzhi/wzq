const fs=require('node:fs'),assert=require('node:assert/strict'),Module=require('node:module');
const html=fs.readFileSync('wzq.html','utf8'),inline=JSON.parse(html.match(/var INLINE = (\{[^\n]+\});/)[1]);
const lightModule=new Module(__filename,module);lightModule.filename=__filename;lightModule.paths=module.paths;lightModule._compile(Buffer.from(inline.js,'base64').toString(),__filename);
const base='pages-release/engines/rapfi-nnue/';
async function check(factory,wasm,data,label){
 let lines=[];const engine=await factory({wasmBinary:wasm,wasmMemory:new WebAssembly.Memory({initial:1024,maximum:32768}),getPreloadedPackage:()=>data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),locateFile:p=>p,onReceiveStdout:s=>lines.push(s)});
 for(const [hash,range] of [[32,1],[64,5]]){
  lines=[];for(const cmd of ['INFO RULE 2','INFO HASH_SIZE '+hash*1024,'INFO MAX_NODE 10000','INFO CAUTION_FACTOR '+range,'INFO THREAD_NUM 1','INFO PONDERING 0','INFO MAX_DEPTH 255','INFO TIMEOUT_TURN 2000','INFO SHOW_DETAIL 3','START 15','YXBOARD 7,7,1 8,6,2 DONE','YXNBEST 1'])engine.sendCommand(cmd);
  assert.equal(lines.some(s=>/ERROR|Unknown Info Parameter/.test(s)),false,label+' accepts the configured native parameters');
  assert.ok(lines.some(s=>/^\d+,\d+$/.test(s.trim())),label+' returns a move');
  for(const key of ['TOTALNODES','TOTALTIME','SPEED']){const value=Number(lines.filter(s=>s.startsWith('INFO '+key+' ')).at(-1)?.split(' ').at(-1));assert.ok(Number.isFinite(value)&&value>0,label+' reports '+key);if(key==='TOTALNODES')assert.ok(value<20000,label+' stops near its 10K node budget');}
  engine.sendCommand('YXHASHCLEAR');assert.equal(lines.some(s=>/ERROR.*HASH/.test(s)),false);
 }
 console.log('PASS: '+label+' accepts hash/range/node settings, stops at node budget and reports real speed/time/nodes');
}
(async()=>{await check(require('../'+base+'rapfi-single-simd128.js'),fs.readFileSync(base+'rapfi-single-simd128.wasm'),fs.readFileSync(base+'rapfi.data'),'NNUE');await check(lightModule.exports,Buffer.from(inline.wasm,'base64'),Buffer.from(inline.data,'base64'),'LIGHT');})().catch(e=>{console.error(e);process.exitCode=1;});
