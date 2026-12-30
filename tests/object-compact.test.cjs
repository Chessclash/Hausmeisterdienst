const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8'),workflow=fs.readFileSync(path.join(__dirname,'..','workflow.js'),'utf8');
const chunk=src.slice(src.indexOf('function centerRows('),src.indexOf('function materials('));
function fixture(o){
 const requests=[{id:'one',kind:'request',objectId:o.id,status:'Neu'}];
 const context={window:{Cloud:{configured:true,workflowData:()=>requests},Workflow:{objectCenter:(id,tab)=>tab==='reports'?'ACTUAL REPORT':tab==='stock'?'ACTUAL STOCK':'',objectJobs:()=> 'ACTUAL JOBS'}},Cloud:{canAdmin:()=>true},state:{objects:[o]},centerObject:o.id,centerTab:'data',centerFilter:'all',centerHistory:false,e:s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;'),btn:(label,action,cl,attrs='')=>'<button data-action="'+action+'" class="'+cl+'" '+attrs+'>'+label+'</button>',heading:()=>'',navIcon:()=>'',objectMailAction:()=>'<button data-action="email-object">E-Mail schreiben</button>',turnusSummary:()=>'<div>Reinigung · 1x wöchentlich</div>',short:d=>d,badge:t=>t,plannerMembers:[]};
 const ctx=vm.createContext(context);vm.runInContext(chunk,ctx);return ctx;
}
test('single master-data view removes duplicate entry points and empty placeholder tiles',()=>{
 const ctx=fixture({id:'A',address:'Hackenbergstraße 2',name:'H&P - Hackenbergstraße 2',postal:'12487',city:'Berlin',email:'kontakt@test.example'});
 const identity=ctx.objectIdentity(ctx.state.objects[0]);assert.equal(identity.title,'Hackenbergstraße 2');assert.equal(identity.subtitle,'H&P · 12487 Berlin');
 const html=ctx.objects();assert.doesNotMatch(html,/Überblick|center-overview-shortcuts|Stammdaten öffnen|center-facts/);
 assert.equal((html.match(/data-action="edit-object"/g)||[]).length,1);assert.equal((html.match(/data-action="object-meters"/g)||[]).length,1);
 assert.equal((html.match(/data-action="email-object"/g)||[]).length,1);
 assert.match(html,/Stammdaten bearbeiten/);assert.match(html,/Reinigung · 1x wöchentlich/);assert.match(html,/Meldungen <span class="center-tab-count">1/);
 for(const id of ['data','jobs','reports','stock','team'])assert.match(html,new RegExp('data-id="'+id+'"'));
 assert.doesNotMatch(html,/Auftraggeber<\/|Vertragsbeginn<\/|Ansprechpartner<\//);
 ctx.centerTab='reports';assert.match(ctx.objects(),/ACTUAL REPORT/);assert.doesNotMatch(ctx.objects(),/data-action="edit-object"/);
 ctx.centerTab='stock';assert.match(ctx.objects(),/ACTUAL STOCK/);
 ctx.centerTab='jobs';assert.match(ctx.objects(),/ACTUAL JOBS/);
});
test('nonempty contract and phone remain visible, note is expandable, and meter navigation returns to object',()=>{
 const o={id:'A',address:'Hausstraße 1',name:'Objekt A',customer:'Kunde',postal:'12345',city:'Berlin',contractStart:'2027-01-01',phone:'030 1234',note:'Zugang über Hof'};
 const ctx=fixture(o),html=ctx.objects();
 assert.match(html,/Objekt A · Kunde · 12345 Berlin/);assert.match(html,/Vertragsbeginn.*2027-01-01/);assert.match(html,/Telefon.*030 1234/);assert.match(html,/<details class="center-note">/);assert.match(html,/Zugang über Hof/);
 assert.match(src,/meterReturn=\['home','calendar','objects'\]/);assert.match(src,/← Zum Objekt/);
 assert.match(workflow,/wf-object-head[^\n]*api\.objectMailAction/);assert.doesNotMatch(workflow,/rowTitle\(o.address\|\|o.name,o.name\)/);
});
