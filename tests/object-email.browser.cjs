/* Local browser checks: synthetic company/property data, no production requests or email sending. */
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const source=name=>path.join(__dirname,'..',name);
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1250,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://fixture.test/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="app"></div><dialog id="modal"></dialog><div id="toast"></div><input id="importfile" type="file">'}));
  await page.goto('https://fixture.test/');
  await page.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32;const logo=canvas.toDataURL('image/jpeg');
   const company={logo,name:'Muster Hausservice',street:'Musterweg 1',postal:'12345',city:'Berlin',phone:'030 12345',email:'buero@example.test',website:'https://example.test'};
   const objects=[{id:'A',name:'Objekt A',address:'Hausstraße 2',contact:'Frau Test',email:'rechnung@example.test',emailGeneral:'kontakt@example.test',emailMeters:'zaehler@example.test',emailTechnical:'technik@example.test',city:'Berlin',categories:['Reinigung']},{id:'B',name:'Objekt B',email:'fremd@example.test',city:'Berlin'}];
   const meters=[{id:'MA',name:'Strom',objectId:'A',serial:'SER-A',kind:'Strom',date:'2026-12-29',value:42,unit:'kWh'},{id:'MB',name:'Fremder Zähler',objectId:'B',date:'2026-12-29',value:99,unit:'kWh'}];
   const jobs=[{id:'JA',title:'Leuchte',objectId:'A',date:'2026-12-29',categories:['Schadensmeldung'],note:'defekt',status:'Offen'}];
   localStorage.setItem('hausmeister-pro-2',JSON.stringify({company,objects,meters,jobs,materials:[],employees:[],prefs:{}}));

  });
  await page.addStyleTag({path:source('style.css')});
  for(const name of ['nav-icons.js','employee-i18n.js','workflow.js','meter-pdf.js','app.js'])await page.addScriptTag({path:source(name)});
  await page.locator('.sidebar [data-nav="objects"]').click();
  assert.deepEqual(errors,[]);
  await page.getByRole('button',{name:'E-Mail schreiben'}).click();
  const form=page.locator('#emailform');
  assert.equal(await form.locator('[name=recipient]').inputValue(),'kontakt@example.test');
  assert.match(await form.locator('[name=body]').inputValue(),/Mit freundlichen Grüßen\n\nMuster Hausservice\nMusterweg 1\n12345 Berlin\nTel.: 030 12345\nE-Mail: buero@example.test/);
  await page.evaluate(()=>{
   Object.defineProperty(navigator,'clipboard',{value:{write:async items=>{const blob=await items[0].getType('image/png');window.logoCopied={type:blob.type,size:blob.size};}}});
   Object.defineProperty(navigator,'canShare',{value:({files})=>!!files?.length&&files[0].type==='application/pdf'});
   Object.defineProperty(navigator,'share',{value:async data=>{const file=data.files[0];window.sharedPdf={name:file.name,type:file.type,header:(await file.text()).slice(0,8),title:data.title};}});
   window.openMailUri=uri=>{window.lastMail=uri;};
  });
  assert.equal(await form.locator('option[value=meter]').count(),0);await page.locator('#modal [data-action=close-modal]').first().click();await page.getByRole('button',{name:'Zählerprotokoll (PDF)',exact:true}).click();
  assert.equal(await page.locator('#meterexportform [name=object]').inputValue(),'A');
  assert.equal(await page.locator('#meterexportform [name=scope]').inputValue(),'year');
  assert.equal(await page.locator('#meterexportform [name=recipient]').inputValue(),'zaehler@example.test');
  await page.getByRole('button',{name:'PDF per E-Mail vorbereiten',exact:true}).click();
  await page.getByRole('button',{name:'PDF teilen (ohne Empfänger)',exact:true}).click();
  await page.waitForFunction(()=>window.sharedPdf);
  const pdf=await page.evaluate(()=>window.sharedPdf);
  assert.equal(pdf.type,'application/pdf');assert.equal(pdf.header,'%PDF-1.4');assert.match(pdf.name,/Objekt-A/);
  await page.locator('#meterreportback').click();
  await page.locator('#modal [data-action=close-modal]').first().click();await page.getByRole('button',{name:'E-Mail schreiben'}).click();
  await form.locator('[name=type]').selectOption('damage');
  assert.match(await form.locator('[name=body]').inputValue(),/Schaden: Leuchte/);
  await page.getByRole('button',{name:'E-Mail öffnen & Logo kopieren',exact:true}).click();
  await page.waitForFunction(()=>window.lastMail);
  const result=await page.evaluate(()=>({logo:window.logoCopied,uri:window.lastMail}));
  assert.equal(result.logo.type,'image/png');assert.ok(result.logo.size>0);assert.match(result.uri,/^mailto:technik@example.test/);assert.match(new URL(result.uri).searchParams.get('body'),/Schaden: Leuchte/);
  await page.getByRole('button',{name:'Schließen',exact:true}).click();
  await page.locator('.sidebar .admin-more-nav summary').click();
  await page.locator('.sidebar [data-nav="company"]').click();
  await page.locator('#f_emailSignature').fill('Viele Grüße\nMuster-Team');
  await page.getByRole('button',{name:'Firmendaten speichern'}).click();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('hausmeister-pro-2')).company.emailSignature),'Viele Grüße\nMuster-Team');
  await page.locator('.sidebar [data-nav="objects"]').click();
  await page.getByRole('button',{name:'E-Mail schreiben'}).click();
  assert.match(await form.locator('[name=body]').inputValue(),/Viele Grüße\nMuster-Team$/);
  await page.getByRole('button',{name:'Schließen',exact:true}).click();
  // Employee shell: same real code, restricted role, no live backend.
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>{
   let allowed=true;
   window.__revoke=()=>{allowed=false};
   window.Cloud={configured:true,role:'lead',canAdmin:()=>false,workflowReady:()=>true,allowed:id=>id==='A'&&allowed,can:()=>true,canAction:()=>true,currentEmail:()=> 'person@example.test',memberName:()=> 'Person',workflowData:()=>[{kind:'request',category:'Schaden',objectId:'A',id:'WF',assignee:'person@example.test',title:'Tür beschädigt',createdOn:'2026-12-29',status:'Neu',note:'Türschloss',photos:[]}],decorate(){},isPending:()=>false,chatBadge:()=>0,inventoryReady:()=>true};
   render();
  });
  await page.locator('.wf-nav').getByText('Objekte',{exact:true}).click();
  assert.equal(await page.locator('[data-wf=object][data-id=B]').count(),0);
  await page.locator('[data-wf=object][data-id=A]').click();
  await page.getByRole('button',{name:'E-Mail schreiben'}).click();
  assert.match(await form.locator('[name=body]').inputValue(),/Muster-Team$/);
  await form.locator('[name=type]').selectOption('damage');
  await form.locator('[name=record]').selectOption('wf:WF');
  assert.match(await form.locator('[name=body]').inputValue(),/Tür beschädigt/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.evaluate(()=>{window.lastMail=null});
  await page.evaluate(()=>{window.Cloud.role='member'});await page.getByRole('button',{name:'E-Mail öffnen & Logo kopieren',exact:true}).click();
  assert.equal(await page.locator('#toast').textContent(),'Keine Bearbeitungsfreigabe.');assert.equal(await page.evaluate(()=>window.lastMail),null);
  await page.getByRole('button',{name:'Schließen',exact:true}).click();
  await page.evaluate(()=>render());
  assert.equal(await page.getByRole('button',{name:'E-Mail schreiben'}).count(),0);
  assert.ok(await page.getByRole('button',{name:'Neue Meldung',exact:true}).isVisible());
  await page.evaluate(()=>composeEmail('A'));assert.equal(await page.locator('#emailform').isVisible(),false);
  await page.getByRole('button',{name:'Zählerstände',exact:true}).click();
  await page.getByRole('button',{name:'PDF herunterladen',exact:true}).click();
  assert.equal(await page.locator('#meterexportform [name=recipient]').count(),0);
  assert.equal(await page.locator('[form=meterexportform][value=mail]').count(),0);
  assert.deepEqual(errors,[]);
  console.log('Object email browser tests passed (admin and employee, default/custom signature, templates, scoped records, revoked access, mobile).');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
