/* App release information and read-only same-origin update check.
 * A version check never refreshes the UI, changes data, or reloads automatically. */
(function(root){
'use strict';
const version='16.8',released='2026-12-31',build='workflow168';
const words={
 de:{title:'App-Informationen',active:'Aktive Version',date:'Veröffentlicht am',check:'Auf Updates prüfen',reload:'Jetzt aktualisieren',idle:'Noch nicht geprüft',checking:'Prüfe auf Updates …',current:'Du nutzt die aktuelle Version.',available:'Version {v} ist verfügbar.',offline:'Offline – Update-Prüfung später möglich.',failed:'Update-Prüfung derzeit nicht möglich.',older:'Server liefert noch eine ältere Version. Bitte später erneut prüfen.',blocked:'Bitte erst Eingaben abschließen und wartende Änderungen synchronisieren. Danach kannst du aktualisieren.'},
 en:{title:'App information',active:'Active version',date:'Released on',check:'Check for updates',reload:'Update now',idle:'Not checked yet',checking:'Checking for updates …',current:'You are using the current version.',available:'Version {v} is available.',offline:'Offline – check for updates later.',failed:'Unable to check for updates right now.',older:'The server is still serving an older version. Check again later.',blocked:'Finish your edits and sync pending changes before updating.'},
 ary:{title:'معلومات التطبيق',active:'النسخة الحالية',date:'تاريخ النشر',check:'قلب على التحديثات',reload:'حدّث دابا',idle:'مازال ما تراجعش',checking:'كنقلبو على التحديثات …',current:'عندك آخر نسخة.',available:'النسخة {v} متوفرة.',offline:'بلا إنترنت – قلب على التحديثات من بعد.',failed:'دابا ما قدرناش نقلبو على التحديثات.',older:'السيرفر مازال فيه نسخة قديمة. عاود من بعد.',blocked:'كمّل التغييرات وزامن الخدمة اللي باقية، ومن بعد حدّث.'}
};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels=l=>words[l]||words.de;
const formatDate=(d,l)=>new Date(d+'T12:00:00Z').toLocaleDateString(l==='en'?'en-GB':l==='ary'?'ar-MA':'de-DE',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
const semver=/^(?:0|[1-9]\d{0,3})(?:\.(?:0|[1-9]\d{0,3})){1,2}$/;
function compare(a,b){if(!semver.test(a)||!semver.test(b))throw Error('version');const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++){const d=(x[i]||0)-(y[i]||0);if(d)return Math.sign(d);}return 0;}
function metadata(html){
 // Read the version from the actual deployed HTML, not a possibly out-of-sync manifest.
 const get=name=>html.match(new RegExp('<meta name="'+name+'" content="([^"]*)"\\s*/?>','i'))?.[1]||'';
 const v=get('app-release'),d=get('app-released-at'),b=get('app-build');
 if(!semver.test(v)||!/^\d{4}-\d{2}-\d{2}$/.test(d)||!/^[a-zA-Z0-9_-]{1,60}$/.test(b)||
    !html.includes('src="app-version.js?v='+b+'"')||!html.includes('src="app.js?v='+b+'"'))throw Error('metadata');
 return {version:v,released:d,build:b};
}
let status='idle',latest='',notice='',lastCheck=0,inflight=null,started=false,canReload=()=>false;
const msg=l=>labels(l)[status].replace('{v}',latest);
const note=l=>notice?labels(l)[notice]:'';
const hidden=condition=>condition?' hidden':'';
function controls(l){const w=labels(l);return '<div class="release-actions"><button type="button" class="btn small" data-release-action="check"'+(status==='checking'?' disabled':'')+'>'+esc(w.check)+'</button><button type="button" class="btn primary small" data-release-action="reload"'+hidden(status!=='available')+'>'+esc(w.reload)+'</button></div>';}
function panel(l='de',compact=false){
 const w=labels(l),attr=' data-release-lang="'+esc(l)+'"';
 return '<section class="app-release '+(compact?'app-release-compact':'app-release-panel')+'"'+attr+'>'+(compact?'<p class="release-compact-label">'+esc(w.active)+' <strong>'+version+'</strong> · '+esc(formatDate(released,l))+'</p>':'<h2>'+esc(w.title)+'</h2><dl class="release-info"><div><dt>'+esc(w.active)+'</dt><dd><strong>'+version+'</strong></dd></div><div><dt>'+esc(w.date)+'</dt><dd>'+esc(formatDate(released,l))+'</dd></div></dl>')+
 '<p class="release-status" data-release-status role="status">'+esc(msg(l))+'</p><p class="release-notice" data-release-notice role="status"'+hidden(!notice)+'>'+esc(note(l))+'</p>'+controls(l)+'</section>';
}
function banner(l='de'){
 const w=labels(l);
 return '<aside class="app-release-banner" data-release-lang="'+esc(l)+'" data-release-banner'+hidden(status!=='available')+'><div><p data-release-status role="status">'+esc(msg(l))+'</p><p class="release-notice" data-release-notice role="status"'+hidden(!notice)+'>'+esc(note(l))+'</p></div><button type="button" class="btn primary small" data-release-action="reload">'+esc(w.reload)+'</button></aside>';
}
function paint(){
 for(const host of root.document.querySelectorAll('[data-release-lang]')){
  const l=host.dataset.releaseLang;
  if(host.hasAttribute('data-release-banner'))host.hidden=status!=='available';
  const p=host.querySelector('[data-release-status]');if(p)p.textContent=msg(l);
  const n=host.querySelector('[data-release-notice]');if(n){n.textContent=note(l);n.hidden=!notice;}
  const c=host.querySelector('[data-release-action="check"]');if(c)c.disabled=status==='checking';
  const r=host.querySelector('[data-release-action="reload"]');if(r)r.hidden=status!=='available';
 }
}
function check(force=false){
 if(inflight)return inflight;
 if(!force&&lastCheck&&Date.now()-lastCheck<300000)return Promise.resolve(status);
 lastCheck=Date.now();notice='';latest='';
 if(root.navigator.onLine===false){status='offline';paint();return Promise.resolve(status);}
 if(!/^https?:$/.test(root.location.protocol)){status='failed';paint();return Promise.resolve(status);}
 status='checking';paint();
 inflight=Promise.resolve().then(async()=>{
  const controller=typeof root.AbortController==='function'?new root.AbortController():null;
  const timer=controller?root.setTimeout(()=>controller.abort(),8000):null;
  try{
   const url=new URL('./index.html',root.location.href);url.searchParams.set('__release_check',String(Date.now()));
   const res=await root.fetch(url.href,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',...(controller?{signal:controller.signal}:{})});
   if(!res.ok)throw Error('http');
   const remote=metadata(await res.text()),relation=compare(remote.version,version);
   latest=remote.version;
   status=relation>0?'available':relation<0?'older':'current';
   // Permit the browser to stage the worker. Never force it to activate or reload a tab.
   if(status==='available')root.navigator.serviceWorker?.getRegistration?.().then(r=>r?.update()).catch(()=>{});
  }catch{status=root.navigator.onLine===false?'offline':'failed';}
  finally{if(timer!==null)root.clearTimeout(timer);inflight=null;paint();}
  return status;
 });
 return inflight;
}
function update(){
 if(status!=='available')return;
 if(root.navigator.onLine===false){status='offline';paint();return;}
 // Fail closed on any unsaved or synchronizing state; local outbox remains intact.
 let safe=false;try{safe=canReload()===true;}catch{}
 if(!safe){notice='blocked';paint();return;}
 const url=new URL(root.location.href);url.searchParams.set('update',latest);url.searchParams.set('refresh',String(Date.now()));root.location.replace(url.href);
}
function start(isSafe){
 if(started)return;started=true;canReload=typeof isSafe==='function'?isSafe:()=>false;
 root.document.addEventListener('click',ev=>{
  const b=ev.target.closest?.('[data-release-action]');if(!b||b.disabled)return;
  if(b.dataset.releaseAction==='check')check(true);else if(b.dataset.releaseAction==='reload')update();
 });
 root.addEventListener('online',()=>check(true));
 root.document.addEventListener('visibilitychange',()=>{if(!root.document.hidden)check();});
 root.setInterval(()=>{if(!root.document.hidden)check();},300000);
 check(true);
}
root.AppRelease={version,released,build,panel,banner,check,start,_test:{compare,metadata,status:()=>status,notice:()=>notice,update}};
})(typeof window==='undefined'?globalThis:window);
