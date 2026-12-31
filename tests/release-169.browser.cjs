/* Isolated browser smoke test with artificial data, never connects to Firebase. */
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const source=name=>path.join(__dirname,'..',name);
(async()=>{
 const b=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
 try{
  const p=await b.newPage({viewport:{width:1250,height:900}});const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  await p.route('https://fixture.test/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="app"></div><dialog id="modal"></dialog><div id="toast"></div><input id="importfile" type="file">'}));
  await p.goto('https://fixture.test/');
  await p.evaluate(()=>localStorage.setItem('hausmeister-pro-2',JSON.stringify({company:{name:'Musterbetrieb'},objects:[{id:'A',name:'Objekt Alpha',address:'Musterstraße 1',city:'Berlin',categories:['Reinigung']},{id:'B',name:'Objekt Beta',city:'Berlin'}],jobs:[{id:'history',objectId:'A',title:'Historie Alpha',date:'2026-12-25',status:'Erledigt'}],meters:[],materials:[],employees:[],prefs:{}})));
  await p.addStyleTag({path:source('style.css')});
  for(const name of ['nav-icons.js','employee-i18n.js','offline.js','release-169.js','workflow.js','meter-pdf.js','app.js'])await p.addScriptTag({path:source(name)});
  await p.locator('.sidebar [data-nav=objects]').click();
  await p.locator('[data-action=center-object][data-id=A]').click();
  await p.getByRole('button',{name:'Objekt archivieren',exact:true}).click();
  assert.ok(await p.getByRole('button',{name:'Objekt reaktivieren',exact:true}).isVisible());
  assert.equal(await p.evaluate(()=>getObj('A').archivedAt!==undefined&&!!getJob('history')),true);
  await p.getByRole('button',{name:'Objekt reaktivieren',exact:true}).click();
  assert.equal(await p.evaluate(()=>!!getObj('A').archivedAt),false);
  await p.getByRole('button',{name:'Global suchen',exact:true}).click();
  await p.locator('#global-search169').fill('historie alpha');assert.equal(await p.locator('[data-result]').count(),1);
  await p.locator('#modal [data-action=close-modal]').first().click();
  await p.evaluate(()=>{window.Cloud={configured:true,role:'member',canAdmin:()=>false,workflowReady:()=>true,allowed:id=>id==='A',can:()=>true,canAction:()=>true,currentEmail:()=> 'person@example.test',memberName:()=> 'Person',workflowData:()=>[],decorate(){},isPending:()=>false,chatBadge:()=>0,inventoryReady:()=>true};render();});
  await p.setViewportSize({width:390,height:844});
  await p.getByRole('button',{name:'Suchen',exact:true}).click();
  await p.locator('#global-search169').fill('beta');assert.equal(await p.locator('[data-result]').count(),0);
  await p.locator('#global-search169').fill('alpha');assert.equal(await p.locator('[data-result]').count(),2);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await p.locator('#modal [data-action=close-modal]').first().click();
  assert.deepEqual(errors,[]);
  console.log('16.9 isolated browser tests: archive/reactivate, history preserved, admin search, employee scope, mobile.');
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
