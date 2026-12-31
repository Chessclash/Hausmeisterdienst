const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const html=read('index.html');
const page=(v,b='workflowNew')=>html.replaceAll('workflow169',b).replace('content="16.9"','content="'+v+'"');
function fixture({remote=html,online=true,safe=true}={}){
 const requests=[],restarts=[],handlers={},docEvents={},controls={},host={dataset:{releaseLang:'de'},hidden:true,hasAttribute:k=>k==='data-release-banner',querySelector:k=>(controls[k]??={hidden:false,textContent:'',disabled:false})};
 const document={hidden:false,querySelectorAll:()=>[host],addEventListener:(k,fn)=>docEvents[k]=fn};
 const window={document,URL,location:{href:'https://example.test/Hausmeisterdienst/?keep=1#existing',protocol:'https:',replace:u=>restarts.push(u)},navigator:{onLine:online},addEventListener:(k,fn)=>handlers[k]=fn,setInterval:fn=>{handlers.interval=fn},fetch:async(url,options)=>{requests.push({url,options});if(remote instanceof Error)throw remote;return {ok:true,text:async()=>remote};},console};
 vm.runInNewContext(read('app-version.js'),{window,URL,console});
 const V=window.AppRelease;
 const click=a=>docEvents.click({target:{closest:()=>({dataset:{releaseAction:a}})}});
 return {V,requests,restarts,controls,host,window,handlers,docEvents,click,start:()=>V.start(()=>safe),setSafe:v=>safe=v,setRemote:v=>remote=v};
}
test('visible active release and actual deployed metadata are identical across all assets',()=>{
 const f=fixture(),v=f.V,meta=v._test.metadata(html),sw=read('sw.js');
 assert.equal(v.version,'16.9');assert.equal(meta.version,v.version);assert.equal(meta.released,v.released);assert.equal(meta.build,v.build);
 assert.ok(sw.includes("const VERSION='"+v.version+"'"));assert.ok(sw.includes("const BUILD='"+v.build+"'"));
 for(const asset of ['app-version.js','app.js','cloud.js','workflow.js','style.css']){assert.ok(html.includes(asset+'?v='+v.build));assert.ok(sw.includes(asset+'?v='+v.build));}
 assert.match(v.panel('de'),/Aktive Version.*16\.9/);assert.match(v.panel('de'),/31\.12\.2026/);
 assert.match(v.panel('en'),/Active version/);assert.match(v.panel('ary'),/النسخة الحالية/);assert.match(v.panel('de',true),/app-release-compact/);
 assert.match(read('cloud.js'),/AppRelease\?\.panel\('de',true\)/);assert.match(read('workflow.js'),/AppRelease\.panel\(lang\)/);assert.match(read('app.js'),/AppRelease\.panel\('de'\)/);
 assert.match(read('app.js'),/AppRelease\?\.banner\('de'\)/);assert.match(read('workflow.js'),/AppRelease\?\.banner\(lang\)/);
});
test('numeric versions compare correctly; malformed and partial deployments cannot report success',()=>{
 const f=fixture(),{compare,metadata}=f.V._test;
 assert.equal(compare('15.10','15.3'),1);assert.equal(compare('15.3.0','15.3'),0);assert.equal(compare('16.9','15.109'),1);assert.equal(compare('14.9','15.3'),-1);
 assert.throws(()=>compare('latest','15.3'));assert.throws(()=>metadata('<html>old</html>'));assert.throws(()=>metadata(page('16.9').replace('src="app.js?v=workflowNew"','src="app.js?v=workflow153"')));
});
test('initial automatic check is network-only, manual check and current version state are accurate',async()=>{
 const f=fixture();f.start();assert.equal(await f.V.check(), 'current');assert.equal(f.requests.length,1);
 const r=f.requests[0],url=new URL(r.url);assert.equal(url.pathname,'/Hausmeisterdienst/index.html');assert.ok(url.searchParams.has('__release_check'));assert.equal(url.searchParams.has('keep'),false);assert.equal(url.hash,'');
 assert.equal(r.options.cache,'no-store');assert.equal(r.options.credentials,'omit');assert.equal(r.options.referrerPolicy,'no-referrer');assert.equal(f.host.hidden,true);assert.match(f.V.panel(),/aktuelle Version/);
 f.click('check');await f.V.check();assert.equal(f.requests.length,2);assert.equal(f.restarts.length,0);
});
test('newer release shows an update without automatic reload; unsafe state blocks restart',async()=>{
 const f=fixture({remote:page('16.10'),safe:false});f.start();assert.equal(await f.V.check(),'available');assert.equal(f.host.hidden,false);assert.match(f.V.panel(),/Version 16\.10 ist verfügbar/);assert.equal(f.restarts.length,0);
 f.click('reload');assert.equal(f.restarts.length,0);assert.equal(f.V._test.notice(),'blocked');assert.match(f.V.panel(),/wartende Änderungen synchronisieren/);
 f.setSafe(true);f.click('reload');assert.equal(f.restarts.length,1);const next=new URL(f.restarts[0]);assert.equal(next.searchParams.get('update'),'16.10');assert.equal(next.searchParams.get('keep'),'1');assert.equal(next.hash,'#existing');
});
test('older deployment, offline and failed network never indicate a current version',async()=>{
 const f=fixture({remote:page('15.1')});f.start();assert.equal(await f.V.check(),'older');assert.equal(f.host.hidden,true);
 f.window.navigator.onLine=false;assert.equal(await f.V.check(true),'offline');assert.equal(f.requests.length,1);
 f.window.navigator.onLine=true;f.setRemote(new Error('offline'));assert.equal(await f.V.check(true),'failed');assert.equal(f.requests.length,2);
 f.setRemote(html);f.handlers.online();assert.equal(await f.V.check(),'current');assert.equal(f.restarts.length,0);
});
test('concurrent checks share one request; auto launch, foreground and online events do not force reload',async()=>{
 const f=fixture({remote:page('16.9')});f.start();const a=f.V.check(true),b=f.V.check(true);assert.strictEqual(a,b);await a;assert.equal(f.requests.length,1);
 f.docEvents.visibilitychange();await f.V.check();assert.equal(f.requests.length,1);
 f.handlers.online();await f.V.check();assert.equal(f.requests.length,2);assert.equal(f.restarts.length,0);
});
test('service worker passes version probes through and never mixes new HTML with old shell cache',async()=>{
 const handlers={},puts=[],cache={put:async(k,r)=>{puts.push({k,html:await r.text()})}},scope='https://example.test/Hausmeisterdienst/',oldShell=new Response(html),env={URL,Request,Response,caches:{open:async()=>cache},fetch:async()=>new Response(page('16.10'))};
 cache.match=async()=>oldShell.clone();env.self={registration:{scope},location:{origin:'https://example.test'},addEventListener:(k,fn)=>handlers[k]=fn};
 vm.runInNewContext(read('sw.js'),env);
 function request(url,mode='navigate'){let promised;const waits=[];handlers.fetch({request:{url,method:'GET',mode},respondWith:p=>promised=p,waitUntil:p=>waits.push(p)});return {promised,waits};}
 assert.equal(request(scope+'index.html?__release_check=1','cors').promised,undefined);
 let r=request(scope+'?update=16.10');assert.match(await (await r.promised).text(),/content="16\.10"/);await Promise.all(r.waits);assert.equal(puts.length,0);
 env.fetch=async()=>new Response(html);r=request(scope);await r.promised;await Promise.all(r.waits);assert.equal(puts.length,1);assert.match(puts[0].html,/content="16\.9"/);
 env.fetch=async()=>{throw new Error('offline')};r=request(scope);assert.match(await (await r.promised).text(),/content="16\.9"/);
 assert.doesNotMatch(read('sw.js'),/self\.skipWaiting\(/);
});
