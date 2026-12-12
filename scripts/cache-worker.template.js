/* Chess-room-only cache. Bytes are SHA-256 checked before persistence/use.
   Existing working engine versions remain available to already-open pages. */
'use strict';
const MANIFEST = __MANIFEST__;
const ENGINE_PREFIX='wzq-engine-',SHELL_CACHE='wzq-room-shell-v1';
const base=new URL('./',self.location.href),project=base.pathname!=='/',roomURL=new URL(project?'index.html':'wzq.html',base).href;
const roomPaths=new Set(project?[base.pathname,new URL('index.html',base).pathname,new URL('wzq.html',base).pathname]:[new URL(roomURL).pathname]);
const isRoom=url=>url.origin===base.origin&&roomPaths.has(url.pathname);
const manifestKey=new URL('__wzq_engine_manifest__',base).href;
const writes=new Map();
function cacheName(version){return ENGINE_PREFIX+version;}
function assetURL(name,version){return new URL('engines/rapfi-nnue/'+name+'?wzqv='+encodeURIComponent(version),base).href;}
function isolated(response,room,extra={}){
  const headers=new Headers(response.headers);headers.set('Cross-Origin-Embedder-Policy','require-corp');headers.set('Cross-Origin-Resource-Policy','same-origin');if(room)headers.set('Cross-Origin-Opener-Policy','same-origin');for(const [key,value] of Object.entries(extra))headers.set(key,value);
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
async function verify(buffer,spec){if(buffer.byteLength!==spec.size)throw Error('缓存长度校验失败：'+spec.name);const digest=await crypto.subtle.digest('SHA-256',buffer),hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');if(hash!==spec.sha256)throw Error('SHA-256校验失败：'+spec.name);}
async function manifestFor(version){
  if(version===MANIFEST.engineVersion)return MANIFEST;
  const cache=await caches.open(cacheName(version)),entry=await cache.match(manifestKey);if(!entry)return null;
  try{const value=await entry.json();return value.engineVersion===version&&Array.isArray(value.files)?value:null;}catch(e){return null;}
}
async function broadcast(){const clients=await self.clients.matchAll({type:'window'});for(const client of clients){const url=new URL(client.url);if(isRoom(url))client.postMessage({type:'WZQ_CACHE_CHANGED'});}}
async function cachedAsset(spec,version){
  const cache=await caches.open(cacheName(version)),key=assetURL(spec.name,version);let entry=await cache.match(key);if(!entry&&project){const legacy=new URL('/engines/rapfi-nnue/'+spec.name+'?wzqv='+encodeURIComponent(version),base.origin).href;entry=await cache.match(legacy);if(entry){try{const buffer=await entry.clone().arrayBuffer();await verify(buffer,spec);}catch(e){entry=null;}if(entry){try{await cache.put(key,entry.clone());}catch(e){/* A validated legacy asset remains usable when copying hits quota. */}}}}if(!entry)return null;
  try{const buffer=await entry.arrayBuffer();await verify(buffer,spec);return new Response(buffer,{headers:{'Content-Type':spec.name.endsWith('.js')?'application/javascript':spec.name.endsWith('.wasm')?'application/wasm':'application/octet-stream','X-Wzq-Cache':'hit','X-Wzq-Sha256':spec.sha256,'X-Wzq-Version':version}});}catch(e){await cache.delete(key);return null;}
}
async function commitAsset(response,spec,version){
  const key=assetURL(spec.name,version);if(writes.has(key))return writes.get(key);
  const work=(async()=>{const buffer=await response.arrayBuffer();await verify(buffer,spec);const cache=await caches.open(cacheName(version));await cache.put(key,new Response(buffer,{headers:{'Content-Type':spec.name.endsWith('.js')?'application/javascript':spec.name.endsWith('.wasm')?'application/wasm':'application/octet-stream','X-Wzq-Sha256':spec.sha256,'X-Wzq-Version':version}}));const manifest=await manifestFor(version);await cache.put(manifestKey,new Response(JSON.stringify(manifest)));await broadcast();return buffer;})();
  writes.set(key,work);try{return await work;}finally{if(writes.get(key)===work)writes.delete(key);}
}
async function assetResponse(request,spec,version,event){
  const hit=await cachedAsset(spec,version);if(hit)return isolated(hit,false);
  try{const response=await fetch(new Request(request,{cache:'no-store'}));if(!response.ok||response.type==='opaque')throw Error('引擎资源下载失败');
    if(spec.name.endsWith('.js')){const buffer=await response.arrayBuffer();await verify(buffer,spec);event.waitUntil(commitAsset(new Response(buffer),spec,version).catch(()=>{}));return isolated(new Response(buffer,{headers:{'Content-Type':'application/javascript'}}),false,{'X-Wzq-Cache':'network','X-Wzq-Version':version});}
    const task=commitAsset(response.clone(),spec,version);
    event.waitUntil(task.catch(()=>{}));return isolated(response,false,{'X-Wzq-Cache':'network','X-Wzq-Version':version});
  }catch(e){return isolated(new Response(String(e.message||e),{status:503}),false,{'X-Wzq-Cache':'unavailable'});}
}
async function rememberShell(response){
  if(!response.ok||response.type==='opaque')return false;
  const text=await response.text();if(!text.includes('name="wzq-build" content="'+MANIFEST.pageVersion+'"'))return false;
  const cache=await caches.open(SHELL_CACHE);await cache.put(roomURL,new Response(text,{headers:{'Content-Type':'text/html; charset=utf-8','X-Wzq-Page':MANIFEST.pageVersion}}));await broadcast();return true;
}
async function roomResponse(request,event){
  try{const response=await fetch(request);if(!response.ok)throw Error('页面下载失败');event.waitUntil(rememberShell(response.clone()).catch(()=>{}));return isolated(response,true);}
  catch(e){const cache=await caches.open(SHELL_CACHE),hit=await cache.match(roomURL);return hit?isolated(hit,true,{'X-Wzq-Offline':'1'}):isolated(new Response('首次使用需要联网，轻量引擎包含在棋室页面中。',{status:503}),true);}
}
async function cacheStatus(version,pageVersion){
  const manifest=await manifestFor(version),cache=await caches.open(cacheName(version)),shell=await (await caches.open(SHELL_CACHE)).match(roomURL);let count=0;
  if(manifest)for(const spec of manifest.files){const entry=await cache.match(assetURL(spec.name,version));if(entry&&entry.headers.get('X-Wzq-Sha256')===spec.sha256)count++;}
  const shellReady=!!shell&&shell.headers.get('X-Wzq-Page')===pageVersion;
  return {engineVersion:version,workerVersion:MANIFEST.engineVersion,pageVersion:MANIFEST.pageVersion,count,total:manifest?.files.length||MANIFEST.files.length,shellReady,ready:!!manifest&&count===manifest.files.length&&shellReady,needsReload:pageVersion!==MANIFEST.pageVersion};
}
async function prepareCache(version,pageVersion){
  const manifest=await manifestFor(version);if(!manifest)throw Error('引擎版本已变化，请刷新应用');
  for(const spec of manifest.files){if(await cachedAsset(spec,version))continue;const key=assetURL(spec.name,version);if(writes.has(key)){await writes.get(key);continue;}const response=await fetch(new Request(key,{cache:'no-store'}));if(!response.ok)throw Error('缓存下载失败：'+spec.name);await commitAsset(response,spec,version);}
  if(pageVersion===MANIFEST.pageVersion){try{await rememberShell(await fetch(new Request(roomURL,{cache:'no-store'})));}catch(e){const old=await (await caches.open(SHELL_CACHE)).match(roomURL);if(!old)throw e;}}
  return cacheStatus(version,pageVersion);
}
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);if(request.method!=='GET'||url.origin!==base.origin)return;
  if(isRoom(url)){event.respondWith(roomResponse(request,event));return;}
  const directory=base.pathname+'engines/rapfi-nnue/';if(!url.pathname.startsWith(directory))return;
  const name=url.pathname.slice(directory.length);if(!MANIFEST.files.some(spec=>spec.name===name)){event.respondWith(fetch(request).then(r=>isolated(r,false)));return;}
  const version=url.searchParams.get('wzqv');if(!version){event.respondWith(fetch(request).then(r=>isolated(r,false)));return;}
  if(!/^rapfi-[a-f0-9]{16}$/.test(version)){event.respondWith(Promise.resolve(isolated(new Response('无效引擎版本',{status:409}),false)));return;}
  event.respondWith((async()=>{const manifest=await manifestFor(version),spec=manifest?.files.find(spec=>spec.name===name);return spec?assetResponse(request,spec,version,event):isolated(new Response('引擎版本不匹配，请刷新应用',{status:409}),false);})());
});
self.addEventListener('message',event=>{
  const message=event.data||{},port=event.ports?.[0];if(!port||!event.source?.url)return;const source=new URL(event.source.url);if(!isRoom(source))return;
  if(!['WZQ_CACHE_STATUS','WZQ_CACHE_PREPARE'].includes(message.type)||!/^rapfi-[a-f0-9]{16}$/.test(message.engineVersion||''))return;
  const work=(message.type==='WZQ_CACHE_PREPARE'?prepareCache(message.engineVersion,message.pageVersion):cacheStatus(message.engineVersion,message.pageVersion)).then(status=>port.postMessage({ok:true,status}),async error=>port.postMessage({ok:false,error:String(error.message||error),status:await cacheStatus(message.engineVersion,message.pageVersion)}));event.waitUntil(work);
});
