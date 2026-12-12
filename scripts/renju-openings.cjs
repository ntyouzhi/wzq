/* Standard RIF opening diagrams: https://www.renju.net/openings/ .
 * Coordinates below are offsets from H8, with white 2 normalized to H9/D or I9/I.
 * All eight board symmetries are accepted without changing any recorded moves. */
const direct=[[0,2],[1,2],[2,2],[1,1],[2,1],[1,0],[2,0],[0,-1],[1,-1],[2,-1],[0,-2],[1,-2],[2,-2]];
const indirect=[[2,2],[2,1],[2,0],[2,-1],[2,-2],[1,0],[1,-1],[1,-2],[0,-1],[0,-2],[-1,-1],[-1,-2],[-2,-2]];
const names={D:['寒星','溪月','疏星','花月','残月','雨月','金星','松月','丘月','新月','瑞星','山月','游星'],I:['长星','峡月','恒星','水月','流星','云月','浦月','岚月','银月','明星','斜月','名月','彗星']};
const transforms=[[1,0,0,1],[0,-1,1,0],[-1,0,0,-1],[0,1,-1,0],[-1,0,0,1],[0,-1,-1,0],[1,0,0,-1],[0,1,1,0]];
function classify(record){const moves=record.slice(0,3).map(m=>typeof m==='number'?m:m.i);if(moves.length<3||moves.some(i=>!Number.isInteger(i)||i<0||i>=225)||new Set(moves).size!==3||moves[0]!==112)return null;const second=[moves[1]%15-7,Math.floor(moves[1]/15)-7],third=[moves[2]%15-7,Math.floor(moves[2]/15)-7];for(const t of transforms){const map=p=>[t[0]*p[0]+t[1]*p[1],t[2]*p[0]+t[3]*p[1]],w=map(second),b=map(third),kind=w[0]===0&&w[1]===1?'D':w[0]===1&&w[1]===1?'I':null;if(!kind)continue;const n=(kind==='D'?direct:indirect).findIndex(p=>p[0]===b[0]&&p[1]===b[1]);if(n>=0)return{code:kind+(n+1),name:names[kind][n],kind:kind==='D'?'直指':'斜指',sourceId:kind==='D'?n+14:n+1,canonical:['H8',kind==='D'?'H9':'I9',String.fromCharCode(72+b[0])+(8+b[1])]};}return null;}
module.exports={classify,direct,indirect,transforms,names};
