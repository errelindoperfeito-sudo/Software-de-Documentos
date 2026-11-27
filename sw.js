const C='caderno-mestre-v5',A=['./','index.html','css/style.css','js/app.js','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/maskable-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(A)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request,o=new URL(r.url),same=o.origin===location.origin;if(r.method!=='GET'||(!same&&!/^fonts\.(googleapis|gstatic)\.com$/.test(o.hostname)))return;
 e.respondWith(caches.match(r,{ignoreSearch:same}).then(h=>{const n=fetch(r).then(x=>{if(x.ok||x.type==='opaque'){const y=x.clone();caches.open(C).then(c=>c.put(r,y))}return x}).catch(()=>h||caches.match('index.html'));return h||n}))});
