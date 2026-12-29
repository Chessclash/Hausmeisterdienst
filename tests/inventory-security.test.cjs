/* Local predicate simulations; actual Firestore compilation belongs to Firebase. */
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const rules=fs.readFileSync(require('node:path').join(__dirname,'../firestore.rules'),'utf8');
require('../cloud.js');const C=global.Cloud._test;
const base={id:'inventory',kind:'device',category:'Inventar',objectId:'A',assignee:'',status:'Einsatzbereit',date:'',fixed:false,urgent:false,allowedDates:[],qty:'1',unit:'Stück',serial:'SER1'};
const stock={...base,id:'stock',category:'Materialbestand',serial:'',unit:'Rollen',qty:'0'};
const lookup=id=>({inventory:base,stock,B:{...base,id:'B',objectId:'B'}})[id];
function extract(n){const m=rules.match(new RegExp('    function '+n+'\\(([^]*?)\\n    \\}'));assert.ok(m,n);return 'function '+n+'('+m[1]+'\n}';}
const ctx=vm.createContext({});
const simulated=['inventoryFields','inventoryCreate','linkedInventoryRequest','requestLinkValid'].map(extract).join('\n')
 .replace(/d\.category in (\[[^\]]+\])/g,'$1.includes(d.category)')
 .replace('let ref = /databases/$(database)/documents/workflows/$(d.serial);','let ref = d.serial;')
 .replace('let item = get(ref).data;','let item = lookup(ref) || {};');
vm.runInContext(`
 String.prototype.size=function(){return this.length};
 String.prototype.matches=function(p){return new RegExp('^(?:'+p+')$').test(this)};
 const assigned=id=>id==='A';const lookup=id=>globalThis.data[id];
 ${simulated}
 globalThis.check=inventoryCreate;globalThis.link=requestLinkValid;
`,ctx);
ctx.data={inventory:base,stock,B:lookup('B')};
function run(fn,record){ctx.record=record;return vm.runInContext(fn+'(JSON.parse(JSON.stringify(record)))',ctx);}
test('local client and rule predicate accept inventory and material creation only with explicit matching fields',()=>{
 for(const r of [base,stock]){assert.ok(C.validInventoryCreate(r,0));assert.equal(run('check',r),true);}
 for(const r of [{...base,qty:'-1'},{...base,qty:'1.1234'},{...base,unit:''},{...base,urgent:true},{...base,category:'unbekannt'},{...base,status:'Defekt'},{...stock,serial:'forged'}]){
  assert.equal(C.validInventoryCreate(r,0),false);assert.equal(run('check',r),false);
 }
 assert.equal(C.validInventoryCreate(base,1),false);assert.equal(run('check',{...base,objectId:'B'}),false);
 assert.match(rules,/workflowValid\(id\).*workflowObject\(request.resource.data\).*revision == 1/);
 assert.match(rules,/d.assignee == '' && d.date == '' && !d.fixed && d.allowedDates.size\(\) == 0/);
});
test('linked requests cannot refer to other properties, wrong types or missing IDs; free description stays valid',()=>{
 const r={kind:'request',category:'Gerät',objectId:'A',serial:'inventory'};
 for(const v of [r,{...r,category:'Material',serial:'stock'},{...r,category:'Schaden',serial:''}]){assert.ok(C.validInventoryRequest(v,lookup));assert.equal(run('link',v),true);}
 for(const v of [{...r,serial:'B'},{...r,serial:'stock'},{...r,serial:'unknown'},{...r,serial:'../stock'},{...r,category:'Schaden'}]){assert.equal(C.validInventoryRequest(v,lookup),false);assert.equal(run('link',v),false);}
 const create=rules.slice(rules.indexOf('match /workflows/{id}'),rules.indexOf('allow update:',rules.indexOf('match /workflows/{id}')));
 assert.match(create,/requestLinkValid\(request.resource.data\)/);assert.match(create,/inventoryCreate\(request.resource.data\)/);
 const update=rules.slice(rules.indexOf('allow update:',rules.indexOf('match /workflows/{id}')),rules.indexOf('allow delete:',rules.indexOf('match /workflows/{id}')));
 assert.doesNotMatch(update,/inventory(Create|Fields)\(/);assert.match(update,/admin\(\)/);
});
