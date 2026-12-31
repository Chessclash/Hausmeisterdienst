const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(require('node:path').join(__dirname,'..',f),'utf8'),app=read('app.js');
const slice=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b));
const m=(id,period,extra={})=>({id,name:'Hausstrom',objectId:'A',kind:'Strom',unit:'kWh',value:100,date:period+'-01',period,serial:'NUM-01',owner:'Hausstrom',location:'Keller',note:'',photos:['photo'],...extra});
const source='Historie (kWh, Originalspalten): Juni 2026 123; Juli 456; August 789. Vermerk: neuer Zähler ab 06.2026';
function fixture(records,{admin=false,write=true,assigned=true,ready=true,save=true}={}){
 let dialog,form,commits=0,n=0,report,notices=[];const state={meters:records,company:{name:'Test'}};
 const Cloud={configured:true,canAdmin:()=>admin,can:()=>write,allowed:id=>assigned&&id==='A',currentEmail:()=> 'test@example.test',reportReady:()=>ready};
 const c=vm.createContext({window:{Cloud,createMeterOverviewPdf:opts=>{report=opts;return {}; }},Cloud,state,validDate:s=>/^\d{4}-\d{2}-\d{2}$/.test(s),getObj:id=>({id,name:'Objekt '+id}),norm:s=>String(s).toLowerCase(),uid:()=> 'NEW'+(++n),employeeActive:()=>false,dt:s=>new Date(s+'T12:00Z'),key:d=>d.toISOString().slice(0,10),fmt:s=>s,short:s=>s,today:()=> '2026-12-29',e:s=>String(s??''),L:s=>s,btn:(label,action,cl,attrs='')=>'<button data-action="'+action+'" '+attrs+'>'+label+'</button>',meterMonth:'2026-07',meterObjectFilter:'all',mf:(title,body,foot)=>{dialog={title,body,foot};form={elements:{confirmRemoval:{checked:false},object:{},recipient:{}}};},$:()=>form,modal:{close(){}},persist:()=>{commits++;return save},render(){},notify:s=>notices.push(s),adminCalendarAccess:()=>admin,navigator:{onLine:true},inp:()=>'',FormData:function(){return [['object','A'],['period','2026-07'],['scope','year'],['recipient','']]},download(){},companyEmailSignature:()=> 'Gruß',emailLogo:()=>null,emailLogoPreview:()=>'',emailLogoHelp:()=>'',openWorkerMeters(){},console});
 vm.runInContext(slice('const validMeterMonth=','function meterObjectOptions(')+slice('function meterObjectOptions(','function meterCell(')+slice('function selectedMeter(','function meterReadForm(')+slice('function meterExportAllowed(','function vEscape('),c);
 c.downloadMeterReport=()=>{};
 return {c,state,Cloud,group:(id='M',obj='A')=>c.selectedMeter(id,obj),submit:()=>form.onsubmit({preventDefault(){},target:form}),dialog:()=>dialog,form:()=>form,commits:()=>commits,report:()=>report,notices,setWrite:x=>write=x,setAdmin:x=>admin=x,setReady:x=>ready=x,setSave:x=>save=x};
}
test('remove only selected month, including duplicates; last reading preserves meter and can be entered again',()=>{
 const f=fixture([m('M','2026-06'),m('J','2026-07',{meterKey:'M',value:200}),m('K','2026-07',{meterKey:'M',value:210}),m('N','2026-08',{meterKey:'M',value:300}),m('B','2026-07',{objectId:'B'})]);
 f.c.meterRemoveReading('M','A','2026-07');assert.equal(f.commits(),0);assert.match(f.dialog().body,/mehrere Ablesungen/);f.submit();assert.equal(f.commits(),1);
 assert.equal(f.group().readings.has('2026-07'),false);assert.equal(f.group().readings.get('2026-06').value,100);assert.equal(f.group().readings.get('2026-08').value,300);
 assert.equal(f.group('B','B').readings.get('2026-07').value,100);
 for(const id of ['J','K']){const r=f.state.meters.find(x=>x.id===id);assert.equal(r.value,0);assert.equal(r.isDefinition,true);assert.equal(r.readingRemoved,true);assert.equal(r.photos.length,0);assert.ok(Object.keys(r).length<=30);}
 let replacement=f.c.meterBuildReading(f.group(),'2026-07',234,'2026-07-12','NUM-01','corrected',[]);assert.ok(['J','K'].includes(replacement.id));assert.equal(replacement.isDefinition,undefined);assert.equal(replacement.readingRemoved,undefined);f.c.meterApplyRecords([replacement],'ok');assert.equal(f.group().readings.get('2026-07').value,234);
 const single=fixture([m('M','2026-07')]);single.c.meterRemoveReading('M','A','2026-07');single.submit();assert.equal(single.group().readings.size,0);assert.equal(single.group().serial,'NUM-01');
});
test('embedded historical month stays blank, other imported values and original source survive; PDF follows monthly overview',()=>{
 const f=fixture([m('M','2026-08',{note:source,value:789})]);
 f.c.meterRemoveReading('M','A','2026-07');f.submit();assert.equal(f.group().readings.has('2026-07'),false);assert.equal(f.group().readings.get('2026-06').value,123);assert.equal(f.group().readings.get('2026-08').value,789);
 assert.equal(f.state.meters[0].note,source);assert.equal(f.state.meters.length,2);
 f.c.meterExportDialog('A','2026-07');f.submit();const row=f.report().groups[0].rows[0];assert.equal(row.values[5],'123');assert.equal(row.values[6],'');assert.equal(row.values[7],'789');assert.equal(row.photos.length,0);
 f.c.meterRemoveReading('M','A','2026-08');f.submit();assert.equal(f.group().readings.has('2026-08'),false);
 const r=f.c.meterBuildReading(f.group(),'2026-08',800,'2026-08-15','NUM-01','neu',[]);assert.match(r.note,/Originalspalten/);f.c.meterApplyRecords([r],'ok');assert.equal(f.group().readings.get('2026-08').value,800);assert.equal(f.group().readings.has('2026-07'),false);assert.equal(f.group().readings.get('2026-06').value,123);
});
test('employee deletion requires assigned object and meter permission at opening and confirmation; changed records and failed writes are protected',()=>{
 const f=fixture([m('M','2026-07'),m('B','2026-07',{objectId:'B'})]);
 f.c.meterRemoveReading('B','B','2026-07');assert.equal(f.dialog(),undefined);f.setWrite(false);f.c.meterRemoveReading('M','A','2026-07');assert.equal(f.dialog(),undefined);
 f.setWrite(true);f.c.meterRemoveReading('M','A','2026-07');f.setWrite(false);f.submit();assert.equal(f.commits(),0);
 f.setWrite(true);f.c.meterRemoveReading('M','A','2026-07');f.state.meters[0].value=300;f.submit();assert.equal(f.commits(),0);assert.equal(f.group().readings.get('2026-07').value,300);
 f.setSave(false);f.c.meterRemoveReading('M','A','2026-07');f.submit();assert.equal(f.group().readings.get('2026-07').value,300);
});
test('only admin can remove whole meter after explicit confirmation and synchronization; other groups untouched',()=>{
 const f=fixture([m('M','2026-06'),m('J','2026-07',{meterKey:'M'}),m('N','2026-07',{name:'Wasser'}),m('B','2026-07',{objectId:'B'})]);
 f.c.meterRemoveGroup('M','A');assert.equal(f.dialog(),undefined);
 f.setAdmin(true);f.setReady(false);f.c.meterRemoveGroup('M','A');assert.equal(f.dialog(),undefined);
 f.setReady(true);f.c.meterRemoveGroup('M','A');assert.match(f.dialog().body,/2 Monatswerten/);f.submit();assert.equal(f.commits(),0);
 f.form().elements.confirmRemoval.checked=true;f.submit();assert.equal(f.commits(),1);assert.deepEqual(Array.from(f.state.meters,x=>x.id),['N','B']);
});
test('marker survives sanitize, permissions stay restricted, all new dialog strings have translations',()=>{
 assert.match(app,/m\.isDefinition===true&&m\.readingRemoved===true\?\{readingRemoved:true\}/);
 assert.match(read('cloud.js'),/delete-\|meter-remove-group\$/);assert.match(read('cloud.js'),/meter-read\$\|meter-remove-reading\$/);
 const rules=read('firestore.rules');assert.match(rules,/p.objectId == n.objectId &&\s*assignedFor\(m,p.objectId\)/);assert.match(rules,/old\.kind == 'meters' && permissions\.get\('meters', false\) == true/);assert.match(rules,/allow delete: if admin\(\)/);
 const ctx={window:{}};vm.runInNewContext(read('employee-i18n.js'),ctx);for(const label of ['Ablesung löschen','Ablesung löschen?','Ablesung entfernt.','Die Daten haben sich geändert. Bitte erneut öffnen.'])assert.equal(ctx.window.EmployeeText.dictionary[label].length,2);
});
