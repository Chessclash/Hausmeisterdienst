const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
require('../cloud.js');
const {patchPayload,flatten,parseRecords,stable}=global.Cloud._test;
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('different field changes merge without losing existing and unknown cloud values',()=>{
 const base={title:'Alt',note:'Alt',objectId:'A'};
 const {merged,conflicts}=patchPayload(base,{...base,title:'Neu'},{...base,note:'Cloud',unknown:'preserved'});
 assert.deepEqual(conflicts,[]);assert.deepEqual(merged,{title:'Neu',note:'Cloud',objectId:'A',unknown:'preserved'});
});
test('same-field conflict requires explicit decision bound to the exact server value',()=>{
 const base={title:'Alt'},mine={title:'Mein'},cloud={title:'Cloud'};
 assert.deepEqual(patchPayload(base,mine,cloud).conflicts,['title']);
 assert.equal(patchPayload(base,mine,cloud,{title:{actual:stable('Cloud'),choice:'mine'}}).merged.title,'Mein');
 assert.equal(patchPayload(base,mine,cloud,{title:{actual:stable('Cloud'),choice:'cloud'}}).merged.title,'Cloud');
 assert.deepEqual(patchPayload(base,mine,{title:'Neuer Cloud-Stand'},{title:{actual:stable('Cloud'),choice:'mine'}}).conflicts,['title']);
});
test('planning and completion fields cannot be unsafely combined',()=>{
 const base={objectId:'A',date:'2027-01-02',status:'Offen'};
 assert.deepEqual(patchPayload(base,{...base,date:'2027-01-03'},{...base,status:'Erledigt'}).conflicts,['status']);
 assert.deepEqual(patchPayload(base,{...base,date:'2027-01-03'},{...base,date:'2027-01-04'},{date:{actual:stable('2027-01-04'),choice:'mine'}}).conflicts,['date']);
});
test('identical retry merges without duplicate field or revision conflict',()=>{
 const b={title:'Before'},t={title:'After'};
 assert.deepEqual(patchPayload(b,t,t),{merged:t,conflicts:[]});
});
test('private billing contact stored separately and absent from employee records',()=>{
 const s={company:{name:'Example'},objects:[{id:'A',name:'Objekt',emailGeneral:'general@example.test',email:'legacy@example.test'}],privateContacts:{A:'invoice@example.test'}};
 const r=flatten(s);assert.equal(r.get('billing_A').kind,'billing');
 assert.doesNotMatch(r.get('objects_A').payload,/invoice@/);
 const worker=new Map([...r].filter(([k])=>!k.startsWith('billing_')).map(([k,v])=>[k,{...v,payload:JSON.parse(v.payload)}]));
 assert.deepEqual(parseRecords(worker).privateContacts,{});
 assert.equal(parseRecords(new Map([...r].map(([k,v])=>[k,{...v,payload:JSON.parse(v.payload)}]))).privateContacts.A,'invoice@example.test');
 assert.throws(()=>flatten({...s,privateContacts:{A:'bad'}}));
});
test('billing collection admin-only; new assignments verify membership and documented deletion stays guarded',()=>{
 const rules=read('firestore.rules');
 assert.match(rules,/match \/private_contacts\/\{recordId\}[\s\S]*?allow read: if admin\(\);/);
 assert.match(rules,/function validAdminAssignment[\s\S]*?assignable\(a,d.payload.objectId\)/);
 assert.match(rules,/function safeAdminJobDelete[\s\S]*?p.status == 'Offen'[\s\S]*?p.get\('completedBy',''\) == ''/);
 assert.match(rules,/allow delete: if member\(\) && \(\(admin\(\) && safeAdminJobDelete/);
});
test('legacy address is not default recipient; mail and records are separate',()=>{
 const src=read('app.js');
 assert.match(src,/function objectRecipient\(o,type\)\{const key=\{general:'emailGeneral',damage:'emailTechnical',meter:'emailMeters'\}\[type\];return String\(o\?\.\[key\]\|\|''\)/);
 assert.match(src,/object-meter-export/);
 assert.match(src,/function testCandidates\(\)/);
});
