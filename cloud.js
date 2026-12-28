/* Local-first UI bridge for one company's dedicated Firebase project.
 * Cloud records are separated by entity, protected by verified email membership,
 * and saved transactionally with optimistic revision checks.
 */
(function(root){
'use strict';
const cfg=root.FIREBASE_CONFIG||{};
const configured=Object.values(cfg).some(Boolean);
const readyConfig=['apiKey','authDomain','projectId','appId'].every(k=>typeof cfg[k]==='string'&&cfg[k].trim());
const kinds=['jobs','objects','materials','meters','employees'];
const clone=x=>JSON.parse(JSON.stringify(x));
const stable=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(stable).join(',')+']':'{'+Object.keys(x).sort().filter(k=>x[k]!==undefined).map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}';
function flatten(s){const out=new Map();for(const kind of kinds)for(const item of s[kind]||[]){if(!/^[A-Za-z0-9_-]{1,100}$/.test(item.id))throw Error('Ungültige Datensatz-ID.');const id=kind+'_'+item.id;if(out.has(id))throw Error('Doppelte Datensatz-ID.');out.set(id,{kind,id:item.id,payload:stable(item)})}out.set('company_profile',{kind:'company',id:'profile',payload:stable(s.company)});return out;}
function changes(old,next){const out=[];for(const [key,data] of next){if(old.get(key)?.payload!==data.payload)out.push({key,data})}for(const [key] of old)if(!next.has(key))out.push({key,data:null});return out;}
function parseRecords(rows){const out={jobs:[],objects:[],materials:[],meters:[],employees:[],company:{},prefs:{}};for(const [key,r] of rows){const data=r.payload;if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Ungültiger Cloud-Datensatz.');if(r.kind==='company'&&key==='company_profile')out.company=data;else if(kinds.includes(r.kind)&&key===r.kind+'_'+r.id&&data.id===r.id)out[r.kind].push(data);else throw Error('Unbekannter Cloud-Datensatz.');}return out;}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const email=s=>String(s||'').trim().toLowerCase();
const validEmail=s=>/^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(s)&&s.length<=254;
const by=id=>document.getElementById(id);
let adapter,auth,db,A,F,current=null,role='',connected=false,memberStop,recordStop,remote=new Map(),base=new Map(),versions=new Map(),pending=false,deferred=false,failure=null,mode='loading',generation=0,localOriginal=null,lastError='',initializing=false,sessionStamp=0;
function errorText(err){const c=err?.code||'';if(c.includes('permission-denied'))return 'Zugriff verweigert. Bitte Berechtigung und Firestore-Regeln prüfen.';if(c.includes('unavailable')||c.includes('network-request-failed'))return 'Keine Verbindung zur Cloud. Bitte Internetverbindung prüfen.';if(c.includes('invalid-credential')||c.includes('wrong-password')||c.includes('user-not-found'))return 'E-Mail oder Passwort ist falsch.';if(c.includes('email-already-in-use'))return 'Dieses Konto existiert bereits. Bitte anmelden.';if(c.includes('weak-password'))return 'Das Passwort ist zu schwach.';return err?.message||'Unbekannter Fehler.';}
function gate(title,body){mode='gate';by('app').hidden=true;by('app').inert=true;const m=by('modal');if(m?.open)m.close();if(m)m.innerHTML='';by('cloud-gate').hidden=false;by('cloud-gate').innerHTML='<div class="cloud-login"><div class="cloud-brand">Auftrag / Objekt</div><h1>'+esc(title)+'</h1>'+body+'</div>'}
function gateMessage(s){const el=by('cloud-message');if(el)el.textContent=s}
function showAuth(signup=false){gate(signup?'Konto erstellen':'Anmelden','<p>Gemeinsamer Unternehmens-Arbeitsbereich</p><form id="cloud-auth-form"><label for="cloud-email">E-Mail</label><input id="cloud-email" type="email" name="email" class="field" required autocomplete="email"><label for="cloud-password">Passwort</label><input id="cloud-password" name="password" type="password" class="field" minlength="6" required autocomplete="'+(signup?'new-password':'current-password')+'"><button class="btn primary" type="submit">'+(signup?'Registrieren':'Anmelden')+'</button></form><p id="cloud-message" class="cloud-message" role="status"></p><div class="cloud-links"><button class="btn" id="cloud-switch">'+(signup?'Bereits ein Konto?':'Konto erstellen')+'</button><button class="btn" id="cloud-reset">Passwort zurücksetzen</button></div><p class="sub">Nur freigeschaltete, bestätigte E-Mail-Adressen können Unternehmensdaten sehen.</p>');
 by('cloud-switch').onclick=()=>showAuth(!signup);by('cloud-reset').onclick=async()=>{const v=email(by('cloud-email').value);if(!validEmail(v)){gateMessage('Bitte zuerst die E-Mail-Adresse eingeben.');return}try{await A.sendPasswordResetEmail(auth,v);gateMessage('Wenn das Konto existiert, wurde eine E-Mail zum Zurücksetzen angefordert.')}catch(err){gateMessage(errorText(err))}};
 by('cloud-auth-form').onsubmit=async ev=>{ev.preventDefault();const f=ev.target,submit=f.querySelector('button');submit.disabled=true;const v=email(f.elements.email.value);try{if(signup){const u=await A.createUserWithEmailAndPassword(auth,v,f.elements.password.value);await A.sendEmailVerification(u.user);await refreshUser(u.user)}else{await A.signInWithEmailAndPassword(auth,v,f.elements.password.value)}}catch(err){gateMessage(errorText(err));submit.disabled=false}};
}
function showVerify(u){gate('E-Mail bestätigen','<p>Bestätige die Adresse <strong>'+esc(u.email)+'</strong> über den Link in deinem Postfach. Danach hier erneut prüfen.</p><div class="stack"><button class="btn primary" id="cloud-verify">Bestätigung prüfen</button><button class="btn" id="cloud-resend">Bestätigungs-E-Mail erneut senden</button><button class="btn" id="cloud-signout">Abmelden</button></div><p id="cloud-message" class="cloud-message" role="status"></p>');
 by('cloud-verify').onclick=async()=>{try{await u.reload();await u.getIdToken(true);await refreshUser(u)}catch(err){gateMessage(errorText(err))}};by('cloud-resend').onclick=async()=>{try{await A.sendEmailVerification(u);gateMessage('Bestätigungs-E-Mail angefordert.')}catch(err){gateMessage(errorText(err))}};by('cloud-signout').onclick=()=>A.signOut(auth);
}
function showNoAccess(){gate('Noch kein Unternehmenszugang','<p>'+esc(current?.email)+' ist bestätigt, aber noch nicht für dieses Unternehmen freigeschaltet. Bitte die Geschäftsleitung, die Adresse in der App freizugeben.</p><div class="stack"><button class="btn primary" id="cloud-retry">Zugang erneut prüfen</button><button class="btn" id="cloud-signout">Abmelden</button></div><p id="cloud-message" class="cloud-message" role="status"></p>');by('cloud-retry').onclick=()=>refreshUser(auth.currentUser);by('cloud-signout').onclick=()=>A.signOut(auth)}
const roleLabel=r=>({admin:'Administrator',lead:'Teamleitung',member:'Mitarbeitende'}[r]||'Kein Zugang');
const rightNames={jobs:'Aufträge bearbeiten und erledigen',meters:'Zählerstände erfassen und bearbeiten',damage:'Schadensmeldungen erstellen und bearbeiten',plan:'Aufträge anlegen, bearbeiten und Einsätze planen'};
const defaults=r=>({jobs:true,meters:true,damage:true,plan:r==='lead'});
let access={objectIds:[],temporary:{},permissions:{}}, scopeStamp=0, scopeKey='', expiryTimer=null, querySpecs=[];
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(id);
function normalizeAccess(data){const temporary={};for(const [id,t] of Object.entries(data?.temporary||{}))if(validId(id)&&typeof t?.toMillis==='function')temporary[id]=t.toMillis();return {role:data?.role||'',name:String(data?.name||''),objectIds:[...new Set((Array.isArray(data?.objectIds)?data.objectIds:[]).filter(validId))].sort(),temporary,permissions:Object.fromEntries(Object.keys(rightNames).map(k=>[k,data?.permissions?.[k]===true]))};}
function activeIds(a=access,now=Date.now()){return [...new Set([...a.objectIds,...Object.keys(a.temporary).filter(id=>a.temporary[id]>now)])].sort()}
function allowed(id){return role==='admin'||activeIds().includes(id)}
function can(k){return !configured||role==='admin'||access.permissions[k]===true}
function stopRecords(){stopWorkflow();if(recordStop)recordStop();recordStop=null;clearTimeout(expiryTimer);expiryTimer=null;scopeStamp++;querySpecs=[];connected=false;remote=new Map();base=new Map();versions=new Map();pending=false;deferred=false;failure=null;by('cloud-busy').hidden=true;if(by('modal'))by('modal').inert=false;}
function stop(){if(memberStop)memberStop();memberStop=null;stopRecords();role='';scopeKey='';access={objectIds:[],temporary:{},permissions:{}};}
function clearShared(){const m=by('modal');if(m?.open)m.close();if(m)m.innerHTML='';adapter.clear();by('app').hidden=true;by('app').inert=true;}
function queries(ids){const col=F.collection(db,'records');if(role==='admin')return [col];const q=(kind,field,id)=>F.query(col,F.where('kind','==',kind),F.where(field,'==',id));return [q('company','id','profile'),...ids.flatMap(id=>[q('objects','id',id),q('jobs','payload.objectId',id),q('meters','payload.objectId',id)])];}
const combine=maps=>new Map(maps.flatMap(m=>[...m]));
const rows=s=>new Map(s.docs.map(d=>[d.id,d.data()]));
async function readScoped(){return combine(await Promise.all(querySpecs.map(async q=>rows(await F.getDocsFromServer(q)))));}
function switchScope(a,g,force=false){
 const ids=activeIds(a),sig=stable({...a,ids});
 if(!force&&sig===scopeKey&&recordStop)return;
 scopeKey=sig;stopRecords();role=a.role;access=a;clearShared();
 if(!['admin','lead','member'].includes(role)){showNoAccess();return}
 gate('Objektfreigaben laden','<p>Es werden nur die freigegebenen Objekte und Daten geladen …</p>');
 const sc=scopeStamp, specs=queries(ids);querySpecs=specs;
 const maps=Array(specs.length).fill(null),stops=[];
 recordStop=()=>stops.forEach(fn=>fn());
 for(let i=0;i<specs.length;i++)stops.push(F.onSnapshot(specs[i],{includeMetadataChanges:true},snap=>{
  if(g!==generation||sc!==scopeStamp||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
  maps[i]=rows(snap);if(maps.some(m=>m===null))return;
  remote=combine(maps);if(pending||failure)return;
  if(connected&&(adapter.isEditing()||by('modal')?.open)){deferred=true;decorate();return}
  applyRemote(remote);
 },err=>{if(g===generation&&sc===scopeStamp){if(stable(activeIds())!==stable(ids))switchScope(access,g,true);else blockError(err)}}));
 startWorkflow(ids,g,sc);
 const expiry=Math.min(...Object.values(a.temporary).filter(t=>t>Date.now()));
 if(Number.isFinite(expiry))expiryTimer=setTimeout(()=>switchScope(access,g,true),Math.min(2147483647,Math.max(1,expiry-Date.now()+30)));
}
async function refreshUser(u){
 const g=++generation;stop();current=u;clearShared();
 if(!u){showAuth();return}if(!u.emailVerified){showVerify(u);return}
 gate('Unternehmenszugang prüfen','<p>Verbindung zu Firebase wird hergestellt …</p>');
 try{
  await u.getIdToken(true);if(g!==generation)return;
  memberStop=F.onSnapshot(F.doc(db,'members',email(u.email)),{includeMetadataChanges:true},snap=>{
   if(g!==generation||snap.metadata.fromCache)return;
   switchScope(normalizeAccess(snap.exists()?snap.data():{}),g);
  },err=>{if(g===generation)blockError(err)});
 }catch(err){if(g===generation)blockError(err)}
}
function applyRemote(rows){try{
 const prefs=adapter.prefs();const s=adapter.normalize({...parseRecords(rows),prefs});versions=new Map(rows);base=flatten(s);remote=rows;connected=true;deferred=false;mode='app';by('cloud-gate').hidden=true;by('app').hidden=false;by('app').inert=false;adapter.set(s);decorate();
 }catch(err){blockError(err)}}
function blockError(err){stopRecords();clearShared();gate('Cloud nicht verfügbar','<p>'+esc(errorText(err))+'</p><div class="stack"><button class="btn primary" id="cloud-retry">Erneut versuchen</button><button class="btn" id="cloud-signout">Abmelden</button></div>');by('cloud-retry').onclick=()=>refreshUser(auth.currentUser);by('cloud-signout').onclick=()=>A.signOut(auth)}
function decorate(){
 if(!configured||mode!=='app')return;const app=by('app');let e=by('cloud-strip');if(e)e.remove();const host=app.querySelector('.workspace');if(!host)return;
 const strip=document.createElement('div');strip.id='cloud-strip';strip.className='cloud-strip';strip.innerHTML='<div><strong>'+(!navigator.onLine?'Offline – keine Cloud-Speicherung':pending?'Synchronisiere …':deferred?'Neue Änderungen verfügbar':'Cloud verbunden')+'</strong><span> · '+esc(roleLabel(role))+(role==='admin'?'':' · '+activeIds().length+' Objekte')+'</span></div><div class="cloud-actions">'+(deferred?'<button class="btn small" id="cloud-update">Aktualisieren</button>':'')+'<button class="btn small" id="cloud-team">'+(role==='admin'?'Cloud-Team':'Konto')+'</button></div>';host.insertBefore(strip,host.querySelector('main'));document.body.classList.toggle('cloud-worker',role!=='admin');
 by('cloud-update')?.addEventListener('click',()=>{if(adapter.isEditing()&&!confirm('Ungespeicherte Formulareingaben verwerfen und neue Daten laden?'))return;by('modal')?.close();applyRemote(remote)});
 by('cloud-team').onclick=()=>team();
 if(role!=='admin'){for(const el of app.querySelectorAll('#companyform input,#companyform button,#companyform textarea,#companyform select'))el.disabled=true;filterUI(app);}
}
function canNav(p){return !configured||role==='admin'||!['materials','company'].includes(p)}
function canAction(a){
 if(!configured||role==='admin')return true;
 if(workflowReady&&/^(week-plan-turnus|week-plan-bundle|split-due-bundle)$/.test(a))return can('jobs')||can('plan');
 if(/^nav-/.test(a))return canNav(a.slice(4));
 if(/^(delete-|new-object$|edit-object$|new-employee$|edit-employee$|invite-employee$|import-|export-json$|export-csv$|demo$|accept-company-invite$|new-material$|edit-material$|material-|map-place$|map-clear$)/.test(a))return false;
 if(/^(new-job$|object-job$|duplicate-job$|week-new-job$|week-plan-|week-move-|split-due-bundle$|split-planned-visit$|meter-plan$)/.test(a))return can('plan');
 if(/^(toggle-job$|start-job$|edit-job$|complete-visit$|toggle-visit$)/.test(a))return can('jobs')||can('plan')||can('damage');
 if(/^(meter-read$|meter-bulk$|new-meter$|edit-meter$)/.test(a))return can('meters');
 if(a==='new-damage')return can('damage')||can('plan');
 return true;
}
function filterUI(host){if(!configured||role==='admin'||!host)return;for(const e of host.querySelectorAll('[data-nav],[data-action]'))if(e.dataset.nav?!canNav(e.dataset.nav):!canAction(e.dataset.action))e.hidden=true;if(!can('plan'))for(const e of host.querySelectorAll('[data-drag-type]')){e.removeAttribute('data-drag-type');e.querySelector('.drag-handle')?.remove();}if(!can('jobs')&&!can('plan'))for(const e of host.querySelectorAll('[data-check-job],#visitform input,[form="visitform"]'))e.disabled=true;}
function setBusy(x){pending=x;by('app').inert=x;if(by('modal'))by('modal').inert=x;const overlay=by('cloud-busy');overlay.hidden=!x;if(x)overlay.textContent='Änderungen werden sicher synchronisiert …';decorate();}
function saveRecovery(s,name='Auftrag-Objekt-nicht-synchronisiert.json'){const blob=new Blob([JSON.stringify(s,null,2)],{type:'application/json'}),a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1500)}
function showFailure(err,s){setBusy(false);failure=clone(s);gate('Änderung nicht gespeichert','<p>'+esc(errorText(err))+'</p><p>Die Cloud-Daten wurden nicht überschrieben. Sichere deinen Entwurf und lade anschließend den aktuellen Stand. Bitte gleiche die Änderung manuell ab.</p><div class="stack"><button class="btn primary" id="cloud-recovery">Nicht gespeicherten Entwurf herunterladen</button><button class="btn" id="cloud-reload">Aktuelle Daten laden</button></div>');by('cloud-recovery').onclick=()=>saveRecovery(failure);by('cloud-reload').onclick=()=>{if(confirm('Aktuelle Cloud-Daten laden? Sichere vorher bei Bedarf deinen Entwurf.'))refreshUser(auth.currentUser)}}
function checkWrite(s){const n=flatten(s),diff=changes(base,n);for(const d of diff){if(d.data&&new TextEncoder().encode(d.data.payload).length>800000)throw Error('Ein Datensatz ist zu groß. Bitte weniger bzw. kleinere Fotos verwenden.');if(role!=='admin'){if(!d.data||!['jobs','meters'].includes(d.data.kind))throw Error('Nur die Geschäftsleitung darf diese Änderung durchführen.');const p=JSON.parse(d.data.payload),old=versions.get(d.key)?.payload;if(!allowed(p.objectId)||(old&&old.objectId!==p.objectId))throw Error('Dieses Objekt ist nicht freigegeben.');if(d.data.kind==='meters'&&!can('meters'))throw Error('Keine Freigabe zur Zählerbearbeitung.');if(d.data.kind==='jobs'&&!can('plan')&&!can('jobs')&&!(can('damage')&&p.categories?.length===1&&p.categories[0]==='Schadensmeldung'))throw Error('Keine Bearbeitungsfreigabe.');if(old){const raw={...old},prior=JSON.parse(base.get(d.key).payload);for(const k of new Set([...Object.keys(p),...Object.keys(prior)])){if(stable(p[k])!==stable(prior[k])){if(p[k]===undefined)delete raw[k];else raw[k]=p[k]}}d.data.payload=stable(raw);}}}if(diff.length>100||diff.reduce((n,d)=>n+(d.data?new TextEncoder().encode(d.data.payload).length:0),0)>5000000)throw Error('Zu viele oder zu große Änderungen auf einmal. Bitte in kleineren Schritten speichern.');return {n,diff};}
function write(s){
 if(!configured)return false;if(!connected||pending||failure||!current){adapter.notify('Cloud nicht bereit. Änderungen nicht gespeichert.');return false}
 const snapshot=clone(s);if(!navigator.onLine){showFailure(Error('Keine Internetverbindung.'),snapshot);return false}let diff;try{diff=checkWrite(snapshot).diff;}catch(err){showFailure(err,snapshot);return false}
 if(!diff.length){adapter.savePrefs(snapshot.prefs);return true;}
 const expected=new Map(versions),stamp=generation,scope=scopeStamp,uid=current.uid,mail=email(current.email);setBusy(true);
 (async()=>{let committed=false;try{
  await F.runTransaction(db,async tx=>{const refs=diff.map(d=>F.doc(db,'records',d.key));const snaps=await Promise.all(refs.map(r=>tx.get(r)));for(let i=0;i<diff.length;i++){const actual=snaps[i].exists()?snaps[i].data():undefined,prev=expected.get(diff[i].key);if(actual?.revision!==prev?.revision||(actual&&prev&&actual.updatedAt?.isEqual&&!actual.updatedAt.isEqual(prev.updatedAt)))throw Error('Ein anderer Mitarbeitender hat denselben Datensatz geändert.');}for(let i=0;i<diff.length;i++){const d=diff[i];if(d.data)tx.set(refs[i],{...d.data,payload:JSON.parse(d.data.payload),revision:(expected.get(d.key)?.revision||0)+1,updatedBy:uid,updatedEmail:mail,updatedAt:F.serverTimestamp()});else tx.delete(refs[i]);}});
  committed=true;if(stamp!==generation||scope!==scopeStamp||!role)return;
  adapter.savePrefs(snapshot.prefs);const latest=await readScoped();if(stamp!==generation||scope!==scopeStamp||!role)return;setBusy(false);if(by('modal')?.open)by('modal').close();applyRemote(latest);adapter.notify('Mit der Cloud synchronisiert.');
 }catch(err){if(stamp===generation&&scope===scopeStamp&&role){if(committed){setBusy(false);blockError(Error('Änderung wurde gespeichert, aber der aktuelle Cloud-Stand konnte nicht geladen werden. Bitte erneut verbinden.'));}else showFailure(err,snapshot)}}})();return true;
}

// v10 workflow records live separately so older app versions cannot overwrite them.
let workflowReady=false,workflowRows=new Map(),workflowStops=[],workflowPending=false,workflowState='inactive';
function stopWorkflow(){for(const fn of workflowStops)fn();workflowStops=[];workflowReady=false;workflowRows=new Map();workflowPending=false;workflowState='inactive';}
function workflowRefresh(){if(connected)adapter.refresh?.();}
async function startWorkflow(ids,g,sc){
 try{
  await F.getDocFromServer(F.doc(db,'workflow_meta','access'));
  if(g!==generation||sc!==scopeStamp)return;
  const col=F.collection(db,'workflows'),mine=email(current.email);
  const qs=role==='admin'?[col]:ids.flatMap(id=>[
    F.query(col,F.where('kind','==','assignment'),F.where('objectId','==',id),F.where('assignee','==',mine)),
    F.query(col,F.where('kind','==','request'),F.where('objectId','==',id),F.where('assignee','==',mine)),
    F.query(col,F.where('kind','==','device'),F.where('objectId','==',id))
  ]);
  if(!qs.length){workflowReady=true;workflowState='ready';workflowRefresh();return;}
  const maps=Array(qs.length).fill(null);
  qs.forEach((q,i)=>workflowStops.push(F.onSnapshot(q,{includeMetadataChanges:true},snap=>{
   if(g!==generation||sc!==scopeStamp||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
   maps[i]=rows(snap);if(maps.some(m=>m===null))return;
   workflowRows=combine(maps);workflowReady=true;workflowState='ready';workflowRefresh();
  },err=>{if(g===generation&&sc===scopeStamp){stopWorkflow();workflowState='error';workflowRefresh();adapter.notify(errorText(err));}})));
 }catch(err){if(g===generation&&sc===scopeStamp){workflowState=err?.code==='permission-denied'?'rules':'error';workflowRefresh();}}
}
async function workflowMembers(){
 if(role!=='admin'||!workflowReady)throw Error('Keine Administratorfreigabe.');
 const g=generation,sc=scopeStamp, snap=await F.getDocsFromServer(F.collection(db,'members'));
 if(g!==generation||sc!==scopeStamp||role!=='admin')throw Error('Sitzung geändert.');
 return snap.docs.map(d=>{const a=normalizeAccess(d.data());return {email:d.id,name:a.name||d.id,role:a.role,objects:a.role==='admin'?objectOptions().map(o=>o.id):activeIds(a)};}).filter(m=>['member','lead','admin'].includes(m.role));
}
async function workflowSave(data,expected=0){
 if(!configured||!connected||!workflowReady||workflowPending||!current)throw Error('Arbeitsplanung nicht verbunden.');
 if(!validId(data.id)||!allowed(data.objectId))throw Error('Objekt nicht freigegeben.');
 const g=generation,sc=scopeStamp,mail=email(current.email),uid=current.uid;
 workflowPending=true;
 try{
  const ref=F.doc(db,'workflows',data.id);
  await F.runTransaction(db,async tx=>{
   const snap=await tx.get(ref),old=snap.exists()?snap.data():null;
   if((old?.revision||0)!==expected)throw Error('Dieser Eintrag wurde inzwischen geändert. Bitte erneut öffnen.');
   tx.set(ref,{...data,revision:expected+1,updatedBy:uid,updatedEmail:mail,updatedAt:F.serverTimestamp()});
  });
  if(g!==generation||sc!==scopeStamp)throw Error('Sitzung geändert – bitte aktualisieren.');
  adapter.notify('Mit der Cloud synchronisiert.');
 }finally{if(g===generation&&sc===scopeStamp)workflowPending=false;}
}

function dateOf(ms){const d=new Date(ms-1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function expiration(day){const d=new Date(day+'T00:00:00');d.setDate(d.getDate()+1);return F.Timestamp.fromDate(d)}
function objectOptions(){return [...remote.values()].filter(r=>r.kind==='objects').map(r=>r.payload).sort((a,b)=>a.name.localeCompare(b.name,'de'))}
function memberForm(prefill='',existing=null){
 if(role!=='admin')return;
 const initial=existing?normalizeAccess(existing):{role:'member',name:'',objectIds:[],temporary:{},permissions:defaults('member')};
 if(initial.role==='admin')return;
 const options=objectOptions();
 adapter.modal(existing?'Mitglied bearbeiten':'Mitglied freigeben',
  '<form id="cloud-invite-form"><label>E-Mail-Adresse<input type="email" id="cloud-invite-email" class="field" required '+(existing?'readonly':'')+' value="'+esc(prefill)+'"></label><label>Name (optional)<input class="field" id="cloud-member-name" maxlength="120" value="'+esc(initial.name)+'"></label><label>Rolle<select class="field" id="cloud-member-role"><option value="member">Mitarbeitende</option><option value="lead" '+(initial.role==='lead'?'selected':'')+'>Teamleitung</option></select></label><p class="notice">Ohne Objektfreigabe sind keine Objekt-, Auftrags- oder Zählerdaten sichtbar. Administratoren bleiben geschützt.</p><h3>Objekte freigeben</h3><input class="field" id="cloud-object-search" type="search" placeholder="Objekt suchen"><div class="cloud-object-list">'+(options.length?options.map(o=>'<div class="cloud-object-row" data-object-row data-search="'+esc([o.name,o.address,o.city].join(' ').toLowerCase())+'"><label class="checkboxrow"><input type="checkbox" data-object-id="'+esc(o.id)+'" '+(initial.objectIds.includes(o.id)?'checked':'')+'><span><strong>'+esc(o.name)+'</strong><small>'+esc([o.address,o.city].filter(Boolean).join(' · '))+'</small></span></label><label class="cloud-date-label">Vertretung bis (einschl.)<input type="date" class="field" data-temp-id="'+esc(o.id)+'" value="'+(initial.temporary[o.id]>Date.now()?dateOf(initial.temporary[o.id]):'')+'"></label></div>').join(''):'<p class="muted">Noch keine Objekte vorhanden.</p>')+'</div><h3>Bearbeitungsrechte</h3>'+Object.entries(rightNames).map(([k,label])=>'<label class="checkboxrow"><input type="checkbox" data-right="'+k+'" '+(initial.permissions[k]?'checked':'')+'><span>'+esc(label)+'</span></label>').join('')+'<p class="sub">Alle Rollen sehen nur zugeordnete Objekte. Personal, Material, Stammdatenänderungen und Löschungen bleiben der Geschäftsleitung vorbehalten.</p><p id="cloud-invite-msg" class="cloud-message" role="status"></p></form>',
 '<button type="button" class="btn" id="cloud-back-team">Zurück</button><button type="submit" class="btn primary" form="cloud-invite-form">Freigabe speichern</button>');
 by('cloud-back-team').onclick=team;
 const form=by('cloud-invite-form');by('cloud-object-search').oninput=ev=>{const q=ev.target.value.toLowerCase();for(const r of form.querySelectorAll('[data-object-row]'))r.hidden=!r.dataset.search.includes(q)};
 by('cloud-member-role').onchange=ev=>{const p=defaults(ev.target.value);for(const el of form.querySelectorAll('[data-right]'))el.checked=p[el.dataset.right]};
 form.onsubmit=async ev=>{ev.preventDefault();const v=email(by('cloud-invite-email').value),msg=by('cloud-invite-msg');if(!validEmail(v)){msg.textContent='Bitte eine gültige E-Mail-Adresse eingeben.';return}
 const permanent=[...form.querySelectorAll('[data-object-id]:checked')].map(e=>e.dataset.objectId),temporary={};
 try{for(const el of form.querySelectorAll('[data-temp-id]'))if(el.value&&!permanent.includes(el.dataset.tempId)){const t=expiration(el.value);if(t.toMillis()<=Date.now())throw Error('Vertretungsdatum muss heute oder später liegen.');temporary[el.dataset.tempId]=t}
 if(permanent.length>100||Object.keys(temporary).length>100)throw Error('Maximal 100 dauerhafte bzw. 100 befristete Zuordnungen.');
 const config={role:by('cloud-member-role').value,name:by('cloud-member-name').value.trim(),objectIds:permanent,temporary,permissions:Object.fromEntries([...form.querySelectorAll('[data-right]')].map(e=>[e.dataset.right,e.checked]))};
 const button=by('modal').querySelector('[form="cloud-invite-form"]');button.disabled=true;
 try{const ref=F.doc(db,'members',v),doc=await F.getDocFromServer(ref);if(doc.exists()&&(!existing||doc.data().role==='admin'))throw Error('Diese Adresse besitzt bereits einen Zugang. Bitte über die Mitgliederliste bearbeiten.');
 await F.setDoc(ref,config);if(existing){team();return}
 const url=location.origin+location.pathname,subject='Einladung zu Auftrag / Objekt',body='Hallo,\n\ndu wurdest für unsere Unternehmens-App freigeschaltet. Öffne '+url+' und erstelle ein Konto mit '+v+'. Bestätige danach deine E-Mail-Adresse und melde dich an.\n\nViele Grüße';
 adapter.modal('Zugang freigegeben','<p>'+esc(v)+' · '+esc(roleLabel(config.role))+' · '+(permanent.length+Object.keys(temporary).length)+' Objekte.</p><p>Versende bei Bedarf die vorbereitete Einladung.</p><a class="btn primary" href="mailto:'+encodeURIComponent(v)+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)+'">Einladung per E-Mail öffnen</a>','<button class="btn" id="cloud-back-team">Zum Cloud-Team</button>');by('cloud-back-team').onclick=team;
 }catch(err){msg.textContent=errorText(err);button.disabled=false}
 }catch(err){msg.textContent=errorText(err)}
 };
}
async function team(){if(!connected)return;const stamp=generation,sc=scopeStamp;
 adapter.modal(role==='admin'?'Cloud-Team':'Mein Konto','<p><strong>'+esc(current.email)+'</strong> · '+esc(roleLabel(role))+'</p>'+(role==='admin'?'':'<p>'+activeIds().length+' freigegebene Objekte</p>')+'<div class="stack">'+(role==='admin'?'<button class="btn primary" id="cloud-invite">Mitglied freigeben</button>'+(localOriginal?'<button class="btn" id="cloud-local-export">Frühere lokale Daten sichern</button>':'')+'<div id="cloud-members">Lade Team …</div>':'')+'<button class="btn" id="cloud-logout">Abmelden</button></div>','<button class="btn" data-action="close-modal">Schließen</button>');by('cloud-logout').onclick=()=>A.signOut(auth);if(role!=='admin')return;by('cloud-invite').onclick=()=>memberForm();if(by('cloud-local-export'))by('cloud-local-export').onclick=()=>saveRecovery(localOriginal,'Auftrag-Objekt-lokale-Sicherung.json');
 try{const ss=await F.getDocsFromServer(F.collection(db,'members'));if(stamp!==generation||sc!==scopeStamp||!by('cloud-members'))return;
 const docs=new Map(ss.docs.map(d=>[d.id,d.data()])),objects=new Map(objectOptions().map(o=>[o.id,o.name]));
 by('cloud-members').innerHTML=[...docs].map(([mail,data])=>{const a=normalizeAccess(data),ids=activeIds(a),admin=a.role==='admin';return '<div class="cloud-member-row"><div><strong>'+esc(a.name||mail)+'</strong><small>'+esc(a.name?mail+' · ':'')+esc(roleLabel(a.role))+(admin?' · Alle Objekte':' · '+ids.length+' Objekte')+'</small>'+(!admin?'<p class="sub">'+esc(ids.map(id=>objects.get(id)||id).join(', ')||'Noch keine Objektfreigabe')+'</p>':'')+'</div>'+(!admin?'<div class="cloud-member-actions"><button class="btn small" data-edit-member="'+esc(mail)+'">Bearbeiten</button><button class="btn small danger" data-revoke="'+esc(mail)+'">Zugang entziehen</button></div>':'')+'</div>'}).join('');
 by('cloud-members').onclick=async ev=>{const edit=ev.target.closest('[data-edit-member]');if(edit){memberForm(edit.dataset.editMember,docs.get(edit.dataset.editMember));return}const b=ev.target.closest('[data-revoke]');if(!b||!confirm('Zugriff für '+b.dataset.revoke+' wirklich entziehen?'))return;try{await F.deleteDoc(F.doc(db,'members',b.dataset.revoke));team()}catch(err){adapter.notify(errorText(err))}};
 }catch(err){if(by('cloud-members'))by('cloud-members').textContent=errorText(err)}
}
async function start(a){adapter=a;if(!configured)return;localOriginal=adapter.localBackup();gate('Cloud-Verbindung','<p>Firebase wird geladen …</p>');if(!readyConfig){gate('Firebase noch nicht eingerichtet','<p>Bitte die Web-Konfiguration in firebase-config.js vollständig eintragen.</p>');return;}try{
 const version='13.5.1',baseUrl='https://www.gstatic.com/firebasejs/'+version+'/';const [I,AA,FF]=await Promise.all([import(baseUrl+'firebase-app.js'),import(baseUrl+'firebase-auth.js'),import(baseUrl+'firebase-firestore.js')]);A=AA;F=FF;const app=I.initializeApp(cfg);auth=A.getAuth(app);db=F.getFirestore(app);await A.setPersistence(auth,A.browserLocalPersistence);A.onAuthStateChanged(auth,u=>refreshUser(u));window.addEventListener('online',()=>{if(current)refreshUser(current);});window.addEventListener('offline',()=>{if(current&&role!=='admin'){stopRecords();clearShared();gate('Offline','<p>Objektfreigaben können ohne Verbindung nicht geprüft werden. Bitte erneut verbinden.</p>');}else decorate()});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&current&&role!=='admin')refreshUser(current)});by('modal').addEventListener('close',()=>{if(deferred&&!pending&&!failure&&connected&&!adapter.isEditing())applyRemote(remote);});
 }catch(err){gate('Firebase konnte nicht geladen werden','<p>'+esc(errorText(err))+'</p><button class="btn primary" id="cloud-reload-page">Neu laden</button>');by('cloud-reload-page').onclick=()=>location.reload()}}
root.Cloud={configured,start,write,decorate,memberForm,workflowReady:()=>workflowReady,workflowState:()=>workflowState,workflowData:()=>Array.from(workflowRows.values()).map(clone),workflowMembers,workflowSave,workflowPending:()=>workflowPending,logout:()=>A.signOut(auth),memberName:()=>access.name||email(current?.email),can,canAction,canNav,filterUI,allowed,canAdmin:()=>!configured||role==='admin',isPending:()=>pending,hasLocalBackup:()=>!!localOriginal,exportLocal:()=>{if(localOriginal)saveRecovery(localOriginal)},hasRecords:()=>remote.size>0,lastEditor:(k,id)=>remote.get(k+'_'+id)?.updatedEmail||'',currentEmail:()=>current?.email||'',get role(){return role},_test:{flatten,changes,parseRecords,stable,normalizeAccess,activeIds}};
})(typeof window==='undefined'?globalThis:window);
