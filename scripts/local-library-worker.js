/* Dedicated local file worker. It never calls fetch or opens network connections. */
let catalog=null,datasetId='';
self.onmessage=async({data:m})=>{const{id,method,args={}}=m;try{let result;
 if(method==='load'){const bytes=new Uint8Array(await args.file.arrayBuffer());datasetId=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');catalog=new WZQLibraryCore.Catalog(bytes,args.file);const summary=catalog.scan(progress=>self.postMessage({progress}));result={datasetId,summary};}
 else{if(!catalog||args.datasetId!==datasetId)throw Error('棋谱库已切换，请重新选择');if(method==='browse')result=catalog.browse(args.query);else if(method==='search')result=catalog.search(args.query);else if(method==='extract')result=catalog.extract(args.key);else if(method==='edit')result=catalog.setEdit(args.edit);else if(method==='export')result=catalog.export();else throw Error('不支持的本地操作');}
 self.postMessage({id,result});
 }catch(e){self.postMessage({id,error:e.message||String(e)});}};
