const CACHE='omoide-hiroba-v4';
const FILES=['./','./index.html','./style.css','./data.js','./app.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(FILES.map(f=>new Request(f,{cache:'reload'})));await self.skipWaiting()})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('omoide-hiroba-')&&key!==CACHE)await caches.delete(key);await self.clients.claim()})()));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url),base=new URL('./',self.registration.scope);
 if(req.method!=='GET'||url.origin!==base.origin||!url.pathname.startsWith(base.pathname))return;
 if(req.mode==='navigate'){
  event.respondWith(caches.open(CACHE).then(cache=>cache.match('./index.html')).then(cached=>cached||fetch(req)));return;
 }
 if(!FILES.some(f=>new URL(f,base).pathname===url.pathname))return;
 event.respondWith(caches.open(CACHE).then(cache=>cache.match(req,{ignoreSearch:true})).then(cached=>cached||fetch(req)));
});
