/* Run with Node and Playwright installed: node tests/employee-nav.browser.cjs
   Uses synthetic data and mocked cloud transport; no production writes. */
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const source=name=>path.join(__dirname,'..',name);
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 await page.setContent('<!doctype html><html lang="de"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body class="wf-worker"><div id="app"></div><dialog id="modal"></dialog></body></html>');
 await page.addStyleTag({path:source('style.css')});
 await page.evaluate(()=>{
  const today='2026-12-29',mail='worker@example.test',objects=[{id:'A',name:'Objekt A',address:'Musterweg 1',city:'Berlin'},{id:'B',name:'Objekt B',address:'Musterweg 2',city:'Berlin'},{id:'C',name:'Gesperrtes Objekt',address:'Musterweg 3',city:'Berlin'}];
  const records=[{id:'dev_a',kind:'device',objectId:'A',title:'Rasenmäher A',serial:'SER-A',status:'Einsatzbereit',note:'Akku laden'},{id:'dev_b',kind:'device',objectId:'B',title:'Sauger B',serial:'SER-B',status:'Defekt',note:''},{id:'dev_c',kind:'device',objectId:'C',title:'Gesperrtes Gerät',serial:'SER-C',status:'Einsatzbereit',note:''}],writes=[];
  const data={company:{name:'Beispielbetrieb'},objects,jobs:[]};
  const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  window.__test={records,writes,notifications:[],badge:2,chatOpens:0};
  window.Cloud={configured:true,workflowReady:()=>true,inventoryReady:()=>true,extraReady:()=>true,workflowData:()=>records,canAdmin:()=>false,currentEmail:()=>mail,memberName:()=> 'Max',can:()=>true,allowed:id=>id==='A'||id==='B',chatReady:()=>true,chatBadge:()=>window.__test.badge,
   workflowSave:async(r,rev)=>{writes.push({r,rev});records.push({...r,revision:1});window.Workflow.renderEmployee();return 'queued';},
   openChat:()=>{window.__test.chatOpens++;window.TeamChat.open();return true;},chatWatch:cb=>{window.TeamChat.contacts([{mail:'admin@example.test',name:'Büro',admin:true}]);cb([]);return ()=>{}},chatPending:()=>[],chatSend:async()=>{},logout(){}};
  const plus=(d,n)=>{const a=new Date(d+'T12:00:00Z');a.setUTCDate(a.getUTCDate()+n);return a.toISOString().slice(0,10)},start=d=>plus(d,-((new Date(d+'T12:00:00Z').getUTCDay()+6)%7));
  const modal=document.querySelector('#modal');window.__api={app:document.querySelector('#app'),modal,state:()=>data,today:()=>today,plusDay:plus,startOfWeek:start,validDate:v=>/^\d{4}-\d{2}-\d{2}$/.test(v),escape:e,uid:()=>crypto.randomUUID?.()||'test_'+Math.random().toString(36).slice(2),getObj:id=>objects.find(o=>o.id===id),groupedJobs:()=>[],dueBundles:()=>[],jobCats:j=>j.categories||[],notify:m=>window.__test.notifications.push(m),render:()=>window.Workflow.renderEmployee(),mf(title,body,foot=''){if(modal.open)modal.close();modal.innerHTML='<header><h2>'+e(title)+'</h2><button id="test-close" type="button" aria-label="Schließen">×</button></header><div class="modalbody">'+body+'</div><footer class="modalfoot">'+foot+'</footer>';modal.querySelector('#test-close').onclick=()=>modal.close();modal.showModal();},commit(){},setWeek(){},short:d=>d,onSaved:d=>window.Workflow.showDate(d),staffName:m=>m,download(){},compressPhoto:async()=> 'data:image/jpeg;base64,abc'};
 });
 for(const f of ['nav-icons.js','workflow.js','extra.js','chat.js'])await page.addScriptTag({path:source(f)});
 await page.evaluate(()=>{Workflow.attach(__api);Extra.attach(__api);TeamChat.attach(__api);Workflow.renderEmployee()});
 const nav=page.locator('.wf-nav');
 assert.deepEqual(await nav.locator('small').allTextContents(),['Plan','Objekte','Melden','Chat','Profil']);
 assert.equal(await page.locator('#wf-chat-count').textContent(),'2');
 await page.locator('#wf-chat-nav').click();await page.locator('#chat-panel').waitFor();
 assert.equal(await page.evaluate(()=>__test.chatOpens),1);assert.equal(await page.locator('#wf-chat-count').isVisible(),true);assert.equal(await page.locator('.wf-nav .nav-svg').count(),5);assert.equal(await page.getByRole('button',{name:'Mitteilungen',exact:true}).count(),0);
 await page.locator('#test-close').click();await page.evaluate(()=>{__test.badge=4;Workflow.refreshChatBadge()});assert.equal(await page.locator('#wf-chat-count').textContent(),'4');
 await nav.getByText('Objekte',{exact:true}).click();
 assert.equal(await page.getByText('Gesperrtes Objekt').count(),0);
 await page.locator('[data-wf="object"][data-id="A"]').click();
 await page.locator('.wf-equipment summary').first().click();await page.getByText('Rasenmäher A',{exact:true}).waitFor();
 assert.equal(await page.getByText('Sauger B',{exact:true}).count(),0);
 assert.equal(await page.getByText('Gesperrtes Gerät',{exact:true}).count(),0);
 await page.getByRole('button',{name:'Defekt melden'}).click();assert.equal(await page.locator('#wf-form [name=title]').inputValue(),'Rasenmäher A');assert.equal(await page.locator('#wf-form [name=objectId]').inputValue(),'A');
 assert.equal(await page.locator('#wf-form [name=objectId] option[value=B]').count(),0);
 await page.locator('[name=note]').fill('Akku defekt');await page.getByRole('button',{name:'Meldung senden'}).click();
 assert.equal(await page.evaluate(()=>__test.writes[0].r.category),'Gerät');assert.equal(await page.evaluate(()=>__test.writes[0].r.objectId),'A');
 await nav.getByText('Melden',{exact:true}).click();assert.equal(await page.locator('.wf-report-tile').count(),6);
 await page.locator('.wf-report-tile[data-id="Material"]').click();await page.locator('[name=objectId]').selectOption('B');await page.locator('[name=title]').fill('Mülltüten');await page.locator('[name=qty]').fill('2 Rollen');await page.getByRole('button',{name:'Meldung senden'}).click();
 assert.equal(await page.evaluate(()=>__test.writes[1].r.qty),'2 Rollen');assert.equal(await page.evaluate(()=>__test.writes[1].r.category),'Material');
 await page.locator('.wf-report-tile[data-id="Schaden"]').click();await page.locator('[name=objectId]').selectOption('A');await page.locator('[name=title]').fill('Tür beschädigt');await page.getByRole('button',{name:'Meldung senden'}).click();assert.equal(await page.evaluate(()=>__test.writes[2].r.category),'Schaden');
 await page.locator('.wf-report-tile[data-id="Zusatzeinsatz"]').click();assert.equal(await page.locator('[name=category]').inputValue(),'Zusatzeinsatz');await page.locator('[name=objectId]').selectOption('A');await page.locator('[name=qty]').fill('30');await page.locator('[name=note]').fill('Zusatzfahrt');await page.getByRole('button',{name:'Speichern',exact:true}).click();assert.equal(await page.evaluate(()=>__test.writes[3].r.qty),'30');
 await nav.getByText('Melden',{exact:true}).click();await page.locator('.wf-report-tile[data-id="Kalendernotiz"]').click();assert.equal(await page.locator('[name=category]').inputValue(),'Kalendernotiz');assert.equal(await page.locator('#extra-duration').isVisible(),false);await page.locator('[name=objectId]').selectOption('A');await page.locator('[name=note]').fill('Türschlüssel im Büro');await page.getByRole('button',{name:'Speichern',exact:true}).click();assert.equal(await page.evaluate(()=>__test.writes[4].r.status),'Notiz');
 await nav.getByText('Melden',{exact:true}).click();await page.locator('.wf-report-tile[data-id="Inventaraufnahme"]').click();
 await page.locator('[name=objectId]').selectOption('A');await page.locator('[name=category]').selectOption('Materialbestand');assert.equal(await page.locator('#wf-inventory-serial').isVisible(),false);
 await page.locator('[name=title]').fill('Müllbeutel');await page.locator('[name=qty]').fill('3');await page.locator('[name=unit]').fill('Rollen');await page.getByRole('button',{name:'Speichern',exact:true}).click();
 await page.waitForFunction(()=>__test.writes.length===6);assert.equal(await page.evaluate(()=>__test.writes[5].r.category),'Materialbestand');
 await page.locator('.wf-report-tile[data-id="Material"]').click();await page.locator('[name=objectId]').selectOption('A');await page.locator('[name=itemId]').selectOption({label:'Müllbeutel · Bestand: 3 Rollen'});assert.equal(await page.locator('#wf-report-free').isVisible(),false);
 await page.locator('[name=objectId]').selectOption('B');assert.equal(await page.locator('[name=itemId]').inputValue(),'');assert.equal(await page.locator('#wf-report-free').isVisible(),true);assert.equal(await page.locator('[name=title]').isEnabled(),true);
 await page.locator('[name=objectId]').selectOption('A');await page.locator('[name=itemId]').selectOption({label:'Müllbeutel · Bestand: 3 Rollen'});
 await page.locator('[name=qty]').fill('2');await page.getByRole('button',{name:'Meldung senden'}).click();await page.waitForFunction(()=>__test.writes.length===7);assert.equal(await page.evaluate(()=>__test.writes[6].r.unit),'Rollen');
 await page.locator('.wf-report-tile[data-id="Gerät"]').click();await page.locator('[name=objectId]').selectOption('A');assert.equal(await page.locator('[name=itemId] option[value=dev_a]').count(),1);assert.equal(await page.locator('[name=itemId] option[value=dev_b]').count(),0);
 await page.locator('[name=title]').fill('Leuchte defekt');await page.locator('[name=note]').fill('Flur');await page.getByRole('button',{name:'Meldung senden'}).click();await page.waitForFunction(()=>__test.writes.length===8);assert.equal(await page.evaluate(()=>__test.writes[7].r.category),'Schaden');
 await nav.getByText('Profil',{exact:true}).click();await page.getByRole('button',{name:'English'}).click();await nav.getByText('Report',{exact:true}).click();assert.equal(await page.getByText('Report defect',{exact:true}).count(),1);
 await page.setViewportSize({width:320,height:680});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'narrow screen overflows');
 await page.locator('.wf-nav [data-id="profile"]').click();await page.locator('[data-wf="lang"][data-id="ary"]').click();await page.locator('.wf-nav [data-id="report"]').click();assert.equal(await page.locator('.wf-shell').getAttribute('dir'),'rtl');assert.equal(await page.locator('.wf-report-tile').count(),6);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'RTL overflows');
 // Admin panel still supports full device management, independent of employee nav.
 await page.evaluate(()=>{Cloud.canAdmin=()=>true});
 const adminHtml=await page.evaluate(()=>Workflow.adminPanel('2026-12-29'));assert.match(adminHtml,/Inventar &amp; Material/);
 assert.deepEqual(errors,[]);
 console.log('PASS: mobile navigation, chat and badge, scoped equipment, all six report actions, stock entry, linked and free defects, English / Darija, 320px and admin device panel');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exit(1)});
