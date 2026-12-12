// Generate only on the maintainer's machine. Never write to pages-release.
const fs=require('fs');
if(process.env.GITHUB_ACTIONS)throw Error('录入工具仅供本机使用');
const version=require('./build.cjs');
const render=require('./render.cjs');
const html=render(fs.readFileSync('wzq.html','utf8'),version,true);
const files=Object.fromEntries(['moves','games','openings'].map(k=>[k,'data:application/octet-stream;base64,'+fs.readFileSync('pages-release/live/'+k+'.bin').toString('base64')]));
const admin=html.replace("new URL(name+'.bin?v='+version,baseURL)","baseURL[name]")
  .replace("new URL('./live/',document.baseURI).href",()=>JSON.stringify(files))
  .replace('<title>爱五子棋室','<title>管理员录入 · 爱五子棋室')
  .replace('>实战棋谱库</button>','>管理员棋谱库</button>');
fs.writeFileSync('admin-local.html',admin);
console.log('本机管理员工具已生成 admin-local.html');
