const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
require('../offline.js');
const R=require('../release-169.js');
test('canonical fingerprints ignore case, whitespace and stale object address, not alternate addresses or dates',async()=>{
 const a={title:' Reinigung  Haus ',objectId:'o1',date:'2027-01-03',assignee:'A@EXAMPLE.TEST',address:'Old'};
 const b={...a,title:'reinigung haus',assignee:'a@example.test',address:'New'};
 assert.equal(R.fingerprint(a),R.fingerprint(b));assert.equal(await R.orderId(a,'job'),await R.orderId(b,'job'));
 assert.notEqual(await R.orderId(a),await R.orderId({...b,date:'2027-01-04'}));
 assert.notEqual(R.fingerprint({...b,addressMode:'alternate'}),R.fingerprint(b));
 assert.equal(R.duplicate({...b,mode:'single'},[{...a,id:'old',status:'Offen'}]),true);
 assert.equal(R.duplicate({...b,mode:'single'},[{...a,id:'old',status:'Erledigt'}]),false);
});
test('search matches words independent of capitalization and excludes missing terms',()=>{
 assert.deepEqual(R.search([{title:'Reinigung',subtitle:'Turmstraße',search:'Berlin'},{title:'Reparatur',subtitle:'Tempelhof'}],'BERLIN reinigung').map(r=>r.title),['Reinigung']);
 assert.deepEqual(R.search([{title:'abc'}],' '),[]);
});
test('current object address is authoritative unless explicit or legacy different address',()=>{
 const o={address:'Neu 1',postal:'12345',city:'Berlin'};
 assert.deepEqual(R.address({addressMode:'object',address:'Alt 1'},o),o);
 assert.equal(R.address({address:'Alt 1',addressMode:'alternate'},o).address,'Alt 1');
 assert.equal(R.address({address:'Alt 1'},o).address,'Alt 1');
});
test('series count, end date and deterministic ordinal stop further appointments',()=>{
 const s=R.series({id:'job1',ordinal:1,count:2,end:'2027-02-01'},v=>/^\d{4}-\d{2}-\d{2}$/.test(v));
 assert.equal(R.nextSeries(s,'2027-01-02').ordinal,2);assert.equal(R.nextSeries(s,'2027-02-02'),false);assert.equal(R.nextSeries({...s,ordinal:2},'2027-01-10'),false);
});
test('journal preserves multiple entries and discards only selected draft; keys isolated by uid',async()=>{
 const O=global.OfflineOutbox,old={read:O.read,replace:O.replace},database=new Map();
 O.read=async key=>database.get(key)||{seq:0,entries:[]};O.replace=async(key,seq,entries)=>{const prev=await O.read(key);if(seq!==prev.seq)throw Error('offlineOtherTab');const next={seq:seq+1,entries:JSON.parse(JSON.stringify(entries))};database.set(key,next);return next;};
 try{const a=R.scopedKey('project','user-a'),b=R.scopedKey('project','user-b');await R.draftAdd(a,{id:'1',items:[{target:{title:'a'}}]});await R.draftAdd(a,{id:'2',items:[{target:{title:'b'}}]});assert.equal((await R.draftRead(a)).length,2);assert.equal((await R.draftRead(b)).length,0);await R.draftRemove(a,'1');assert.equal((await R.draftRead(a))[0].id,'2');}finally{Object.assign(O,old);}
});
test('admin trash uses atomic snapshot/delete and rules prohibit worker access',()=>{
 const rules=fs.readFileSync('firestore.rules','utf8'),cloud=fs.readFileSync('cloud.js','utf8');
 assert.match(rules,/match \/recycle_bin\/\{id\}/);assert.match(rules,/get\(trashPath\(request.resource.data\)\).data == request.resource.data.snapshot/);assert.match(rules,/!existsAfter\(trashPath\(request.resource.data\)\)/);assert.match(cloud,/tx\.set\(F\.doc\(db,'recycle_bin'/);
});
