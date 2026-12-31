const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const OCR=require('../meter-ocr.js');
const read=f=>fs.readFileSync(require('node:path').join(__dirname,'..',f),'utf8'),app=read('app.js');
const serial='1 LGZ00 1916 7119',other='1 LGZ00 1916 7120';
const meter={id:'M',serials:[serial],register:'1.8.0'};
test('OCR matches a known serial with printed spaces and extracts decimal kWh',()=>{
 const r=OCR.analyse('1.8.0\n001234.56 kWh\n'+serial,[meter,{id:'N',serials:[other]}]);assert.equal(r.meterId,'M');assert.equal(r.value,1234.56);assert.equal(r.serial,serial);
});
test('unknown, duplicated and substring serials never get an automatic meter assignment',()=>{
 assert.equal(OCR.analyse('NR: '+other+'\n123 kWh',[meter]).meterId,'');
 assert.equal(OCR.analyse(serial+'\n123 kWh',[meter,{...meter,id:'duplicate'}]).meterId,'');
 assert.equal(OCR.analyse('9'+serial+'7\n123 kWh',[meter]).meterId,'');
 assert.equal(OCR.analyse(serial+'\n123 kWh',[]).meterId,'');
});
test('multiple register values require review, known matching register can disambiguate',()=>{
 const txt='1.8.0 1234 kWh\n2.8.0 532 kWh';assert.equal(OCR.analyse(txt,[]).value,null);
 assert.equal(OCR.analyse(serial+'\n'+txt,[meter]).value,1234);
 assert.equal(OCR.analyse('S/N 12345678\n000123,45 m³',[]).value,123.45);
});
test('meter report and scanning are restricted to assigned objects in employee sessions',()=>{
 const ctx=vm.createContext({window:{Cloud:{configured:true}},Cloud:{canAdmin:()=>false,allowed:id=>id==='A',can:()=>true},getObj:id=>['A','B'].includes(id)?{id}:null});
 vm.runInContext(app.slice(app.indexOf('function meterExportAllowed('),app.indexOf('function meterExportDialog('))+'\n'+app.slice(app.indexOf('function scanMeterAllowed('),app.indexOf('function openMeterScan(')),ctx);
 assert.equal(ctx.meterExportAllowed('A'),true);for(const id of ['all','none','B','missing'])assert.equal(ctx.meterExportAllowed(id),false);
 assert.equal(ctx.scanMeterAllowed('A'),true);assert.equal(ctx.scanMeterAllowed('B'),false);
 ctx.Cloud.can=()=>false;assert.equal(ctx.scanMeterAllowed('A'),false);
 assert.match(app,/!d\.confirmed\|\|!serial/);
});
test('unified admin calendar has recurring grouping and workflow appointments, filtering and day/week switch',()=>{
 const date='2026-12-29',plus=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10),dt=d=>new Date(d+'T12:00:00Z'),obj={id:'A',name:'Objekt A'};
 const jobs=[{id:'J',objectId:'A',date,title:'Objekt A',members:[{id:'J'},{id:'K'}],status:'Offen',assignee:'max@example.test',priority:'Normal'}];
 const assignment={id:'W',objectId:'A',title:'Kellertür',date,status:'Offen',assignee:'max@example.test',fixed:true};
 const W={adminVisits:()=>[{...assignment,id:'V',title:'Objektbesuch',fixed:false}],orderAdminRows:rows=>rows.slice().sort((a,b)=>a.id==='V'?-1:b.id==='V'?1:0),adminAssignments:()=>[assignment,{...assignment,id:'F',title:'Flexibel',date:'',fixed:false,allowedDates:['2026-12-28',date]}]};
 const ctx=vm.createContext({window:{Workflow:W},Workflow:W,state:{jobs:[],objects:[obj],employees:[{email:'max@example.test',name:'Max'}]},groupedJobs:()=>jobs,bundleLabel:()=> 'Reinigung · Grünfläche',dateSort:(a,b)=>a.date.localeCompare(b.date),getObj:()=>obj,today:()=>date,short:s=>s,fmt:s=>s,validDate:()=>true,plusDay:plus,weekStart:'2026-12-28',selection:date,month:dt(date),calView:'week',dt,key:d=>d.toISOString().slice(0,10),e:s=>String(s??''),btn:s=>'<button>'+s+'</button>',badge:s=>s,statusClass:()=>'',heading:s=>'<h1>'+s+'</h1>',dueBundles:()=>[],turnus:()=>[],manualCategories:()=>[]});
 vm.runInContext(app.slice(app.indexOf('let plannerFilters='),app.indexOf('function legacyCalendar(')),ctx);
 const entries=ctx.calendarEntries();assert.equal(entries.length,4);assert.equal(entries.find(r=>r.id==='V').type,'visit');assert.equal(entries.find(r=>r.id==='J').type,'visit-group');assert.equal(entries.find(r=>r.id==='W').type,'assignment');
 for(const view of ['day','week','month','list']){ctx.calView=view;const html=ctx.calendar();assert.match(html,/Kellertür|Objekt A/);assert.match(html,/Tag/);assert.match(html,/Woche/);if(view==='day'||view==='week'||view==='list')assert.match(html,/Max/);if(view==='day'||view==='week'){assert.match(html,/Kellertür/);assert.match(html,/Objektbesuch/);assert.match(html,/admin-person-group/);assert.match(html,/planner-pool-wrap/);if(view==='week'){assert.match(html,/planner-days/);assert.ok(html.indexOf('planner-days')<html.indexOf('admin-day-panel'));}else assert.doesNotMatch(html,/planner-days/);assert.ok(html.indexOf('Objektbesuch')<html.indexOf('Kellertür'));}}
 ctx.calView='week';ctx.selection='2026-12-30';const nextDay=ctx.calendar();assert.doesNotMatch(nextDay,/Kellertür/);assert.match(nextDay,/Keine Einsätze geplant/);assert.match(nextDay,/planner-days/);
 ctx.selection=date;const pool=ctx.adminPoolData(entries,['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03']);assert.equal(pool.flex.length,1);
  vm.runInContext("plannerFilters.staff='other@example.test'",ctx);assert.doesNotMatch(ctx.calendar(),/Kellertür/);
});
test('third-party OCR scripts are local and core is version-pinned; no OCR API upload',()=>{
 const js=read('meter-ocr.js');assert.match(js,/tesseract\.js-core@7\.0\.0/);assert.match(js,/worker\.recognize\(file\)/);assert.doesNotMatch(js,/fetch\(/);
 assert.ok(fs.existsSync(require('node:path').join(__dirname,'../vendor/ocr/worker.min.js')));
});
test('calendar meter navigation selects the exact object and month, returns to original admin view and refuses inaccessible objects',()=>{
 const calls=[],obj=id=>['A','B'].includes(id)?{id,name:id}:null,cloud={configured:true,canAdmin:()=>true,allowed:id=>id==='A'},ctx=vm.createContext({window:{Cloud:cloud,scrollY:240,scrollTo:v=>calls.push(['scroll',v.top])},Cloud:cloud,getObj:obj,today:()=> '2026-12-29',validDate:d=>/^\d{4}-\d{2}-\d{2}$/.test(d),modal:{close:()=>calls.push(['close'])},render:()=>calls.push(['render']),navTo:p=>calls.push(['nav',p]),openWorkerMeters:id=>calls.push(['worker',id])});
 vm.runInContext("let page='calendar',meterReturn=null,meterObjectFilter='all',meterMonth='2026-12',meterTab='year',workerMeterPeriod='2026-12',workerMeterView='photos';"+app.slice(app.indexOf('function openCalendarMeters('),app.indexOf('function meters(){'))+app.slice(app.indexOf('function meterExportAllowed('),app.indexOf('function meterExportDialog(')),ctx);
 assert.equal(ctx.openCalendarMeters('A','2027-01-03'),true);assert.equal(vm.runInContext('page',ctx),'meters');assert.equal(vm.runInContext('meterObjectFilter',ctx),'A');assert.equal(vm.runInContext('meterMonth',ctx),'2027-01');assert.equal(vm.runInContext('meterTab',ctx),'month');
 ctx.returnFromMeters();assert.deepEqual(calls.slice(-2),[['nav','calendar'],['scroll',240]]);
 cloud.canAdmin=()=>false;
 assert.equal(ctx.openCalendarMeters('B','2027-01-03'),false);assert.equal(ctx.openCalendarMeters('missing','2027-01-03'),false);
 assert.equal(ctx.openCalendarMeters('A','2027-01-03'),true);assert.equal(vm.runInContext('workerMeterPeriod',ctx),'2027-01');assert.equal(vm.runInContext('workerMeterView',ctx),'month');assert.deepEqual(calls.at(-1),['worker','A']);
});
test('employee meter view has correctly encoded scoped PDF, manual and scan controls; read-only role cannot edit',()=>{
 let form,canWrite=true;const g={owner:'Alpha Strom',location:'Keller',unit:'kWh',id:'M',serial:'SER-A',readings:new Map([['2026-11',{value:100}]])};
 const cloud={allowed:id=>id==='A',can:()=>canWrite},ctx=vm.createContext({externalMailAllowed:()=>false,Cloud:cloud,Workflow:{t:k=>k,locale:()=> 'de-DE'},getObj:id=>({id,name:'Haus '+id}),meterGroups:()=>[g],state:{meters:[]},workerMeterPeriod:'2026-12',workerMeterView:'month',meterMove:()=> '2026-11',meterConsumption:()=>({}),meterAttrs:(g,p)=>'data-id="'+g.id+'" data-object="A" data-period="'+p+'"',e:s=>String(s??''),L:s=>s,btn:(label,action,cl,attrs='')=>'<button data-action="'+action+'" '+attrs+'>'+label+'</button>',mf:(title,body,foot)=>{form={title,body,foot}},document:{getElementById:()=>({})},modal:{querySelectorAll:()=>[]},validMeterMonth:()=>true});
 vm.runInContext(app.slice(app.indexOf('function openWorkerMeters('),app.indexOf('function selectedMeter(')),ctx);
 ctx.openWorkerMeters('A');assert.match(form.foot,/PDF herunterladen/);assert.doesNotMatch(form.foot,/PDF \/ E-Mail/);assert.match(form.foot,/data-action="meter-export" data-object="A" data-period="2026-12"/);assert.match(form.foot,/data-action="meter-scan" data-object="A" data-period="2026-12"/);assert.match(form.foot,/data-action="meter-bulk" data-object="A"/);assert.match(form.body,/aria-label="readMeter · Alpha Strom/);
 canWrite=false;ctx.openWorkerMeters('A');assert.doesNotMatch(form.foot,/meter-scan|meter-bulk/);assert.match(form.foot,/meter-export/);assert.match(form.body,/data-period="2026-12" aria-label="[^"]+" disabled/);
 const prior=form;ctx.openWorkerMeters('B');assert.equal(form,prior);
});
test('admin direct shortcut is attached to planned object, including finished visits, but never a free order without object',()=>{
 const ctx=vm.createContext({window:{},adminCalendarAccess:()=>true,getObj:id=>id==='A'?{name:'Objekt A'}:null,e:s=>String(s??''),btn:(l,a,c,attrs)=>'<button data-action="'+a+'" '+attrs+'>'+l+'</button>',badge:s=>s,staffName:()=> 'Max',statusClass:()=>'',canRemoveCalendarGroup:()=>false});
 vm.runInContext(app.slice(app.indexOf('function calendarMeterButton('),app.indexOf('function calendarDayRows(')),ctx);
 for(const type of ['job','visit-group','assignment','visit'])for(const status of ['Offen','Erledigt']){
 const html=ctx.plannerTile({type,id:'J',objectId:'A',date:'2027-01-03',status,title:'Reinigung',services:'Reinigung',assignee:'max@example.test'});
 assert.match(html,/data-action="calendar-meters" data-object="A" data-date="2027-01-03"/);
 }
 assert.doesNotMatch(ctx.plannerTile({type:'job',id:'J',objectId:'',date:'2027-01-03',status:'Offen',title:'Freier Auftrag',services:'Sonstiges'}),/calendar-meters/);
});
test('admin quick actions put completion beside meters; protected removal is direct and completed entries keep meter access',()=>{
 const ctx=vm.createContext({window:{Workflow:{adminCanRemove:()=>true}},adminCalendarAccess:()=>true,getObj:()=>({name:'Objekt A'}),e:s=>String(s??''),btn:(l,a,c,attrs)=>'<button data-action="'+a+'" '+attrs+'>'+l+'</button>',badge:s=>s,staffName:()=> 'Max',statusClass:()=>'',canRemoveCalendarGroup:()=>true});
 vm.runInContext(app.slice(app.indexOf('function calendarMeterButton('),app.indexOf('function calendarDayRows(')),ctx);
 const r={type:'visit',id:'V',objectId:'A',date:'2026-12-29',status:'Offen',title:'Objektbesuch',services:'Objektbesuch'};
 const h=ctx.plannerTile(r);assert.match(h,/visit-primary-actions[^]*?data-action="planner-complete"[^]*?data-action="calendar-meters"/);assert.match(h,/visit-secondary-actions[^]*?planner-visit-move[^]*?planner-appointment-remove[^]*?<details class="visit-more">/);
 assert.doesNotMatch(ctx.plannerTile({...r,status:'Erledigt'}),/planner-complete|planner-appointment-remove|planner-visit-move/);assert.match(ctx.plannerTile({...r,status:'Erledigt'}),/calendar-meters/);
 assert.doesNotMatch(ctx.plannerTile({...r,date:''}),/planner-complete/);
});
test('admin completion reviews outstanding checklist, completes grouped records only once, delegates workflow, rejects nonadmin',()=>{
 let admin=true,dialog,commits=0;const completed=[],next=[],delegated=[],members=[{id:'J',status:'Offen',checklist:[]},{id:'K',status:'Offen',checklist:[{text:'Kontrolle',done:false}]}],group={date:'2026-12-29',title:'Objekt A',members};
 const ctx=vm.createContext({window:{Workflow:{adminComplete:id=>delegated.push(id)}},adminCalendarAccess:()=>admin,getVisitGroup:id=>id==='J'?group:null,recordCompletion:t=>completed.push(t.id),scheduleNext:t=>next.push(t.id),commit:()=>commits++,modal:{close(){}},mf:(title,body,foot)=>{dialog={title,body,foot}},e:s=>String(s??''),jobCats:()=>['Reinigung'],btn:(l,a,c,attrs)=>'<button data-action="'+a+'" '+attrs+'>'+l+'</button>'});
 vm.runInContext(app.slice(app.indexOf('function plannerComplete('),app.indexOf('function calendarDayRows(')),ctx);
 ctx.plannerComplete('J','visit-group');assert.match(dialog.body,/Kontrolle/);assert.equal(commits,0);
 ctx.plannerComplete('J','visit-group',true);assert.ok(members.every(t=>t.status==='Erledigt'));assert.deepEqual(completed,['J','K']);assert.deepEqual(next,['J','K']);assert.equal(commits,1);
 ctx.plannerComplete('J','visit-group');assert.equal(commits,1);
 ctx.plannerComplete('V','visit');assert.deepEqual(delegated,['V']);admin=false;ctx.plannerComplete('V','visit');assert.deepEqual(delegated,['V']);
});
