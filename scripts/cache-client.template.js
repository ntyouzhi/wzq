(function(){
  'use strict';
  const MANIFEST = __MANIFEST__;
  const expectedWorkerURL=new URL('./wzq-isolation-sw.js',location.href).href;
  let current=null,busy=false,prepared=false,refreshTimer=null,cacheError='',prepareSerial=0;
  const api=window.WZQ_CACHE={manifest:MANIFEST,needsReload:false};
  api.snapshot=()=>({...current,error:cacheError,busy});
  function render(){
    const badge=document.getElementById('engineCacheBadge'),detail=document.getElementById('engineCacheStatus'),check=document.getElementById('engineCacheCheck');
    const text=cacheError?'缓存未完成':current?.needsReload?'有新版本':current?.ready?'已缓存／可离线':busy?'缓存准备中':current?'缓存 '+current.count+'/'+current.total:'缓存检查中';
    if(badge){badge.textContent=text;badge.dataset.ready=String(!!current?.ready);badge.title=cacheError||('引擎 '+MANIFEST.engineVersion+' · '+(current?.ready?'页面和引擎已缓存，断网后可重新打开':'首次仍先使用轻量引擎；完整缓存准备后可离线重开'));}
    if(detail)detail.textContent=(cacheError?cacheError:current?.ready?'已校验 · 页面与引擎可离线':current?'引擎文件 '+current.count+'/'+current.total+' · '+(current.shellReady?'页面已缓存':'页面待缓存'):'正在检查离线缓存')+' · '+MANIFEST.engineVersion.slice(-8);
    if(check){check.textContent=api.needsReload?'刷新应用':busy?'校验中…':'检查更新';check.disabled=busy;}
  }
  function setStatus(status){current=status;if(status?.ready)cacheError='';api.needsReload=!!status?.needsReload;render();return status;}
  function send(type){return new Promise((resolve,reject)=>{
    const worker=navigator.serviceWorker?.controller;if(!worker||worker.scriptURL!==expectedWorkerURL){reject(Error('当前环境尚未启用离线缓存'));return;}
    const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();reject(Error('缓存检查暂未完成，可稍后重试'));},type==='WZQ_CACHE_PREPARE'?30000:6000);
    channel.port1.onmessage=event=>{clearTimeout(timer);channel.port1.close();if(worker!==navigator.serviceWorker.controller){reject(Error('缓存服务已更新，请重试'));return;}const data=event.data||{};if(data.status)setStatus(data.status);data.ok?resolve(data.status):reject(Error(data.error||'缓存暂不可用'));};
    worker.postMessage({type,engineVersion:MANIFEST.engineVersion,pageVersion:MANIFEST.pageVersion},[channel.port2]);
  });}
  async function refresh(){try{return setStatus(await send('WZQ_CACHE_STATUS'));}catch(e){render();return null;}}
  function scheduleRefresh(){clearTimeout(refreshTimer);refreshTimer=setTimeout(refresh,500);}
  async function prepare(force){if(busy&&!force)return;const serial=++prepareSerial;busy=true;cacheError='';render();try{const status=await send('WZQ_CACHE_PREPARE');if(serial===prepareSerial)setStatus(status);}catch(e){if(serial===prepareSerial)cacheError=e.message;}finally{if(serial===prepareSerial){busy=false;render();}}}
  api.verifyBuffer=async function(url,buffer){
    const parsed=new URL(url,location.href),name=parsed.pathname.split('/').at(-1),spec=MANIFEST.files.find(file=>file.name===name);if(!spec)return buffer;
    if(parsed.searchParams.get('wzqv')!==MANIFEST.engineVersion)throw Error('引擎版本校验失败');
    if(!window.crypto?.subtle)throw Error('当前环境无法校验超级引擎');
    const digest=await crypto.subtle.digest('SHA-256',buffer),hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
    if(buffer.byteLength!==spec.size||hash!==spec.sha256){cacheError='文件校验失败，轻量引擎继续运行';render();throw Error('引擎文件SHA-256校验失败：'+name);}scheduleRefresh();return buffer;
  };
  api.engineState=function(ready){if(ready&&!prepared){prepared=true;prepare();}};
  api.check=async function(){cacheError='';try{const registration=await navigator.serviceWorker.getRegistration(new URL('./',location.href).href);if(registration?.active?.scriptURL===expectedWorkerURL){try{await registration.update();}catch(e){/* Existing validated cache remains usable offline. */}}await refresh();await prepare();return current;}catch(e){cacheError=e.message;render();return null;}};
  if('serviceWorker' in navigator){navigator.serviceWorker.addEventListener('message',event=>{if(event.source===navigator.serviceWorker.controller&&event.data?.type==='WZQ_CACHE_CHANGED')scheduleRefresh();});navigator.serviceWorker.addEventListener('controllerchange',()=>{refresh();if(prepared)prepare(true);});}
  function start(){render();refresh();}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
