const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const p=require('node:path');
const O=require('../offline.js');
const read=f=>fs.readFileSync(p.join(__dirname,'..',f),'utf8');
test('offline operations require exact revision and original content',()=>{
 const old={kind:'jobs',id:'a',payload:{id:'a',status:'Offen'},revision:7,updatedAt:{seconds:4,nanoseconds:2}};
 const target={kind:'jobs',id:'a',payload:{id:'a',status:'Erledigt'}};
 const entry=O.item('records','jobs_a',old,target);
 assert.equal(O.disposition([entry],[old],'u','a@b.de'),'ready');
 assert.equal(O.disposition([entry],[{...old,revision:8}],'u','a@b.de'),'conflict');
 assert.equal(O.disposition([entry],[{...old,updatedAt:{seconds:4,nanoseconds:3}}],'u','a@b.de'),'conflict');
 assert.equal(O.disposition([entry],[{...target,revision:8,updatedBy:'u',updatedEmail:'a@b.de'}],'u','a@b.de'),'applied');
 assert.equal(O.disposition([entry],[{...target,revision:8,updatedBy:'other',updatedEmail:'a@b.de'}],'u','a@b.de'),'conflict');
});
test('atomic batch cannot half-apply or override unrelated changes',()=>{
 const a=O.item('workflows','a',null,{id:'a',kind:'request'}),b=O.item('workflows','b',null,{id:'b',kind:'request'});
 assert.equal(O.disposition([a,b],[null,null],'u','a@b.de'),'ready');
 assert.equal(O.disposition([a,b],[{...a.target,revision:1,updatedBy:'u',updatedEmail:'a@b.de'},null],'u','a@b.de'),'conflict');
 assert.throws(()=>O.validateEntries(Array(81).fill({})),/offlineLimit/);
});
test('retry of the same offline chat message is idempotent',()=>{
 const target={id:'m',kind:'direct',from:'a@b.de',to:'c@d.de',text:'Hi',photos:[],jobId:'',urgent:false,objectId:''};
 const e=O.item('chat_messages','m',null,target);
 assert.equal(O.disposition([e],[null],'u','a@b.de'),'ready');
 assert.equal(O.disposition([e],[{...target,revision:1,updatedBy:'u',updatedEmail:'a@b.de'}],'u','a@b.de'),'applied');
 assert.equal(O.disposition([e],[{...target,text:'changed',revision:1,updatedBy:'u',updatedEmail:'a@b.de'}],'u','a@b.de'),'conflict');
});
test('chat rule scope models direct privacy, admin announcement and scoped rooms',()=>{
 const r=read('firestore.rules'),src=r.match(/    function chatScope\(d\) \{[^]*?\n    \}/)[0];
 const ctx=vm.createContext({});vm.runInContext('let user="",isAdmin=false,ids=[];const email=()=>user,admin=()=>isAdmin,assigned=id=>ids.includes(id);'+src+';globalThis.check=(d,u,a,o)=>{user=u;isAdmin=a;ids=o;return chatScope(d)};',ctx);
 const direct={kind:'direct',from:'a',to:'b'};
 assert.equal(ctx.check(direct,'a',false,[]),true);
 assert.equal(ctx.check(direct,'b',false,[]),true);
 assert.equal(ctx.check(direct,'c',true,[]),false);
 assert.equal(ctx.check({kind:'object',objectId:'X'},'c',false,['Y']),false);
 assert.equal(ctx.check({kind:'object',objectId:'X'},'c',false,['X']),true);
 assert.equal(ctx.check({kind:'announcement'},'c',false,[]),true);
 assert.match(r,/allow create: if member\(\) && chatValid\(id,request.resource.data\)/);
 assert.match(r,/d.kind == 'announcement' && admin\(\)/);
 assert.match(r,/allow update, delete: if false/);
 assert.match(r,/mail == email\(\) &&\s*message\(\).from != email\(\)/);
});
test('every chat translation key exists in all three languages',()=>{
 const ctx=vm.createContext({window:{},document:{addEventListener(){}}});vm.runInContext(read('chat.js'),ctx);
 const d=ctx.window.TeamChat._test.dict;
 assert.deepEqual(Object.keys(d.en).sort(),Object.keys(d.de).sort());
 assert.deepEqual(Object.keys(d.ary).sort(),Object.keys(d.de).sort());
});
test('new source scripts and cache versions match',()=>{
 const h=read('index.html'),sw=read('sw.js');
 for(const f of ['offline.js','employee-i18n.js','chat.js','nav-icons.js','cloud.js','workflow.js','meter-ocr.js','extra.js','app.js']){assert.ok(h.includes(f+'?v=workflow166'));assert.ok(sw.includes(f+'?v=workflow166'));}
});

test('discard only independent atomic outbox operations, not ancestors of later edits',()=>{
 const O=require('../offline.js');
 const entries=[{id:'a',items:[{collection:'records',id:'A'},{collection:'records',id:'B'}]},{id:'b',items:[{collection:'records',id:'B'}]},{id:'c',items:[{collection:'workflows',id:'C'}]}];
 assert.equal(O.canDiscard(entries,'a'),false);assert.equal(O.canDiscard(entries,'b'),true);assert.equal(O.canDiscard(entries,'c'),true);assert.equal(O.canDiscard(entries,'missing'),false);
});
