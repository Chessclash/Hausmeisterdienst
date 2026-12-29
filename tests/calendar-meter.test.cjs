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
