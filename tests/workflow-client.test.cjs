const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const src=fs.readFileSync(require('node:path').join(__dirname,'../workflow.js'),'utf8');
require('../cloud.js');
const {untouchedTurnus,untouchedVisit}=global.Cloud._test;
function fixture(isAdmin=false,{planner=true,cancelReady=true,online=true,canJobs=true,canPlan=true}={}){
 const app={innerHTML:''},listeners={},records=[],writes=[],cancels=[],notifications=[],store=new Map();
 const objects=[{id:'A',name:'Objekt A',address:'Teststraße 1',city:'Berlin'},{id:'B',name:'Objekt B',address:'Teststraße 2',city:'Berlin'},{id:'C',name:'Gesperrtes Objekt',address:'Teststraße 3',city:'Berlin'}],due=[],extraCalls=[],jobs=[],planned=[];
 const date='2026-12-28', plus=(d,n)=>{const a=new Date(d+'T12:00:00Z');a.setUTCDate(a.getUTCDate()+n);return a.toISOString().slice(0,10)};
 const start=d=>plus(d,-((new Date(d+'T12:00:00Z').getUTCDay()+6)%7));
 let api;
 const Cloud={configured:true,workflowReady:()=>true,plannerReady:()=>planner,currentUid:()=> 'worker_uid',allowed:id=>id==='A'||id==='B',workflowState:()=> 'ready',workflowData:()=>records,canAdmin:()=>isAdmin,currentEmail:()=> 'max@example.test',memberName:()=> 'Max',can:k=>k==='jobs'?canJobs:k==='plan'?canPlan:true,canCancelPlanning:(collection,r)=>{if(collection==='records')return untouchedTurnus(r.payload)&&(isAdmin||cancelReady&&['A','B'].includes(r.payload.objectId)&&r.payload.assignee==='max@example.test'&&(canJobs||canPlan));return untouchedVisit(r)&&(isAdmin||cancelReady&&['A','B'].includes(r.objectId)&&r.assignee==='max@example.test'&&canJobs);},cancelPlanning:async(collection,ids)=>{if(!online)throw Error('Offline');cancels.push([collection,Array.from(ids)]);const list=collection==='records'?jobs:records;for(const id of ids){const i=list.findIndex(r=>r.id===id);if(i!==-1)list.splice(i,1);}},workflowSave:async(r,rev)=>{writes.push({r,rev});const i=records.findIndex(x=>x.id===r.id);if(i===-1)records.push({...r,revision:1});else records[i]={...r,revision:rev+1};},logout(){}};
 const doc={addEventListener:(k,fn)=>listeners[k]=fn};
 const window={Cloud,Extra:{ready:()=>true,openNew:(...args)=>{extraCalls.push(args);return true;},daySection:()=>''}};const localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
 vm.runInNewContext(src,{window,document:doc,localStorage,console});
 const W=window.Workflow;
 api={app,modal:{close(){}},state:()=>({objects,jobs,company:{name:'Beispiel'}}),today:()=>date,plusDay:plus,startOfWeek:start,validDate:()=>true,escape:s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),uid:()=> 'unique',getObj:id=>objects.find(o=>o.id===id),getJob:id=>jobs.find(j=>j.id===id),groupedJobs:rows=>{const groups=new Map();for(const j of rows){const k=j.visitGroup||j.id;if(!groups.has(k))groups.set(k,{id:j.id,title:j.title,date:j.date,assignee:j.assignee,objectId:j.objectId,status:j.status,members:[]});groups.get(k).members.push(j);}return [...groups.values()];},dueBundles:()=>due,planDueBundle:(...args)=>planned.push(args),jobCats:j=>j.categories||[],notify:m=>notifications.push(m),render:()=>W.renderEmployee(),mf(title,body,foot){api.dialog={title,body,foot}},commit(){},setWeek(){}};
 W.attach(api);
 const record=(extra={})=>({...W._test.record('assignment',{id:'task1',objectId:'A',assignee:'max@example.test',title:'Kellertür reparieren',date:'',allowedDates:['2026-12-28','2026-12-29'],...extra}),revision:1});
 const click=(action,id,extra={})=>listeners.click({target:{closest:()=>({dataset:{wf:action,id,...extra}})}});
 return {W,Cloud,app,records,writes,record,click,api,objects,due,extraCalls,jobs,planned,cancels,notifications};
}
test('flexible assignment appears in week and can be scheduled',async()=>{
 const f=fixture();f.records.push(f.record());f.W.renderEmployee();f.click('view','week');
 assert.match(f.app.innerHTML,/Kellertür reparieren/);
 f.click('appointment-date','task1');
 assert.match(f.api.dialog.body,/assign-day/);
 f.click('assign-day','task1',{date:'2026-12-29'});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(f.writes[0].r.date,'2026-12-29');
 assert.equal(f.writes[0].rev,1);
});
test('fixed appointment cannot be rescheduled',async()=>{
 const f=fixture();f.records.push(f.record({fixed:true,date:'2026-12-28',allowedDates:['2026-12-28']}));
 f.W.renderEmployee();assert.match(f.app.innerHTML,/Festtermin/);f.click('assign-day','task1',{date:'2026-12-29'});
 await new Promise(resolve=>setImmediate(resolve));assert.equal(f.writes.length,0);
});
test('admin sees assigned calendar entries; unscheduled not on calendar',()=>{
 const f=fixture(true);f.records.push(f.record({date:'2026-12-28'}));f.records.push(f.record({id:'task2',title:'Flexibel'}));
 assert.equal(f.W.calendarItems('2026-12-28').length,1);assert.match(f.W.adminPanel('2026-12-28'),/Bedarfsmeldungen/);f.W.selectAdminTab('assignment');assert.match(f.W.adminPanel('2026-12-28'),/Kellertür reparieren/);
 assert.match(f.W.adminPanel('2026-12-28'),/Noch einplanen/);
});
test('language switch changes employee navigation and RTL',()=>{
 const f=fixture();f.W.renderEmployee();f.click('lang','en');assert.match(f.app.innerHTML,/My workday/);
 f.click('lang','ary');assert.match(f.app.innerHTML,/dir="rtl"/);
});
test('report/device schema excludes privileged update stamps',()=>{
 const f=fixture();const r=f.W._test.record('request',{title:'Besen',objectId:'A',assignee:'max@example.test'});
 assert.equal(r.status,'Neu');assert.equal(r.fixed,false);assert.equal(r.date,'');
 assert.equal(Object.keys(f.W._test.plain({...r,revision:1,updatedAt:2,updatedBy:'x',updatedEmail:'x'})).length,Object.keys(r).length);
});

test('week header comes before selected day and collapsed backlog; day selection drives both note forms',()=>{
 const f=fixture();f.records.push(f.record());f.W.renderEmployee();f.click('view','week');
 assert.equal((f.app.innerHTML.match(/data-wf="select-day"/g)||[]).length,7);
 assert.ok(f.app.innerHTML.indexOf('wf-plan-head')<f.app.innerHTML.indexOf('wf-day-plan'));
 assert.ok(f.app.innerHTML.indexOf('wf-day-plan')<f.app.innerHTML.indexOf('wf-pending"'));
 f.click('select-day','2026-12-29');assert.match(f.app.innerHTML,/data-wf="pick-object" data-id="2026-12-29"/);
 f.click('day-note','2026-12-29');f.click('day-extra','2026-12-29');
 assert.deepEqual(f.extraCalls,[['2026-12-29','','Kalendernotiz'],['2026-12-29','','Zusatzeinsatz']]);
 f.click('view','today');assert.match(f.app.innerHTML,/data-wf="pick-object" data-id="2026-12-29"/);
});
test('direct assigned object picker creates normal nonbillable visit on chosen day; rejects outside scope and duplicates',async()=>{
 const f=fixture();f.W.renderEmployee();f.click('view','week');f.click('select-day','2026-12-30');f.click('pick-object','2026-12-30');
 assert.match(f.api.dialog.body,/Objekt A/);assert.doesNotMatch(f.api.dialog.body,/Gesperrtes Objekt/);
 f.click('pick-visit','C',{date:'2026-12-30'});f.click('pick-visit','A',{date:'2026-12-29'});
 assert.equal(f.writes.length,0);
 f.click('pick-visit','A',{date:'2026-12-30'});await new Promise(r=>setImmediate(r));
 assert.equal(f.writes.length,1);const v=f.writes[0].r;
 assert.equal(v.kind,'visit');assert.equal(v.date,'2026-12-30');assert.equal(v.objectId,'A');assert.equal(v.assignee,'max@example.test');assert.equal(v.qty,'');assert.equal(v.status,'Offen');
 f.click('pick-visit','A',{date:'2026-12-30'});await new Promise(r=>setImmediate(r));
 assert.equal(f.writes.length,1);assert.match(f.app.innerHTML,/Objektbesuch/);
});
test('due bundles are grouped by property, direct planning selects real existing bundle and does not create a visit',()=>{
 const f=fixture(),g={id:'due1',objectId:'A',start:'2026-12-28',due:'2027-01-03',members:[{category:'Reinigung'},{category:'Grünfläche'}]};
 f.due.push(g,{...g,id:'due2'},{...g,id:'due3',objectId:'C'});f.W.renderEmployee();f.click('view','week');f.click('select-day','2026-12-30');f.click('pick-object','2026-12-30');
 assert.equal((f.api.dialog.body.match(/data-wf="pick-due"/g)||[]).length,1);assert.match(f.api.dialog.body,/Reinigung · Grünfläche/);assert.doesNotMatch(f.api.dialog.body,/Gesperrtes Objekt/);
 f.click('pick-visit','A',{date:'2026-12-30'});assert.equal(f.writes.length,0);
 f.click('pick-due','due1',{date:'2026-12-30'});assert.deepEqual(f.planned,[[g,'2026-12-30','max@example.test']]);
});
test('moving an appointment changes the own day order, admin receives that order including regular visits',async()=>{
 const f=fixture();f.records.push(f.record({date:'2026-12-28'}),{...f.W._test.record('visit',{id:'visit_B',objectId:'B',assignee:'max@example.test',date:'2026-12-28',title:'Objektbesuch',category:'Objektbesuch'}),revision:1});
 f.W.renderEmployee();assert.match(f.app.innerHTML,/route-move/);f.click('route-move','w:task1',{step:'1'});await new Promise(r=>setImmediate(r));
 assert.equal(f.writes.length,1);const r=f.writes[0].r;assert.equal(r.kind,'route');assert.equal(r.id,'route_worker_uid_2026-12-28');assert.equal(r.note,'w:visit_B,w:task1');
 assert.equal(f.W._test.appointments('2026-12-28')[0].id,'visit_B');
 const a=fixture(true);a.records.push(...f.records);
 const items=a.W.calendarItems('2026-12-28');assert.equal(items.length,2);
 assert.equal(a.W.orderAdminRows(items)[0].id,'visit_B');
});
test('old rules keep regular visits and order controls disabled but existing turnus and assignments available',()=>{
 const f=fixture(false,{planner:false});f.records.push(f.record({date:'2026-12-28'}),f.record({id:'task2',date:'2026-12-28'}));
 f.W.renderEmployee();assert.doesNotMatch(f.app.innerHTML,/route-move/);f.click('pick-object','2026-12-28');
 assert.doesNotMatch(f.api.dialog.body,/data-wf="pick-visit"/);assert.match(f.api.dialog.body,/Firebase/);
 f.click('pick-visit','B',{date:'2026-12-28'});assert.equal(f.writes.length,0);
});
test('planner schema scopes normal visits to own assigned object and route to owner and day; no extra type escalation',()=>{
 const rules=fs.readFileSync(require('node:path').join(__dirname,'../firestore.rules'),'utf8');
 assert.match(rules,/match \/workflow_meta\/planner/);
 assert.match(rules,/d\.kind == 'route' && d\.assignee == email\(\)/);
 assert.match(rules,/function visitCreate\(d\)[\s\S]*?d\.assignee == email\(\)[\s\S]*?workflowScope\(d\)/);
 assert.match(rules,/d\.id == 'route_' \+ request\.auth\.uid \+ '_' \+ d\.date/);
 assert.match(rules,/request\.resource\.data\.kind == resource\.data\.kind/);
});

const wait=()=>new Promise(r=>setImmediate(r));
const normalVisit=(f,extra={})=>({...f.W._test.record('visit',{id:'visit_A',objectId:'A',assignee:'max@example.test',date:'2026-12-28',title:'Objektbesuch',category:'Objektbesuch',...extra}),revision:1});
const turnusJob=(extra={})=>({id:'turnus_rule1_20261228_1',title:'Objekt A – Reinigung',objectId:'A',date:'2026-12-28',cycleStart:'2026-12-28',cycleDue:'2027-01-03',assignee:'max@example.test',categories:['Reinigung'],status:'Offen',repeat:'Nie',photos:[],checklist:[],note:'',visitGroup:'visit_1',...extra});
test('employee removes own regular visit after confirmation, without deleting the object',async()=>{
 const f=fixture();f.records.push(normalVisit(f));f.W.renderEmployee();assert.match(f.app.innerHTML,/appointment-remove/);
 f.click('appointment-remove','visit_A');assert.match(f.api.dialog.body,/Objekt bleibt erhalten/);assert.equal(f.cancels.length,0);
 f.click('appointment-remove-confirm','visit_A');await wait();assert.deepEqual(f.cancels,[['workflows',['visit_A']]]);assert.equal(f.records.length,0);assert.equal(f.objects.length,3);
});
test('flexible assignment returns to unscheduled without deleting it; fixed appointment held for employee',async()=>{
 const f=fixture();f.records.push(f.record({date:'2026-12-28'}));f.W.renderEmployee();f.click('appointment-remove','task1');f.click('appointment-remove-confirm','task1');await wait();assert.equal(f.records[0].date,'');assert.equal(f.records[0].title,'Kellertür reparieren');assert.equal(f.cancels.length,0);
 f.records[0]={...f.records[0],date:'2026-12-28',fixed:true};f.click('appointment-remove-confirm','task1');await wait();assert.equal(f.writes.length,1);
});
test('admin can return a fixed assignment to flexible scheduling without deleting the order',async()=>{
 const f=fixture(true);f.records.push(f.record({date:'2026-12-28',fixed:true,allowedDates:['2026-12-28']}));f.click('appointment-remove','task1');f.click('appointment-remove-confirm','task1');await wait();assert.equal(f.records[0].date,'');assert.equal(f.records[0].fixed,false);assert.equal(f.records[0].allowedDates.length,7);
});
test('group move changes all turnus dates; removal acts on all bundled services and preserves object',async()=>{
 const f=fixture();f.jobs.push(turnusJob(),turnusJob({id:'turnus_rule2_20261228_1',categories:['Grünfläche']}));f.W.renderEmployee();f.click('legacy-place',f.jobs[0].id,{date:'2026-12-30'});assert.ok(f.jobs.every(j=>j.date==='2026-12-30'));
 f.click('legacy-remove',f.jobs[0].id);assert.match(f.api.dialog.body,/Noch einplanen/);f.click('legacy-remove-confirm',f.jobs[0].id);await wait();assert.deepEqual(f.cancels,[['records',['turnus_rule1_20261228_1','turnus_rule2_20261228_1']]]);assert.equal(f.jobs.length,0);assert.equal(f.objects.length,3);
});
test('documented, completed, other user, unavailable object, and old rules prevent deletion',async()=>{
 for(const data of [{note:'Nachweis'},{photos:['foto']},{status:'Erledigt'},{assignee:'other@example.test'},{objectId:'C'}]){
  const f=fixture();f.records.push(normalVisit(f,data));f.click('appointment-remove-confirm','visit_A');await wait();assert.equal(f.cancels.length,0);
 }
 const f=fixture(false,{cancelReady:false});f.records.push(normalVisit(f));f.click('appointment-remove-confirm','visit_A');await wait();assert.equal(f.cancels.length,0);
 const offline=fixture(false,{online:false});offline.records.push(normalVisit(offline));offline.click('appointment-remove-confirm','visit_A');await wait();assert.equal(offline.records.length,1);assert.equal(offline.cancels.length,0);
});
test('regular visit can move across weeks and cannot duplicate an existing visit',async()=>{
 const f=fixture();f.records.push(normalVisit(f),normalVisit(f,{id:'visit_same',date:'2027-01-04'}));
 f.click('assign-day','visit_A',{date:'2027-01-04'});await wait();assert.equal(f.writes.length,0);
 f.click('assign-day','visit_A',{date:'2027-01-05'});await wait();assert.equal(f.records[0].date,'2027-01-05');
});
test('guards protect proof and completion; server scopes deletions to own open slots or visits',()=>{
 assert.ok(untouchedTurnus(turnusJob()));for(const data of [{status:'Erledigt'},{note:'Beleg'},{checklist:[{done:true}]},{photos:['x']},{completedOn:'2026-12-28'},{id:'manual'},{repeat:'Wöchentlich'}])assert.equal(untouchedTurnus(turnusJob(data)),false);
 const rules=fs.readFileSync(require('node:path').join(__dirname,'../firestore.rules'),'utf8');
 assert.match(rules,/function cancelOwnTurnus\(d\)[\s\S]*?p.assignee == email\(\) && assigned\(p.objectId\)[\s\S]*?p.status == 'Offen'/);
 assert.match(rules,/allow delete: if member\(\) && \(\(admin\(\) && safeAdminJobDelete\(resource.data\)\) \|\| cancelOwnTurnus\(resource.data\)\)/);
 assert.match(rules,/member\(\) && resource.data.kind == 'visit' && workflowScope\(resource.data\)[\s\S]*?resource.data.status == 'Offen'/);
 assert.match(rules,/match \/workflow_meta\/cancel_planning/);
});
test('direct meter shortcut from employee calendar and appointment detail uses object and day; refuses revoked or unrelated object',()=>{
 const f=fixture(),calls=[];f.api.openCalendarMeters=(id,d)=>calls.push([id,d]);
 f.records.push(f.record({date:'2026-12-28'}));f.W.renderEmployee();
 assert.match(f.app.innerHTML,/data-wf="calendar-meter" data-id="A" data-date="2026-12-28"/);
 f.click('calendar-meter','A',{date:'2026-12-28'});assert.deepEqual(calls,[['A','2026-12-28']]);
 f.click('calendar-meter','C',{date:'2026-12-28'});f.click('calendar-meter','unknown',{date:'2026-12-28'});assert.equal(calls.length,1);
 f.click('assignment-detail','task1');assert.match(f.api.dialog.foot,/data-wf="calendar-meter" data-id="A"/);
 f.records[0].status='Erledigt';f.W.renderEmployee();assert.match(f.app.innerHTML,/data-wf="calendar-meter" data-id="A"/);
});
test('quick actions put completion and meters first, move stays direct and removal is direct; notes follow the visit',()=>{
 const f=fixture();f.records.push(normalVisit(f));f.W.renderEmployee();const h=f.app.innerHTML;
 assert.match(h,/visit-primary-actions[^]*?data-wf="assign-status"[^]*?data-status="Erledigt"[^]*?data-wf="calendar-meter"/);
 assert.match(h,/visit-secondary-actions[^]*?data-wf="appointment-date"[^]*?data-wf="appointment-remove"[^]*?<details class="visit-more">[^]*?Weitere Aktionen/);
 assert.ok(h.indexOf('wf-day-list')<h.indexOf('data-wf="day-note"'));assert.match(h,/1 Einsatz</);
 f.click('lang','en');assert.match(f.app.innerHTML,/Mark done/);assert.match(f.app.innerHTML,/More actions/);
 f.click('lang','ary');assert.match(f.app.innerHTML,/dir="rtl"/);assert.match(f.app.innerHTML,/سالي الخدمة/);
});
test('employee completes own normal visit and assigned job directly with current revision; cannot complete twice or a fixed unscheduled job',async()=>{
 const f=fixture();f.records.push(normalVisit(f),f.record({date:'2026-12-28',fixed:true}),f.record({id:'unplanned'}));
 f.W.renderEmployee();f.click('assign-status','visit_A',{status:'Erledigt'});await wait();
 assert.equal(f.writes[0].r.status,'Erledigt');assert.equal(f.writes[0].rev,1);
 f.click('assign-status','visit_A',{status:'Erledigt'});await wait();assert.equal(f.writes.length,1);
 f.click('assign-status','task1',{status:'Erledigt'});await wait();assert.equal(f.writes[1].r.status,'Erledigt');assert.equal(f.writes[1].r.fixed,true);
 f.click('assign-status','unplanned',{status:'Erledigt'});await wait();assert.equal(f.writes.length,2);
 assert.doesNotMatch(f.app.innerHTML,/data-wf="assign-status"/);assert.match(f.app.innerHTML,/data-wf="calendar-meter"/);
});
test('completion is denied for other employees, revoked objects and users without job rights; admin can complete assigned team work',async()=>{
 for(const data of [{assignee:'other@example.test'},{objectId:'C'}]){
  const f=fixture();f.records.push(normalVisit(f,data));f.W.renderEmployee();f.click('assign-status','visit_A',{status:'Erledigt'});await wait();assert.equal(f.writes.length,0);
 }
 const f=fixture(false,{canJobs:false});f.records.push(normalVisit(f));f.jobs.push(turnusJob());f.W.renderEmployee();assert.doesNotMatch(f.app.innerHTML,/data-wf="assign-status"|legacy-quick-complete/);
 f.click('assign-status','visit_A',{status:'Erledigt'});f.click('legacy-quick-complete',f.jobs[0].id);await wait();assert.equal(f.writes.length,0);assert.equal(f.jobs[0].status,'Offen');
 const a=fixture(true,{canJobs:false});a.records.push(normalVisit(a,{assignee:'other@example.test'}));await a.W.adminComplete('visit_A');assert.equal(a.writes[0].r.status,'Erledigt');assert.equal(a.writes[0].r.assignee,'other@example.test');
});
test('quick completion handles all bundled services once; an open checklist opens review without silently completing anything',()=>{
 const f=fixture();const completed=[],next=[],commits=[];f.api.recordCompletion=(m,prior)=>completed.push([m.id,prior]);f.api.scheduleNext=m=>next.push(m.id);f.api.commit=m=>commits.push(m);
 f.jobs.push(turnusJob(),turnusJob({id:'turnus_rule2_20261228_1',categories:['Grünfläche'],checklist:[{text:'Müllplatz prüfen',done:false}]}));
 f.W.renderEmployee();assert.match(f.app.innerHTML,/legacy-quick-complete/);
 const id=f.jobs[0].id;f.click('legacy-quick-complete',id);assert.match(f.api.dialog.body,/offenen Checklistenpunkte/);assert.match(f.api.dialog.body,/Müllplatz prüfen/);assert.equal(commits.length,0);assert.ok(f.jobs.every(j=>j.status==='Offen'));
 f.jobs[1].checklist[0].done=true;f.click('legacy-quick-complete',id);
 assert.ok(f.jobs.every(j=>j.status==='Erledigt'));assert.equal(completed.length,2);assert.equal(next.length,2);assert.equal(commits.length,1);
 f.click('legacy-quick-complete',id);assert.equal(commits.length,1);assert.equal(next.length,2);
});

test('object center and global inbox use the very same object-linked reports and stock',()=>{
 const f=fixture(true);
 const report=f.record({kind:'request',id:'reqA',title:'Müllbeutel fehlen',category:'Material',status:'Neu',urgent:true});
 const reportB=f.record({kind:'request',id:'reqB',objectId:'B',title:'Lampe defekt',category:'Schaden',status:'Neu'});
 const item=f.record({kind:'device',id:'devA',title:'Sauger',category:'Inventar',status:'Einsatzbereit',qty:'1',unit:'Stück'});
 f.records.push(report,reportB,item);
 assert.match(f.W.objectCenter('A','reports'),/Müllbeutel fehlen/);
 assert.doesNotMatch(f.W.objectCenter('A','reports'),/Lampe defekt/);
 assert.match(f.W.objectCenter('A','stock'),/Sauger/);
 assert.match(f.W.objectInbox(),/Müllbeutel fehlen/);
 assert.match(f.W.objectInbox(),/Lampe defekt/);
 report.status='Erledigt';assert.match(f.W.objectCenter('A','reports'),/Offen \(0\)/);
 assert.match(f.W.objectCenter('A','reports'),/Müllbeutel fehlen/);
});
test('employee object and report list stay scoped and admin object center is denied',()=>{
 const f=fixture();
 f.records.push(f.record({kind:'request',id:'reqA',title:'Mein Bedarf',category:'Material',status:'Neu'}),f.record({kind:'request',id:'reqOther',assignee:'other@example.test',title:'Fremder Bedarf',category:'Material',status:'Neu'}),f.record({kind:'request',id:'reqC',objectId:'C',title:'Gesperrter Bedarf',category:'Material',status:'Neu'}));
 f.W.renderEmployee();f.click('object','A');
 assert.match(f.app.innerHTML,/Mein Bedarf/);assert.doesNotMatch(f.app.innerHTML,/Fremder Bedarf|Gesperrter Bedarf/);
 assert.equal(f.W.objectCenter('A','stock'),'');assert.equal(f.W.objectInbox(),'');
});

test('property view prioritizes open service rows and folds completion history without duplicate meter buttons',()=>{
 const f=fixture();f.jobs.push(turnusJob({status:'Erledigt',date:'2026-12-27'}));f.records.push(f.record({date:'2026-12-29'}));
 f.W.renderEmployee();f.click('tab','objects');f.click('object','A');
 const h=f.app.innerHTML;
 assert.match(h,/Offene Aufträge.*Kellertür reparieren/);
 assert.match(h,/<details class="completed-archive"><summary>Erledigte Einsätze \(1\)/);
 assert.doesNotMatch(h,/data-wf="calendar-meter"/);
 assert.match(h,/27.*Dez/);
});
test('removal waits for pending sync and closes dialog instead of silently blocking',async()=>{
 const f=fixture();f.records.push(normalVisit(f));let resumed=0;f.api.modal.close=()=>{};
 f.W.renderEmployee(); // Queue is normally omitted in fixture; supply it through the fixture Cloud below.
 f.Cloud.queueState=()=>({count:1});f.Cloud.resumeSync=()=>resumed++;
 f.click('appointment-remove-confirm','visit_A');await wait();
 assert.equal(resumed,1);assert.equal(f.cancels.length,0);assert.match(f.notifications.at(-1),/synchronisieren/);
});
test('visit report prefills the selected calendar date rather than today',()=>{
 const f=fixture();f.W.renderEmployee();f.click('visit-report','A',{date:'2027-01-05'});assert.match(f.api.dialog.body,/data-date="2027-01-05"/);
 f.click('report-choice','Zusatzeinsatz',{object:'A',date:'2027-01-05'});assert.deepEqual(f.extraCalls,[['2027-01-05','A','Zusatzeinsatz']]);
});
