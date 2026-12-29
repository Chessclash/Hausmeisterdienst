const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const E=require('../extra.js'),read=f=>fs.readFileSync(require('node:path').join(__dirname,'..',f),'utf8');
const worker='max@example.test',date='2026-12-29',r={id:'extra_1',kind:'extra',objectId:'A',assignee:worker,title:'Objekt A',category:'Zusatzeinsatz',note:'Tür öffnen',status:'Neu',date,qty:'30',unit:'min',serial:'',allowedDates:[],fixed:false,urgent:false,photos:[],createdOn:date,revision:1};
test('duration, ownership and status transitions reject invalid / already invoiced rows',()=>{
 for(const v of ['0','-1','1.5','1441','001','1e2',''])assert.equal(E.validMinutes(v),false,v);
 for(const v of ['1','30','1440'])assert.equal(E.validMinutes(v),true);
 assert.equal(E.editable(r,worker),true);assert.equal(E.editable(r,'other'),false);
 assert.equal(E.editable({...r,status:'Freigegeben'},worker),false);
 assert.deepEqual(E.transitions('Neu'),['Freigegeben','Nicht abrechenbar']);assert.deepEqual(E.transitions('Freigegeben'),['Abgerechnet','Neu']);assert.deepEqual(E.transitions('Abgerechnet'),[]);
});
test('worker sees only own permitted objects; admin sees all; CSV quotes formulas and preserves minutes',()=>{
 const rows=[r,{...r,id:'b',objectId:'B'},{...r,id:'c',assignee:'other'},{...r,kind:'request'}];
 assert.equal(E.selectRows(rows,worker,false,id=>id==='A').length,1);assert.equal(E.selectRows(rows,worker,true,()=>false).length,3);
 const output=E.csv([{...r,note:'=SUM(1;2)\n"ok"',qty:'45'}],()=>({name:'Objekt A',address:'Teststr. 1'}),()=> 'Max');
 assert.match(output,/"45";"0,7500"/);assert.match(output,/"'=SUM\(1;2\)\n""ok"""/);
 assert.equal(Object.keys(E.plain(r)).length,17);
});
function fixture(isAdmin=false,cap=true){
 const rows=[],writes=[],listeners={},nodes={'#extra-duration':{},'#extra-invoice':{}},fields=Object.fromEntries(['category','objectId','date','qty','note','status','serial'].map(k=>[k,{value:''}]));
 const f={elements:fields};nodes['#extra-form']=f;
 const objs=[{id:'A',name:'Objekt A',address:'Teststr. 1'},{id:'B',name:'Objekt B'}];
 const Cloud={configured:true,workflowReady:()=>true,extraReady:()=>cap,workflowData:()=>rows,canAdmin:()=>isAdmin,currentEmail:()=>isAdmin?'admin@example.test':worker,memberName:()=> 'Max',allowed:id=>isAdmin||id==='A',workflowSave:async(r,rev)=>{writes.push({r,rev});return 'queued';}};
 const window={Cloud,Workflow:{language:()=> 'en'}};
 const document={addEventListener:(k,fn)=>listeners[k]=fn,querySelector:k=>nodes[k]};
 vm.runInNewContext(read('extra.js'),{window,document,console});
 const api={state:()=>({objects:objs}),getObj:id=>objs.find(o=>o.id===id),today:()=>date,validDate:v=>v===date,escape:v=>String(v??'').replace(/</g,'&lt;').replace(/"/g,'&quot;'),notify(){},mf:(title,body)=>{api.title=title;api.body=body},modal:{close(){}},render(){},staffName:()=> 'Max',download(){},uid:()=> 'unique',short:d=>d,onSaved(){}};
 window.Extra.attach(api);
 const click=(action,attrs={})=>listeners.click({target:{closest:()=>({dataset:{extra:action,...attrs}})}});
 const submit=async values=>{for(const [k,v] of Object.entries(values))fields[k].value=v;f.onsubmit({preventDefault(){},currentTarget:f});await new Promise(resolve=>setImmediate(resolve));};
 return {extra:window.Extra,rows,writes,api,click,submit,fields};
}
test('employee form creates real record, uses selected date, rejects unauthorized object, and supports note without minutes',async()=>{
 const f=fixture();assert.match(f.extra.newButton(date),/extra visit/);f.click('new',{date,object:'A'});assert.match(f.api.body,/Objekt A/);assert.doesNotMatch(f.api.body,/Objekt B/);
 await f.submit({category:'Zusatzeinsatz',objectId:'B',date,note:'extra',qty:'45'});assert.equal(f.writes.length,0);
 await f.submit({category:'Zusatzeinsatz',objectId:'A',date,note:'extra',qty:'45'});
 assert.equal(f.writes[0].r.qty,'45');assert.equal(f.writes[0].r.status,'Neu');assert.equal(f.writes[0].r.assignee,worker);assert.equal(f.writes[0].rev,0);
 f.click('new',{date,object:'A'});await f.submit({category:'Kalendernotiz',objectId:'A',date,note:'Note',qty:'99'});
 assert.equal(f.writes[1].r.qty,'');assert.equal(f.writes[1].r.status,'Notiz');
});
test('admin reviews employee submission, requires invoice number and cannot reopen invoiced entry',async()=>{
 const f=fixture(true);f.rows.push(r);assert.match(f.extra.adminSummary(),/1 zu prüfen/);assert.equal(f.extra.calendarItems()[0].billingStatus,'Neu');f.click('detail',{id:r.id});await f.submit({status:'Freigegeben'});assert.equal(f.writes[0].r.status,'Freigegeben');assert.equal(f.writes[0].rev,1);
 f.rows[0]={...r,status:'Freigegeben',revision:2};f.click('detail',{id:r.id});await f.submit({status:'Abgerechnet',serial:''});assert.equal(f.writes.length,1);await f.submit({status:'Abgerechnet',serial:'R-001'});assert.equal(f.writes[1].r.serial,'R-001');assert.equal(f.writes[1].r.status,'Abgerechnet');
 f.rows[0]={...r,status:'Abgerechnet',serial:'R-001',revision:3};f.click('detail',{id:r.id});assert.doesNotMatch(f.api.body,/name="status"/);
});
test('older Firebase rules keep extra feature disabled; scoped query and server rule paths are explicit',()=>{
 const f=fixture(false,false);assert.equal(f.extra.newButton(date),'');assert.equal(f.extra.calendarItems().length,0);
 const rules=read('firestore.rules'),cloud=read('cloud.js');assert.match(rules,/match \/workflow_meta\/extra/);assert.match(rules,/d\.assignee == email\(\) && \(admin\(\) \|\| workflowScope\(d\)\)/);assert.match(rules,/resource\.data\.kind == 'extra' && extraUpdate/);assert.match(rules,/allow delete: if \(admin\(\) && resource\.data\.kind != 'extra'/);assert.match(cloud,/where\('kind','==','extra'\).*where\('objectId','==',id\).*where\('assignee','==',mine\)/);
 // Lightweight delimiter check, not a Firebase compiler.
 const stripped=rules.replace(/\/\/[^\n]*/g,'').replace(/'[^']*'/g,'');const stack=[];for(const c of stripped){if('([{'.includes(c))stack.push(c);else if(')]}'.includes(c))assert.equal(stack.pop(),{')':'(',']':'[','}':'{'}[c]);}assert.equal(stack.length,0);
});

test('direct report shortcuts preselect extra visit or normal calendar note',()=>{
 const f=fixture();assert.equal(f.extra.openNew(date,'A','Kalendernotiz'),true);assert.match(f.api.body,/value="Kalendernotiz" selected/);assert.match(f.api.body,/value="A" selected/);
 assert.equal(f.extra.openNew(date,'A','Zusatzeinsatz'),true);assert.match(f.api.body,/value="Zusatzeinsatz" selected/);
 assert.equal(fixture(false,false).extra.openNew(date,'A','Kalendernotiz'),false);
});
