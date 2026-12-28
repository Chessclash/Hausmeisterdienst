const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const src=fs.readFileSync(require('node:path').join(__dirname,'../workflow.js'),'utf8');
function fixture(isAdmin=false){
 const app={innerHTML:''},listeners={},records=[],writes=[],store=new Map();
 const objects=[{id:'A',name:'Objekt A',address:'Teststraße 1',city:'Berlin'}];
 const date='2026-12-28', plus=(d,n)=>{const a=new Date(d+'T12:00:00Z');a.setUTCDate(a.getUTCDate()+n);return a.toISOString().slice(0,10)};
 const start=d=>plus(d,-((new Date(d+'T12:00:00Z').getUTCDay()+6)%7));
 let api;
 const Cloud={configured:true,workflowReady:()=>true,workflowState:()=> 'ready',workflowData:()=>records,canAdmin:()=>isAdmin,currentEmail:()=> 'max@example.test',memberName:()=> 'Max',can:()=>true,workflowSave:async(r,rev)=>{writes.push({r,rev});},logout(){}};
 const doc={addEventListener:(k,fn)=>listeners[k]=fn};
 const window={Cloud};const localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
 vm.runInNewContext(src,{window,document:doc,localStorage,console});
 const W=window.Workflow;
 api={app,modal:{close(){}},state:()=>({objects,jobs:[],company:{name:'Beispiel'}}),today:()=>date,plusDay:plus,startOfWeek:start,validDate:()=>true,escape:s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),uid:()=> 'unique',getObj:id=>objects.find(o=>o.id===id),groupedJobs:()=>[],dueBundles:()=>[],jobCats:j=>j.categories||[],notify(){},render:()=>W.renderEmployee(),mf(title,body,foot){api.dialog={title,body,foot}},commit(){},setWeek(){}};
 W.attach(api);
 const record=(extra={})=>({...W._test.record('assignment',{id:'task1',objectId:'A',assignee:'max@example.test',title:'Kellertür reparieren',date:'',allowedDates:['2026-12-28','2026-12-29'],...extra}),revision:1});
 const click=(action,id,extra={})=>listeners.click({target:{closest:()=>({dataset:{wf:action,id,...extra}})}});
 return {W,app,records,writes,record,click,api};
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
