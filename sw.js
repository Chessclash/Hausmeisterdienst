/* Offline shell for public GitHub Pages installation; no external traffic or user data cached. */
const PREFIX='auftrag-objekt-mobile-'+new URL(self.registration.scope).pathname+':';
const CACHE=PREFIX+'v15.1-employee-login';
const FILES=['./index.html','./style.css?v=workflow15a','./app.js?v=workflow15a','./extra.js?v=workflow15a','./meter-ocr.js?v=workflow15a','./vendor/ocr/tesseract.min.js','./vendor/ocr/worker.min.js','./workflow.js?v=workflow15a','./firebase-config.js','./cloud.js?v=workflow15a','./offline.js?v=workflow15a','./employee-i18n.js?v=workflow15a','./chat.js?v=workflow15a','./qr.js','./meter-pdf.js?v=workflow15a','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png','./apple-touch-icon.png'];
const urls=FILES.map(f=>new URL(f,self.registration.scope).href);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(urls))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=='GET'||u.origin!==self.location.origin)return;
 const shell=new URL('./index.html',self.registration.scope).href;
 const nav=req.mode==='navigate'&&(u.pathname===new URL(self.registration.scope).pathname||u.pathname===new URL(shell).pathname);
 if(!nav&&!urls.includes(u.href))return;
 event.respondWith(fetch(req).then(response=>{if(response.ok&&!response.redirected){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(c=>c.put(nav?shell:u.href,copy)));}return response;}).catch(async()=>{const hit=await caches.match(nav?shell:u.href);if(hit)return hit;return Response.error();}));
});
