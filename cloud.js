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
function flatten(s){const out=new Map();for(const kind of kinds)for(const item of s[kind]||[]){if(!/^[A-Za-z0-9_-]{1,100}$/.test(item.id))throw Error('Ungültige Datensatz-ID.');const id=kind+'_'+item.id;if(out.has(id))throw Error('Doppelte Datensatz-ID.');out.set(id,{kind,id:item.id,payload:stable(item)})}for(const [id,address] of Object.entries(s.privateContacts||{})){if(!/^[A-Za-z0-9_-]{1,100}$/.test(id)||!validEmail(address))throw Error('Ungültiger Rechnungskontakt.');out.set('billing_'+id,{kind:'billing',id,payload:stable({id,address})});}out.set('company_profile',{kind:'company',id:'profile',payload:stable(s.company)});return out;}
function changes(old,next){const out=[];for(const [key,data] of next){if(old.get(key)?.payload!==data.payload)out.push({key,data})}for(const [key] of old)if(!next.has(key))out.push({key,data:null});return out;}
const STRUCTURAL=new Set(['id','objectId','assignee','date','cycleStart','cycleDue','ruleIndex','visitGroup','repeat','previousId','nextId','status','completedOn','completedBy','categories','checklist','photos','serial','meterKey','value','period','isDefinition','turnus','allowedDates','fixed','series','archivedAt','addressMode','site','address','postal','city']);
function patchPayload(before,target,actual,choices={}){
 const keys=new Set([...Object.keys(before),...Object.keys(target),...Object.keys(actual)]), changed=[], remoteChanged=[], conflicts=[], merged={...actual};
 for(const k of keys){if(stable(before[k])!==stable(target[k]))changed.push(k);if(stable(before[k])!==stable(actual[k]))remoteChanged.push(k);}
 for(const k of changed){
  if(remoteChanged.includes(k)&&stable(target[k])!==stable(actual[k])){
   if(!STRUCTURAL.has(k)&&choices[k]?.actual===stable(actual[k])&&['mine','cloud'].includes(choices[k].choice)){if(choices[k].choice==='cloud')continue;}
   else{conflicts.push(k);continue;}
  }
  if(target[k]===undefined)delete merged[k];else merged[k]=target[k];
 }
 // Related planning/completion and meter identity changes are deliberately not auto-merged.
 if(changed.some(k=>STRUCTURAL.has(k))&&remoteChanged.some(k=>STRUCTURAL.has(k)&&!changed.includes(k)))conflicts.push(...remoteChanged.filter(k=>STRUCTURAL.has(k)&&!changed.includes(k)));
 return {merged,conflicts:[...new Set(conflicts)]};
}
function parseRecords(rows){const out={jobs:[],objects:[],materials:[],meters:[],employees:[],company:{},privateContacts:{},prefs:{}};for(const [key,r] of rows){const data=r.payload;if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Ungültiger Cloud-Datensatz.');if(r.kind==='billing'&&key==='billing_'+r.id&&data.id===r.id&&validEmail(data.address))out.privateContacts[r.id]=data.address;else if(r.kind==='company'&&key==='company_profile')out.company=data;else if(kinds.includes(r.kind)&&key===r.kind+'_'+r.id&&data.id===r.id)out[r.kind].push(data);else throw Error('Unbekannter Cloud-Datensatz.');}return out;}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const email=s=>String(s||'').trim().toLowerCase();
const validEmail=s=>/^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(s)&&s.length<=254;
const by=id=>document.getElementById(id);
let adapter,auth,db,A,F,current=null,role='',connected=false,memberStop,recordStop,remote=new Map(),base=new Map(),versions=new Map(),pending=false,deferred=false,failure=null,mode='loading',generation=0,localOriginal=null,lastError='',initializing=false,sessionStamp=0;
// Opt-in local outbox, scoped to the signed-in UID; the full workspace is never persisted.
const O=root.OfflineOutbox;
let queue=O?.empty(),queueKey='',offlineEnabled=false,queueReady=false,queueHold=false,draining=false,queueIssue='',verifiedAt=0,offlineTimer,chatReady=false,chatContacts=[],chatBG=[],chatBadge=0,chatSeen=0,chatSeenThreads=new Map(),chatIncoming=[];
const tr=(de,en,ary)=>root.Workflow?.language?.()==='en'&&role!=='admin'?en:root.Workflow?.language?.()==='ary'&&role!=='admin'?ary:de;
const offlineActive=()=>role!=='admin'&&offlineEnabled&&queueReady&&connected&&Date.now()-verifiedAt<43200000;
function queueLabel(){return queueIssue?tr('Synchronisierung prüfen','Check sync','راجع المزامنة'):queue?.entries.length?tr('Lokal gespeichert','Saved on device','تسجل فالجهاز')+' · '+queue.entries.length:!navigator.onLine?tr('Offline','Offline','بلا إنترنت'):tr('Cloud verbunden','Cloud connected','متصل');}
function queueState(){const entries=(queue?.entries||[]).map(o=>({id:o.id,canDiscard:O.canDiscard(queue.entries,o.id),labels:o.items.map(i=>{const p=i.target.payload||i.target;return [p.title||p.name||tr('Änderung','Change','تغيير'),p.date||''].filter(Boolean).join(' · ');})}));return {enabled:offlineEnabled,ready:queueReady,count:entries.length,issue:queueIssue,hold:queueHold,entries};}
function downloadQueueEntry(id){const op=queue?.entries.find(o=>o.id===id);if(current&&op)saveRecovery(op,'Auftrag-Objekt-Entwurf.json');}
async function discardQueueEntry(id){
 if(!current||role==='admin'||!queueReady||pending||workflowPending||draining||failure||!O.canDiscard(queue.entries,id))return;
 if(!confirm(tr('Diesen lokalen Entwurf endgültig verwerfen?','Discard this local draft permanently?','تمسح هاد المسودة نهائيا؟')))return;
 const g=generation,k=queueKey;setBusy(true);
 try{const next=await O.replace(k,queue.seq,queue.entries.filter(o=>o.id!==id));if(g!==generation||k!==queueKey)return;queue=next;queueIssue='';queueHold=!!queue.entries.length;setBusy(false);refreshUser(current);}
 catch{if(g===generation){setBusy(false);adapter.notify(tr('Gerätespeicher nicht verfügbar.','Device storage unavailable.','ذاكرة الجهاز ما خداماش.'));}}
}

async function setOffline(enabled){if(role==='admin'||!queueReady||!current||pending||draining||workflowPending)return;if(!enabled&&queue.entries.length){adapter.notify(tr('Zuerst offene Änderungen synchronisieren.','Sync pending changes first.','زامن التغييرات أولا.'));return;}try{localStorage.setItem('hm-offline:'+queueKey,enabled?'1':'0');offlineEnabled=enabled;armOfflineExpiry();adapter.refresh();}catch{adapter.notify(tr('Gerätespeicher nicht verfügbar.','Device storage unavailable.','ذاكرة الجهاز ما خداماش.'));}}
async function loadQueue(u,g){queueKey=cfg.projectId+'|'+u.uid;queue=O?.empty();queueReady=false;queueHold=false;queueIssue='';offlineEnabled=false;if(!O)return;try{const q=await O.read(queueKey);if(g!==generation)return;queue=q;queueReady=true;queueHold=!!q.entries.length;offlineEnabled=role!=='admin'&&(localStorage.getItem('hm-offline:'+queueKey)==='1'||queueHold);}catch{}}
function offlineGate(){stopRecords();clearShared();gate(tr('Offline','Offline','بلا إنترنت'),'<p>'+esc(tr('Bitte erneut verbinden. Lokale Entwürfe bleiben erhalten.','Reconnect to verify access. Pending drafts are retained.','تاصل بالإنترنت باش نتأكدو من الصلاحيات. المسودات باقية.'))+'</p><div class="stack"><button class="btn primary" id="cloud-retry">'+esc(tr('Erneut verbinden','Reconnect','عاود تاصل'))+'</button><button class="btn" id="cloud-signout">'+esc(tr('Abmelden','Sign out','خرج'))+'</button></div>');by('cloud-retry').onclick=reconnect;by('cloud-signout').onclick=logout;}
function armOfflineExpiry(){clearTimeout(offlineTimer);if(role==='admin'||!offlineEnabled||!verifiedAt)return;offlineTimer=setTimeout(()=>{if(!current)return;if(Date.now()-verifiedAt>=43200000){offlineGate();if(navigator.onLine)reconnect();}else armOfflineExpiry();},Math.max(1,43200000-(Date.now()-verifiedAt)));}
function loss(){if(!current)return;if(offlineActive()){armOfflineExpiry();decorate();}else if(role!=='admin')offlineGate();else decorate();}
function reconnect(){if(!current||pending||workflowPending||draining||failure)return;clearTimeout(offlineTimer);refreshUser(current);}
async function append(items){const g=generation,key=queueKey;const next=await O.replace(key,queue.seq,[...queue.entries,O.operation(items)]);if(g!==generation||key!==queueKey)throw Error('offlineAccess');queue=next;return next;}
function scheduleDrain(){if(navigator.onLine&&queueReady&&queue?.entries.length&&connected&&workflowReady&&!pending&&!workflowPending&&!draining&&!failure&&!queueIssue&&(!by('modal')?.open||queue.entries.every(op=>op.items.every(e=>e.collection==='chat_messages'))))setTimeout(drain,0);}
async function drain(){
 if(!navigator.onLine||!queueReady||!queue?.entries.length||!connected||!workflowReady||pending||workflowPending||draining||failure||queueIssue||!current)return;
 const g=generation,sc=scopeStamp,key=queueKey,uid=current.uid,mail=email(current.email),wasHeld=queueHold;const chatOnly=queue.entries.every(op=>op.items.every(e=>e.collection==='chat_messages'));
 if(by('modal')?.open&&!chatOnly)return;draining=true;queueHold=true;setBusy(true);
 try{
  const fresh=await F.getDocFromServer(F.doc(db,'members',mail)),a=normalizeAccess(fresh.exists()?fresh.data():{});
  if(g!==generation||sc!==scopeStamp)return;
  if(stable(a)!==stable(access))throw Error('offlineAccess');
  verifiedAt=Date.now();armOfflineExpiry();
  while(queue.entries.length){
   const op=queue.entries[0];if(g!==generation||sc!==scopeStamp)return;
   for(const e of op.items){const p=e.target.payload||e.target;if(e.collection==='workflows'&&p.kind==='route'){if(!plannerReady||p.objectId!==''||p.assignee!==mail||!can('jobs')&&!can('plan'))throw Error('offlineAccess');}else if(e.collection!=='chat_messages'||p.kind==='object'){if(!allowed(p.objectId)||e.collection==='workflows'&&(p.kind==='visit'&&!plannerReady||p.kind==='device'&&(!inventoryReady||!validInventoryCreate(p,e.expected))))throw Error('offlineAccess');}}
   await F.runTransaction(db,async tx=>{const refs=op.items.map(e=>F.doc(db,e.collection,e.id));const snaps=await Promise.all(refs.map(r=>tx.get(r)));const actual=snaps.map(s=>s.exists()?s.data():null);const d=O.disposition(op.items,actual,uid,mail);if(d==='conflict')throw Error('offlineConflict');if(d==='ready')op.items.forEach((e,i)=>tx.set(refs[i],{...e.target,revision:e.expected+1,updatedBy:uid,updatedEmail:mail,updatedAt:F.serverTimestamp()}));});
   if(g!==generation||sc!==scopeStamp)return;
   const next=await O.replace(key,queue.seq,queue.entries.slice(1));if(g!==generation||sc!==scopeStamp)return;queue=next;
  }
  queueHold=false;
 }catch(e){if(g===generation&&sc===scopeStamp){if(!navigator.onLine||['unavailable','deadline-exceeded','network-request-failed'].some(c=>String(e?.code||'').includes(c))){queueHold=wasHeld;setTimeout(()=>{if(g===generation&&sc===scopeStamp&&navigator.onLine){queueIssue='';scheduleDrain();}},15000);}queueIssue=e?.message==='offlineConflict'?tr('Konflikt: Cloud-Daten wurden geändert.','Conflict: cloud data changed.','تبدلات البيانات فالسحابة.'):tr('Offene Änderungen konnten nicht übertragen werden.','Pending changes could not be uploaded.','التغييرات ما تصيفطوش.');}}
 finally{if(g===generation&&sc===scopeStamp){draining=false;setBusy(false);if(!queue.entries.length){if(chatOnly){root.TeamChat?.refresh?.();decorate();}else refreshUser(current);}else{decorate();adapter.refresh();}}}
}
async function retryQueue(){if(!current||!navigator.onLine||pending||draining||failure)return;queueIssue='';refreshUser(current);}
async function discardQueue(){if(!queueReady||pending||draining||failure||!queue.entries.length)return;if(!confirm(tr('Alle lokal wartenden Änderungen auf diesem Gerät endgültig verwerfen?','Permanently discard all pending changes on this device?','تمسح نهائيا التغييرات اللي باقية فهاد الجهاز؟')))return;try{queue=await O.replace(queueKey,queue.seq,[]);queueHold=false;queueIssue='';refreshUser(current);}catch{adapter.notify(tr('Gerätespeicher nicht verfügbar.','Device storage unavailable.','ذاكرة الجهاز ما خداماش.'));}}
async function logout(){if(pending||workflowPending||draining)return;if(failure&&!draftStored&&!confirm(tr('Der nicht gespeicherte Entwurf geht beim Abmelden verloren. Trotzdem abmelden?','The unsaved draft will be lost on sign out. Continue?','المسودة غادي تضيع إلا خرجتي. تكمل؟')))return;if(queue?.entries.length&&!confirm(tr('Es warten lokale Änderungen. Beim Abmelden werden sie auf diesem Gerät verworfen. Trotzdem abmelden?','Pending changes will be discarded on sign out. Continue?','كاينين تغييرات باقية. إلا خرجتي غادي يتمسحو. تكمل؟')))return;if(queue?.entries.length){try{queue=await O.replace(queueKey,queue.seq,[]);}catch{return adapter.notify(tr('Lokale Entwürfe konnten nicht entfernt werden.','Could not remove local drafts.','ما قدرناش نمسحو المسودات.'));}}return A.signOut(auth);}
function errorText(err){const c=err?.code||'';if(role!=='admin'&&root.Workflow?.language?.()&&root.Workflow.language()!=='de')return tr('Zugriff oder Verbindung prüfen.','Check access or connection.','راجع الصلاحيات ولا الاتصال.');if(c.includes('permission-denied'))return 'Zugriff verweigert. Bitte Berechtigung und Firestore-Regeln prüfen.';if(c.includes('unavailable')||c.includes('network-request-failed'))return 'Keine Verbindung zur Cloud. Bitte Internetverbindung prüfen.';if(c.includes('invalid-credential')||c.includes('wrong-password')||c.includes('user-not-found'))return 'E-Mail oder Passwort ist falsch.';if(c.includes('email-already-in-use'))return 'Dieses Konto existiert bereits. Bitte anmelden.';if(c.includes('api-key-not-valid')||c.includes('invalid-api-key'))return 'Firebase-Konfiguration ungültig. Bitte Verwaltung informieren.';if(c.includes('too-many-requests'))return 'Zu viele Versuche. Bitte später erneut versuchen.';if(c.includes('weak-password'))return 'Das Passwort ist zu schwach.';return err?.message||'Unbekannter Fehler.';}
function gate(title,body){mode='gate';by('app').hidden=true;by('app').inert=true;const m=by('modal');if(m?.open)m.close();if(m)m.innerHTML='';by('cloud-gate').hidden=false;by('cloud-gate').innerHTML='<div class="cloud-login"><div class="cloud-brand">Auftrag / Objekt</div><h1>'+esc(title)+'</h1>'+body+'</div>'}
function canReloadForUpdate(){
 if(pending||workflowPending||draining||failure||queueHold||queue?.entries.length||deferred||adapter?.isEditing()||by('modal')?.open)return false;
 if(mode==='app')return connected;
 const f=by('cloud-auth-form');
 return !!(mode==='gate'&&f?.elements?.email&&f?.elements?.password&&!f.querySelector('button')?.disabled&&!f.elements.email.value&&!f.elements.password.value);
}
function gateMessage(s){const el=by('cloud-message');if(el)el.textContent=s}
function showAuth(signup=false){gate(signup?'Konto erstellen':'Anmelden','<div class="login-brand169"><img src="icon.svg" alt="Auftrag / Objekt"><strong>Hausmeisterdienst-Korinke</strong></div><p>Gemeinsamer Unternehmens-Arbeitsbereich</p><p class="sub">Für dein Teamkonto nutze die von der Verwaltung freigegebene E-Mail-Adresse.</p><form id="cloud-auth-form"><label for="cloud-email">E-Mail</label><input id="cloud-email" type="email" name="email" class="field" required autocomplete="email"><label for="cloud-password">Passwort</label><input id="cloud-password" name="password" type="password" class="field" minlength="6" required autocomplete="'+(signup?'new-password':'current-password')+'"><button class="btn primary" type="submit">'+(signup?'Registrieren':'Anmelden')+'</button><button type="button" class="btn small" id="cloud-password-toggle" aria-controls="cloud-password" aria-pressed="false">Passwort anzeigen</button></form><p id="cloud-message" class="cloud-message" role="status"></p><div class="cloud-links"><button class="btn" id="cloud-switch">'+(signup?'Bereits ein Konto?':'Konto erstellen')+'</button><button class="btn" id="cloud-reset">Passwort zurücksetzen</button></div><p class="sub">Nur freigeschaltete, bestätigte E-Mail-Adressen können Unternehmensdaten sehen.</p><p class="sub">Hilfe: Bitte wende dich an deine Teamleitung oder die Geschäftsleitung.</p>'+(root.AppRelease?.panel('de',true)||''));
 by('cloud-password-toggle').onclick=()=>{const p=by('cloud-password'),b=by('cloud-password-toggle'),show=p.type==='password';p.type=show?'text':'password';b.setAttribute('aria-pressed',String(show));b.textContent=show?'Passwort ausblenden':'Passwort anzeigen';};
 by('cloud-switch').onclick=()=>showAuth(!signup);by('cloud-reset').onclick=async()=>{const v=email(by('cloud-email').value);if(!validEmail(v)){gateMessage('Bitte zuerst die E-Mail-Adresse eingeben.');return}try{await A.sendPasswordResetEmail(auth,v);gateMessage('Wenn das Konto existiert, wurde eine E-Mail zum Zurücksetzen angefordert.')}catch(err){gateMessage(errorText(err))}};
 by('cloud-auth-form').onsubmit=async ev=>{ev.preventDefault();const f=ev.target,submit=f.querySelector('button');submit.disabled=true;const v=email(f.elements.email.value);try{if(signup){const u=await A.createUserWithEmailAndPassword(auth,v,f.elements.password.value);await A.sendEmailVerification(u.user);await refreshUser(u.user)}else{await A.signInWithEmailAndPassword(auth,v,f.elements.password.value)}}catch(err){gateMessage(errorText(err));submit.disabled=false}};
}
function showVerify(u){gate('E-Mail bestätigen','<p>Bestätige die Adresse <strong>'+esc(u.email)+'</strong> über den Link in deinem Postfach. Danach hier erneut prüfen.</p><div class="stack"><button class="btn primary" id="cloud-verify">Bestätigung prüfen</button><button class="btn" id="cloud-resend">Bestätigungs-E-Mail erneut senden</button><button class="btn" id="cloud-signout">Abmelden</button></div><p id="cloud-message" class="cloud-message" role="status"></p>');
 by('cloud-verify').onclick=async()=>{try{await u.reload();await u.getIdToken(true);await refreshUser(u)}catch(err){gateMessage(errorText(err))}};by('cloud-resend').onclick=async()=>{try{await A.sendEmailVerification(u);gateMessage('Bestätigungs-E-Mail angefordert.')}catch(err){gateMessage(errorText(err))}};by('cloud-signout').onclick=logout;
}
function showNoAccess(){gate('Noch kein Unternehmenszugang','<p>'+esc(current?.email)+' ist bestätigt, aber noch nicht für dieses Unternehmen freigeschaltet. Bitte die Geschäftsleitung, die Adresse in der App freizugeben.</p><div class="stack"><button class="btn primary" id="cloud-retry">Zugang erneut prüfen</button><button class="btn" id="cloud-signout">Abmelden</button></div><p id="cloud-message" class="cloud-message" role="status"></p>');by('cloud-retry').onclick=()=>refreshUser(auth.currentUser);by('cloud-signout').onclick=logout}
const roleLabel=r=>({admin:'Administrator',lead:'Teamleitung',member:'Mitarbeitende'}[r]||'Kein Zugang');
const rightNames={jobs:'Aufträge bearbeiten und erledigen',meters:'Zählerstände erfassen und bearbeiten',damage:'Schadensmeldungen erstellen und bearbeiten',plan:'Aufträge anlegen, bearbeiten und Einsätze planen'};
const defaults=r=>({jobs:true,meters:true,damage:true,plan:r==='lead'});
let access={objectIds:[],temporary:{},permissions:{}}, scopeStamp=0, scopeKey='', expiryTimer=null, querySpecs=[],recordsReady=false;
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(id);
function normalizeAccess(data){const temporary={};for(const [id,t] of Object.entries(data?.temporary||{}))if(validId(id)&&typeof t?.toMillis==='function')temporary[id]=t.toMillis();return {role:data?.role||'',name:String(data?.name||''),objectIds:[...new Set((Array.isArray(data?.objectIds)?data.objectIds:[]).filter(validId))].sort(),temporary,permissions:Object.fromEntries(Object.keys(rightNames).map(k=>[k,data?.permissions?.[k]===true]))};}
function activeIds(a=access,now=Date.now()){return [...new Set([...a.objectIds,...Object.keys(a.temporary).filter(id=>a.temporary[id]>now)])].sort()}
function allowed(id){return role==='admin'||activeIds().includes(id)}
function can(k){return !configured||role==='admin'||access.permissions[k]===true}
function stopRecords(){root.TeamChat?.reset?.();for(const unsub of chatBG)unsub();chatBG=[];chatContacts=[];chatBadge=0;chatSeenThreads=new Map();chatIncoming=[];chatReady=false;draining=false;stopWorkflow();if(recordStop)recordStop();recordStop=null;clearTimeout(expiryTimer);expiryTimer=null;scopeStamp++;querySpecs=[];recordsReady=false;connected=false;remote=new Map();base=new Map();versions=new Map();pending=false;deferred=false;failure=null;failureConflicts=[];resolution={};draftEpoch++;draftEntries=[];draftKey='';draftStored=false;activeDraftId='';trashReady=false;lastTrashIds=[];by('cloud-busy').hidden=true;if(by('modal'))by('modal').inert=false;}
function stop(){clearTimeout(offlineTimer);if(memberStop)memberStop();memberStop=null;stopRecords();role='';scopeKey='';access={objectIds:[],temporary:{},permissions:{}};}
function clearShared(){const m=by('modal');if(m?.open)m.close();if(m)m.innerHTML='';by('app').hidden=true;by('app').inert=true;adapter.clear();}
function queries(ids){const col=F.collection(db,'records');if(role==='admin')return [col,F.collection(db,'private_contacts')];const q=(kind,field,id)=>F.query(col,F.where('kind','==',kind),F.where(field,'==',id));return [q('company','id','profile'),...ids.flatMap(id=>[q('objects','id',id),q('jobs','payload.objectId',id),q('meters','payload.objectId',id)])];}
const combine=maps=>new Map(maps.flatMap(m=>[...m]));
const rows=s=>new Map(s.docs.map(d=>[d.id,d.data()]));
async function readScoped(){return combine(await Promise.all(querySpecs.map(async q=>rows(await F.getDocsFromServer(q)))));}
function switchScope(a,g,force=false){
 const ids=activeIds(a),sig=stable({...a,ids});
 if(!force&&sig===scopeKey&&recordStop)return;
 scopeKey=sig;stopRecords();if(queue?.entries.length)queueHold=true;role=a.role;access=a;clearShared();
 if(!['admin','lead','member'].includes(role)){showNoAccess();return}
 gate(role==='admin'?'Objektfreigaben laden':'Arbeitsbereich wird geladen','<p>Es werden nur die freigegebenen Objekte und Daten geladen …</p>');
 const sc=scopeStamp, specs=queries(ids);querySpecs=specs;
 const maps=Array(specs.length).fill(null),stops=[];
 recordStop=()=>stops.forEach(fn=>fn());
 for(let i=0;i<specs.length;i++)stops.push(F.onSnapshot(specs[i],{includeMetadataChanges:true},snap=>{
  if(g!==generation||sc!==scopeStamp||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
  maps[i]=rows(snap);if(maps.some(m=>m===null))return;
  remote=combine(maps);recordsReady=true;if(pending||failure||(queue?.entries.length&&connected&&!queueHold))return;
  if(connected&&(adapter.isEditing()||by('modal')?.open)){deferred=true;decorate();return}
  applyRemote(remote);
 },err=>{if(g===generation&&sc===scopeStamp){if(stable(activeIds())!==stable(ids))switchScope(access,g,true);else blockError(err)}}));
 startWorkflow(ids,g,sc);startChat(g,sc);
 const expiry=Math.min(...Object.values(a.temporary).filter(t=>t>Date.now()));
 if(Number.isFinite(expiry))expiryTimer=setTimeout(()=>navigator.onLine?switchScope(access,g,true):offlineGate(),Math.min(2147483647,Math.max(1,expiry-Date.now()+30)));
}
async function refreshUser(u){
 const g=++generation;if(!u||u.uid!==current?.uid)root.Workflow?.resetSession?.();stop();current=u;queue=O?.empty();queueReady=false;queueKey='';queueHold=false;queueIssue='';offlineEnabled=false;verifiedAt=0;clearShared();
 if(!u){showAuth();return}if(!u.emailVerified){showVerify(u);return}
 gate('Unternehmenszugang prüfen','<p>Verbindung zu Firebase wird hergestellt …</p>');
 try{
  await u.getIdToken(true);if(g!==generation)return;await loadQueue(u,g);if(g!==generation)return;
  memberStop=F.onSnapshot(F.doc(db,'members',email(u.email)),{includeMetadataChanges:true},snap=>{
   if(g!==generation||snap.metadata.fromCache)return;
   verifiedAt=Date.now();switchScope(normalizeAccess(snap.exists()?snap.data():{}),g);armOfflineExpiry();
  },err=>{if(g===generation)blockError(err)});
 }catch(err){if(g===generation)blockError(err)}
}
function applyRemote(rows){try{
 // A worker must never enter the legacy administration shell while the scoped workflow is loading.
 if(role!=='admin'&&!workflowReady)return;
 if(role!=='admin'&&!root.Workflow){blockError(Error('Mitarbeiteransicht konnte nicht geladen werden. Bitte App erneut öffnen.'));return;}
 const prefs=adapter.prefs();const s=adapter.normalize({...parseRecords(rows),prefs});versions=new Map(rows);base=flatten(s);remote=rows;connected=true;deferred=false;mode='app';adapter.set(s);if(draftKey!==draftScope())loadDrafts();if(chatReady)recomputeChatBadge();decorate();by('cloud-gate').hidden=true;by('app').hidden=false;by('app').inert=false;scheduleDrain();
 }catch(err){blockError(err)}}
function blockError(err){stopRecords();clearShared();gate('Cloud nicht verfügbar','<p>'+esc(errorText(err))+'</p><div class="stack"><button class="btn primary" id="cloud-retry">Erneut versuchen</button><button class="btn" id="cloud-signout">Abmelden</button></div>');by('cloud-retry').onclick=()=>refreshUser(auth.currentUser);by('cloud-signout').onclick=logout}
function decorate(){
 if(!configured||mode!=='app')return;const app=by('app');let e=by('cloud-strip');if(e)e.remove();const host=app.querySelector('.workspace');if(!host)return;
 const strip=document.createElement('div');strip.id='cloud-strip';strip.className='cloud-strip';strip.innerHTML='<div><strong>'+(pending?tr('Synchronisiere …','Syncing …','كنزامنو …'):queueLabel())+'</strong><span> · '+esc(role==='admin'?roleLabel(role):tr('Team','Team','الفريق'))+'</span></div><div class="cloud-actions">'+(failure?'<button class="btn small" id="cloud-failure">'+esc(tr('Entwurf prüfen','Review draft','راجع المسودة'))+'</button>':deferred?'<button class="btn small" id="cloud-update">Aktualisieren</button>':'')+(lastTrashIds.length?'<button class="btn small" id="cloud-undo169">'+esc(tr('Entfernen rückgängig','Undo removal','رجع الزيارة'))+'</button>':'')+(draftEntries.some(draftAllowed)?'<button class="btn small" id="cloud-drafts">'+esc(tr('Entwürfe','Drafts','المسودات'))+' ('+draftEntries.filter(draftAllowed).length+')</button>':'')+(chatReady&&!(role!=='admin'&&workflowReady)?'<button class="btn small" id="cloud-chat">'+(root.NavIcons?.icon('chat')||'')+esc(tr('Nachrichten','Messages','الرسائل'))+(chatBadge?' ('+chatBadge+')':'')+'</button>':'')+'<button class="btn small" id="cloud-team">'+(role==='admin'?'Cloud-Team':tr('Konto','Account','الحساب'))+'</button></div>';host.insertBefore(strip,host.querySelector('main'));document.body.classList.toggle('cloud-worker',role!=='admin');
 by('cloud-failure')?.addEventListener('click',failureDialog);by('cloud-drafts')?.addEventListener('click',openDrafts);by('cloud-undo169')?.addEventListener('click',undoRemoval);
 by('cloud-update')?.addEventListener('click',()=>{if(adapter.isEditing()&&!confirm('Ungespeicherte Formulareingaben verwerfen und neue Daten laden?'))return;by('modal')?.close();applyRemote(remote)});
 by('cloud-team').onclick=()=>role!=='admin'&&workflowReady?root.Workflow?.showProfile():team();if(by('cloud-chat'))by('cloud-chat').onclick=openChat;
 if(role!=='admin'&&workflowReady)root.Workflow?.refreshChatBadge?.();
 if(role!=='admin'){for(const el of app.querySelectorAll('#companyform input,#companyform button,#companyform textarea,#companyform select'))el.disabled=true;filterUI(app);}
}
function canExternalMail(){return !configured||!!(connected&&current&&navigator.onLine!==false&&['admin','lead'].includes(role));}
function canNav(p){return (p!=='email'||canExternalMail())&&(!configured||role==='admin'||!['materials','company'].includes(p))}
function canAction(a){
 if(!configured||role==='admin')return true;
 if(workflowReady&&/^(week-plan-turnus|week-plan-bundle|split-due-bundle)$/.test(a))return can('jobs')||can('plan');
 if(/^(email-object|email-meter|email-damage|mail-photo)$/.test(a))return canExternalMail();
 if(/^center-/.test(a)||['archive-object','trash','staff-preview','change-history'].includes(a))return false;
 if(/^nav-/.test(a))return canNav(a.slice(4));
 if(/^(delete-|meter-remove-group$|new-object$|edit-object$|new-employee$|edit-employee$|invite-employee$|import-|export-json$|export-csv$|demo$|accept-company-invite$|new-material$|edit-material$|material-|map-place$|map-clear$)/.test(a))return false;
 if(/^(new-job$|object-job$|duplicate-job$|week-new-job$|week-plan-|week-move-|split-due-bundle$|split-planned-visit$|meter-plan$)/.test(a))return can('plan');
 if(/^(toggle-job$|start-job$|edit-job$|complete-visit$|toggle-visit$)/.test(a))return can('jobs')||can('plan')||can('damage');
 if(/^(meter-read$|meter-remove-reading$|meter-bulk$|meter-scan$|meter-scan-manual$|new-meter$|edit-meter$)/.test(a))return can('meters');
 if(a==='new-damage')return can('damage')||can('plan');
 return true;
}
function filterUI(host){if(!configured||role==='admin'||!host)return;for(const e of host.querySelectorAll('[data-nav],[data-action]'))if(e.dataset.nav?!canNav(e.dataset.nav):!canAction(e.dataset.action))e.hidden=true;if(!can('plan'))for(const e of host.querySelectorAll('[data-drag-type]')){e.removeAttribute('data-drag-type');e.querySelector('.drag-handle')?.remove();}if(!can('jobs')&&!can('plan'))for(const e of host.querySelectorAll('[data-check-job],#visitform input,[form="visitform"]'))e.disabled=true;}
function setBusy(x){pending=x;by('app').inert=x;if(by('modal'))by('modal').inert=x;const overlay=by('cloud-busy');overlay.hidden=!x;if(x)overlay.textContent=tr('Änderungen werden synchronisiert …','Syncing changes …','كنزامنو التغييرات …');decorate();}
function saveRecovery(s,name='Auftrag-Objekt-nicht-synchronisiert.json'){const blob=new Blob([JSON.stringify(s,null,2)],{type:'application/json'}),a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1500)}
let failureMessage='',failureConflicts=[],resolution={};
let draftEntries=[],draftKey='',draftStored=false,draftEpoch=0,activeDraftId='';
function draftScope(){return current&&root.Release169?root.Release169.scopedKey(cfg.projectId,current.uid):'';}
async function loadDrafts(){const k=draftScope(),epoch=++draftEpoch;draftKey=k;draftEntries=[];if(!k||!connected)return;try{const rows=await root.Release169.draftRead(k);if(epoch===draftEpoch&&k===draftScope()&&connected){draftEntries=rows;decorate();}}catch{}}
function draftAllowed(d){if(role==='admin')return true;return d.items.every(i=>{const p=i.target?.payload||i.target||i.before?.payload||i.before;return p&&['jobs','meters','assignment','visit','request','extra','device','route'].includes(i.target?.kind||i.before?.kind)&&((p.kind==='route'&&p.assignee===email(current?.email))||allowed(p.objectId));});}
async function retainDraft(items,message){const k=draftScope(),epoch=draftEpoch;if(!k||!items.length)return '';const id=root.crypto.randomUUID(),entry={id,createdAt:new Date().toISOString(),message,items};try{await root.Release169.draftAdd(k,entry);if(k===draftScope()&&epoch===draftEpoch&&connected){draftEntries=[...draftEntries,entry];decorate();}return id;}catch{return '';}}
async function removeDraft(id){const k=draftScope();if(!k)return false;try{await root.Release169.draftRemove(k,id);if(k===draftScope()){draftEntries=draftEntries.filter(d=>d.id!==id);decorate();}return true;}catch{adapter.notify('Entwurf konnte nicht entfernt werden.');return false;}}
function recoveryItems(snapshot){const n=flatten(snapshot);return changes(base,n).map(d=>({collection:d.key.startsWith('billing_')?'private_contacts':'records',id:d.key,before:versions.get(d.key)?{kind:versions.get(d.key).kind,id:versions.get(d.key).id,payload:versions.get(d.key).payload}:null,target:d.data?{...d.data,payload:JSON.parse(d.data.payload)}:null}));}
function openDrafts(){if(!connected||!current)return;const rows=draftEntries.filter(draftAllowed);adapter.modal(tr('Gesicherte Entwürfe','Saved drafts','المسودات المحفوظة'),'<p>'+esc(tr('Nur auf diesem Gerät. Nicht automatisch in die Cloud übertragen.','On this device only. Not sent automatically.','غير فهاد الجهاز. ما كيتصيفطوش بوحدهم.'))+'</p>'+rows.map(d=>'<div class="conflict-field"><strong>'+esc(new Date(d.createdAt).toLocaleString())+'</strong><p>'+esc(d.items.map(i=>i.target?.payload?.title||i.target?.payload?.name||i.target?.title||i.id).join(' · '))+'</p><div class="inline"><button class="btn small" data-review-draft="'+esc(d.id)+'">'+esc(tr('Prüfen','Review','راجع'))+'</button><button class="btn small" data-download-draft="'+esc(d.id)+'">'+esc(tr('Herunterladen','Download','حمل'))+'</button><button class="btn small" data-discard-draft="'+esc(d.id)+'">'+esc(tr('Verwerfen','Discard','مسح'))+'</button></div></div>').join('')+(!rows.length?'<p>'+esc(tr('Keine zugänglichen Entwürfe.','No accessible drafts.','ما كايناش مسودات متاحة.'))+'</p>':''));
 const box=by('modal');box.querySelectorAll('[data-download-draft]').forEach(b=>b.onclick=()=>{const d=draftEntries.find(x=>x.id===b.dataset.downloadDraft);if(d&&draftAllowed(d))saveRecovery(d,'Auftrag-Objekt-Entwurf.json');});box.querySelectorAll('[data-discard-draft]').forEach(b=>b.onclick=async()=>{if(confirm(tr('Diesen Entwurf endgültig verwerfen?','Discard this draft permanently?','تمسح هاد المسودة نهائيا؟'))&&await removeDraft(b.dataset.discardDraft))openDrafts();});box.querySelectorAll('[data-review-draft]').forEach(b=>b.onclick=()=>reviewStoredDraft(b.dataset.reviewDraft));
}
function draftValues(i){
 const row=i.collection==='workflows'?workflowRows.get(i.id):versions.get(i.id);
 return {row,before:i.before?.payload||i.before||{},target:i.target?.payload||i.target||{},actual:row?(i.collection==='workflows'?workflowPlain(row):row.payload):{}};
}
function reviewStoredDraft(id){
 const d=draftEntries.find(x=>x.id===id);if(!d||!draftAllowed(d))return;
 const choices=[],detail=d.items.map((i,idx)=>{const {before,target,actual,row}=draftValues(i);
  const fields=[...new Set([...Object.keys(before),...Object.keys(target)])].filter(k=>stable(before[k])!==stable(target[k]));
  const conflicts=patchPayload(before,target,actual).conflicts;
  return '<div class="conflict-field"><strong>'+esc(target.title||target.name||i.id)+'</strong>'+fields.map(k=>{
   const format=v=>k==='photos'?'('+((v||[]).length||0)+' Fotos)':JSON.stringify(v)?.slice(0,250)||'–';
   const label='<p><strong>'+esc(k)+'</strong><br>'+esc(tr('Entwurf','Draft','المسودة'))+': '+esc(format(target[k]))+'<br>'+esc(tr('Cloud','Cloud','السحابة'))+': '+esc(format(actual[k]))+'</p>';
   if(!row||!i.before||!i.target||!conflicts.includes(k))return label;
   if(STRUCTURAL.has(k))return label+'<p class="sub">'+esc(tr('Verknüpfte Daten – manuell prüfen.','Linked data – review manually.','بيانات مرتبطة – راجع يدويا.'))+'</p>';
   const index=choices.length;choices.push({idx,k,actual:stable(actual[k])});
   return label+'<fieldset><legend>'+esc(tr('Welche Änderung behalten?','Which change to keep?','شنو التغيير اللي نخليو؟'))+'</legend><label><input type="radio" name="draft-choice-'+index+'" value="mine"> '+esc(tr('Entwurf','Draft','المسودة'))+'</label> <label><input type="radio" name="draft-choice-'+index+'" value="cloud"> '+esc(tr('Cloud-Stand','Cloud value','بيانات السحابة'))+'</label></fieldset>';
  }).join('')+'</div>';
 }).join('');
 adapter.modal(tr('Entwurf vergleichen','Compare draft','قارن المسودة'),'<p>'+esc(tr('Unabhängige Änderungen können zusammengeführt werden. Für Konflikte im selben Feld bitte eine Version wählen. Neuanlagen, Löschungen und verknüpfte Planungsänderungen bleiben zur manuellen Prüfung erhalten.','Independent changes can be merged. Choose a version for same-field conflicts. New records, deletions and linked planning changes need manual review.','يمكن تجمع التغييرات المستقلة. إلا كان تعارض فخانة اختار نسخة. الإدخالات الجديدة والحذف والتخطيط المرتبط خاصهم مراجعة.'))+'</p>'+detail+'<button class="btn primary" id="cloud-restore-draft">'+esc(tr('Geprüfte Änderungen übernehmen','Apply reviewed changes','رجع التغييرات اللي راجعتي'))+'</button>');
 by('cloud-restore-draft').onclick=()=>{const result={};for(const [n,c] of choices.entries()){const choice=by('modal').querySelector('input[name="draft-choice-'+n+'"]:checked')?.value;if(!choice){adapter.notify(tr('Bitte für jedes Feld eine Entscheidung treffen.','Choose a version for every field.','اختار نسخة لكل خانة.'));return;}(result[c.idx]??={})[c.k]={choice,actual:c.actual};}restoreStoredDraft(d,result);};
}
async function restoreStoredDraft(d,choices={}){
 if(!connected||pending||workflowPending||failure||queueHold||!draftAllowed(d))return;
 const currentRows=new Map(versions),workflow=d.items.length===1&&d.items[0].collection==='workflows';
 let workflowPlan;
 for(const [idx,i] of d.items.entries()){
  if((i.collection!=='records'&&!workflow)||!i.target||!i.before){adapter.notify(tr('Bitte diesen Entwurf manuell abgleichen.','Review this draft manually.','راجع هاد المسودة يدويا.'));return;}
  const {row,before,target,actual}=draftValues(i);
  if(!row){adapter.notify('Datensatz nicht mehr vorhanden.');return;}
  const result=patchPayload(before,target,actual,choices[idx]);
  if(result.conflicts.length){adapter.notify(tr('Konflikt: Bitte neu vergleichen oder manuell abgleichen.','Conflict: compare again or review manually.','تعارض: قارن من جديد ولا راجع يدويا.'));return;}
  if(workflow){if(['series','nextId','previousId','status','objectId','assignee','date','allowedDates','fixed'].some(k=>stable(before[k])!==stable(target[k]))){adapter.notify(tr('Verknüpfte Planung bitte manuell abgleichen.','Review linked planning manually.','راجع التخطيط المرتبط يدويا.'));return;}workflowPlan={data:result.merged,revision:row.revision};}
  else currentRows.set(i.id,{...row,payload:result.merged});
 }
 try{
  if(workflowPlan){const result=await workflowSave(workflowPlan.data,workflowPlan.revision);if(result!=='queued')await removeDraft(d.id);by('modal')?.close();adapter.refresh();adapter.notify(result==='queued'?tr('Lokal gesichert – Entwurf bleibt bis zur Prüfung erhalten.','Saved locally – draft retained for review.','تسجل فالجهاز – المسودة باقية للمراجعة.'):tr('Entwurf synchronisiert.','Draft synced.','تزامنت المسودة.'));return;}
  activeDraftId=d.id;by('modal')?.close();const snapshot=adapter.normalize({...parseRecords(currentRows),prefs:adapter.prefs()});if(!write(snapshot,'Entwurf synchronisiert.'))activeDraftId='';
 }catch(err){activeDraftId='';adapter.notify(errorText(err));}
}

function failureDialog(){
 if(!failure)return;
 adapter.modal(tr('Änderung nicht gespeichert','Change not saved','التغيير ما تسجلش'),'<p>'+esc(failureMessage)+'</p>'+failureConflicts.map(c=>'<div class="conflict-field"><strong>'+esc(c.label)+'</strong><p>'+esc(c.key)+'</p>'+(c.resolvable?'<label><input type="radio" name="conflict-'+esc(c.index)+'" value="mine"> '+esc(tr('Meine Änderung','My change','التغيير ديالي'))+': '+esc(c.mine)+'</label><label><input type="radio" name="conflict-'+esc(c.index)+'" value="cloud"> '+esc(tr('Cloud-Stand','Cloud value','بيانات السحابة'))+': '+esc(c.cloud)+'</label>':'<p class="sub">Verknüpfte Planungs- oder Dokumentationsdaten: bitte Entwurf sichern und manuell abgleichen.</p>')+'</div>').join('')+'<p>'+esc(tr('Der Entwurf bleibt in dieser Sitzung erhalten. Wenn die Gerätesicherung verfügbar ist, erscheint er auch nach dem Neustart unter „Entwürfe“. Erneut versuchen prüft die ursprünglichen Cloud-Versionen. Du kannst den Entwurf auch herunterladen oder mit dem aktuellen Stand weiterarbeiten.','The draft is retained in this session and, if device storage is available, in Drafts after restart. Retry checks the original cloud revisions. You can also download the draft or continue with current data.','المسودة باقية فهاد الجلسة وإلا كانت ذاكرة الجهاز متاحة غادي تبقى حتى من بعد. عاود حاول كيراجع النسخ الأصلية. تقدر تحمل المسودة ولا تكمل بالبيانات الحالية.'))+'</p><div class="stack"><button class="btn primary" id="cloud-retry-draft">'+esc(tr('Erneut versuchen','Retry','عاود حاول'))+'</button><button class="btn" id="cloud-recovery">'+esc(tr('Entwurf herunterladen','Download draft','حمل المسودة'))+'</button><button class="btn" id="cloud-reload">'+esc(tr('Aktuellen Stand laden','Load current data','حمل البيانات الحالية'))+'</button></div>');
 by('cloud-recovery').onclick=()=>saveRecovery(failure);
 by('cloud-retry-draft').onclick=()=>{if(!failure||pending||workflowPending||queueHold||!current)return;const draft=failure;const next={};for(const c of failureConflicts){if(!c.resolvable){adapter.notify('Bitte Entwurf sichern und den Konflikt manuell abgleichen.');return;}const choice=by('modal').querySelector('input[name="conflict-'+c.index+'"]:checked')?.value;if(!choice){adapter.notify('Bitte für jedes Feld eine Entscheidung treffen.');return;}(next[c.record]??={})[c.key]={choice,actual:c.actual};}resolution=next;failure=null;by('modal')?.close();write(draft);};
 by('cloud-reload').onclick=()=>{if(confirm(draftStored?tr('Cloud-Stand laden? Der gesicherte Entwurf bleibt erhalten.','Load cloud data? The saved draft remains.','حمل بيانات السحابة؟ المسودة باقية.'):tr('Nicht gesicherten Entwurf verwerfen und aktuellen Stand laden?','Discard unsaved draft and load current data?','تمسح المسودة وتحمل البيانات الحالية؟')))refreshUser(auth.currentUser);};
}
function showFailure(err,s){
 setBusy(false);failure=clone(s);failureMessage=errorText(err);draftStored=false;
 const g=generation,sc=scopeStamp;try{const items=recoveryItems(s);retainDraft(items,failureMessage).then(id=>{if(g===generation&&sc===scopeStamp){draftStored=!!id;if(id)activeDraftId=id;else adapter.notify(tr('Gerätesicherung fehlgeschlagen: Entwurf herunterladen.','Device backup failed: download draft.','الحفظ فالجهاز ما نجحش: حمل المسودة.'),6000);}});}catch{}failureConflicts=err.conflictFields||[];resolution={};
 // Keep the original revision baseline for conflict-safe retry, but restore
 // the authoritative visible state instead of hiding the entire app.
 if(connected){adapter.set(adapter.normalize({...parseRecords(remote),prefs:adapter.prefs()}));decorate();failureDialog();}
 else{gate(tr('Änderung nicht gespeichert','Change not saved','التغيير ما تسجلش'),'<p>'+esc(failureMessage)+'</p><button class="btn" id="cloud-recovery">'+esc(tr('Entwurf herunterladen','Download draft','حمل المسودة'))+'</button>');by('cloud-recovery').onclick=()=>saveRecovery(failure);}
}
function checkWrite(s){const n=flatten(s),diff=changes(base,n);for(const d of diff){if(d.data&&new TextEncoder().encode(d.data.payload).length>800000)throw Error('Ein Datensatz ist zu groß. Bitte weniger bzw. kleinere Fotos verwenden.');if(role!=='admin'){if(!d.data||!['jobs','meters'].includes(d.data.kind))throw Error('Nur die Geschäftsleitung darf diese Änderung durchführen.');const p=JSON.parse(d.data.payload),old=versions.get(d.key)?.payload;if(!allowed(p.objectId)||(old&&old.objectId!==p.objectId))throw Error('Dieses Objekt ist nicht freigegeben.');if(d.data.kind==='meters'&&!can('meters'))throw Error('Keine Freigabe zur Zählerbearbeitung.');if(d.data.kind==='jobs'&&!can('plan')&&!can('jobs')&&!(can('damage')&&p.categories?.length===1&&p.categories[0]==='Schadensmeldung'))throw Error('Keine Bearbeitungsfreigabe.');}const old=d.data&&versions.get(d.key)?.payload,p=d.data&&JSON.parse(d.data.payload);if(old&&base.has(d.key)){const raw={...old},prior=JSON.parse(base.get(d.key).payload);for(const k of new Set([...Object.keys(p),...Object.keys(prior)])){if(stable(p[k])!==stable(prior[k])){if(p[k]===undefined)delete raw[k];else raw[k]=p[k]}}d.data.payload=stable(raw);}}if(diff.length>100||diff.reduce((n,d)=>n+(d.data?new TextEncoder().encode(d.data.payload).length:0),0)>5000000)throw Error('Zu viele oder zu große Änderungen auf einmal. Bitte in kleineren Schritten speichern.');return {n,diff};}
function write(s,message=''){
 if(!configured)return false;if(failure&&connected){adapter.set(adapter.normalize({...parseRecords(remote),prefs:adapter.prefs()}));failureDialog();return false;}if(!connected||pending||workflowPending||!current||queueHold){if(connected&&queueHold){adapter.set(adapter.normalize({...parseRecords(remote),prefs:adapter.prefs()}));}adapter.notify(tr('Änderung nicht gespeichert.','Change not saved.','التغيير ما تسجلش.'));return false}
 const snapshot=clone(s);if(!navigator.onLine&&!offlineActive()){showFailure(Error('Keine Internetverbindung.'),snapshot);return false}let diff;try{diff=checkWrite(snapshot).diff;}catch(err){showFailure(err,snapshot);return false}
 if(!diff.length){adapter.savePrefs(snapshot.prefs);if(activeDraftId){const id=activeDraftId;activeDraftId='';removeDraft(id);}return true;}
 if(role!=='admin'&&offlineEnabled&&queueReady){const g=generation,sc=scopeStamp;setBusy(true);(async()=>{try{const items=diff.map(d=>O.item('records',d.key,versions.get(d.key),{...d.data,payload:JSON.parse(d.data.payload)}));await append(items);if(g!==generation||sc!==scopeStamp)return;for(const i of items)versions.set(i.id,{...i.target,revision:i.expected+1,updatedBy:current.uid,updatedEmail:email(current.email)});base=flatten(snapshot);adapter.savePrefs(snapshot.prefs);setBusy(false);adapter.set(snapshot);adapter.notify(queueLabel());scheduleDrain();}catch(e){if(g===generation&&sc===scopeStamp)showFailure(e,snapshot)}})();return true;}

 const expected=new Map(versions),stamp=generation,scope=scopeStamp,uid=current.uid,mail=email(current.email);setBusy(true);
 (async()=>{let committed=false;try{
  let saved;
  await F.runTransaction(db,async tx=>{
   const refs=diff.map(d=>F.doc(db,d.key.startsWith('billing_')?'private_contacts':'records',d.key)),snaps=await Promise.all(refs.map(r=>tx.get(r))),planned=[],conflictFields=[];
   const duplicateRefs=role==='admin'?diff.filter(d=>d.data?.kind==='jobs'&&/^job_[a-f0-9]{64}$/.test(d.data.id)&&!expected.has(d.key)).map(d=>F.doc(db,'workflows',d.data.id)):[];
   if((await Promise.all(duplicateRefs.map(r=>tx.get(r)))).some(x=>x.exists()))throw Error('Dieser Auftrag ist bereits als Termin vorhanden.');
   for(let i=0;i<diff.length;i++){
    const d=diff[i],actual=snaps[i].exists()?snaps[i].data():undefined,prev=expected.get(d.key),target=d.data&&JSON.parse(d.data.payload);
    const changed=actual?.revision!==prev?.revision||(actual&&prev&&actual.updatedAt?.isEqual&&prev.updatedAt&&!actual.updatedAt.isEqual(prev.updatedAt));
    let payload=target;
    if(changed){
     if(actual&&target&&actual.updatedBy===uid&&actual.updatedEmail===mail&&stable(actual.payload)===stable(target)){planned.push({key:d.key,data:actual,skip:true});continue;}
     if(!actual||!prev||!target||actual.kind!==prev.kind||actual.id!==prev.id){conflictFields.push({record:d.key,key:'Datensatz',label:d.key,resolvable:false,index:conflictFields.length});continue;}
     const result=patchPayload(prev.payload,target,actual.payload,resolution[d.key]);
     if(result.conflicts.length){for(const key of result.conflicts){const short=v=>String(typeof v==='string'?v:stable(v)??'–').slice(0,300);conflictFields.push({record:d.key,key,label:target.title||target.name||d.key,mine:short(target[key]),cloud:short(actual.payload[key]),actual:stable(actual.payload[key]),resolvable:!STRUCTURAL.has(key),index:conflictFields.length});}continue;}
     payload=result.merged;
    }
    const data=d.data?{...d.data,payload,revision:(actual?.revision||0)+1,updatedBy:uid,updatedEmail:mail,updatedAt:F.serverTimestamp()}:null;
    planned.push({key:d.key,data,ref:refs[i]});
   }
   if(conflictFields.length)throw Object.assign(Error('Speicherkonflikt: Bitte die betroffenen Felder prüfen.'),{conflictFields});
   for(const p of planned)if(!p.skip){if(p.data)tx.set(p.ref,p.data);else tx.delete(p.ref);}
   saved=planned;
  });
  committed=true;resolution={};if(stamp!==generation||scope!==scopeStamp||!role)return;
  // Listener snapshots are authoritative. Re-read only touched records is unnecessary:
  // expose the acknowledged transaction immediately and retain newer listener revisions.
  const latest=new Map(remote);
  for(const p of saved){const seen=latest.get(p.key);if(p.data){if(!seen||seen.revision<p.data.revision){const {updatedAt,...data}=p.data;latest.set(p.key,data);}}else if(!seen||seen.revision<=expected.get(p.key)?.revision)latest.delete(p.key);}
  adapter.savePrefs(snapshot.prefs);setBusy(false);if(by('modal')?.open)by('modal').close();applyRemote(latest);if(activeDraftId){const id=activeDraftId;activeDraftId='';removeDraft(id);}adapter.notify(message||tr('Mit der Cloud synchronisiert.','Synced with cloud.','تزامن مع السحابة.'));

 }catch(err){if(stamp===generation&&scope===scopeStamp&&role){if(committed){setBusy(false);blockError(Error('Änderung wurde gespeichert, aber der aktuelle Cloud-Stand konnte nicht geladen werden. Bitte erneut verbinden.'));}else showFailure(err,snapshot)}}})();return true;
}

// v10 workflow records live separately so older app versions cannot overwrite them.
let trashReady=false,lastTrashIds=[],objectCenterReady=false,inventoryReady=false,cancellationReady=false,plannerReady=false,extraReady=false,workflowReady=false,workflowRows=new Map(),workflowStops=[],workflowPending=false,workflowState='inactive';
function stopWorkflow(){objectCenterReady=false;inventoryReady=false;cancellationReady=false;for(const fn of workflowStops)fn();workflowStops=[];plannerReady=false;extraReady=false;workflowReady=false;workflowRows=new Map();workflowPending=false;workflowState='inactive';}
function workflowRefresh(){
 if(connected)adapter.refresh?.();
 else if(role!=='admin'&&recordsReady&&workflowReady)applyRemote(remote);
 scheduleDrain();
}
async function startWorkflow(ids,g,sc){
 workflowState='loading';
 try{
  await F.getDocFromServer(F.doc(db,'workflow_meta','access'));
  const [extra,planner,cancel,inventory,center,trash]=await Promise.all(['extra','planner','cancel_planning','inventory','object_center','release169'].map(key=>F.getDocFromServer(F.doc(db,'workflow_meta',key)).then(()=>true,()=>false)));
  if(g!==generation||sc!==scopeStamp)return;trashReady=trash;
  cancellationReady=cancel;inventoryReady=inventory;objectCenterReady=center;
  const col=F.collection(db,'workflows'),mine=email(current.email);
  const qs=role==='admin'?[col,...(center?[F.collection(db,'inventory_history')]:[])]:[...ids.flatMap(id=>[
    F.query(col,F.where('kind','==','assignment'),F.where('objectId','==',id),F.where('assignee','==',mine)),
    F.query(col,F.where('kind','==','request'),F.where('objectId','==',id),F.where('assignee','==',mine)),
    F.query(col,F.where('kind','==','device'),F.where('objectId','==',id)),
    ...(extra?[F.query(col,F.where('kind','==','extra'),F.where('objectId','==',id),F.where('assignee','==',mine))]:[]),
    ...(planner?[F.query(col,F.where('kind','==','visit'),F.where('objectId','==',id),F.where('assignee','==',mine))]:[])
  ]),...(planner&&ids.length?[F.query(col,F.where('kind','==','route'),F.where('assignee','==',mine))]:[])];
  if(!qs.length){plannerReady=planner;extraReady=extra;workflowReady=true;workflowState='ready';workflowRefresh();return;}
  const maps=Array(qs.length).fill(null);
  qs.forEach((q,i)=>workflowStops.push(F.onSnapshot(q,{includeMetadataChanges:true},snap=>{
   if(g!==generation||sc!==scopeStamp||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
   maps[i]=rows(snap);if(maps.some(m=>m===null))return;
   if(!workflowReady||!queue?.entries.length||queueHold)workflowRows=combine(maps);plannerReady=planner;extraReady=extra;workflowReady=true;workflowState='ready';workflowRefresh();
  },err=>{if(g===generation&&sc===scopeStamp){if(role!=='admin'){blockError(err);return;}stopWorkflow();workflowState='error';workflowRefresh();adapter.notify(errorText(err));}})));
 }catch(err){if(g===generation&&sc===scopeStamp){if(role!=='admin'){blockError(err);return;}workflowState=err?.code==='permission-denied'?'rules':'error';workflowRefresh();}}
}
let membersFlight=null;
async function workflowMembers(){
 if(role!=='admin'||!connected)throw Error('Keine Administratorfreigabe.');
 const g=generation,sc=scopeStamp;
 if(membersFlight?.g===g&&membersFlight.sc===sc)return membersFlight.promise;
 const promise=(async()=>{const snap=await F.getDocsFromServer(F.collection(db,'members'));if(g!==generation||sc!==scopeStamp||role!=='admin')throw Error('Sitzung geändert.');return snap.docs.map(d=>{const a=normalizeAccess(d.data());return {email:d.id,name:a.name||d.id,role:a.role,objects:a.role==='admin'?objectOptions().map(o=>o.id):activeIds(a)};}).filter(m=>['member','lead','admin'].includes(m.role));})();membersFlight={g,sc,promise};try{return await promise;}finally{if(membersFlight?.promise===promise)membersFlight=null;}
}
async function grantObject(mail,id){if(role!=='admin'||!connected||!current||!navigator.onLine||!validEmail(mail)||!validId(id))throw Error('Keine Administratorfreigabe.');const g=generation,sc=scopeStamp;
 await F.runTransaction(db,async tx=>{const ref=F.doc(db,'members',mail),obj=F.doc(db,'records','objects_'+id),[m,o]=await Promise.all([tx.get(ref),tx.get(obj)]);if(!m.exists()||!o.exists()||o.data().payload.archivedAt)throw Error('Mitglied oder aktives Objekt fehlt.');const old=m.data();if(!['member','lead'].includes(old.role))throw Error('Für dieses Konto ist keine zusätzliche Freigabe erforderlich.');const ids=[...new Set([...(old.objectIds||[]),id])];if(ids.length>100)throw Error('Zu viele Objektfreigaben.');const a=normalizeAccess(old);tx.set(ref,{role:old.role,name:a.name||mail,objectIds:ids,temporary:old.temporary||{},permissions:a.permissions});});
 if(g!==generation||sc!==scopeStamp)throw Error('Sitzung geändert.');membersFlight=null;adapter.notify('Objekt freigegeben.');return workflowMembers();}
function lastChanges(){if(role!=='admin')return [];const rows=[...versions.values(),...workflowRows.values()];return rows.filter(r=>r.updatedEmail&&r.updatedAt).map(r=>({title:r.payload?.title||r.payload?.name||r.title||r.id,kind:r.kind,actor:r.updatedEmail,revision:r.revision,at:r.updatedAt?.toMillis?.()||0})).sort((a,b)=>b.at-a.at).slice(0,100);}
// Admin-only, online and revision-checked. Historic snapshots are not visible to employees.
async function inventoryMove(id,expected,action,target,place,reason,date){
 if(role!=='admin'||!objectCenterReady||!workflowReady||!connected||pending||workflowPending||queueHold||!current||!navigator.onLine)throw Error('Inventaränderung nur mit aktiver Administratorverbindung möglich.');
 if(!validId(id)||!['Umgesetzt','Entfernt','Ausgesondert'].includes(action)||!reason?.trim()||reason.length>1000||typeof place!=='string'||place.length>200||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Bitte gültigen Grund und Datum wählen.');
 if(action==='Umgesetzt'&&!validId(target)||action==='Entfernt'&&!place.trim())throw Error('Bitte Zielobjekt oder Verbleib angeben.');
 const g=generation,sc=scopeStamp,mail=email(current.email),uid=current.uid,ref=F.doc(db,'workflows',id),eventId='inv_'+crypto.randomUUID(),historyRef=F.doc(db,'inventory_history',eventId);
 workflowPending=true;
 try{
 await F.runTransaction(db,async tx=>{
  const snap=await tx.get(ref),old=snap.exists()?snap.data():null;
  if(!old||old.kind!=='device'||old.category==='Materialbestand'||old.revision!==expected)throw Error('Inventar wurde zwischenzeitlich geändert. Bitte erneut öffnen.');
  if(action==='Umgesetzt'){if(target===old.objectId)throw Error('Anderes Objekt wählen.');const dest=await tx.get(F.doc(db,'records','objects_'+target));if(!dest.exists()||dest.data().kind!=='objects')throw Error('Zielobjekt nicht verfügbar.');}
  if(g!==generation||sc!==scopeStamp||role!=='admin')throw Error('Sitzung geändert.');
  tx.set(historyRef,{id:eventId,kind:'inventory_event',sourceId:id,objectId:old.objectId,targetObjectId:action==='Umgesetzt'?target:'',action,place:action==='Entfernt'?place.trim():'',reason:reason.trim(),date,snapshot:old,actor:mail,createdAt:F.serverTimestamp()});
  if(action==='Umgesetzt')tx.set(ref,{...old,objectId:target,revision:expected+1,updatedBy:uid,updatedEmail:mail,updatedAt:F.serverTimestamp()});else tx.delete(ref);
 });
 if(g!==generation||sc!==scopeStamp)throw Error('Sitzung geändert.');
 }finally{if(g===generation&&sc===scopeStamp){workflowPending=false;adapter.refresh();scheduleDrain();}}
}
async function objectTeam(oid){
 if(role!=='admin'||!connected||!validId(oid)||!objectOptions().some(o=>o.id===oid))return;
 const g=generation,sc=scopeStamp;
 adapter.modal('Objektfreigaben','<p>Mitglieder werden geladen …</p>');
 try{
 const ss=await F.getDocsFromServer(F.collection(db,'members'));if(g!==generation||sc!==scopeStamp||role!=='admin')return;
 const members=ss.docs.map(d=>({mail:d.id,access:normalizeAccess(d.data())})).filter(m=>['member','lead'].includes(m.access.role));
 adapter.modal('Objektfreigaben · '+objectOptions().find(o=>o.id===oid).name,'<form id="object-team-form"><p class="sub">Nur dauerhafte Freigaben dieses Objekts ändern. Andere Objekte, Vertretungen und Rechte bleiben unverändert.</p>'+members.map(m=>'<label class="checkboxrow"><input type="checkbox" name="member" value="'+esc(m.mail)+'" '+(m.access.objectIds.includes(oid)?'checked':'')+'><span><strong>'+esc(m.access.name||m.mail)+'</strong><small>'+esc(m.access.temporary[oid]>Date.now()?' · Befristete Vertretung aktiv':'')+'</small></span></label>').join('')+'<p id="object-team-msg" role="status"></p></form>','<button class="btn" data-action="close-modal">Abbrechen</button><button type="submit" class="btn primary" form="object-team-form">Freigaben speichern</button>');
 const form=by('object-team-form');form.onsubmit=async ev=>{ev.preventDefault();const checked=new Set([...form.querySelectorAll('input:checked')].map(e=>e.value)),changed=members.filter(m=>m.access.objectIds.includes(oid)!==checked.has(m.mail)),btn=by('modal').querySelector('[form="object-team-form"]');if(!changed.length){by('modal').close();return;}if(changed.length>20){by('object-team-msg').textContent='Bitte höchstens 20 Freigaben gleichzeitig ändern.';return;}btn.disabled=true;
 try{await F.runTransaction(db,async tx=>{const refs=changed.map(m=>F.doc(db,'members',m.mail)),snaps=await Promise.all(refs.map(r=>tx.get(r)));if(g!==generation||sc!==scopeStamp||role!=='admin')throw Error('Sitzung geändert.');
 snaps.forEach((snap,i)=>{const a=snap.exists()?snap.data():null;if(!a||!['member','lead'].includes(a.role))throw Error('Konto geändert; bitte erneut öffnen.');const ids=(a.objectIds||[]).filter(v=>v!==oid);if(checked.has(changed[i].mail))ids.push(oid);if(ids.length>100)throw Error('Maximal 100 Objektfreigaben pro Konto.');const normalized=normalizeAccess(a);tx.set(refs[i],{role:a.role,name:normalized.name,objectIds:ids,temporary:a.temporary||{},permissions:normalized.permissions});});});by('modal').close();adapter.notify('Objektfreigaben gespeichert.');window.dispatchEvent(new Event('object-access-changed'));syncDirectory().catch(()=>{});adapter.refresh();}catch(err){by('object-team-msg').textContent=errorText(err);btn.disabled=false;}};
 }catch(err){adapter.notify(errorText(err));}
}
function validInventoryCreate(d,expected){
 return expected===0&&d.kind==='device'&&['Inventar','Materialbestand'].includes(d.category)&&
  d.assignee===''&&d.status==='Einsatzbereit'&&d.date===''&&d.fixed===false&&d.urgent===false&&
  Array.isArray(d.allowedDates)&&!d.allowedDates.length&&typeof d.qty==='string'&&/^[0-9]{1,6}(\.[0-9]{1,3})?$/.test(d.qty)&&
  typeof d.unit==='string'&&d.unit.length>0&&d.unit.length<=80&&
  typeof d.serial==='string'&&(d.category!=='Materialbestand'||d.serial==='');
}
function validInventoryRequest(d,lookup=id=>workflowRows.get(id)){
 if(!d.serial)return true;
 const r=validId(d.serial)&&lookup(d.serial);
 return !!r&&r.kind==='device'&&r.objectId===d.objectId&&
  (d.category==='Material'?r.category==='Materialbestand':d.category==='Gerät'&&r.category!=='Materialbestand');
}
async function workflowSave(data,expected=0){
 if(!configured||!connected||!workflowReady||workflowPending||pending||failure||queueHold||!current)throw Error('Arbeitsplanung nicht verbunden.');
 if(data.kind==='extra'&&!extraReady)throw Error('Kalendernotizen noch nicht freigeschaltet.');
 if(['visit','route'].includes(data.kind)&&!plannerReady)throw Error('Neue Kalenderplanung noch nicht freigeschaltet.');
 if(role!=='admin'&&data.kind==='device'&&(!inventoryReady||!validInventoryCreate(data,expected)))throw Error('Keine Freigabe zur Inventarerfassung.');
 if(data.kind==='request'&&expected===0&&!validInventoryRequest(data))throw Error('Artikel nicht mehr verfügbar.');
 const route=data.kind==='route';
 if(!validId(data.id)||(route?data.objectId!==''||data.assignee!==email(current.email)||!can('jobs')&&!can('plan'):!allowed(data.objectId)))throw Error('Objekt nicht freigegeben.');
 const g=generation,sc=scopeStamp,mail=email(current.email),uid=current.uid;
 const baseline=workflowRows.get(data.id);
 // A completion and its next pre-authorized series occurrence form one atomic operation.
 // Preserve the original baseline for conflict recovery.
 let successor=null;
 if(baseline&&baseline.status!=='Erledigt'&&data.status==='Erledigt'&&root.Release169){
  successor=root.Release169.workflowNext(data);
  if(successor)data={...data,nextId:successor.id};
 }
 workflowPending=true;
 try{
  if(role!=='admin'&&offlineEnabled&&queueReady){if(!navigator.onLine&&!offlineActive())throw Error('Offline');const old=workflowRows.get(data.id);if((old?.revision||0)!==expected)throw Error('offlineConflict');const items=[O.item('workflows',data.id,old,data)];if(successor){if(workflowRows.has(successor.id))throw Error('offlineConflict');items.push(O.item('workflows',successor.id,null,successor));}setBusy(true);await append(items);if(g!==generation||sc!==scopeStamp)throw Error('offlineAccess');workflowRows.set(data.id,{...data,revision:expected+1,updatedBy:uid,updatedEmail:mail});if(successor)workflowRows.set(successor.id,{...successor,revision:1,updatedBy:uid,updatedEmail:mail});adapter.refresh();return 'queued';}
  if(!navigator.onLine)throw Error('Offline');
  const ref=F.doc(db,'workflows',data.id);let acceptedRevision=expected+1;
  await F.runTransaction(db,async tx=>{
   const snap=await tx.get(ref),old=snap.exists()?snap.data():null;
   if(!old&&role==='admin'&&data.kind==='assignment'&&/^job_[a-f0-9]{64}$/.test(data.id)&&(await tx.get(F.doc(db,'records','jobs_'+data.id))).exists())throw Error('Dieser Auftrag ist bereits als Einzelauftrag vorhanden.');
   if((old?.revision||0)!==expected){if(old&&old.updatedBy===uid&&old.updatedEmail===mail&&stable(workflowPlain(old))===stable(data)){acceptedRevision=old.revision;return;}throw Error('Dieser Eintrag wurde inzwischen geändert. Bitte erneut öffnen.');}
   const nextRef=successor&&F.doc(db,'workflows',successor.id);
   if(nextRef&&(await tx.get(nextRef)).exists())throw Error('Serientermin existiert bereits. Bitte neu laden.');
   tx.set(ref,{...data,revision:expected+1,updatedBy:uid,updatedEmail:mail,updatedAt:F.serverTimestamp()});
   if(nextRef)tx.set(nextRef,{...successor,revision:1,updatedBy:uid,updatedEmail:mail,updatedAt:F.serverTimestamp()});
  });
  if(g!==generation||sc!==scopeStamp)throw Error('Sitzung geändert – bitte aktualisieren.');
  const saved=workflowRows.get(data.id);if(!saved||saved.revision<acceptedRevision){workflowRows.set(data.id,{...data,revision:acceptedRevision,updatedBy:uid,updatedEmail:mail});}
  if(successor&&!workflowRows.has(successor.id))workflowRows.set(successor.id,{...successor,revision:1,updatedBy:uid,updatedEmail:mail});
  adapter.notify(tr('Mit der Cloud synchronisiert.','Synced with cloud.','تزامن مع السحابة.'));
 }catch(err){if(g===generation&&sc===scopeStamp&&connected){const items=[{collection:'workflows',id:data.id,before:baseline?workflowPlain(baseline):null,target:data}];if(successor)items.push({collection:'workflows',id:successor.id,before:null,target:successor});const id=await retainDraft(items,errorText(err));if(!id)adapter.notify(tr('Gerätesicherung fehlgeschlagen. Eingaben bleiben im Formular.','Device backup failed. Keep the form open.','الحفظ فالجهاز ما نجحش. خلي الاستمارة محلولة.'));}throw err;
 }finally{if(g===generation&&sc===scopeStamp){workflowPending=false;if(pending)setBusy(false);scheduleDrain();}}
}

// Removal is intentionally online-only and revision checked. Never enqueue deletes
// in the existing offline outbox, which supports create/update only.
function untouchedTurnus(p){
 return !!p && /^turnus_[A-Za-z0-9_-]+_[0-9]{8}_[1-9][0-9]?$/.test(p.id) &&
  p.status==='Offen' && !!p.cycleStart && !!p.cycleDue && p.repeat==='Nie' &&
  !p.note && Array.isArray(p.photos) && !p.photos.length && Array.isArray(p.checklist) && !p.checklist.length &&
  !p.nextId && !p.previousId && !p.completedOn && !p.completedBy;
}
function untouchedVisit(r){return !!r&&r.kind==='visit'&&r.status==='Offen'&&!r.fixed&&!r.note&&Array.isArray(r.photos)&&!r.photos.length;}
function untouchedCalendarJob(p){return !!p&&p.status==='Offen'&&!p.note&&!p.photos?.length&&!p.checklist?.length&&!p.nextId&&!p.previousId&&!p.completedOn&&!p.completedBy;}
function canCancelPlanning(collection,record){
 if(!record)return false;
 const a=role==='admin',mail=email(current?.email);
 if(collection==='records')return record.kind==='jobs'&&(a?untouchedCalendarJob(record.payload):untouchedTurnus(record.payload)&&cancellationReady&&allowed(record.payload.objectId)&&record.payload.assignee===mail&&(can('jobs')||can('plan')));
 return collection==='workflows'&&((a&&record.kind==='assignment'&&!record.series&&record.status==='Offen'&&!record.photos?.length&&!record.note)||untouchedVisit(record))&&(a||(cancellationReady&&allowed(record.objectId)&&record.assignee===mail&&can('jobs')));
}
async function openTrash(){if(role!=='admin'||!connected||!trashReady)return adapter.notify('Papierkorb noch nicht freigeschaltet.');const g=generation;try{const snap=await F.getDocsFromServer(F.query(F.collection(db,'recycle_bin'),F.orderBy('deletedAt','desc'),F.limit(100)));if(g!==generation||role!=='admin')return;adapter.modal('Papierkorb','<p>Entfernte offene Einsätze. Dokumentierte Leistungen werden nicht gelöscht.</p>'+snap.docs.map(doc=>{const d=doc.data();return '<div class="conflict-field"><strong>'+esc(d.snapshot?.payload?.title||d.snapshot?.title||d.sourceId)+'</strong><p>'+esc(d.deletedEmail+' · '+(d.deletedAt?.toDate?.().toLocaleString()||''))+'</p><button class="btn small" data-trash-restore="'+esc(doc.id)+'">Wiederherstellen</button></div>';}).join('')+(snap.empty?'<p>Papierkorb ist leer.</p>':''));by('modal').querySelectorAll('[data-trash-restore]').forEach(b=>b.onclick=async()=>{if(!confirm('Einsatz wiederherstellen? Objekt und Mitarbeiterfreigabe werden erneut geprüft.'))return;try{await restoreTrash(b.dataset.trashRestore);adapter.notify('Einsatz wiederhergestellt.');openTrash();}catch(e){adapter.notify(errorText(e),5000);}});}catch(e){adapter.notify(errorText(e));}}
async function undoRemoval(){if(!lastTrashIds.length||!confirm(tr('Zuletzt entfernte Einsätze wiederherstellen?','Restore the last removed visits?','ترجع آخر الزيارات اللي تحيدو؟')))return;try{await restoreTrash(lastTrashIds);lastTrashIds=[];decorate();adapter.notify(tr('Entfernen rückgängig gemacht.','Removal undone.','ترجعات الزيارة.'));}catch(e){adapter.notify(errorText(e),5000);}}
async function restoreTrash(ids){ids=Array.isArray(ids)?ids:[ids];if(!trashReady||!cancelAvailability()||!ids.length||ids.length>4||ids.some(id=>!validId(id)))throw Error('Wiederherstellung nicht verfügbar.');const g=generation,sc=scopeStamp,uid=current.uid,mail=email(current.email);workflowPending=true;setBusy(true);
 try{await F.runTransaction(db,async tx=>{const bins=ids.map(id=>F.doc(db,'recycle_bin',id)),snaps=await Promise.all(bins.map(b=>tx.get(b)));if(snaps.some(s=>!s.exists()))throw Error('Eintrag nicht mehr verfügbar.');const rows=snaps.map(s=>s.data());if(rows.some(d=>!['records','workflows'].includes(d.collection)||(role!=='admin'&&(d.deletedBy!==uid||d.deletedEmail!==mail||!canCancelPlanning(d.collection,d.snapshot)))))throw Error('Ungültiger Eintrag.');const refs=rows.map(d=>F.doc(db,d.collection,d.sourceId)),present=await Promise.all(refs.map(r=>tx.get(r)));if(present.some(s=>s.exists()))throw Error('Ein Einsatz existiert bereits.');for(let i=0;i<rows.length;i++){const data={...rows[i].snapshot,revision:1,updatedBy:uid,updatedEmail:mail,updatedAt:F.serverTimestamp()};tx.set(refs[i],data);tx.delete(bins[i]);}});if(g!==generation||sc!==scopeStamp)throw Error('Sitzung geändert.');lastTrashIds=lastTrashIds.filter(id=>!ids.includes(id));}
 finally{if(g===generation&&sc===scopeStamp){workflowPending=false;setBusy(false);if(deferred&&!by('modal')?.open)applyRemote(remote);}}
}
function workflowPlain(r){const {revision,updatedBy,updatedEmail,updatedAt,...data}=r;return data;}
function cancelAvailability(){return !!(connected&&current&&navigator.onLine&&!pending&&!workflowPending&&!draining&&!failure&&!queueHold&&!queue?.entries.length);}
async function cancelPlanning(collection,ids){
 if(!cancelAvailability())throw Error(tr('Zum Entfernen bitte online gehen und zuerst alle Änderungen synchronisieren.','Connect and sync pending changes before removing a visit.','تاصل بالإنترنت وزامن التغييرات قبل ما تحيد الزيارة.'));
 if(!['records','workflows'].includes(collection)||!Array.isArray(ids)||!ids.length||ids.length>12||new Set(ids).size!==ids.length||ids.some(id=>!validId(id)))throw Error('Ungültiger Einsatz.');
 const keys=ids.map(id=>collection==='records'?'jobs_'+id:id),rows=collection==='records'?versions:workflowRows,expected=keys.map(k=>rows.get(k));
 if(expected.some(r=>!canCancelPlanning(collection,r)))throw Error(tr('Nur eigene, offene Einsätze ohne Dokumentation können entfernt werden.','Only your own open, undocumented visits can be removed.','تقدر تحيد غير الزيارات ديالك اللي مازال مفتوحة وبلا توثيق.'));
 const g=generation,sc=scopeStamp,archive=trashReady,uid=current.uid,mail=email(current.email);
 if(archive&&ids.length>4)throw Error(tr('Bitte maximal vier Einträge gemeinsam entfernen, damit alle wiederherstellbar bleiben.','Remove at most four visits together so all can be recovered.','حيد حتى لأربعة زيارات باش يمكن ترجعهم.'));
 const trashIds=archive?ids.map(()=>root.crypto.randomUUID()):[];
 workflowPending=true;setBusy(true);
 let committed=false;
 try{
  await F.runTransaction(db,async tx=>{
   const refs=keys.map(k=>F.doc(db,collection,k)),snaps=await Promise.all(refs.map(ref=>tx.get(ref)));
   for(let i=0;i<snaps.length;i++){
    const r=snaps[i].exists()?snaps[i].data():null,old=expected[i];
    if(!r||r.revision!==old.revision||(old.updatedAt&&!r.updatedAt?.isEqual?.(old.updatedAt))||(!old.updatedAt&&stable([r.updatedBy,r.updatedEmail,collection==='records'?r.payload:workflowPlain(r)])!==stable([old.updatedBy,old.updatedEmail,collection==='records'?old.payload:workflowPlain(old)]))||!canCancelPlanning(collection,r))throw Error(tr('Einsatz wurde inzwischen geändert. Bitte neu öffnen.','Visit has changed. Open it again.','الزيارة تبدلات. حلها من جديد.'));
   }
   for(let i=0;i<refs.length;i++){if(archive){const data=snaps[i].data();tx.set(F.doc(db,'recycle_bin',trashIds[i]),{collection,sourceId:keys[i],snapshot:data,deletedBy:uid,deletedEmail:mail,deletedAt:F.serverTimestamp()});}tx.delete(refs[i]);}
  });
  committed=true;
  if(g!==generation||sc!==scopeStamp)return;
  if(archive)lastTrashIds=trashIds;if(collection==='workflows')for(const k of keys)workflowRows.delete(k);
  const latest=new Map(remote);
  if(collection==='records')for(let i=0;i<keys.length;i++){const seen=latest.get(keys[i]);if(!seen||seen.revision<=expected[i].revision)latest.delete(keys[i]);}
  if(by('modal')?.open)by('modal').close();
  setBusy(false);applyRemote(latest);
  adapter.notify(tr('Einsatz aus Kalender entfernt.','Visit removed from calendar.','تحيدات الزيارة من التقويم.'));
 }catch(err){
  if(g===generation&&sc===scopeStamp&&committed){blockError(Error('Entfernt, aber Aktualisierung fehlgeschlagen. Bitte neu verbinden.'));return;}
  throw err;
 }finally{if(g===generation&&sc===scopeStamp){workflowPending=false;setBusy(false);scheduleDrain();}}
}
// Chat checks its own capability marker, so older production rules keep the existing app usable.
async function syncDirectory(){if(role!=='admin'||!chatReady||!navigator.onLine)return;const g=generation,sc=scopeStamp;const members=await F.getDocsFromServer(F.collection(db,'members'));if(g!==generation||sc!==scopeStamp)return;const contacts=members.docs.filter(d=>['admin','lead','member'].includes(d.data().role)).map(d=>({mail:d.id,name:String(d.data().name||d.id).slice(0,120),admin:d.data().role==='admin',role:d.data().role}));if(contacts.length<=300)await F.setDoc(F.doc(db,'chat_directory','team'),{contacts,updatedAt:F.serverTimestamp()});}
function openChat(){if(!chatReady||!connected||!current||mode!=='app'||!root.TeamChat?.open)return false;root.TeamChat.open();return true;}
const threadKey=(kind,target)=>kind+':'+target;
const chatStamp=d=>d.updatedAt?.toMillis?.()||(Number(d.updatedAt?.seconds)||0)*1000+(Number(d.updatedAt?.nanoseconds)||0)/1e6;
function chatUnread(kind,target){const k=threadKey(kind,target),seen=chatSeenThreads.get(k)??chatSeen;return chatIncoming.flat().filter(d=>d.key===k&&d.stamp>seen).length;}
function recomputeChatBadge(){const n=chatIncoming.flat().filter(d=>(!d.key.startsWith('object:')||remote.has('objects_'+d.key.slice(7))||role!=='admin')&&d.stamp>(chatSeenThreads.get(d.key)??chatSeen)).length;if(n!==chatBadge){chatBadge=n;decorate();}}
function chatMarkThread(kind,target,stamp){if(!current||!Number.isFinite(stamp)||!stamp||!['direct','object'].includes(kind))return;const k=threadKey(kind,target);if(stamp<=(chatSeenThreads.get(k)??chatSeen))return;chatSeenThreads.set(k,stamp);try{localStorage.setItem('hm-chat-thread-seen:'+cfg.projectId+'|'+current.uid,JSON.stringify([...chatSeenThreads]));}catch{}recomputeChatBadge();}
function chatObjectQueries(col){const q=(...filters)=>F.query(col,...filters.map(([k,v])=>F.where(k,'==',v)));return role==='admin'?[q(['kind','object'])]:activeIds().map(id=>q(['kind','object'],['objectId',id]));}
async function startChat(g,sc){try{
 await F.getDocFromServer(F.doc(db,'chat_meta','access'));if(g!==generation||sc!==scopeStamp)return;chatReady=true;chatSeen=0;chatSeenThreads=new Map();try{chatSeen=Number(localStorage.getItem('hm-chat-seen:'+cfg.projectId+'|'+current.uid)||0)||0;const pairs=JSON.parse(localStorage.getItem('hm-chat-thread-seen:'+cfg.projectId+'|'+current.uid)||'[]');chatSeenThreads=new Map(pairs.filter(p=>Array.isArray(p)&&typeof p[0]==='string'&&Number.isFinite(p[1])));}catch{}
 const mine=email(current.email),col=F.collection(db,'chat_messages'),qs=[F.query(col,F.where('kind','==','direct'),F.where('to','==',mine)),...chatObjectQueries(col)];chatIncoming=qs.map(()=>[]);
 qs.forEach((q,i)=>chatBG.push(F.onSnapshot(q,{includeMetadataChanges:true},snap=>{if(g!==generation||sc!==scopeStamp||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;chatIncoming[i]=snap.docs.map(d=>d.data()).filter(d=>d.from!==mine&&(d.kind==='direct'||d.kind==='object')).map(d=>({key:threadKey(d.kind,d.kind==='direct'?d.from:d.objectId),stamp:chatStamp(d)}));recomputeChatBadge();root.TeamChat?.refresh?.();},()=>{})));
 chatBG.push(F.onSnapshot(F.doc(db,'chat_directory','team'),{includeMetadataChanges:true},snap=>{if(g!==generation||sc!==scopeStamp||snap.metadata.fromCache)return;chatContacts=snap.data()?.contacts||[];root.TeamChat?.contacts(chatContacts);},()=>{}));
 decorate();if(role==='admin')syncDirectory().catch(()=>{});
 }catch{}}
function chatWatch(onData,onError){if(!chatReady||!connected||!current)throw Error('Chat nicht verfügbar');root.TeamChat?.contacts(chatContacts);const g=generation,sc=scopeStamp,mine=email(current.email),col=F.collection(db,'chat_messages'),q=(...filters)=>F.query(col,...filters.map(([k,v])=>F.where(k,'==',v))),specs=[q(['kind','direct'],['from',mine]),q(['kind','direct'],['to',mine]),...chatObjectQueries(col)],maps=Array(specs.length).fill(null),stops=[];
 for(let i=0;i<specs.length;i++)stops.push(F.onSnapshot(specs[i],{includeMetadataChanges:true},snap=>{if(g!==generation||sc!==scopeStamp||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;maps[i]=rows(snap);onData([...combine(maps.filter(Boolean)).values()]);},err=>{if(g===generation&&sc===scopeStamp){maps[i]=null;onData([...combine(maps.filter(Boolean)).values()]);onError(err)}}));
 return ()=>stops.forEach(fn=>fn());
}
async function chatSendMany(messages){
 if(!chatReady||!current||!connected||pending||workflowPending||queueHold||draining)throw Error('Chat nicht verfügbar');
 if(!Array.isArray(messages)||!messages.length||messages.length>300||new Set(messages.map(d=>d.id)).size!==messages.length)throw Error('Invalid messages');
 const g=generation,sc=scopeStamp,uid=current.uid,mail=email(current.email),check=()=>{if(g!==generation||sc!==scopeStamp||current?.uid!==uid)throw Error('Session changed');};
 const targets=messages.map(d=>{if(!validId(d.id)||!['direct','object'].includes(d.kind)||d.kind==='object'&&(!allowed(d.objectId)||messages.length!==1)||d.kind==='direct'&&(!validEmail(d.to)||d.to===mail||d.objectId!==''||d.jobId!==''||d.urgent))throw Error('No access');return {...d,from:mail};});
 if(targets.length>1&&new Set(targets.map(d=>d.to)).size!==targets.length)throw Error('Duplicate recipient');
 workflowPending=true;
 try{
  if(role!=='admin'&&offlineEnabled&&queueReady){
   if(!navigator.onLine&&!offlineActive())throw Error('Offline');
   const key=queueKey,items=targets.map(d=>O.item('chat_messages',d.id,null,d));const old=queue.entries.flatMap(op=>op.items.filter(i=>i.collection==='chat_messages'));
   const added=items.filter(i=>{const prev=old.find(p=>p.id===i.id);if(prev&&O.canonical(prev.target)!==O.canonical(i.target))throw Error('Message conflict');return !prev;});
   if(added.length){const next=await O.replace(key,queue.seq,[...queue.entries,...added.map(i=>O.operation([i]))]);check();if(key!==queueKey)throw Error('Session changed');queue=next;}
   return {accepted:targets.map(d=>d.id),state:'queued'};
  }
  if(!navigator.onLine)throw Error('Offline');
  const accepted=[];
  for(const target of targets){try{
   check();await F.runTransaction(db,async tx=>{check();const ref=F.doc(db,'chat_messages',target.id),snap=await tx.get(ref);check();if(snap.exists()){if(O.disposition([O.item('chat_messages',target.id,null,target)],[snap.data()],uid,mail)!=='applied')throw Error('Message conflict');return;}tx.set(ref,{...target,revision:1,updatedBy:uid,updatedEmail:mail,updatedAt:F.serverTimestamp()});});check();accepted.push(target.id);
  }catch(err){check();return {accepted,state:'sent',error:String(err?.code||err?.message||'send')};}}
  return {accepted,state:'sent'};
 }finally{if(g===generation&&sc===scopeStamp){workflowPending=false;decorate();scheduleDrain();}}
}
async function chatSend(data){const result=await chatSendMany([data]);if(!result.accepted.includes(data.id))throw Error(result.error||'Not sent');return result.state;}
async function chatRead(id){if(!chatReady||!navigator.onLine||!current)return;const ref=F.doc(db,'chat_messages',id,'reads',email(current.email));try{await F.runTransaction(db,async tx=>{tx.set(ref,{at:F.serverTimestamp()});});return true;}catch{return false;}}
async function chatReadState(id){if(!chatReady||!navigator.onLine||!current)return false;try{return (await F.getDocFromServer(F.doc(db,'chat_messages',id,'reads',email(current.email)))).exists();}catch{return false;}}
async function chatReceipts(id){if(!chatReady||!navigator.onLine)throw Error('Offline');const s=await F.getDocsFromServer(F.collection(db,'chat_messages',id,'reads'));return s.docs.map(d=>d.id);}
function chatPending(){return queue?.entries.flatMap(op=>op.items.filter(i=>i.collection==='chat_messages').map(i=>({...i.target,local:true})))||[];}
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
 await F.setDoc(ref,config);syncDirectory().catch(()=>{});if(existing){team();return}
 const url=location.origin+location.pathname,subject='Einladung zu Auftrag / Objekt',body='Hallo,\n\ndu wurdest für unsere Unternehmens-App freigeschaltet. Öffne '+url+' und erstelle ein Konto mit '+v+'. Bestätige danach deine E-Mail-Adresse und melde dich an.';
 const inviter=current?.email||'';
 adapter.modal('Zugang freigegeben','<p>'+esc(v)+' · '+esc(roleLabel(config.role))+' · '+(permanent.length+Object.keys(temporary).length)+' Objekte.</p><p>Öffne bei Bedarf die Einladung. Das Firmenlogo wird kopiert; setze es am Ende der Signatur ein.</p>'+(adapter.emailLogoReady?.()?'':'<p class="notice">Firmenlogo fehlt. Bitte in den Unternehmensdaten hinterlegen.</p>')+'<button class="btn primary" id="cloud-invite-mail" '+(adapter.emailLogoReady?.()?'':'disabled')+'>Einladung öffnen &amp; Logo kopieren</button>','<button class="btn" id="cloud-back-team">Zum Cloud-Team</button>');by('cloud-back-team').onclick=team;by('cloud-invite-mail').onclick=()=>{if(role==='admin'&&current?.email===inviter)adapter.emailInvitation?.(v,subject,body);};
 }catch(err){msg.textContent=errorText(err);button.disabled=false}
 }catch(err){msg.textContent=errorText(err)}
 };
}
async function team(){if(!connected)return;const stamp=generation,sc=scopeStamp;
 adapter.modal(role==='admin'?'Cloud-Team':'Mein Konto','<p><strong>'+esc(current.email)+'</strong> · '+esc(roleLabel(role))+'</p>'+(role==='admin'?'':'<p>'+activeIds().length+' freigegebene Objekte</p>')+'<div class="stack">'+(role==='admin'?'<button class="btn primary" id="cloud-invite">Mitglied freigeben</button>'+(localOriginal?'<button class="btn" id="cloud-local-export">Frühere lokale Daten sichern</button>':'')+'<div id="cloud-members">Lade Team …</div>':'')+'<button class="btn" id="cloud-logout">Abmelden</button></div>','<button class="btn" data-action="close-modal">Schließen</button>');by('cloud-logout').onclick=logout;if(role!=='admin')return;by('cloud-invite').onclick=()=>memberForm();if(by('cloud-local-export'))by('cloud-local-export').onclick=()=>saveRecovery(localOriginal,'Auftrag-Objekt-lokale-Sicherung.json');
 try{const ss=await F.getDocsFromServer(F.collection(db,'members'));if(stamp!==generation||sc!==scopeStamp||!by('cloud-members'))return;
 const docs=new Map(ss.docs.map(d=>[d.id,d.data()])),objects=new Map(objectOptions().map(o=>[o.id,o.name]));
 by('cloud-members').innerHTML=[...docs].map(([mail,data])=>{const a=normalizeAccess(data),ids=activeIds(a),admin=a.role==='admin';return '<div class="cloud-member-row"><div><strong>'+esc(a.name||mail)+'</strong><small>'+esc(a.name?mail+' · ':'')+esc(roleLabel(a.role))+(admin?' · Alle Objekte':' · '+ids.length+' Objekte')+'</small>'+(!admin?'<p class="sub">'+esc(ids.map(id=>objects.get(id)||id).join(', ')||'Noch keine Objektfreigabe')+'</p>':'')+'</div>'+(!admin?'<div class="cloud-member-actions"><button class="btn small" data-edit-member="'+esc(mail)+'">Bearbeiten</button><button class="btn small danger" data-revoke="'+esc(mail)+'">Zugang entziehen</button></div>':'')+'</div>'}).join('');
 by('cloud-members').onclick=async ev=>{const edit=ev.target.closest('[data-edit-member]');if(edit){memberForm(edit.dataset.editMember,docs.get(edit.dataset.editMember));return}const b=ev.target.closest('[data-revoke]');if(!b||!confirm('Zugriff für '+b.dataset.revoke+' wirklich entziehen?'))return;try{await F.deleteDoc(F.doc(db,'members',b.dataset.revoke));syncDirectory().catch(()=>{});team()}catch(err){adapter.notify(errorText(err))}};
 }catch(err){if(by('cloud-members'))by('cloud-members').textContent=errorText(err)}
}
async function start(a){adapter=a;if(!configured)return;localOriginal=adapter.localBackup();gate('Cloud-Verbindung','<p>Firebase wird geladen …</p>');if(!readyConfig){gate('Firebase noch nicht eingerichtet','<p>Bitte die Web-Konfiguration in firebase-config.js vollständig eintragen.</p>');return;}try{
 const version='13.5.1',baseUrl='https://www.gstatic.com/firebasejs/'+version+'/';const [I,AA,FF]=await Promise.all([import(baseUrl+'firebase-app.js'),import(baseUrl+'firebase-auth.js'),import(baseUrl+'firebase-firestore.js')]);A=AA;F=FF;const app=I.initializeApp(cfg);auth=A.getAuth(app);db=F.getFirestore(app);await A.setPersistence(auth,A.browserLocalPersistence);A.onAuthStateChanged(auth,u=>refreshUser(u));window.addEventListener('online',()=>{if(queue?.entries.length&&connected){queueIssue='';scheduleDrain();}else if(!connected||(!by('modal')?.open&&!adapter.isEditing()))reconnect();});window.addEventListener('offline',loss);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&current&&role!=='admin'){if(!navigator.onLine)loss();else if(!pending&&!workflowPending&&!draining&&!by('modal')?.open){if(queue?.entries.length)scheduleDrain();else reconnect();}}});by('modal').addEventListener('close',()=>{if(deferred&&!pending&&!failure&&connected&&!queue?.entries.length&&!adapter.isEditing())applyRemote(remote);scheduleDrain();});
 }catch(err){gate('Firebase konnte nicht geladen werden','<p>'+esc(errorText(err))+'</p><button class="btn primary" id="cloud-reload-page">Neu laden</button>');by('cloud-reload-page').onclick=()=>location.reload()}}
root.Cloud={configured,start,canReloadForUpdate,write,decorate,memberForm,chatReady:()=>chatReady,chatBadge:()=>chatBadge,openChat,chatWatch,chatSend,chatSendMany,chatUnread,chatMarkThread,chatRead,chatReadState,chatReceipts,chatPending,workflowReady:()=>workflowReady,inventoryReady:()=>inventoryReady,plannerReady:()=>plannerReady,currentUid:()=>current?.uid||'',extraReady:()=>extraReady,workflowState:()=>workflowState,workflowData:()=>Array.from(workflowRows.values()).map(clone),objectCenterReady:()=>objectCenterReady,inventoryMove,objectTeam,workflowMembers,grantObject,lastChanges,openTrash,workflowSave,cancelPlanning,cancellationReady:()=>cancellationReady,canCancelPlanning,workflowPending:()=>workflowPending,logout,queueState,setOffline,retryQueue,discardQueue,discardQueueEntry,downloadQueueEntry,resumeSync:scheduleDrain,memberName:()=>access.name||email(current?.email),can,canExternalMail,canAction,canNav,filterUI,allowed,canAdmin:()=>!configured||role==='admin',isPending:()=>pending,reportReady:()=>!configured||!!(connected&&current&&!pending&&!deferred&&!failure&&!queueHold&&!queue?.entries.length&&navigator.onLine!==false),hasLocalBackup:()=>!!localOriginal,exportLocal:()=>{if(localOriginal)saveRecovery(localOriginal)},hasRecords:()=>remote.size>0,lastEditor:(k,id)=>remote.get(k+'_'+id)?.updatedEmail||'',currentEmail:()=>current?.email||'',get role(){return role},_test:{flatten,changes,parseRecords,stable,normalizeAccess,activeIds,untouchedTurnus,untouchedVisit,patchPayload,validInventoryCreate,validInventoryRequest}};
})(typeof window==='undefined'?globalThis:window);
