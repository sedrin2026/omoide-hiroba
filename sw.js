// V38 source; workflow replaces cache name per deployment.
const CACHE='omoide-hiroba-v5-offline-voice';
const FILES=['./','./index.html','./style.css','./data.js','./voice.js','./app.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await cache.addAll(FILES.map(f=>new Request(f,{cache:'reload'})));
 const manifest=await fetch('./voice-manifest.json',{cache:'reload'});
 if(!manifest.ok)throw Error('音声ファイル未生成');
 const data=await manifest.clone().json();
 if(data.appBuild!==38||!data.clips||!Object.keys(data.clips).length)throw Error('音声ファイルなし');
 await cache.put('./voice-manifest.json',manifest);
 const clips=Array.from(new Set(Object.values(data.clips)));
 for(let i=0;i<clips.length;i+=16)await cache.addAll(clips.slice(i,i+16).map(f=>new Request(f,{cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('omoide-hiroba-')&&key!==CACHE)await caches.delete(key);await self.clients.claim()})()));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url),base=new URL('./',self.registration.scope);
 if(req.method==='POST'&&url.origin===base.origin&&url.pathname===new URL('share-photo',base).pathname){event.respondWith(receiveSharedPhotos(req,base));return}
 if(req.method!=='GET'||url.origin!==base.origin||!url.pathname.startsWith(base.pathname))return;
 if(req.mode==='navigate'){event.respondWith(caches.open(CACHE).then(c=>c.match('./index.html')).then(cached=>cached||fetch(req)));return}
 const file=url.pathname.slice(base.pathname.length);
 if(!FILES.some(f=>new URL(f,base).pathname===url.pathname)&&file!=='voice-manifest.json'&&!/^voices\/[a-f0-9]{20}\.mp3$/.test(file))return;
 // A media player may request byte ranges. Serve ranges from the offline MP3.
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE),cached=await cache.match(url.href,{ignoreSearch:true});
  if(!cached)return fetch(req);
  const range=req.headers.get('range');
  if(!range||!file.endsWith('.mp3'))return cached;
  const bytes=await cached.arrayBuffer(),m=range.match(/^bytes=(\d*)-(\d*)$/);
  if(!m)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+bytes.byteLength}});
  const end=m[1]?Math.min(m[2]?Number(m[2]):bytes.byteLength-1,bytes.byteLength-1):bytes.byteLength-1;
  const start=m[1]?Number(m[1]):Math.max(0,bytes.byteLength-Number(m[2]));
  if(!Number.isFinite(start)||start<0||start>end||start>=bytes.byteLength)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+bytes.byteLength}});
  return new Response(bytes.slice(start,end+1),{status:206,headers:{'Content-Type':'audio/mpeg','Content-Length':String(end-start+1),'Content-Range':'bytes '+start+'-'+end+'/'+bytes.byteLength,'Accept-Ranges':'bytes'}});
 })());
});

self.addEventListener('message',event=>{if(event.data?.type==='VOICE_CACHE_STATUS')event.waitUntil((async()=>{const cache=await caches.open(CACHE);if(await cache.match('./voice-manifest.json'))event.source?.postMessage({type:'VOICE_OFFLINE_READY'})})())});

// Receive Android's share operation locally. No photo is transmitted to the server.
async function receiveSharedPhotos(req,base){
 let count=0;
 try{
  const form=await req.formData(),files=form.getAll('photos').filter(f=>f instanceof Blob&&/^image\//.test(f.type)&&f.size>0&&f.size<=20*1024*1024);
  if(files.length){
   const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('omoide-photos',1);r.onupgradeneeded=()=>r.result.createObjectStore('images',{keyPath:'id',autoIncrement:true});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
   await new Promise((resolve,reject)=>{const tx=db.transaction('images','readwrite'),store=tx.objectStore('images');for(const blob of files)store.add({blob});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)});
   count=files.length;db.close();
  }
 }catch{}
 const target=new URL('./',base);target.searchParams.set('album',count?'shared':'empty');return Response.redirect(target.href,303);
}
