/* RenLib binary reader. Layout checked against gomoku/RenLib LibraryFile,
 * MoveNode and RenLibDoc. No executable code or HTML is read from a library. */
(function(root){
  'use strict';
  function decode(bytes,old,encoding){
    if(old)bytes=Uint8Array.from(bytes,b=>b&127);
    let text;
    text=new TextDecoder(encoding||'gb18030').decode(bytes);
    return text.replace(/\x08/g,'\n').replace(/\r\n?/g,'\n').replace(/[\x00-\x07\x0b\x0c\x0e-\x1f]/g,'');
  }
  function parse(input){
    const b=input instanceof Uint8Array?input:new Uint8Array(input);
    if(b.length<22||b.length>20*1024*1024)throw Error('棋谱为空、过短或超过20MB');
    const signature=[255,82,101,110,76,105,98,255];
    if(!signature.every((v,i)=>b[i]===v))throw Error('不是带 RenLib 文件头的 .lib 棋谱');
    if(b[8]!==3||b[9]>4)throw Error('暂不支持此 RenLib 文件版本（'+b[8]+'.'+b[9]+'）');
    let p=20,parent=null,ended=false;
    const nodes=[],stack=[],rootNode={id:0,i:null,isMove:false,parent:null,children:[],comment:'',boardText:'',mark:false};
    let comments=0,texts=0,marks=0,branches=0;const payloads=[];
    function pair(){if(p+2>b.length)throw Error('棋谱数据不完整（字节 '+p+'）');return [b[p++],b[p++]];}
    function text(old){const out=[];let done=false;while(!done){const a=pair();for(const v of a){if(old?(v&128):v===0){if(old)out.push(v);done=true;break;}out.push(v);}if(out.length>1024*1024)throw Error('棋谱注释过长');}const bytes=Uint8Array.from(out);if(!old)payloads.push(bytes);return {bytes,old};}
    while(p<b.length){
      if(nodes.length>=500000)throw Error('棋谱节点过多');
      if(ended)throw Error('棋谱末尾存在多余节点');
      const [pos,flags]=pair();let ext=0;
      if(flags&1){const [hi,lo]=pair();ext=(hi<<8)|lo;if(ext&~1)throw Error('棋谱含暂不支持的扩展标记');}
      const x=(pos&15)-1,y=pos>>4;
      if(pos&& (x<0||x>14||y>14))throw Error('棋谱含越界坐标');
      const first=nodes.length===0;
      // RenLib stores screen rows from the top (Utils::PosToPoint). Our stable
      // coordinate codes count from the bottom; normalize on import, once.
      const n=first&&pos===0?rootNode:{id:nodes.length,i:pos?(14-y)*15+x:null,isMove:!(flags&2),parent:parent||rootNode,children:[],comment:'',boardText:'',mark:false};
      if(n!==rootNode)n.parent.children.push(n);
      n.mark=!!(flags&16);n.start=!!(flags&4);
      if(flags&32)n.comment=text(true);else if(flags&8)n.comment=text(false);
      if(ext&1)n.boardText=text(false);
      if(n.mark)marks++;
      nodes.push(n);
      if(flags&128)stack.push(n.parent||rootNode);
      if(flags&64){if(stack.length)parent=stack.pop();else ended=true;}
      else parent=n;
    }
    if(stack.length)throw Error('棋谱分支未结束，文件可能被截断');
    // Decide once for the whole file: some GBK words are valid UTF-8 byte
    // sequences by accident (e.g. 直指). Per-comment detection corrupts them.
    let encoding='utf-8',utf8='';try{for(const bytes of payloads)utf8+=new TextDecoder('utf-8',{fatal:true}).decode(bytes);if(payloads.some(bytes=>bytes.some(b=>b>=128))&&!/[\u3400-\u9fff\u{10000}-\u{10ffff}]/u.test(utf8))encoding='gb18030';}catch(_){encoding='gb18030';}
    for(const n of nodes){for(const field of ['comment','boardText']){const t=n[field];if(t&&typeof t!=='string')n[field]=decode(t.bytes,t.old,encoding);}if(n.comment)comments++;if(n.boardText)texts++;}
    // Validate every variation independently; labels on occupied cells are legal.
    const todo=[{n:rootNode,board:new Uint8Array(225),turn:1,depth:0}],seen=new Set();
    while(todo.length){const {n,board,turn,depth}=todo.pop();if(seen.has(n))throw Error('棋谱结构异常');seen.add(n);
      if(depth>512)throw Error('棋谱分支过深');
      if(n.children.filter(c=>c.isMove).length>1)branches++;
      for(const c of n.children){const next=board.slice();if(c.isMove&&c.i!==null){if(next[c.i])throw Error('棋谱分支含重复落子');next[c.i]=turn;}todo.push({n:c,board:next,turn:c.isMove?3-turn:turn,depth:depth+1});}
    }
    if(nodes[0]!==rootNode)nodes.unshift(rootNode);
    nodes.forEach((n,i)=>n.id=i);
    return {root:rootNode,nodes,version:b[8]+'.'+b[9],stats:{nodes:nodes.length-1,comments,texts,marks,branches}};
  }
  let gbMap;
  function encodeText(text){
    // TextEncoder only writes UTF-8. RenLib 3.x uses ANSI/GBK in Chinese
    // editions; reverse the browser's GB18030 decoder rather than replacing
    // unsupported characters or relying on a network encoding dependency.
    if(!gbMap){
      gbMap=new Map();const decoder=new TextDecoder('gb18030',{fatal:true});
      for(let a=0x81;a<=0xfe;a++)for(let b=0x40;b<=0xfe;b++){if(b===0x7f)continue;try{const c=decoder.decode(Uint8Array.of(a,b));if(!gbMap.has(c))gbMap.set(c,[a,b]);}catch(_){}}
      for(let p=0;p<=39419;p++){let n=p;const d=n%10+48;n=Math.floor(n/10);const c=n%126+129;n=Math.floor(n/126);const b=n%10+48;const a=Math.floor(n/10)+129;try{const char=decoder.decode(Uint8Array.of(a,b,c,d));if(!gbMap.has(char))gbMap.set(char,[a,b,c,d]);}catch(_){}}
    }
    const out=[];
    for(const char of String(text||'')){
      const cp=char.codePointAt(0);
      if(cp===0||cp===8||cp>=0xd800&&cp<=0xdfff)throw Error('注释或棋盘文字含不能保存的字符');
      if(cp<128){out.push(cp);continue;}
      const bytes=gbMap.get(char);if(bytes){out.push(...bytes);continue;}
      if(cp>=0x10000&&cp<=0x10ffff){let p=cp-0x10000+189000;const d=p%10+48;p=Math.floor(p/10);const c=p%126+129;p=Math.floor(p/126);out.push(Math.floor(p/10)+129,p%10+48,c,d);continue;}
      throw Error('无法无损保存字符：'+char);
    }
    return out;
  }
  function fromRecord(record,endTurn){
    const rootNode={id:0,i:null,isMove:false,parent:null,children:[],comment:'',boardText:'',mark:false},nodes=[rootNode],moveNodes=[];
    let parent=rootNode,turn=1;
    function add(i){const n={id:nodes.length,i,isMove:true,parent,children:[],comment:'',boardText:'',mark:false};parent.children.push(n);nodes.push(n);parent=n;turn=3-turn;return n;}
    for(const h of record){if(h.color!==1&&h.color!==2)throw Error('棋子颜色无效');if(turn!==h.color)add(null);moveNodes.push(add(h.i));}
    if((endTurn===1||endTurn===2)&&turn!==endTurn)add(null);
    return {root:rootNode,nodes,moveNodes,version:'3.4',stats:{nodes:nodes.length-1,branches:0,comments:0,texts:0,marks:0}};
  }
  function serialize(book){
    if(!book||!book.root)throw Error('没有可保存的棋谱');
    const out=[255,82,101,110,76,105,98,255,3,4,255,255,255,255,255,255,255,255,255,255],seen=new Set();
    const stack=[{node:book.root,sibling:false,depth:0}];
    function writeText(value,comment){
      // RenLib separates the single-line title and multiline comment with BS.
      const text=String(value||'').replace(/\r\n?/g,'\n');
      const split=comment?text.indexOf('\n'):-1;
      const encoded=split<0?encodeText(text):[...encodeText(text.slice(0,split)),8,...encodeText(text.slice(split+1).replace(/\n/g,'\r\n'))];
      for(const byte of encoded)out.push(byte);out.push(0);if((encoded.length+1)%2)out.push(0);
    }
    while(stack.length){
      const {node:n,sibling,depth}=stack.pop();
      if(seen.has(n)||depth>512)throw Error('棋谱结构异常或分支过深');seen.add(n);
      if(seen.size>500000)throw Error('棋谱节点过多');
      if(n.i!==null&&(!Number.isInteger(n.i)||n.i<0||n.i>=225))throw Error('棋谱含越界坐标');
      const children=n.children||[];
      let flags=(sibling?128:0)|(!children.length?64:0)|(!n.isMove||n===book.root?2:0)|(n.comment?8:0)|(n.mark?16:0)|(n.start?4:0)|(n.boardText?1:0);
      out.push(n.i===null?0:(14-Math.floor(n.i/15))*16+n.i%15+1,flags);
      if(n.boardText)out.push(0,1);
      if(n.comment)writeText(n.comment,true);
      if(n.boardText)writeText(n.boardText,false);
      if(out.length>20*1024*1024)throw Error('棋谱超过20MB，未保存');
      for(let i=children.length-1;i>=0;i--)stack.push({node:children[i],sibling:i<children.length-1,depth:depth+1});
    }
    const bytes=Uint8Array.from(out);
    parse(bytes); // Reject invalid/repeated moves before offering a download.
    return bytes;
  }
  const api={parse,serialize,fromRecord,encodeText};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RenLibReader=api;
})(typeof globalThis!=='undefined'?globalThis:this);
