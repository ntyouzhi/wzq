// These two native fixtures were saved through the File -> Save As UI of
// C:/Users/ntcyz/Desktop/爱五子棋打谱软件1.0.exe on 2026-12-09.
// native-original is the unchanged user sample; native-renjusolver is the
// actual browser download with A1 added below H8/H9, plus its edited note.
const fs=require('fs'),assert=require('assert/strict'),reader=require('../scripts/renlib-reader');
const read=name=>fs.readFileSync('tests/fixtures/'+name+'.lib');
const source=reader.parse(read('2011-five-moves'));
const originalNative=reader.parse(read('native-original-20261209'));
function rows(book){const result=[],stack=[{node:book.root,path:''}];while(stack.length){const {node:n,path}=stack.pop();result.push({path,i:n.i,isMove:n.isMove,comment:n.comment,boardText:n.boardText,mark:!!n.mark,start:!!n.start});for(let i=n.children.length-1;i>=0;i--)stack.push({node:n.children[i],path:path+'/'+i});}return result;}
// The old app upgrades nine existing label-only nodes into playable nodes on
// Save As. Establish that baseline from the untouched original, not from a
// relaxed comparison invented just for our exported file.
const baseline=rows(source),nativeBaseline=rows(originalNative),normalizedPaths=[];
assert.deepEqual(originalNative.stats,source.stats);
assert.equal(nativeBaseline.length,baseline.length);
baseline.forEach((n,i)=>{const native=nativeBaseline[i];if(n.isMove!==native.isMove){assert.equal(n.isMove,false);assert.equal(native.isMove,true);assert.ok(n.boardText);normalizedPaths.push(n.path);}assert.deepEqual({...native,isMove:n.isMove},n);});
assert.equal(normalizedPaths.length,9);
const changed=source.nodes[2];
changed.comment='直指\n本地导出验证：新增注释';changed.boardText='新';changed.mark=true;
const added={id:source.nodes.length,i:0,isMove:true,parent:changed,children:[],comment:'',boardText:'',mark:false};changed.children.push(added);source.nodes.push(added);
const exportedBytes=reader.serialize(source),exported=reader.parse(exportedBytes);
const nativeBytes=read('native-renjusolver-20261209'),native=reader.parse(nativeBytes);
assert.deepEqual(native.stats,{nodes:1371,comments:32,texts:1368,marks:1,branches:374});
assert.deepEqual(native.stats,exported.stats);
const expected=rows(exported).map(n=>normalizedPaths.includes(n.path)?{...n,isMove:true}:n);
assert.deepEqual(rows(native),expected,'all branch paths/order, coordinates, Chinese notes, board labels, MARK and START flags survive the external reader/writer');
assert.equal(nativeBytes.length,exportedBytes.length);
const differences=[];for(let i=20;i<nativeBytes.length;i++)if(nativeBytes[i]!==exportedBytes[i]){assert.equal(nativeBytes[i]^exportedBytes[i],2);differences.push(i);}
// The virtual empty root is not a played stone; the old writer also clears
// its NO_MOVE bit. Our parser deliberately represents either root form alike.
assert.equal(exportedBytes[20],0);assert.equal(exportedBytes[21],2);assert.equal(nativeBytes[20],0);assert.equal(nativeBytes[21],0);
assert.deepEqual(differences.filter(i=>i===21),[21]);
assert.equal(differences.filter(i=>i!==21).length,9,'apart from the virtual root, only the independently confirmed legacy NO_MOVE normalization differs, byte for byte');
assert.equal(native.nodes[2].comment,'直指\n本地导出验证：新增注释');assert.equal(native.nodes[2].boardText,'新');assert.equal(native.nodes[2].mark,true);assert.equal(native.nodes[2].children.at(-1).i,0);
console.log('PASS: external 爱五子棋打谱软件1.0.exe Save As fixtures; all 1371 nodes, 374 branch points, 32 Chinese comments, 1368 board labels and MARK preserved; nine legacy node conversions match the untouched original control exactly');
