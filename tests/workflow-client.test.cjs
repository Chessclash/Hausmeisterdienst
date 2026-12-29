const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const src=fs.readFileSync(require('node:path').join(__dirname,'../workflow.js'),'utf8');
function fixture(isAdmin=false,{planner=true}={}){
 const app={innerHTML:''},listeners={},records=[],writes=[],store=new Map();
 const objects=[{id:'A',name:'Objekt A',address:'Teststraße 1',city:'Berlin'},{id:'B',name:'Objekt B',address:'Teststraße 2',city:'Berlin'},{id:'C',name:'Gesperrtes Objekt',address:'Teststraße 3',city:'Berlin'}],due=[],extraCalls=[],jobs=[],planned=[];
 const date='2026-12-28', plus=(d,n)=>{const a=new Date(d+'T12:00:00Z');a.setUTCDate(a.getUTCDate()+n);return a.toISOString().slice(0,10)};
 const start=d=>plus(d,-((new Date(d+'T12:00:00Z').getUTCDay()+6)%7));
 let api;
 const Cloud={configured:true,workflowReady:()=>true,plannerReady:()=>planner,currentUid:()=> 'worker_uid',allowed:id=>id==='A'||id==='B',workflowState:()=> 'ready',workflowData:()=>records,canAdmin:()=>isAdmin,currentEmail:()=> 'max@example.test',memberName:()=> 'Max',can:()=>true,workflowSave:async(r,rev)=>{writes.push({r,rev});const i=records.findIndex(x=>x.id===r.id);if(i===-1)records.push({...r,revision:1});else records[i]={...r,revision:rev+1};},logout(){}};
 const doc={addEventListener:(k,fn)=>listeners[k]=fn};
 const window={Cloud,Extra:{ready:()=>true,openNew:(...args)=>{extraCalls.push(args);return true;},daySection:()=>''}};const localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
 vm.runInNewContext(src,{window,document:doc,localStorage,console});
 const W=window.Workflow;
 api={app,modal:{close(){}},state:()=>({objects,jobs,company:{name:'Beispiel'}}),today:()=>date,plusDay:plus,startOfWeek:start,validDate:()=>true,escape:s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),uid:()=> 'unique',getObj:id=>objects.find(o=>o.id===id),groupedJobs:()=>[],dueBundles:()=>due,planDueBundle:(...args)=>planned.push(args),jobCats:j=>j.categories||[],notify(){},render:()=>W.renderEmployee(),mf(title,body,foot){api.dialog={title,body,foot}},commit(){},setWeek(){}};
 W.attach(api);
 const record=(extra={})=>({...W._test.record('assignment',{id:'task1',objectId:'A',assignee:'max@example.test',title:'Kellertür reparieren',date:'',allowedDates:['2026-12-28','2026-12-29'],...extra}),revision:1});
 const click=(action,id,extra={})=>listeners.click({target:{closest:()=>({dataset:{wf:action,id,...extra}})}});
 return {W,app,records,writes,record,click,api,objects,due,extraCalls,jobs,planned};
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
 assert.equal(f.W.calendarItems('2026-12-28').length,1);assert.match(f.W.adminPanel('2026-12-28'),/Kellertür reparieren/);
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
