const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'),src=read('app.js'),cut=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b));
const photo='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDZooor5k9U/9k=';
const record=(id,objectId,name,serial,value,extra={})=>({id,objectId,name,owner:name,location:'Keller',serial,kind:'Strom',unit:'kWh',value,date:'2026-12-29',period:'2026-12',photos:[],note:'',...extra});
function fixture({admin=true,role=admin?'admin':'lead',shareable=true,logo=true}={}){
 const objects=[{id:'A',name:'Objekt Alpha',address:'Musterweg 1',email:'rechnung@example.test',emailMeters:'kontakt@example.test',contact:'Frau Test'},{id:'B',name:'Objekt Beta',address:'Musterweg 2',email:'fremd@example.test'}];
 const meters=[record('M','A','Alpha Strom','SER-A',123,{photos:[photo]}),record('N','A','Alpha Wasser','SER-N',456,{kind:'Wasser',unit:'m³'}),record('D','A','Alpha Reserve','SER-D',0,{isDefinition:true}),record('B','B','Fremder Zähler','SER-B',987)];
 const state={company:{name:'Musterbetrieb',email:'buero@example.test',logo:logo?'data:image/jpeg;base64,/9j/2Q==':''},objects,meters,prefs:{}};
 const sent=[],downloads=[],shared=[],notifications=[],copy=[],controls=new Map();
 let permitted=true,mail='test@example.test',ready=true,dialog,form,copyOK=true,copyWait=null,shareError=null;
 const Cloud={configured:true,canAdmin:()=>admin,get role(){return role},allowed:id=>permitted&&id==='A',currentEmail:()=>mail,reportReady:()=>ready};
 const navigator={onLine:true,canShare:data=>shareable&&data.files?.every(f=>f.type==='application/pdf'),share:async data=>{if(shareError)throw shareError;shared.push(data);}};
 const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function mf(title,body,foot){dialog={title,body,foot};controls.clear();
  if(body.includes('id="meterexportform"')){
   form={elements:{object:{value:body.includes('type="hidden" name="object"')?(body.match(/name="object" value="([^"]+)"/)||[])[1]:'all'},recipient:{value:'kontakt@example.test'},period:{value:'2026-12'},scope:{value:'year'}}};
   controls.set('#meterexportform',form);
  }
  for(const id of ['meterreportmail','meterreportrecipient','meterreportlogo','meterreportcopy','meterreportdownload','meterreportopen','meterreportback','meterreportshare','meterreportmanual','meterexportback'])if((body+foot).includes('id="'+id+'"'))controls.set('#'+id,{value:'kontakt@example.test'});
 }
 const window={Cloud,location:{set href(v){sent.push(v)}}};
 const ctx=vm.createContext({window,Cloud,state,navigator,Blob,File,TextEncoder,atob,e,L:s=>s,console,validDate:s=>/^\d{4}-\d{2}-\d{2}$/.test(s),getObj:id=>objects.find(o=>o.id===id),norm:s=>String(s).toLowerCase(),employeeActive:()=>false,dt:s=>new Date(s+'T12:00Z'),key:d=>d.toISOString().slice(0,10),fmt:s=>s,short:s=>s,today:()=> '2026-12-30',meterMonth:'2026-12',meterObjectFilter:'all',mf,$:id=>controls.get(id)||null,modal:{close(){controls.clear()}},btn:(l,a)=>'<button data-action="'+a+'">'+l+'</button>',inp:()=>'',FormData:function(f){return Object.entries(f.elements).map(([k,v])=>[k,v.value])},notify:m=>notifications.push(m),emailLogo:()=>state.company.logo?{src:state.company.logo}:null,emailLogoPreview:()=>'',emailLogoHelp:()=>'',companyEmailSignature:()=> 'Mit freundlichen Grüßen\nMusterbetrieb',copyEmailLogo:async guard=>{if(copyWait)await copyWait;if(!guard()||!copyOK)return false;copy.push('image/png');return true;},openWorkerMeters(){},URL,openMailUri:uri=>sent.push(uri),emailMailto:(to,subject,body)=>'mailto:'+to+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)});
 vm.runInContext(read('meter-pdf.js')+cut('const validMeterMonth=','function meterCell(')+cut('function meterExportAllowed(','function vEscape('),ctx);
 ctx.downloadMeterReport=report=>downloads.push(report);
 const submit=(value='mail')=>form.onsubmit({preventDefault(){},target:form,submitter:{value,disabled:false}});
 return {ctx,meters,objects,state,controls,form:()=>form,dialog:()=>dialog,submit,shared,downloads,sent,notifications,copy,permit:v=>{permitted=v},account:v=>{mail=v},ready:v=>{ready=v},clipboard:v=>{copyOK=v},hold:p=>{copyWait=p},failSharing:e=>{shareError=e},setRole:r=>{role=r}};
}
const params={object:'A',period:'2026-12',scope:'year',recipient:'kontakt@example.test'};
const pdfHex=s=>Buffer.from(s,'latin1').toString('hex');
test('real PDF contains all three object meters including an unread definition, excludes foreign property, and has table and photo pages',async()=>{
 const {ctx}=fixture(),report=ctx.buildMeterReport(params);
 assert.equal(report.count,3);assert.equal(report.blob.type,'application/pdf');assert.match(report.filename,/Alpha-2026-12.pdf$/);
 const pdf=Buffer.from(await report.blob.arrayBuffer()).toString('latin1');
 assert.match(pdf,/^%PDF-1\.4/);assert.match(pdf,/\/Count 2 /);assert.match(pdf,/\/Subtype \/Image/);
 for(const name of ['Alpha Strom','Alpha Wasser','Alpha Reserve','SER-A','SER-N','SER-D','Fotodokumentation'])assert.ok(pdf.includes(pdfHex(name)),name);
 assert.ok(!pdf.includes(pdfHex('SER-B')));assert.ok(!pdf.includes(pdfHex('Objekt Beta')));
 assert.ok(pdf.includes(pdfHex('123')));assert.ok(pdf.includes(pdfHex('456')));
 const result=require('node:child_process').spawnSync('pdftotext',['-layout','-','-'],{input:Buffer.from(await report.blob.arrayBuffer()),encoding:'utf8'});if(!result.error){assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/Alpha Strom/);assert.match(result.stdout,/Alpha Wasser/);assert.match(result.stdout,/Alpha Reserve/);assert.doesNotMatch(result.stdout,/SER-B/);assert.match(result.stdout,/Fotodokumentation/);assert.match(result.stdout,/Foto 1/);}
});
test('admin menu and object-email report have byte-identical PDFs for identical settings; employee only sees assigned object',async()=>{
 const a=fixture(),b=fixture({admin:false});a.ctx.meterExportDialog('all','2026-12');a.form().elements.object.value='A';await a.submit();
 b.ctx.meterExportDialog('A','2026-12',{locked:true,backTo:()=>{},preferredScope:'year'});await b.submit();
 assert.match(a.dialog().title,/per E-Mail/);assert.match(b.dialog().title,/per E-Mail/);
 // Actual File bytes delivered via the share payload, not a link or string.
 await a.controls.get('#meterreportshare').onclick();await new Promise(r=>setImmediate(r));
 await b.controls.get('#meterreportshare').onclick();await new Promise(r=>setImmediate(r));
 assert.equal(a.shared.length,1);assert.equal(b.shared.length,1);
 const aa=a.shared[0],bb=b.shared[0];assert.equal(aa.files[0].name,bb.files[0].name);assert.equal(aa.files[0].type,'application/pdf');
 assert.deepEqual(Buffer.from(await aa.files[0].arrayBuffer()),Buffer.from(await bb.files[0].arrayBuffer()));
 assert.match(aa.title,/Objekt Alpha/);assert.match(aa.text,/Mit freundlichen Grüßen/);assert.equal(a.copy.length,1);assert.equal(b.copy.length,1);
});
test('native share failure displays manual mail fallback; download and mail are independently actionable',async()=>{
 const f=fixture();f.ctx.meterExportDialog('A','2026-12');f.form().elements.object.value='A';await f.submit();
 f.failSharing(Error('native failure'));f.controls.get('#meterreportshare').onclick();await new Promise(r=>setImmediate(r));
 assert.equal(f.shared.length,0);assert.equal(f.controls.get('#meterreportmanual').open,true);assert.match(f.notifications.at(-1),/Teilen nicht möglich/);
 f.controls.get('#meterreportdownload').onclick();assert.equal(f.downloads.length,1);assert.equal(f.downloads[0].blob.type,'application/pdf');
 f.controls.get('#meterreportopen').onclick();assert.equal(f.sent.length,1);assert.match(f.sent[0],/^mailto:kontakt@example.test/);
 assert.equal(f.copy.length,1);
});
test('unsupported web sharing still permits download + prefilled mail; logo controls work independently',async()=>{
 const f=fixture({shareable:false});f.ctx.meterExportDialog('A','2026-12',{locked:true});f.clipboard(false);await f.submit();
 assert.equal(f.controls.get('#meterreportshare'),undefined);assert.equal(f.controls.get('#meterreportopen').disabled,true);
 f.controls.get('#meterreportdownload').onclick();assert.equal(f.downloads.length,1);
 f.clipboard(true);await f.controls.get('#meterreportcopy').onclick();assert.equal(f.controls.get('#meterreportopen').disabled,false);
 f.controls.get('#meterreportopen').onclick();assert.equal(f.sent.length,1);
});
test('scope is locked and account changes, revoked access, or unsynced data prevent PDF transfer at both stages',async()=>{
 const f=fixture({admin:false});f.ctx.meterExportDialog('B','2026-12',{locked:true});assert.equal(f.dialog(),undefined);
 f.ctx.meterExportDialog('A','2026-12',{locked:true});f.form().elements.object.value='B';await f.submit();assert.equal(f.copy.length,0);
 f.form().elements.object.value='A';f.ready(false);await f.submit();assert.equal(f.copy.length,0);f.ready(true);
 let release;f.hold(new Promise(r=>release=r));const p=f.submit();f.permit(false);release();await p;assert.equal(f.dialog().title,'Zählerprotokoll erstellen');
 f.permit(true);await f.submit();assert.match(f.dialog().title,/per E-Mail/);f.account('anderer@example.test');
 f.controls.get('#meterreportshare').onclick();f.controls.get('#meterreportdownload').onclick();f.controls.get('#meterreportopen').onclick();
 assert.equal(f.shared.length,0);assert.equal(f.downloads.length,0);assert.equal(f.sent.length,0);
});
test('ordinary PDF download works without a logo and does not open a mail draft',async()=>{
 const f=fixture({logo:false});f.ctx.meterExportDialog('A','2026-12',{locked:true});await f.submit('download');
 assert.equal(f.downloads.length,1);assert.equal(f.sent.length,0);assert.equal(f.copy.length,0);
});

test('member can download PDF but has no mail or share functions; forged mail submit rejected',async()=>{
 const f=fixture({admin:false,role:'member'});f.ctx.meterExportDialog('A','2026-12',{locked:true});
 assert.doesNotMatch(f.dialog().foot,/value="mail"/);assert.doesNotMatch(f.dialog().body,/E-Mail-Empfänger/);
 await f.submit('mail');assert.equal(f.sent.length,0);assert.equal(f.copy.length,0);assert.equal(f.shared.length,0);
 await f.submit('download');assert.equal(f.downloads.length,1);
});
test('lead can use assigned object only, sender hint is explicit, recipient and subject are prefilled; role revocation terminates open dialog',async()=>{
 const f=fixture({admin:false,role:'lead'});f.ctx.meterExportDialog('A','2026-12',{locked:true});await f.submit();
 assert.match(f.dialog().body,/Vorgesehenes Absenderkonto[^]*buero@example.test/);
 f.controls.get('#meterreportopen').onclick();assert.match(f.sent[0],/^mailto:kontakt@example.test/);
 assert.equal(new URL(f.sent[0]).searchParams.get('subject').includes('Objekt Alpha'),true);
 assert.equal(new URL(f.sent[0]).searchParams.has('from'),false);
 f.setRole('member');f.controls.get('#meterreportopen').onclick();f.controls.get('#meterreportshare').onclick();
 assert.equal(f.sent.length,1);assert.equal(f.shared.length,0);
});
