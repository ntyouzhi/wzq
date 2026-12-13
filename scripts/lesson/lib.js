// Compact RenLib traversal. Only sibling offsets need indexing. Decoding the
// whole tree into JS nodes would take hundreds of MB for a large collection.
function indexLessonBook(bytes,read){
  if(bytes.length<22||![255,82,101,110,76,105,98,255].every((n,i)=>bytes[i]===n))throw Error('不是 RenLib 文件');
  if(bytes[8]!==3||bytes[9]>4)throw Error('不支持此 RenLib 版本');
  const pending=[],path=[],used=new Set(),links=[],utf=new TextDecoder('utf-8',{fatal:true});
  let offset=20,done=false,encoding='utf-8';
  while(offset<bytes.length){
    if(done||path.length>512||links.length>4000000)throw Error('棋谱结构异常或分支过多');
    const r=read(bytes,offset),p=r.flags&2?0:r.pos;
    if(p&&used.has(p))throw Error('棋谱分支含重复落子');
    if(p)used.add(p);
    if(encoding==='utf-8')for(const t of [r.comment,r.label]){
      if(t&&!t.old)try{utf.decode(bytes.subarray(t.start,t.end))}catch{encoding='gb18030';break}
    }
    if(r.flags&128)pending.push([offset,path.length]);
    path.push(p);offset=r.next;
    if(r.flags&64){
      if(!pending.length){done=true;continue}
      const [sibling,depth]=pending.pop();links.push(sibling,offset);
      while(path.length>depth)used.delete(path.pop());
    }
  }
  if(pending.length||links.at(-1)===bytes.length)throw Error('棋谱分支未结束');
  return {links:new Uint32Array(links),encoding};
}
function lazyLessonBook(bytes,index,core){
  const siblings=new Map();
  for(let i=0;i<index.links.length;i+=2)siblings.set(index.links[i],index.links[i+1]);
  function children(offset,parent){
    const list=[];
    while(offset&&offset<bytes.length){
      const r=core.row(bytes,offset);
      let expanded;
      const n={parent,i:r.pos?(14-(r.pos>>4))*15+(r.pos&15)-1:null,isMove:!(r.flags&2),
        get comment(){return core.text(bytes,r.comment,index.encoding)},
        get boardText(){return core.text(bytes,r.label,index.encoding)},
        get children(){return expanded??=(r.flags&64?[]:children(r.next,n))}
      };
      list.push(n);offset=siblings.get(offset);
    }
    return list;
  }
  if(bytes[20]===0)return {root:children(20,null)[0]};
  const root={parent:null,comment:''};root.children=children(20,root);return {root};
}
async function readLessonBook(file){
  if(file.size>128*1024*1024)throw Error('棋谱超过 128 MB');
  const core=RenLibCoreForLesson;
  const src=[core.failSource,core.payload,core.row,indexLessonBook,
    'onmessage=async e=>{try{const b=await e.data.arrayBuffer(),index=indexLessonBook(new Uint8Array(b),row);postMessage({b,index},[b,index.links.buffer])}catch(err){postMessage({error:err.message})}}'].join('\n');
  const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
  let worker;
  try{
    worker=new Worker(url);
    const res=await new Promise((resolve,reject)=>{
      worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data);
      worker.onerror=()=>reject(Error('后台读取失败'));
      worker.postMessage(file);
    });
    return lazyLessonBook(new Uint8Array(res.b),res.index,core);
  }finally{worker?.terminate();URL.revokeObjectURL(url)}
}
