/* Offline shell for public GitHub Pages; no external traffic or user data cached. */
const VERSION='16.9';
const BUILD='workflow169';
const PREFIX='auftrag-objekt-mobile-'+new URL(self.registration.scope).pathname+':';
const CACHE=PREFIX+'v'+VERSION+'-release';
const FILES=['./index.html','./style.css?v=workflow169','./app.js?v=workflow169','./nav-icons.js?v=workflow169','./app-version.js?v=workflow169','./extra.js?v=workflow169','./meter-ocr.js?v=workflow169','./vendor/ocr/tesseract.min.js','./vendor/ocr/worker.min.js','./workflow.js?v=workflow169','./firebase-config.js','./release-169.js?v=workflow169','./cloud.js?v=workflow169','./offline.js?v=workflow169','./employee-i18n.js?v=workflow169','./chat.js?v=workflow169','./qr.js','./meter-pdf.js?v=workflow169','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png','./apple-touch-icon.png'];
const urls=FILES.map(f=>new URL(f,self.registration.scope).href);
const shell=new URL('./index.html',self.registration.scope).href;
const isOwnShell=html=>html.includes('<meta name="app-release" content="'+VERSION+'">')&&html.includes('<meta name="app-build" content="'+BUILD+'">')&&html.includes('src="app-version.js?v='+BUILD+'"');
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})));
 const page=await cache.match(shell);
 if(!page||!isOwnShell(await page.text()))throw Error('Release shell not ready');
})()));
// Deliberately do not skipWaiting: other open tabs can finish editing on their current shell.
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=='GET'||u.origin!==self.location.origin)return;
 // Update probes always use the network, never the offline shell.
 if(u.searchParams.has('__release_check'))return;
 const nav=req.mode==='navigate'&&(u.pathname===new URL(self.registration.scope).pathname||u.pathname===new URL(shell).pathname);
 if(!nav&&!urls.includes(u.href))return;
 event.respondWith(fetch(req,nav?{cache:'no-store'}:undefined).then(response=>{
  if(response.ok&&!response.redirected){
   const copy=response.clone();
   event.waitUntil((async()=>{
    // A newer HTML shell is fine to display online but cannot be cached with old assets.
    if(nav&&!isOwnShell(await copy.clone().text()))return;
    await (await caches.open(CACHE)).put(nav?shell:u.href,copy);
   })().catch(()=>{}));
  }
  return response;
 }).catch(async()=>{
  return await (await caches.open(CACHE)).match(nav?shell:u.href)||Response.error();
 }));
});
