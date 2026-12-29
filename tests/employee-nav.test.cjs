const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../workflow.js'),'utf8'),read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
function fixture({isAdmin=false,extra=true}={}){
 const app={innerHTML:''},rows=[],writes=[],notices=[],extras=[],store=new Map(),date='2026-12-29',mail='worker@example.test';
 const objects=[{id:'A',name:'Objekt A',address:'Musterweg 1',city:'Berlin'},{id:'B',name:'Objekt B',address:'Musterweg 2',city:'Berlin'},{id:'C',name:'Objekt C gesperrt',address:'Musterweg 3',city:'Berlin'}];
 const form={elements:{photo:{files:[]}},values:{}},badge={},navButton={setAttribute(k,v){this[k]=v}};
 let count=2,opened=0,handler,available=true,serial=0;
 const Cloud={configured:true,workflowReady:()=>true,workflowData:()=>rows,canAdmin:()=>isAdmin,currentEmail:()=>mail,memberName:()=> 'Max',can:()=>true,allowed:id=>isAdmin||id!=='C',chatBadge:()=>count,openChat:()=>{if(!available)return false;opened++;count=0;W.refreshChatBadge();return true;},workflowSave:async(r,rev)=>{writes.push({r,rev});rows.push({...r,revision:1});return 'queued';},logout(){}};
 const doc={addEventListener:(k,fn)=>handler=fn,querySelector:k=>({'#wf-form':form,'#wf-chat-nav':navButton,'#wf-chat-count':badge})[k]};
 const window={Cloud,Extra:{ready:()=>extra,newButton:()=>'',daySection:()=>'',openNew:(d,id,category)=>{extras.push({d,id,category});return extra;}}};
 const localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},plus=(d,n)=>{const a=new Date(d+'T12:00:00Z');a.setUTCDate(a.getUTCDate()+n);return a.toISOString().slice(0,10)};
 class MockFormData{constructor(f){this.f=f;}*[Symbol.iterator](){yield* Object.entries(this.f.values);}}
 vm.runInNewContext(src,{window,document:doc,localStorage,console,FormData:MockFormData});
 const W=window.Workflow,api={app,modal:{close(){}},state:()=>({objects,jobs:[],company:{name:'Beispiel'}}),today:()=>date,plusDay:plus,startOfWeek:d=>plus(d,-((new Date(d+'T12:00:00Z').getUTCDay()+6)%7)),validDate:()=>true,escape:s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),uid:()=> 'id_'+(++serial),getObj:id=>objects.find(o=>o.id===id),groupedJobs:()=>[],dueBundles:()=>[],jobCats:j=>j.categories||[],notify:m=>notices.push(m),render:()=>W.renderEmployee(),mf(title,body,foot){api.dialog={title,body,foot}},commit(){},setWeek(){},compressPhoto:async()=> 'data:image/jpeg;base64,abc'};
 W.attach(api);W.renderEmployee();
 const click=(action,id='',attrs={})=>handler({target:{closest:()=>({dataset:{wf:action,id,...attrs}})}});
 const submit=async values=>{form.values=values;await form.onsubmit({preventDefault(){},target:form});};
 const rec=(kind,props)=>({...W._test.record(kind,props),revision:1});
 return {W,app,api,rows,writes,notices,extras,click,submit,rec,badge,navButton,setCount:n=>{count=n;W.refreshChatBadge();},opened:()=>opened,unavailable:()=>available=false};
}
test('five employee destinations, no global device tab; chat opens with live count and unavailable feedback',()=>{
 const f=fixture(),html=f.app.innerHTML;
 assert.match(html,/data-id="chat"/);assert.match(html,/aria-label="Chat · 2 neue Direktnachrichten oder Mitteilungen"/);assert.doesNotMatch(html,/data-id="devices"/);assert.equal((html.match(/<nav class="wf-nav"[\s\S]*?<\/nav>/)||[''])[0].match(/<button/g).length,5);
 f.setCount(101);assert.equal(f.badge.textContent,'99+');assert.equal(f.badge.hidden,false);
 f.click('chat','chat');assert.equal(f.opened(),1);assert.equal(f.badge.hidden,true);
 f.unavailable();f.click('chat','chat');assert.match(f.notices.at(-1),/Chat derzeit nicht verfügbar/);
});
test('equipment list is contextual, no unauthorized object or equipment and direct defect report',async()=>{
 const f=fixture();
 f.rows.push(f.rec('device',{id:'a',objectId:'A',title:'Rasenmäher A',serial:'SER-A'}),f.rec('device',{id:'b',objectId:'B',title:'Sauger B'}),f.rec('device',{id:'c',objectId:'C',title:'Gesperrtes Gerät'}));
 f.click('tab','objects');assert.doesNotMatch(f.app.innerHTML,/Objekt C gesperrt/);f.click('object','A');
 assert.match(f.app.innerHTML,/Geräte am Objekt/);assert.match(f.app.innerHTML,/Rasenmäher A/);assert.doesNotMatch(f.app.innerHTML,/Sauger B|Gesperrtes Gerät/);
 f.click('device-report','c');assert.equal(f.api.dialog,undefined);
 f.click('device-report','a');assert.match(f.api.dialog.body,/value="Rasenmäher A"/);assert.match(f.api.dialog.body,/SER-A/);assert.doesNotMatch(f.api.dialog.body,/value="B"|value="C"/);
 await f.submit({objectId:'B',title:'Rasenmäher A',note:'defekt'});assert.equal(f.writes.length,0);
 await f.submit({objectId:'A',title:'Rasenmäher A',note:'SER-A / defekt'});assert.equal(f.writes[0].r.category,'Gerät');assert.equal(f.writes[0].r.objectId,'A');
});
test('report menu has five working categories, preselects object and preserves existing schema',async()=>{
 const f=fixture();f.click('tab','report');
 for(const item of ['Material fehlt','Gerät defekt','Schaden melden','Zusatzeinsatz','Sonstige Notiz'])assert.ok(f.app.innerHTML.includes(item),item);
 f.click('report-choice','Material');assert.match(f.api.dialog.body,/name="qty"/);assert.doesNotMatch(f.api.dialog.body,/Objekt C gesperrt/);
 await f.submit({objectId:'C',title:'Müllbeutel',qty:'2'});assert.equal(f.writes.length,0);
 await f.submit({objectId:'B',title:'Müllbeutel',qty:'2 Rollen',note:'Bitte besorgen',urgent:'on'});assert.equal(f.writes[0].r.category,'Material');assert.equal(f.writes[0].r.qty,'2 Rollen');assert.equal(f.writes[0].r.urgent,true);assert.equal(f.writes[0].r.assignee,'worker@example.test');
 f.click('report-choice','Schaden',{object:'A'});assert.match(f.api.dialog.body,/value="A" selected/);assert.doesNotMatch(f.api.dialog.body,/name="qty"/);
 await f.submit({objectId:'A',title:'Tür defekt',note:'Bitte prüfen'});assert.equal(f.writes[1].r.category,'Schaden');
 f.click('report-choice','Zusatzeinsatz',{object:'A'});f.click('report-choice','Kalendernotiz',{object:'B'});assert.deepEqual(f.extras,[{d:'2026-12-29',id:'A',category:'Zusatzeinsatz'},{d:'2026-12-29',id:'B',category:'Kalendernotiz'}]);
 f.click('tab','objects');f.click('object','A');f.click('new-report','A');assert.match(f.api.dialog.body,/data-object="A"/);
});
test('report history only contains own permitted notifications; all translations and older-rule UI',()=>{
 const f=fixture();f.rows.push(f.rec('request',{objectId:'A',assignee:'worker@example.test',title:'Eigene Meldung'}),f.rec('request',{objectId:'A',assignee:'other@example.test',title:'Fremde Meldung'}),f.rec('request',{objectId:'C',assignee:'worker@example.test',title:'Gesperrte Meldung'}));
 f.click('tab','report');assert.match(f.app.innerHTML,/Eigene Meldung/);assert.doesNotMatch(f.app.innerHTML,/Fremde Meldung|Gesperrte Meldung/);
 f.click('lang','en');assert.match(f.app.innerHTML,/Material missing/);assert.match(f.app.innerHTML,/Record in calendar/);
 f.click('lang','ary');assert.match(f.app.innerHTML,/dir="rtl"/);assert.match(f.app.innerHTML,/خاص مواد/);
 const old=fixture({extra:false});old.click('tab','report');assert.doesNotMatch(old.app.innerHTML,/data-id="Zusatzeinsatz"|data-id="Kalendernotiz"/);
 const admin=fixture({isAdmin:true});assert.match(admin.W.adminPanel('2026-12-29'),/Geräte/);
});
test('new chat navigation uses existing authorized cloud transport without duplicate top link; extra category preset',()=>{
 const cloud=read('cloud.js'),extra=read('extra.js');
 assert.match(cloud,/chatReady&&!(?:\(role!=='admin'&&workflowReady\))/);assert.match(cloud,/function openChat\(\).*chatReady\|\|!connected\|\|!current/);assert.match(cloud,/refreshChatBadge/);assert.match(cloud,/arrivals.reduce.+timestamps.filter\(ts=>ts>chatSeen\)/);
 assert.match(extra,/openNew:\(date,oid,category\).*form\(date,oid,null,category\)/);assert.match(extra,/\[EXTRA,NOTE\].includes\(preset\)/);
});
test('new login of same employee resets profile to the plan and keeps saved language',()=>{
 const f=fixture();f.click('tab','profile');assert.match(f.app.innerHTML,/<h1>Profil<\/h1>/);
 f.click('lang','en');assert.match(f.app.innerHTML,/<h1>Profile<\/h1>/);
 f.W.resetSession();f.W.renderEmployee();assert.match(f.app.innerHTML,/My workday/);assert.match(f.app.innerHTML,/data-id="today" aria-current="page"/);
});
