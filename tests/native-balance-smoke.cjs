const fs=require('node:fs'),assert=require('node:assert/strict');
const base='pages-release/engines/rapfi-nnue/';
const factory=require('../'+base+'rapfi-single-simd128.js');
const data=fs.readFileSync(base+'rapfi.data');const packageData=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
async function check(factory,wasm,packageData,label){
let lines=[];
const engine=await factory({wasmBinary:wasm,wasmMemory:new WebAssembly.Memory({initial:1024,maximum:32768}),getPreloadedPackage:()=>packageData,locateFile:p=>p,onReceiveStdout:s=>lines.push(s),onReceiveStderr:s=>{if(/error|abort/i.test(s))console.error(s);}});
  for(const [command,count] of [['YXNBEST 1',1],['YXBALANCEONE 0',1],['YXBALANCETWO 0',2]]){
    lines=[];
    for(const c of ['INFO RULE 2','INFO STRENGTH 100','INFO MAX_DEPTH 12','INFO TIMEOUT_TURN 500','INFO SHOW_DETAIL 3','START 15','YXBOARD 7,7,1 8,6,2 DONE','YXBLOCKRESET',command])engine.sendCommand(c);
    const result=lines.map(s=>s.trim()).filter(s=>/^\d+,\d+(?:\s+\d+,\d+)?$/.test(s)).at(-1);
    assert.ok(result,command+': coordinate result');
    const moves=result.split(/\s+/).map(p=>p.split(',').map(Number));assert.equal(moves.length,count);
    assert.equal(new Set(moves.map(p=>p.join(','))).size,count);assert.ok(moves.every(p=>p.every(n=>Number.isInteger(n)&&n>=0&&n<15)));
    console.log(label+' '+command+' => '+result);
  }
}
(async()=>{
 await check(factory,fs.readFileSync(base+'rapfi-single-simd128.wasm'),packageData,'NNUE');
 const html=fs.readFileSync('wzq.html','utf8'),inline=JSON.parse(html.match(/var INLINE = (\{[^\n]+\});/)[1]);
 const Module=require('node:module'),m=new Module(__filename,module);m.filename=__filename;m.paths=module.paths;m._compile(Buffer.from(inline.js,'base64').toString(),__filename);
 const lightData=Buffer.from(inline.data,'base64');
 await check(m.exports,Buffer.from(inline.wasm,'base64'),lightData.buffer.slice(lightData.byteOffset,lightData.byteOffset+lightData.byteLength),'LIGHT');
 console.log('PASS: both shipped engines return one move and native one/two-ply balance results');
})().catch(e=>{console.error(e);process.exitCode=1;});
