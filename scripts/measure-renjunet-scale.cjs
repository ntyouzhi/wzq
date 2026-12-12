// Local/offline scale experiment. Never copied into pages-release.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert/strict'),crypto=require('crypto'),zlib=require('zlib'),os=require('os');
const strictOpening=process.argv.includes('--center-opening'),inputDir=path.resolve('tests/scale-data'),dir=strictOpening?path.join(inputDir,'center-opening'):inputDir,reportPath=path.join(dir,'scale-report.json');if(strictOpening)fs.mkdirSync(dir,{recursive:true});
const now=()=>performance.now(),mem=()=>Object.fromEntries(Object.entries(process.memoryUsage()).map(([k,v])=>[k,v]));
const decode=s=>String(s||'').replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|apos|quot|copy);/gi,(_,v)=>v[0]==='#'?String.fromCodePoint(v[1].toLowerCase()==='x'?parseInt(v.slice(2),16):+v.slice(1)):({amp:'&',lt:'<',gt:'>',apos:"'",quot:'"',copy:'©'})[v.toLowerCase()]);
const attrs=s=>Object.fromEntries([...s.matchAll(/([\w:-]+)="([^"]*)"/g)].map(m=>[m[1],decode(m[2])]));
const save=r=>fs.writeFileSync(reportPath,JSON.stringify(r,null,2)+'\n');
function encoder(){const s=fs.readFileSync('scripts/renlib-reader.js','utf8').replace('const api={parse,serialize,fromRecord}','const api={parse,serialize,fromRecord,encodeText}');const c={module:{exports:{}},TextDecoder,Uint8Array};vm.runInNewContext(s,c);return text=>Buffer.from(c.module.exports.encodeText(text));}
function build(){
 const started=now(),input=fs.readFileSync(path.join(inputDir,'renjunet-download.bin')),xml=zlib.gunzipSync(input),s=xml.toString('utf8');
 const report={source:'https://www.renju.net/game/download/',databaseDate:/<database[^>]*date="([^"]*)"/.exec(s)?.[1],gzipBytes:input.length,xmlBytes:xml.length,sha256:crypto.createHash('sha256').update(input).digest('hex'),environment:{node:process.version,platform:process.platform,cpu:os.cpus()[0].model,logicalCPUs:os.cpus().length,totalMemoryBytes:os.totalmem()},timings:{},memory:{}};
 const players=new Map([...s.matchAll(/<player\b([^>]*?)\/>/g)].map(m=>{const a=attrs(m[1]);return[a.id,a];}));
 const tournaments=new Map([...s.matchAll(/<tournament\b([^>]*?)\/>/g)].map(m=>{const a=attrs(m[1]);return[a.id,a];}));
 const rules=new Map([...s.matchAll(/<rule\b([^>]*)>([\s\S]*?)<\/rule>/g)].map(m=>{const a=attrs(m[1]);return[a.id,a];}));
 const display=p=>p?[p.name,p.surname].filter(Boolean).join(' ')+(p.native_name?' / '+p.native_name:''):'未知';
 const excludedRecords=[];let sourceGameCount=0;const games=[],badSamples=[],invalidCounts={},childTags={},ruleCounts={},years={};let totalMoves=0,validMoves=0,empty=0,maxMoves=0,missingPlayers=0,missingEvents=0,rawExtraBytes=0,malformed=0;
 const normalize=t=>t.trim().replace(/\s+/g,' ');
 for(const m of s.matchAll(/<game\b([^>]*)>([\s\S]*?)<\/game>/g)){
  sourceGameCount++;const a=attrs(m[1]),body=m[2],move=decode(/<move>([\s\S]*?)<\/move>/.exec(body)?.[1]||''),tokens=normalize(move).split(' ').filter(Boolean),codes=[];const occupied=new Set();let reason='';
  for(const tag of body.matchAll(/<([A-Za-z_][\w:-]*)[\s>]/g))childTags[tag[1]]=(childTags[tag[1]]||0)+1;
  for(const token of tokens){const xy=/^([a-o])(1[0-5]|[1-9])$/i.exec(token);if(!xy){reason='坐标格式';break;}const x=xy[1].toLowerCase().charCodeAt(0)-97,y=+xy[2]-1,i=y*15+x;if(occupied.has(i)){reason='重复落子';break;}occupied.add(i);codes.push((14-y)*16+x+1);}
  if(strictOpening){let excluded=reason?'原始重复或无效落子':!tokens.length?'无落子记录':tokens.length<2?'缺少第二手':tokens[0].toLowerCase()!=='h8'?'首手不在H8':'';if(!excluded){const m=/^([a-o])(1[0-5]|[1-9])$/i.exec(tokens[1]),x=m[1].toLowerCase().charCodeAt(0)-97,y=+m[2]-1;if(Math.max(Math.abs(x-7),Math.abs(y-7))!==1)excluded='第二手不在H8相邻八点';}if(excluded){excludedRecords.push({id:a.id,reason:excluded,rule:a.rule,opening:tokens.slice(0,2).join(' ')});continue;}}
  totalMoves+=tokens.length;maxMoves=Math.max(maxMoves,tokens.length);if(!tokens.length)empty++;
  if(reason){malformed++;invalidCounts[reason]=(invalidCounts[reason]||0)+1;if(badSamples.length<12)badSamples.push({id:a.id,reason,moves:tokens.length,problem:tokens[codes.length]});}
  const moves=reason?Buffer.alloc(0):Buffer.from(codes);validMoves+=moves.length;
  const extra=body.replace(/<move>[\s\S]*?<\/move>/,'').trim();rawExtraBytes+=Buffer.byteLength(extra);
  const tournament=tournaments.get(a.tournament),black=players.get(a.black),white=players.get(a.white),rule=rules.get(a.rule||tournament?.rule),year=tournament?.year||'';
  if(!black||!white)missingPlayers++;if(!tournament)missingEvents++;
  ruleCounts[a.rule||tournament?.rule||'unknown']=(ruleCounts[a.rule||tournament?.rule||'unknown']||0)+1;if(year)years[year]=(years[year]||0)+1;
  const lines=['@@RENJUNET_GAME '+a.id,'黑方='+display(black),'白方='+display(white),'赛事='+(tournament?.name||'未知'),'年份='+year,'规则='+(rule?.name||a.rule||'未知'),...(strictOpening?['规则类别='+(rule?.category||'')]:[]),'结果='+(a.bresult||''),'赛事开始='+(tournament?.start||''),'赛事结束='+(tournament?.end||''),'原始属性='+JSON.stringify(a)];
  if(extra)lines.push('原始附注='+decode(extra));if(reason||!tokens.length)lines.push('棋谱状态='+(reason||'无落子记录'),'原始落子='+move);
  lines.push('@@END_RENJUNET_GAME');games.push({a,moves,comment:lines.join('\n'),year:+year||0,rule:+(a.rule||tournament?.rule)||0});
 }
 assert.equal(games.length+excludedRecords.length,(s.match(/<game\b/g)||[]).length,'every game element accounted for');assert.equal(new Set(games.map(g=>g.a.id)).size,games.length);
 if(strictOpening){report.openingFilter={first:'H8',second:['G7','G8','G9','H7','H9','I7','I8','I9'],sourceGames:sourceGameCount,kept:games.length,removed:excludedRecords.length,reasons:excludedRecords.reduce((a,r)=>(a[r.reason]=(a[r.reason]||0)+1,a),{})};fs.writeFileSync(path.join(dir,'excluded-records.json'),JSON.stringify(excludedRecords));}
 report.counts={games:games.length,players:players.size,playersWithNativeName:[...players.values()].filter(p=>p.native_name).length,tournaments:tournaments.size,rules:rules.size,totalMoveTokens:totalMoves,validMoveTokens:validMoves,maxGameMoves:maxMoves,emptyGames:empty,malformedGames:malformed,invalidCounts,badSamples,missingPlayers,missingEvents,extraXMLBytes:rawExtraBytes,childTags,ruleCounts,years};
 report.timings.parseXMLms=now()-started;report.memory.afterXML=mem();console.log('XML parsed',JSON.stringify(report.counts));
 const capacity=validMoves+games.length+1,first=new Uint32Array(capacity),next=new Uint32Array(capacity),parent=new Uint32Array(capacity),pos=new Uint8Array(capacity),groups=new Map();let nodes=1,edges=0,distinctSequences=0,duplicateSequences=0;
 const trieStart=now();for(let j=0;j<games.length;j++){const game=games[j];let n=0;for(const code of game.moves){let child=first[n];while(child&&pos[child]!==code){child=next[child];edges++;}if(!child){child=nodes++;pos[child]=code;parent[child]=n;next[child]=first[n];first[n]=child;}n=child;}game.leaf=n;if(groups.has(n)){groups.get(n).push(j);duplicateSequences++;}else{groups.set(n,[j]);distinctSequences++;}}
 report.timings.buildTriems=now()-trieStart;report.trie={nodesIncludingRoot:nodes,moveNodes:nodes-1,distinctTerminalPositions:distinctSequences,extraGamesSharingSameSequence:duplicateSequences,maxGamesAtOnePosition:Math.max(...[...groups.values()].map(a=>a.length)),edgeComparisons:edges,compactParentAndPositionBytes:nodes*5,compactParentPositionOffsetBytes:nodes*9,constructionArrayBytes:capacity*13,sharedPrefixMoveReduction:1-(nodes-1)/validMoves};report.memory.afterTrie=mem();console.log('Trie built',JSON.stringify(report.trie));
 const encode=encoder(),encodingStart=now();let metadataPayloadBytes=0;
 for(const indices of groups.values())for(const index of indices){const g=games[index];g.encoded=encode(g.comment.replace(/\n/g,'\r\n'));metadataPayloadBytes+=g.encoded.length;}
 // Keep every standard RenLib comment small; the result-only catalogue at
// the root must not become a single 18 MB comment.
const annotations=new Set();let unsplitMaxCommentBytes=0;
for(const [node,indices] of [...groups]){
 const chunks=[];let chunk=[],bytes=0;
 for(const i of indices){const size=games[i].encoded.length+(chunk.length?4:0);if(bytes+size>256*1024&&chunk.length){chunks.push(chunk);chunk=[];bytes=0;}chunk.push(i);bytes+=games[i].encoded.length+(chunk.length>1?4:0);}if(chunk.length)chunks.push(chunk);
 unsplitMaxCommentBytes=Math.max(unsplitMaxCommentBytes,indices.reduce((n,i)=>n+games[i].encoded.length,0)+(indices.length-1)*4-1);groups.set(node,chunks[0]);
 for(let k=1;k<chunks.length;k++){const n=nodes++;annotations.add(n);parent[n]=node;next[n]=first[node];first[node]=n;groups.set(n,chunks[k]);}
}
report.trie.nodesIncludingRoot=nodes;report.trie.annotationNodes=annotations.size;report.trie.compactParentAndPositionBytes=nodes*5;report.trie.compactParentPositionOffsetBytes=nodes*9;
let commentBytes=0,maxCommentBytes=0,maxCommentNode=0;const lengths=new Map();
 for(const [node,indices]of groups){let len=indices.reduce((n,i)=>n+games[i].encoded.length,0)+(indices.length-1)*4;len--; // first CRLF becomes RenLib's single title separator
  maxCommentBytes=Math.max(maxCommentBytes,len);if(maxCommentBytes===len)maxCommentNode=node;const padded=len+1+(len+1)%2;lengths.set(node,padded);commentBytes+=padded;}
 report.timings.encodeCommentsms=now()-encodingStart;
 report.lib={encoding:'GB18030, Chinese field labels; original names and game attributes retained',metadataRecords:games.length,unsplitMaxCommentBytes,metadataPayloadBytes,commentStorageBytes:commentBytes,moveStorageBytes:nodes*2,bytes:20+nodes*2+commentBytes,maxCommentBytes,maxCommentNode,commentsExceeding1MiB:[...lengths.values()].filter(n=>n>1024*1024).length};
 // The size experiment does not silently truncate records or huge comments.
 const output=Buffer.alloc(report.lib.bytes);Buffer.from([255,82,101,110,76,105,98,255,3,4,255,255,255,255,255,255,255,255,255,255]).copy(output);let offset=20;const stack=[0];
 const writeStart=now();while(stack.length){const n=stack.pop(),group=groups.get(n);output[offset++]=pos[n];output[offset++]=(next[n]?128:0)|(!first[n]?64:0)|(n===0||annotations.has(n)?2:0)|(group?8:0);
  if(group){const parts=[];group.forEach((index,j)=>{if(j)parts.push(Buffer.from('\r\n\r\n'));let b=games[index].encoded;if(!j){const k=b.indexOf('\r\n');assert.ok(k>=0);b=Buffer.concat([b.subarray(0,k),Buffer.from([8]),b.subarray(k+2)]);}parts.push(b);});const combined=Buffer.concat(parts);combined.copy(output,offset);offset+=combined.length;output[offset++]=0;if((combined.length+1)%2)output[offset++]=0;}
  const children=[];for(let c=first[n];c;c=next[c])children.push(c);for(let j=children.length-1;j>=0;j--)stack.push(children[j]);
 }
 assert.equal(offset,output.length);fs.writeFileSync(path.join(dir,'renjunet-full-prototype.lib'),output);
 // A small binary truth file independently checks every reconstructed path.
 const expected=Buffer.alloc(games.length*6+validMoves);let ep=0;for(const g of games){expected.writeUInt32LE(+g.a.id,ep);expected.writeUInt16LE(g.moves.length,ep+4);ep+=6;g.moves.copy(expected,ep);ep+=g.moves.length;}assert.equal(ep,expected.length);fs.writeFileSync(path.join(dir,'expected-game-paths.bin'),expected);
 report.timings.writeLIBms=now()-writeStart;report.memory.afterWrite=mem();report.timings.totalBuildms=now()-started;report.lib.sha256=crypto.createHash('sha256').update(output).digest('hex');save(report);console.log('BUILD COMPLETE',JSON.stringify({bytes:output.length,nodes,games:games.length,report:reportPath}));
}
function scan(verify=false){
 const report=JSON.parse(fs.readFileSync(reportPath,'utf8')),started=now(),data=fs.readFileSync(path.join(dir,'renjunet-full-prototype.lib')),capacity=report.trie.nodesIncludingRoot,parents=new Uint32Array(capacity),positions=new Uint8Array(capacity),offsets=new Uint32Array(capacity),columns=Array.from({length:8},()=>new Uint32Array(report.counts.games)),names=new Map(),events=new Map(),rules=new Map(),decoder=new TextDecoder('gb18030');const stack=[];let p=20,parent=0,node=0,record=0,depth=0,maxDepth=0,comments=0,snapshotNodeJSONBytes=2;const ids=new Set();
 while(p<data.length){const at=p,position=data[p++],flags=data[p++],current=node++;assert.ok(node<=capacity);positions[current]=position;parents[current]=current?parent:0;offsets[current]=at;
  if(verify){const boardIndex=position?(14-(position>>4))*15+(position&15)-1:null;snapshotNodeJSONBytes+=JSON.stringify([current?parent:-1,boardIndex,!(flags&2),'','',false,false]).length+(current?1:0);}
  if(flags&1)throw Error('Unexpected board text in experimental library');
  if(flags&8){comments++;const start=p;while(data[p])p++;const text=decoder.decode(data.subarray(start,p)).replace(/\x08/g,'\n').replace(/\r\n/g,'\n');p++;if((p-start)%2)p++;if(verify)snapshotNodeJSONBytes+=Buffer.byteLength(JSON.stringify(text))-2;
   for(const match of text.matchAll(/@@RENJUNET_GAME (\d+)\n([\s\S]*?)\n@@END_RENJUNET_GAME/g)){const fields=Object.fromEntries(match[2].split('\n').map(line=>{const k=line.indexOf('=');return k<0?[line,'']:[line.slice(0,k),line.slice(k+1)];})),a=JSON.parse(fields['原始属性']);assert.equal(+match[1],+a.id);assert.ok(!ids.has(a.id));ids.add(a.id);const vals=[+a.id,current,+a.black||0,+a.white||0,+a.tournament||0,+fields['年份']||0,+a.rule||0,+a.bresult===1?2:+a.bresult===0?0:1];for(let k=0;k<columns.length;k++)columns[k][record]=vals[k];names.set(vals[2],fields['黑方']);names.set(vals[3],fields['白方']);events.set(vals[4],fields['赛事']);rules.set(vals[6],fields['规则']);record++;}
  }
  if(flags&128){stack.push([parent,depth]);}
  if(flags&64){if(stack.length)[parent,depth]=stack.pop();else parent=0;}
  else{parent=current;depth++;maxDepth=Math.max(maxDepth,depth);}
 }
 assert.equal(p,data.length);assert.equal(node,capacity);assert.equal(record,report.counts.games);assert.equal(stack.length,0);
 const loadms=now()-started;const peakBeforeGC=mem();if(global.gc)global.gc();const retainedAfterGC=mem();
 const playerQuery=[...names].filter(([id,name])=>name.includes('中村茂')||name.toLowerCase().includes('shigeru nakamura')).map(([id])=>id),playerSet=new Set(playerQuery);
 const query=()=>{let count=0;for(let i=0;i<record;i++)if(playerSet.has(columns[2][i])||playerSet.has(columns[3][i]))count++;return count;};
 const combined=()=>{let count=0;for(let i=0;i<record;i++)if((playerSet.has(columns[2][i])||playerSet.has(columns[3][i]))&&columns[5][i]>=1990&&columns[5][i]<=2000&&columns[6][i]===1)count++;return count;};
 const timing=fn=>{const samples=[];let result;for(let j=0;j<51;j++){const t=now();result=fn();if(j)samples.push(now()-t);}samples.sort((a,b)=>a-b);return{matches:result,medianMs:samples[25],p95Ms:samples[47],runs:50};};
 const search={player:timing(query),playerYearRule:timing(combined)};
 let validation=null;if(verify){const truth=fs.readFileSync(path.join(dir,'expected-game-paths.bin')),lookup=new Map();for(let t=0;t<truth.length;){const id=truth.readUInt32LE(t),len=truth.readUInt16LE(t+4);t+=6;lookup.set(id,truth.subarray(t,t+len));t+=len;}const ts=now();for(let j=0;j<record;j++){const codes=[];for(let n=columns[1][j];n;n=parents[n])if(positions[n])codes.push(positions[n]);codes.reverse();assert.deepEqual(Buffer.from(codes),lookup.get(columns[0][j]));}validation={pathsVerified:record,milliseconds:now()-ts};}
 const result={loadAndIndexMs:loadms,nodeCount:node,commentNodes:comments,metadataRecords:record,maxDepth,maxRSSBytes:process.resourceUsage().maxRSS*1024,snapshotNodeJSONBytes:verify?snapshotNodeJSONBytes:null,memory:mem(),peakBeforeGC,retainedAfterGC,bufferBytes:data.length,parentPositionOffsetBytes:parents.byteLength+positions.byteLength+offsets.byteLength,columnBytes:columns.reduce((n,c)=>n+c.byteLength,0),dictionaryCounts:{players:names.size,tournaments:events.size,rules:rules.size},search,validation};
 report[verify?'verifiedCompactRead':'compactRead']=result;save(report);console.log('SCAN COMPLETE',JSON.stringify(result));
}
function legacy(){
 const report=JSON.parse(fs.readFileSync(reportPath,'utf8')),data=fs.readFileSync(path.join(dir,'renjunet-full-prototype.lib')),reader=require('./renlib-reader');try{reader.parse(data);report.currentReader={accepted:true};}catch(e){report.currentReader={accepted:false,error:e.message,fileCapBytes:20*1024*1024,nodeCap:500000};}save(report);console.log(JSON.stringify(report.currentReader));
}
function expanded(){
const report=JSON.parse(fs.readFileSync(reportPath,'utf8')),data=fs.readFileSync(path.join(dir,'renjunet-full-prototype.lib'));
// Measurement only: remove our app's two hard limits in this isolated VM.
const source=fs.readFileSync('scripts/renlib-reader.js','utf8').replace(/20\*1024\*1024/g,'256*1024*1024').replace(/500000/g,'5000000'),context={module:{exports:{}},TextDecoder,Uint8Array};vm.runInNewContext(source,context);
const started=now(),book=context.module.exports.parse(data),parseMs=now()-started,beforeGC=mem();if(global.gc)global.gc();
report.expandedReader={parseMs,nodes:book.nodes.length,stats:book.stats,beforeGC,retainedAfterGC:mem(),maxRSSBytes:process.resourceUsage().maxRSS*1024};save(report);console.log('EXPANDED COMPLETE',JSON.stringify(report.expandedReader));
}
const mode=process.argv[2]||'build';if(mode==='build')build();else if(mode==='scan')scan(false);else if(mode==='verify')scan(true);else if(mode==='legacy')legacy();else if(mode==='expanded')expanded();else throw Error('Unknown mode');
