const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'),src=read('app.js');
const slice=src.slice(src.indexOf('function externalMailAllowed('),src.indexOf('function buildMeterReport('))+src.slice(src.indexOf('function defaultEmailSignature('),src.indexOf('function materialForm('));
function fixture({admin=true,role=admin?'admin':'lead',custom='',configured=true,logo=''}={}){
 const objects=[{id:'A',name:'Objekt A',address:'Musterweg 1',contact:'Frau Test',email:'rechnung@example.test',emailGeneral:'kontakt@example.test',emailTechnical:'technik@example.test',emailMeters:'zaehler@example.test'},{id:'B',name:'Objekt B',email:'fremd@example.test'}];
 const meters=[{id:'MA',name:'Strom',objectId:'A',date:'2026-12-29',serial:'SER-A',kind:'Strom',value:42,unit:'kWh'},{id:'MB',name:'Fremder Zähler',objectId:'B',date:'2026-12-29',value:99,unit:'kWh'},{id:'MD',name:'Definition',objectId:'A',date:'2026-12-29',isDefinition:true}];
 const jobs=[{id:'JA',title:'Leuchte',objectId:'A',date:'2026-12-29',categories:['Schadensmeldung'],note:'defekt',status:'Offen',priority:'Normal',photos:[]},{id:'JB',title:'Fremder Schaden',objectId:'B',date:'2026-12-29',categories:['Schadensmeldung'],photos:[]}];
 const reports=[{kind:'request',category:'Schaden',objectId:'A',id:'RA',assignee:'person@example.test',createdOn:'2026-12-29',title:'Tür beschädigt',photos:[]},{kind:'request',category:'Schaden',objectId:'A',id:'RF',assignee:'andere@example.test',createdOn:'2026-12-29',title:'Andere Meldung',photos:[]},{kind:'request',category:'Schaden',objectId:'B',id:'RB',assignee:'person@example.test',createdOn:'2026-12-29',title:'Gesperrte Meldung',photos:[]}];
 const company={logo,name:'Muster Hausservice',street:'Musterweg 1',postal:'12345',city:'Berlin',phone:'030 12345',email:'buero@example.test',website:'https://example.test',...(custom?{emailSignature:custom}:{})};
 const state={company,objects,meters,jobs,prefs:{name:'Lokaler Name'}};
 let permitted=true,mail='person@example.test',dialog,form,confirmReplace=false,clipboardError=false,clipboardWait=null;const copied=[],sent=[],downloads=[],notices=[],pdfs=[],els={};
 const Cloud={configured,canAdmin:()=>admin,get role(){return role},allowed:id=>id==='A'&&permitted,currentEmail:()=>mail,workflowData:()=>reports};
 const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function mf(title,body,foot){dialog={title,body,foot};const elements={type:{value:'general'},record:{value:''}};
  for(const name of ['recipient','subject','body'])elements[name]={value:body.match(new RegExp(name==='body'?'name="body"[^>]*>([^]*?)</textarea>':'name="'+name+'"[^>]*value="([^"]*)"'))?.[1]||''};
  form={elements};els['#emailform']=form;
 }
 class FakeImage{set src(v){this.naturalWidth=480;this.naturalHeight=120;this.onload();}}
 class FakeClipboardItem{constructor(data){this.data=data;}}
 const ctx=vm.createContext({window:{Cloud,location:{set href(v){sent.push(v)}}},navigator:{clipboard:{write:async items=>{const blob=await items[0].data['image/png'];if(clipboardWait)await clipboardWait;if(clipboardError)throw Error('denied');copied.push(blob);}}},ClipboardItem:FakeClipboardItem,Image:FakeImage,document:{createElement:()=>({getContext:()=>({drawImage(){}}),toBlob(cb){cb(new Blob(['PNG'],{type:'image/png'}));}})},Cloud,state,TextEncoder,btoa,Blob,uid:()=> 'test-draft',download:(...args)=>downloads.push(args),e,L:s=>s,navIcon:()=>'',btn:(label,action,cl,attrs)=>'<button data-action="'+action+'" '+attrs+'>'+label+'</button>',today:()=> '2026-12-30',meterObjectFilter:'all',meterMonth:'2026-12',meterExportDialog:(...args)=>pdfs.push(args),getObj:id=>objects.find(o=>o.id===id),getJob:id=>jobs.find(j=>j.id===id),jobCats:j=>j.categories||[],dateSort:(a,b)=>a.date.localeCompare(b.date),short:d=>d,meterPeriod:m=>m.date.slice(0,7),meterMonthLabel:p=>p,mf,$:id=>els[id]??(els[id]={}),inp:(label,name,value)=>'<input name="'+name+'" value="'+e(value)+'">',ta:(label,name,value)=>'<textarea name="'+name+'">'+e(value)+'</textarea>',notify:m=>notices.push(m),confirm:()=>confirmReplace,console});
 vm.runInContext(slice,ctx);

 return {ctx,state,form:()=>form,dialog:()=>dialog,els,notices,copied,sent,downloads,pdfs,allow:v=>{permitted=v},account:v=>{mail=v},confirm:v=>{confirmReplace=v},denyClipboard:v=>{clipboardError=v},holdClipboard:p=>{clipboardWait=p},setRole:r=>{role=r}};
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
 for(const [type,recordId] of [['general',''],['damage','JA'],['damage','wf:RA']]){
  const d={type,recordId,objectId:'A'};ctx.prepareEmail(d);
  assert.equal(d.recipient,type==='general'?'kontakt@example.test':'technik@example.test');assert.match(d.body,type==='general'?/Guten Tag Frau Test,/:/Guten Tag,/);assert.match(d.body,/Viele Grüße\nMuster-Team$/);
  assert.equal(d.body.split('Muster-Team').length,2);
  if(recordId==='wf:RA')assert.match(d.body,/Tür beschädigt/);
 }
 assert.match(src,/anbei das Zählerprotokoll[^\n]*companyEmailSignature\(\)/);
 assert.match(src,/Einladung zur App[^\n]*companyEmailSignature\(\)/);
 assert.match(src,/emailSignature\.trim\(\)\.slice\(0,2000\)/);
});
test('object template choices and direct shortcut respect assignments, ownership and reading-only meters',()=>{
 const f=fixture({admin:false});const {ctx}=f;
 assert.equal(ctx.emailRecordChoices({type:'meter',objectId:'A'}).length,0);
 assert.deepEqual(Array.from(ctx.emailRecordChoices({type:'damage',objectId:'A'}),r=>r.id),['JA','wf:RA']);
 assert.equal(ctx.emailRecordChoices({type:'damage',objectId:'B'}).length,0);
 assert.equal(ctx.objectMailAction(f.state.objects[1]),'');
 assert.match(ctx.objectMailAction(f.state.objects[0]),/E-Mail schreiben[^]*?\/button>/);
 ctx.composeEmail('B');assert.equal(f.dialog(),undefined);
 const d={type:'meter',recordId:'MB',objectId:'A'};ctx.prepareEmail(d);assert.doesNotMatch(d.body,/99|Fremder Zähler/);
});
test('same compose dialog prefills, preserves edited message until template replacement approved, and rejects revoked access before mail opening',async()=>{
 const f=fixture({admin:false,logo:'data:image/jpeg;base64,/9j/2Q=='}),{ctx}=f;ctx.composeEmail('A');
 const form=f.form(),el=form.elements;
 assert.match(f.dialog().body,/Vorlage \(Deutsch\)/);assert.equal(el.recipient.value,'kontakt@example.test');
 assert.doesNotMatch(f.dialog().body,/<option value="meter"/);
 el.body.value='Eigener Entwurf';el.type.value='damage';el.type.onchange();assert.equal(el.type.value,'general');assert.equal(el.body.value,'Eigener Entwurf');
 f.confirm(true);el.type.value='damage';el.type.onchange();el.record.value='wf:RA';el.record.onchange();assert.match(el.body.value,/Tür beschädigt/);
 await form.onsubmit({preventDefault(){}});assert.equal(f.sent.length,1);assert.equal(f.copied.length,1);
 f.allow(false);await form.onsubmit({preventDefault(){}});assert.equal(f.sent.length,1);assert.equal(f.downloads.length,0);
});
test('new contact shortcut is in admin header and employee object detail, and company editor is admin-only',()=>{
 assert.match(src,/center-header[^\n]*objectMailAction\(o\)[^\n]*centerNav\(o\)/);
 assert.match(read('workflow.js'),/api\.objectMailAction\?\.\(o\)/);
 assert.match(src,/E-Mail-Standard-Signatur/);
 assert.match(src,/if\(window\.Cloud\?\.configured&&!Cloud\.canAdmin\(\)\)return;d\.emailSignature/);
});
test('mailto carries encoded text and Unicode, rejects header injection and excludes embedded data',()=>{
 const f=fixture(),{ctx}=f,subject='Zählerstand – Prüfung 🇩🇪',body='Grüße\n<script>alert(1)</script>\nMuster-Team';
 const uri=new URL(ctx.emailMailto('kontakt@example.test',subject,body));
 assert.equal(uri.protocol,'mailto:');assert.equal(uri.pathname,'kontakt@example.test');assert.equal(uri.searchParams.get('subject'),subject);assert.equal(uri.searchParams.get('body'),body.replaceAll('\n','\r\n')+'\r\n\r\n');
 assert.doesNotMatch(uri.href,/data:image|attachment=/);assert.throws(()=>ctx.emailMailto('a@example.test\r\nBcc: other@example.test',subject,body));assert.throws(()=>ctx.emailMailto('a@example.test','foo\nBcc: other@example.test',body));
});
test('logo is copied as PNG before mail opens, and revocation and account switching block mail',async()=>{
 const f=fixture({admin:false,logo:'data:image/jpeg;base64,/9j/2Q=='}),{ctx}=f;
 ctx.composeEmail('A');assert.match(f.dialog().body,/email-logo-preview/);
 assert.match(f.dialog().foot,/E-Mail öffnen &amp; Logo kopieren/);
 assert.doesNotMatch(f.dialog().foot,/\.eml|Nur Text öffnen/);
 await f.form().onsubmit({preventDefault(){}});
 assert.equal(f.copied.length,1);assert.equal(f.copied[0].type,'image/png');assert.equal(f.sent.length,1);assert.equal(f.downloads.length,0);
 f.account('other@example.test');await f.form().onsubmit({preventDefault(){}});assert.equal(f.sent.length,1);
 f.account('person@example.test');f.allow(false);await f.form().onsubmit({preventDefault(){}});assert.equal(f.sent.length,1);
});
test('no logo or denied clipboard blocks mail opening including Enter submission',async()=>{
 const f=fixture();f.ctx.composeEmail('A');assert.doesNotMatch(f.dialog().body,/email-logo-preview/);assert.match(f.dialog().body,/Firmenlogo fehlt/);assert.match(f.dialog().foot,/value="logo" disabled/);
 await f.form().onsubmit({preventDefault(){}});assert.equal(f.sent.length,0);assert.match(f.notices.at(-1),/Firmenlogo fehlt/);
 const g=fixture({logo:'data:image/jpeg;base64,/9j/2Q=='});g.denyClipboard(true);assert.equal(await g.ctx.openLogoMail('x@example.test','Test','Nachricht'),false);assert.equal(g.sent.length,0);assert.match(g.notices.at(-1),/Logo konnte nicht kopiert/);
});
test('permission revoked during asynchronous copy prevents sending or preparing a PDF',async()=>{
 const f=fixture({admin:false,logo:'data:image/jpeg;base64,/9j/2Q=='}),{ctx}=f;
 let release;f.holdClipboard(new Promise(r=>release=r));
 const p=ctx.openLogoMail('kontakt@example.test','Test','Text',{guard:()=>ctx.emailObjectAllowed('A'),beforeOpen:()=>f.downloads.push('PDF')});
 f.allow(false);release();assert.equal(await p,false);assert.equal(f.sent.length,0);assert.equal(f.downloads.length,0);
});
test('PDF is downloaded only after clipboard success, mail is opened with text, PDF remains a manual attachment',async()=>{
 const f=fixture({logo:'data:image/jpeg;base64,/9j/2Q=='}),{ctx}=f;
 assert.equal(await ctx.openLogoMail('kontakt@example.test','Zählerprotokoll','Mit freundlichen Grüßen',{beforeOpen:()=>{assert.equal(f.copied.length,1);assert.equal(f.sent.length,0);f.downloads.push('PDF')}}),true);
 assert.equal(f.downloads.length,1);assert.equal(f.sent.length,1);
 assert.match(src,/function shareMeterReport\(/);
});
test('all custom business email paths use clipboard logo and mailto, EML is removed, Firebase account emails remain separate',()=>{
 const cloud=read('cloud.js');
 assert.doesNotMatch(src+cloud,/\.eml|message\/rfc822|downloadBrandedEmail/);
 assert.match(src,/emailInvitation:\(recipient,subject,body\)=>/);
 assert.match(cloud,/adapter\.emailInvitation\?\.\(v,subject,body\)/);
 assert.match(cloud,/sendEmailVerification/);
});

test('ordinary member has no external email UI or programmatic send; lead is scoped and demotion blocks stale dialog',async()=>{
 const member=fixture({admin:false,role:'member',logo:'data:image/jpeg;base64,/9j/2Q=='});const c=member.ctx;
 assert.equal(c.externalMailAllowed(),false);assert.equal(c.objectMailAction(member.state.objects[0]),'');
 c.composeEmail('A');assert.equal(member.dialog(),undefined);assert.equal(c.mailDamageRecords().length,0);
 assert.equal(await c.openLogoMail('kontakt@example.test','Test','Text'),false);assert.equal(member.sent.length,0);
 const lead=fixture({admin:false,role:'lead',logo:'data:image/jpeg;base64,/9j/2Q=='});lead.ctx.composeEmail('A');assert.match(lead.dialog().body,/Vorgesehenes Absenderkonto[^]*buero@example.test/);
 lead.setRole('member');await lead.form().onsubmit({preventDefault(){}});assert.equal(lead.sent.length,0);
});

test('actual cloud external-mail gate requires authenticated online admin or team lead',()=>{
 const cloud=read('cloud.js'),gate=cloud.slice(cloud.indexOf('function canExternalMail('),cloud.indexOf('function canNav('));
 const c=vm.createContext({configured:true,connected:true,current:{uid:'abc'},role:'member',navigator:{onLine:true}});vm.runInContext(gate,c);
 assert.equal(c.canExternalMail(),false);
 for(const role of ['lead','admin']){c.role=role;assert.equal(c.canExternalMail(),true);}
 for(const key of ['connected','current']){const saved=c[key];c[key]=false;assert.equal(c.canExternalMail(),false);c[key]=saved;}
 c.navigator.onLine=false;assert.equal(c.canExternalMail(),false);
 c.configured=false;assert.equal(c.canExternalMail(),true);
});
