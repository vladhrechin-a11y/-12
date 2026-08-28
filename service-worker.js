const CACHE_NAME = 'pidtrymka-v5';
const BASE = self.registration.scope;

const LOCAL_ASSETS = [
  '', 'index.html', 'app.html', 'manifest.json', 'offline-data.js',
  'service-worker.js', 'icon-192.png', 'icon-512.png', 'app-icon.png',
  'photos/2.1.webp', 'photos/2.2.webp', 'photos/2.3.webp',
  'photos/2.4.webp', 'photos/2.5.webp'
].map(path => new URL(path, BASE).href);

async function cacheLocalAssets(client) {
  const cache = await caches.open(CACHE_NAME);
  let done = 0, total = LOCAL_ASSETS.length;
  const send = () => client && client.postMessage({
    type:'OFFLINE_PROGRESS', done, total, percent:Math.round(done/total*100)
  });
  send();
  for (const url of LOCAL_ASSETS) {
    try {
      const existing = await cache.match(url);
      if (!existing) {
        const response = await fetch(url, {cache:'no-store'});
        if (response && response.ok) await cache.put(url, response.clone());
      }
    } catch (_) {}
    done++; send();
  }
  if (client) client.postMessage({type:'OFFLINE_READY', total});
}

self.addEventListener('install', event => {
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE_NAME);
    for(const url of LOCAL_ASSETS){
      try{
        const existing=await cache.match(url);
        if(!existing){
          const response=await fetch(url,{cache:'no-store'});
          if(response && response.ok) await cache.put(url,response.clone());
        }
      }catch(_){}
    }
  })());
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(k=>k!==CACHE_NAME).map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if(event.data && event.data.type==='PRECACHE_OFFLINE'){
    event.waitUntil(cacheLocalAssets(event.source));
  }
});

self.addEventListener('fetch', event => {
  if(event.request.method!=='GET') return;
  const requestUrl=new URL(event.request.url);
  if(requestUrl.origin!==self.location.origin) return;

  event.respondWith((async()=>{
    const cache=await caches.open(CACHE_NAME);
    const cached=await cache.match(event.request);
    if(cached) return cached;
    try{
      const response=await fetch(event.request);
      if(response && response.ok) await cache.put(event.request,response.clone());
      return response;
    }catch(_){
      if(event.request.mode==='navigate'){
        return cache.match(new URL('app.html',BASE)) || cache.match(new URL('index.html',BASE));
      }
      return new Response('Немає з’єднання.',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}});
    }
  })());
});
