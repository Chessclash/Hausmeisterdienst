/* Browser integration test with synthetic records; no production writes. */
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const source=name=>path.join(__dirname,'..',name);
(async()=>{
 const browser=await chromium.launch({...((process.env.CHROMIUM_PATH)?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
 try{
 for(const admin of [true,false]){
 const page=await browser.newPage({viewport:{width:admin?1080:390,height:844},deviceScaleFactor:1,isMobile:!admin,hasTouch:!admin});const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.route('https://hausmeister-test.invalid/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="de"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="cloud-gate" hidden></div><div id="cloud-busy" hidden></div><div id="app"></div><dialog id="modal"></dialog><div id="toast"></div><input id="importfile" type="file"></body></html>'}));
 await page.goto('https://hausmeister-test.invalid/');
 await page.clock.setFixedTime(new Date('2026-12-29T12:00:00Z'));
 await page.addStyleTag({path:source('style.css')});
 await page.evaluate(admin=>{
 const mail='test@example.test',date='2026-12-30';
 const objects=[{id:'A',name:'Objekt Alpha',address:'Musterweg 1',categories:['Reinigung']},{id:'B',name:'Objekt Beta',address:'Musterweg 2',categories:['Kontrollgang']}];
 const data={company:{name:'Testbetrieb'},objects,employees:[{id:'E',name:'Max',email:mail}],materials:[],jobs:[{id:'J',objectId:'A',title:'Objekt Alpha',date,status:'Offen',categories:['Reinigung'],assignee:mail}],meters:[{id:'M',objectId:'A',name:'Zähler Alpha',owner:'Alpha Strom',location:'Keller',serial:'SER-A',kind:'Strom',unit:'kWh',value:100,period:'2026-11',date:'2026-11-28',photos:[]},{id:'N',objectId:'B',name:'Zähler Beta',owner:'Beta Strom',location:'Keller',serial:'SER-B',kind:'Strom',unit:'kWh',value:700,period:'2026-11',date:'2026-11-28',photos:[]}],prefs:{}};
 const rows=[{id:'V',kind:'visit',objectId:'A',assignee:mail,date,status:'Offen',title:'Objektbesuch',photos:[],revision:1,allowedDates:[],fixed:false,note:''}];
 window.__test={writes:[],writeMeters:true,admin,allowA:true};window.Cloud={configured:true,workflowReady:()=>true,plannerReady:()=>true,canAdmin:()=>admin,can:key=>key==='meters'?__test.writeMeters:true,allowed:id=>admin||id==='A'&&__test.allowA,canAction:a=>!['meter-read','meter-bulk','meter-scan'].includes(a)||__test.writeMeters,canNav:()=>true,currentEmail:()=>mail,memberName:()=> 'Max',workflowData:()=>rows,workflowMembers:async()=>[{email:mail,name:'Max',objects:['A']}],reportReady:()=>true,queueState:()=>({}),decorate(){},start(a){window.__adapter=a;a.set(a.normalize(admin?data:{...data,objects:[objects[0]],meters:[data.meters[0]]}));document.querySelector('#app').hidden=false;},write(s){__test.writes.push(JSON.parse(JSON.stringify(s)));return true;}};
 },admin);
 for(const f of ['employee-i18n.js','workflow.js','meter-pdf.js','app.js'])await page.addScriptTag({path:source(f)});
 if(admin){
  await page.locator('.sidebar [data-nav="calendar"]').click();
  await page.locator('[data-action="planner-week-date"][data-date="2026-12-30"]').click();
  assert.ok(await page.locator('[data-planner-filter="staff"]').isVisible());
  await page.locator('[data-planner-filter="staff"]').selectOption('test@example.test');
  await page.locator('.planner-tile [data-action="calendar-meters"]').first().click();
  assert.equal(await page.locator('#meter-filter').inputValue(),'A');assert.equal(await page.locator('#meter-period').inputValue(),'2026-12');
  assert.match(await page.locator('#content').innerText(),/Alpha Strom/);assert.doesNotMatch(await page.locator('.meter-table').innerText(),/Beta Strom/);
  await page.locator('[data-action="meter-return"]').click();assert.equal(await page.locator('.planner-day-tab.is-selected').getAttribute('data-date'),'2026-12-30');assert.equal(await page.locator('[data-planner-filter="staff"]').inputValue(),'test@example.test');
 }else{
  await page.locator('[data-wf="view"][data-id="week"]').click();
  await page.locator('[data-wf="select-day"][data-id="2026-12-30"]').click();
  await page.locator('.wf-visit [data-wf="calendar-meter"]').first().click();
  assert.match(await page.locator('#modal h2').innerText(),/Objekt Alpha/);assert.equal(await page.locator('#worker-meter-period').inputValue(),'2026-12');
  const pdf=page.locator('#modal [data-action="meter-export"]');assert.equal(await pdf.getAttribute('data-object'),'A');assert.equal(await pdf.getAttribute('data-period'),'2026-12');
  await pdf.click();assert.equal(await page.locator('[name=object]').inputValue(),'A');assert.equal(await page.locator('[name=period]').inputValue(),'2026-12');
  await page.locator('[data-action=worker-meter-back]').click();await page.locator('[data-action=meter-scan]').click();assert.equal(await page.locator('[name=object]').inputValue(),'A');assert.equal(await page.locator('[name=period]').inputValue(),'2026-12');
  await page.locator('[data-action=worker-meter-back]').click();
  await page.locator('#modal [data-action="meter-read"][data-period="2026-12"]').click();
  await page.locator('[name=value]').fill('120');await page.locator('[name=date]').fill('2026-12-30');
  await page.locator('[form=recordform]').click();assert.equal(await page.evaluate(()=>__test.writes[0].meters.find(m=>m.period==='2026-12').value),120);
  assert.equal(await page.locator('[data-wf="select-day"].active').getAttribute('data-id'),'2026-12-30');
  await page.evaluate(()=>{__test.writeMeters=false});
  await page.locator('.wf-visit [data-wf="calendar-meter"]').first().click();
  assert.ok(await page.locator('#modal [data-action=meter-read]').first().isDisabled());assert.equal(await page.locator('#modal [data-action=meter-scan]').count(),0);assert.ok(await page.locator('#modal [data-action=meter-export]').isVisible());
  await page.locator('#modal [data-action=close-modal]').last().click();
  await page.evaluate(()=>{__test.allowA=false});
  await page.locator('.wf-visit [data-wf="calendar-meter"]').first().click();assert.equal(await page.locator('#modal').evaluate(d=>d.open),false);
 }
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal page overflow');
 assert.deepEqual(errors,[]);await page.close();
 }
 console.log('OK: admin and employee calendar > scoped meters > PDF/scan/manual reading > return; permission and width checks');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
