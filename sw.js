// 캐시 이름: 앱 파일을 바꾸면 숫자를 올린다
const SHELL='mvs-shell-v10', TEXTS='mvs-texts-v1';
const CORE=['./','index.html','app.js','manifest.json','icon.svg','icons/icon-180.png','icons/icon-192.png','icons/icon-512.png','lib/marked.min.js','lib/purify.min.js','lib/fonts/fonts.css','data/catalog.json'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(SHELL).then(c=>c.addAll(CORE)).catch(()=>{}))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==SHELL&&k!==TEXTS).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const req=e.request;if(req.method!=='GET')return;const url=new URL(req.url);if(url.origin!==location.origin)return;
 // 원문: 한 번 받으면 기기에 두고 먼저 꺼내 쓴다
 if(url.pathname.includes('/texts/')||url.pathname.includes('/lib/ocr/')||url.pathname.includes('/lib/fonts/')){e.respondWith(caches.open(TEXTS).then(async c=>{const hit=await c.match(req);if(hit)return hit;const r=await fetch(req);if(r.ok)c.put(req,r.clone());return r}));return}
 // 표지: 저장본 먼저 (앱을 새로 올리면 캐시 이름이 바뀌어 다시 받는다)
 if(url.pathname.includes('/covers/')){e.respondWith(caches.open(SHELL).then(async c=>{const hit=await c.match(req);if(hit)return hit;const r=await fetch(req);if(r.ok)c.put(req,r.clone());return r}));return}
 // 그 밖의 앱 파일: 인터넷 우선, 성공한 응답만 저장, 안 되면 저장본
 e.respondWith(fetch(req).then(r=>{if(r.ok){const cp=r.clone();caches.open(SHELL).then(c=>c.put(req,cp)).catch(()=>{})}return r}).catch(()=>caches.match(req).then(h=>h||caches.match('index.html'))))});
