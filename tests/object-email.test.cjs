const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'),src=read('app.js');
const slice=src.slice(src.indexOf('function defaultEmailSignature('),src.indexOf('function materialForm('));
function fixture({admin=true,custom='',configured=true}={}){
 const objects=[{id:'A',name:'Objekt A',address:'Musterweg 1',contact:'Frau Test',email:'kontakt@example.test'},{id:'B',name:'Objekt B',email:'fremd@example.test'}];
 const meters=[{id:'MA',name:'Strom',objectId:'A',date:'2026-12-29',serial:'SER-A',kind:'Strom',value:42,unit:'kWh'},{id:'MB',name:'Fremder Zähler',objectId:'B',date:'2026-12-29',value:99,unit:'kWh'},{id:'MD',name:'Definition',objectId:'A',date:'2026-12-29',isDefinition:true}];
 const jobs=[{id:'JA',title:'Leuchte',objectId:'A',date:'2026-12-29',categories:['Schadensmeldung'],note:'defekt',status:'Offen',priority:'Normal',photos:[]},{id:'JB',title:'Fremder Schaden',objectId:'B',date:'2026-12-29',categories:['Schadensmeldung'],photos:[]}];
 const reports=[{kind:'request',category:'Schaden',objectId:'A',id:'RA',assignee:'person@example.test',createdOn:'2026-12-29',title:'Tür beschädigt',photos:[]},{kind:'request',category:'Schaden',objectId:'A',id:'RF',assignee:'andere@example.test',createdOn:'2026-12-29',title:'Andere Meldung',photos:[]},{kind:'request',category:'Schaden',objectId:'B',id:'RB',assignee:'person@example.test',createdOn:'2026-12-29',title:'Gesperrte Meldung',photos:[]}];
 const company={name:'Muster Hausservice',street:'Musterweg 1',postal:'12345',city:'Berlin',phone:'030 12345',email:'buero@example.test',website:'https://example.test',...(custom?{emailSignature:custom}:{})};
 const state={company,objects,meters,jobs,prefs:{name:'Lokaler Name'}};
 let permitted=true,mail='person@example.test',dialog,form,confirmReplace=false;const copied=[],sent=[],notices=[],els={};
 const Cloud={configured,canAdmin:()=>admin,allowed:id=>id==='A'&&permitted,currentEmail:()=>mail,workflowData:()=>reports};
 const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function mf(title,body,foot){dialog={title,body,foot};const elements={type:{value:'general'},record:{value:''}};
  for(const name of ['recipient','subject','body'])elements[name]={value:body.match(new RegExp(name==='body'?'name="body"[^>]*>([^]*?)</textarea>':'name="'+name+'"[^>]*value="([^"]*)"'))?.[1]||''};
  form={elements};els['#emailform']=form;
 }
 const ctx=vm.createContext({window:{Cloud},Cloud,state,e,L:s=>s,navIcon:()=>'',btn:(label,action,cl,attrs)=>'<button data-action="'+action+'" '+attrs+'>'+label+'</button>',getObj:id=>objects.find(o=>o.id===id),getJob:id=>jobs.find(j=>j.id===id),jobCats:j=>j.categories||[],dateSort:(a,b)=>a.date.localeCompare(b.date),short:d=>d,meterPeriod:m=>m.date.slice(0,7),meterMonthLabel:p=>p,mf,$:id=>els[id]??(els[id]={}),inp:(label,name,value)=>'<input name="'+name+'" value="'+e(value)+'">',ta:(label,name,value)=>'<textarea name="'+name+'">'+e(value)+'</textarea>',notify:m=>notices.push(m),confirm:()=>confirmReplace,console});
 vm.runInContext(slice,ctx);
 ctx.copyDraft=(...args)=>copied.push(args);ctx.sendDraft=(...args)=>sent.push(args);
 return {ctx,state,form:()=>form,dialog:()=>dialog,els,notices,copied,sent,allow:v=>{permitted=v},account:v=>{mail=v},confirm:v=>{confirmReplace=v}};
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
test('same compose dialog prefills, preserves edited message until template replacement approved, and rejects revoked access before copy or mail',()=>{
 const f=fixture({admin:false}),{ctx}=f;ctx.composeEmail('A');
 const form=f.form(),el=form.elements;
 assert.match(f.dialog().body,/Vorlage \(Deutsch\)/);assert.equal(el.recipient.value,'kontakt@example.test');
 el.type.value='meter';el.type.onchange();assert.equal(el.record.value,'MA');assert.match(el.body.value,/SER-A/);assert.doesNotMatch(el.record.innerHTML,/MB/);
 el.body.value='Eigener Entwurf';el.type.value='damage';el.type.onchange();assert.equal(el.type.value,'meter');assert.equal(el.body.value,'Eigener Entwurf');
 f.confirm(true);el.type.value='damage';el.type.onchange();el.record.value='wf:RA';el.record.onchange();assert.match(el.body.value,/Tür beschädigt/);
 f.els['#emailcopy'].onclick();assert.equal(f.copied.length,1);
 f.allow(false);form.onsubmit({preventDefault(){}});f.els['#emailcopy'].onclick();assert.equal(f.copied.length,1);assert.equal(f.sent.length,0);
});
test('new contact shortcut is in admin header and employee object detail, and company editor is admin-only',()=>{
 assert.match(src,/center-header[^\n]*objectMailAction\(o\)[^\n]*center-tabs/);
 assert.match(read('workflow.js'),/api\.objectMailAction\?\.\(o\)/);
 assert.match(src,/E-Mail-Standard-Signatur/);
 assert.match(src,/if\(window\.Cloud\?\.configured&&!Cloud\.canAdmin\(\)\)return;d\.emailSignature/);
});
