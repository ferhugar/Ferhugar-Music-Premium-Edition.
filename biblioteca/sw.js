const CACHE='fh-library-app-cache-v3';
const ASSETS=['./','./?app=library','./index.html','./manifest.json','./manifest.json?v=3','./pwa.js','./pwa.js?v=3','./icon-192.png','./icon-512.png','../music-library-db.js','../music-library-ui.js','../dj-skin.webp'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('fh-library-app-cache-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const req=event.request,u=new URL(req.url);if(req.method!=='GET'||u.origin!==location.origin)return;
 event.respondWith(fetch(req).then(async response=>{if(response.ok){const copy=response.clone();await caches.open(CACHE).then(c=>c.put(req,copy)).catch(()=>{})}return response}).catch(async()=>await caches.match(req)|| (req.mode==='navigate'?await caches.match('./index.html'):Response.error())));
});