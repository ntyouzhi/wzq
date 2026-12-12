const {parentPort}=require('worker_threads'),fs=require('fs'),vm=require('vm');
const s=fs.readFileSync('wzq.html','utf8'),part=s.slice(s.indexOf('  var GLUE = ['),s.indexOf('  function b64ToBuffer'));
const c={Rapfi:require('../pages-release/engines/rapfi-nnue/rapfi-multi-simd128.js'),WebAssembly,setTimeout,clearTimeout,self:{postMessage:d=>parentPort.postMessage(d)}};
vm.createContext(c);vm.runInContext(part,c);vm.runInContext(c.GLUE,c);parentPort.on('message',data=>c.self.onmessage({data}));
