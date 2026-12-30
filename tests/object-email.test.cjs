const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'),src=read('app.js');
const slice=src.slice(src.indexOf('function defaultEmailSignature('),src.indexOf('function materialForm('));
function fixture({admin=true,custom='',configured=true,logo=''}={}){
 const objects=[{id:'A',name:'Objekt A',address:'Musterweg 1',contact:'Frau Test',email:'kontakt@example.test'},{id:'B',name:'Objekt B',email:'fremd@example.test'}];
 const meters=[{id:'MA',name:'Strom',objectId:'A',date:'2026-12-29',serial:'SER-A',kind:'Strom',value:42,unit:'kWh'},{id:'MB',name:'Fremder Zähler',objectId:'B',date:'2026-12-29',value:99,unit:'kWh'},{id:'MD',name:'Definition',objectId:'A',date:'2026-12-29',isDefinition:true}];
 const jobs=[{id:'JA',title:'Leuchte',objectId:'A',date:'2026-12-29',categories:['Schadensmeldung'],note:'defekt',status:'Offen',priority:'Normal',photos:[]},{id:'JB',title:'Fremder Schaden',objectId:'B',date:'2026-12-29',categories:['Schadensmeldung'],photos:[]}];
 const reports=[{kind:'request',category:'Schaden',objectId:'A',id:'RA',assignee:'person@example.test',createdOn:'2026-12-29',title:'Tür beschädigt',photos:[]},{kind:'request',category:'Schaden',objectId:'A',id:'RF',assignee:'andere@example.test',createdOn:'2026-12-29',title:'Andere Meldung',photos:[]},{kind:'request',category:'Schaden',objectId:'B',id:'RB',assignee:'person@example.test',createdOn:'2026-12-29',title:'Gesperrte Meldung',photos:[]}];
 const company={logo,name:'Muster Hausservice',street:'Musterweg 1',postal:'12345',city:'Berlin',phone:'030 12345',email:'buero@example.test',website:'https://example.test',...(custom?{emailSignature:custom}:{})};
 const state={company,objects,meters,jobs,prefs:{name:'Lokaler Name'}};
 let permitted=true,mail='person@example.test',dialog,form,confirmReplace=false;const copied=[],sent=[],downloads=[],notices=[],els={};
 const Cloud={configured,canAdmin:()=>admin,allowed:id=>id==='A'&&permitted,currentEmail:()=>mail,workflowData:()=>reports};
 const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function mf(title,body,foot){dialog={title,body,foot};const elements={type:{value:'general'},record:{value:''}};
  for(const name of ['recipient','subject','body'])elements[name]={value:body.match(new RegExp(name==='body'?'name="body"[^>]*>([^]*?)</textarea>':'name="'+name+'"[^>]*value="([^"]*)"'))?.[1]||''};
  form={elements};els['#emailform']=form;
 }
 const ctx=vm.createContext({window:{Cloud},Cloud,state,TextEncoder,btoa,Blob,uid:()=> 'test-draft',download:(...args)=>downloads.push(args),e,L:s=>s,navIcon:()=>'',btn:(label,action,cl,attrs)=>'<button data-action="'+action+'" '+attrs+'>'+label+'</button>',getObj:id=>objects.find(o=>o.id===id),getJob:id=>jobs.find(j=>j.id===id),jobCats:j=>j.categories||[],dateSort:(a,b)=>a.date.localeCompare(b.date),short:d=>d,meterPeriod:m=>m.date.slice(0,7),meterMonthLabel:p=>p,mf,$:id=>els[id]??(els[id]={}),inp:(label,name,value)=>'<input name="'+name+'" value="'+e(value)+'">',ta:(label,name,value)=>'<textarea name="'+name+'">'+e(value)+'</textarea>',notify:m=>notices.push(m),confirm:()=>confirmReplace,console});
 vm.runInContext(slice,ctx);
 ctx.copyDraft=(...args)=>copied.push(args);ctx.sendDraft=(...args)=>sent.push(args);
 return {ctx,state,form:()=>form,dialog:()=>dialog,els,notices,copied,sent,downloads,allow:v=>{permitted=v},account:v=>{mail=v},confirm:v=>{confirmReplace=v}};
}
test('automatic shared signature is assembled solely from existing business contact data',()=>{
 const {ctx}=fixture();
 assert.equal(ctx.companyEmailSignature(),'Mit freundlichen Grüßen\n\nMuster Hausservice\nMusterweg 1\n12345 Berlin\nTel.: 030 12345\nE-Mail: buero@example.test\nhttps://example.test');
 assert.equal(ctx.defaultEmailSignature({},'Lokaler Name'),'Mit freundlichen Grüßen\n\nLokaler Name');
 assert.equal(ctx.defaultEmailSignature({}),'Mit freundlichen Grüßen');
 assert.doesNotMatch(ctx.companyEmailSignature(),/Lokaler Name/);
});
test('custom company signature overrides default once in all template types including current damage reports',()=>{
 const {ctx}=fixture({custom:'Viele Grüße\nMuster-Team'});
 for(const [type,recordId] of [['general',''],['meter','MA'],['damage','JA'],['damage','wf:RA']]){
  const d={type,recordId,objectId:'A'};ctx.prepareEmail(d);
  assert.equal(d.recipient,'kontakt@example.test');assert.match(d.body,/Guten Tag Frau Test,/);assert.match(d.body,/Viele Grüße\nMuster-Team$/);
  assert.equal(d.body.split('Muster-Team').length,2);
  if(type==='meter')assert.match(d.body,/Zählernummer: SER-A/);
  if(recordId==='wf:RA')assert.match(d.body,/Tür beschädigt/);
 }
 assert.match(src,/anbei das Zählerprotokoll[^\n]*companyEmailSignature\(\)/);
 assert.match(src,/Einladung zur App[^\n]*companyEmailSignature\(\)/);
 assert.match(src,/emailSignature\.trim\(\)\.slice\(0,2000\)/);
});
test('object template choices and direct shortcut respect assignments, ownership and reading-only meters',()=>{
 const f=fixture({admin:false});const {ctx}=f;
 assert.deepEqual(Array.from(ctx.emailRecordChoices({type:'meter',objectId:'A'}),r=>r.id),['MA']);
 assert.deepEqual(Array.from(ctx.emailRecordChoices({type:'damage',objectId:'A'}),r=>r.id),['JA','wf:RA']);
 assert.equal(ctx.emailRecordChoices({type:'damage',objectId:'B'}).length,0);
 assert.equal(ctx.objectMailAction(f.state.objects[1]),'');
 assert.match(ctx.objectMailAction(f.state.objects[0]),/E-Mail schreiben[^]*?\/button>/);
 ctx.composeEmail('B');assert.equal(f.dialog(),undefined);
 const d={type:'meter',recordId:'MB',objectId:'A'};ctx.prepareEmail(d);assert.doesNotMatch(d.body,/99|Fremder Zähler/);
});
test('same compose dialog prefills, preserves edited message until template replacement approved, and rejects revoked access before branded export',()=>{
 const f=fixture({admin:false,logo:'data:image/jpeg;base64,/9j/2Q=='}),{ctx}=f;ctx.composeEmail('A');
 const form=f.form(),el=form.elements;
 assert.match(f.dialog().body,/Vorlage \(Deutsch\)/);assert.equal(el.recipient.value,'kontakt@example.test');
 el.type.value='meter';el.type.onchange();assert.equal(el.record.value,'MA');assert.match(el.body.value,/SER-A/);assert.doesNotMatch(el.record.innerHTML,/MB/);
 el.body.value='Eigener Entwurf';el.type.value='damage';el.type.onchange();assert.equal(el.type.value,'meter');assert.equal(el.body.value,'Eigener Entwurf');
 f.confirm(true);el.type.value='damage';el.type.onchange();el.record.value='wf:RA';el.record.onchange();assert.match(el.body.value,/Tür beschädigt/);
 form.onsubmit({preventDefault(){}});assert.equal(f.downloads.length,1);
 f.allow(false);form.onsubmit({preventDefault(){}});assert.equal(f.downloads.length,1);assert.equal(f.sent.length,0);
});
test('new contact shortcut is in admin header and employee object detail, and company editor is admin-only',()=>{
 assert.match(src,/center-header[^\n]*objectMailAction\(o\)[^\n]*centerNav\(o\)/);
 assert.match(read('workflow.js'),/api\.objectMailAction\?\.\(o\)/);
 assert.match(src,/E-Mail-Standard-Signatur/);
 assert.match(src,/if\(window\.Cloud\?\.configured&&!Cloud\.canAdmin\(\)\)return;d\.emailSignature/);
});
test('branded email draft uses a real inline MIME attachment, UTF-8, and no plain text fallback',()=>{
 const logo='data:image/jpeg;base64,/9j/2Q==',f=fixture({logo}),{ctx}=f;
 const subject='Zählerstand – Prüfung 🇩🇪',body='Grüße\n<script>alert(1)</script>\nMuster-Team';
 const mime=ctx.brandedEmailMime('kontakt@example.test',subject,body,logo,'testing');
 const parts=mime.split('\r\n'),hdr=parts.find(l=>l.startsWith('Subject: '));
 assert.equal(Buffer.from(hdr.match(/\?B\?([^?]+)\?=/)[1],'base64').toString('utf8'),subject);
 assert.match(mime,/X-Unsent: 1/);assert.doesNotMatch(mime,/multipart\/alternative|text\/plain/);assert.match(mime,/multipart\/related/);assert.match(mime,/Content-ID: <logo-testing@auftrag-objekt.local>/);
 assert.match(mime,/Content-Disposition: inline; filename="Firmenlogo.jpg"\r\n\r\n\/9j\/2Q==/);
 const html=parts.slice(parts.indexOf('Content-Type: text/html; charset=UTF-8')+3,parts.indexOf('--ao-related-testing',parts.indexOf('Content-Type: text/html; charset=UTF-8'))).join('');
 const decoded=Buffer.from(html,'base64').toString('utf8');
 assert.match(decoded,/cid:logo-testing@auftrag-objekt.local/);assert.match(decoded,/&lt;script&gt;/);assert.doesNotMatch(decoded,/<script>/);
 assert.throws(()=>ctx.brandedEmailMime('a@example.test\r\nBcc: other@example.test',subject,body));
 assert.throws(()=>ctx.brandedEmailMime('a@example.test','foo\nBcc: other@example.test',body));
 assert.throws(()=>ctx.brandedEmailMime('a@example.test',subject,body,'https://evil.example/image.jpg'));
});
test('logo defaults to the existing company profile, and export honors revocation and account switching',()=>{
 const f=fixture({admin:false,logo:'data:image/jpeg;base64,/9j/2Q=='}),{ctx}=f;
 ctx.composeEmail('A');assert.match(f.dialog().body,/email-logo-preview/);
 assert.match(f.dialog().foot,/btn primary[^>]*value="logo"/);
 assert.doesNotMatch(f.dialog().foot,/Nur Text öffnen|kopieren|value="text"/);
 f.form().onsubmit({preventDefault(){},submitter:{value:'logo'}});
 assert.equal(f.downloads.length,1);assert.equal(f.downloads[0][0],'E-Mail-Entwurf.eml');assert.equal(f.downloads[0][2],'message/rfc822');
 f.account('other@example.test');f.form().onsubmit({preventDefault(){},submitter:{value:'logo'}});assert.equal(f.downloads.length,1);
 f.account('person@example.test');f.allow(false);f.form().onsubmit({preventDefault(){},submitter:{value:'logo'}});assert.equal(f.downloads.length,1);
 assert.equal(f.sent.length,0);
});
test('no logo disables email action and runtime rejects submission (including Enter)',()=>{
 const f=fixture();f.ctx.composeEmail('A');
 assert.doesNotMatch(f.dialog().body,/email-logo-preview/);
 assert.match(f.dialog().body,/Firmenlogo fehlt/);
 assert.match(f.dialog().foot,/value="logo" disabled/);
 f.form().onsubmit({preventDefault(){}});
 assert.equal(f.downloads.length,0);
 assert.match(f.notices.at(-1),/Firmenlogo fehlt/);
 assert.equal(f.ctx.downloadBrandedEmail('x@example.test','Test','Nachricht'),false);
});
test('meter report draft includes the PDF attachment and the inline logo, with no text-only version',()=>{
 const logo='data:image/jpeg;base64,/9j/2Q==',f=fixture({logo}),{ctx}=f;
 const data=Buffer.from('%PDF-1.4 fixture').toString('base64');
 const mime=ctx.brandedEmailMime('kontakt@example.test','Zählerprotokoll','Mit freundlichen Grüßen',logo,'pdf-test',{name:'Zaehlerprotokoll-2026-12.pdf',data});
 assert.match(mime,/multipart\/mixed/);assert.match(mime,/multipart\/related/);
 assert.match(mime,/Content-ID: <logo-pdf-test@auftrag-objekt.local>/);
 assert.match(mime,/Content-Disposition: attachment; filename="Zaehlerprotokoll-2026-12.pdf"/);
 assert.ok(mime.includes(data));assert.doesNotMatch(mime,/text\/plain|multipart\/alternative/);
 assert.throws(()=>ctx.brandedEmailMime('kontakt@example.test','Test','Hallo',logo,'pdf-test',{name:'bad\r\n.pdf',data}));
});
test('all custom business email paths use the logo-only draft, separate from Firebase account emails',()=>{
 const cloud=read('cloud.js');
 assert.doesNotMatch(src+cloud,/mailto:|copyDraft\(|sendDraft\(|navigator\.share\(/);
 assert.match(src,/downloadBrandedEmail\(d.recipient,subject,body,\{name:'Zaehlerprotokoll-/);
 assert.match(src,/emailInvitation:\(recipient,subject,body\)=>downloadBrandedEmail/);
 assert.match(cloud,/adapter\.emailInvitation\?\.\(v,subject,body\)/);
 assert.match(cloud,/sendEmailVerification/);
});
