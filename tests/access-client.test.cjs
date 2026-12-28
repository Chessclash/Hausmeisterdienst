const assert = require('node:assert/strict');
const test = require('node:test');
require('../cloud.js');
const {normalizeAccess,activeIds,flatten,changes,parseRecords} = global.Cloud._test;
const ts = n => ({toMillis:()=>n});
test('legacy members have no implicit assignment or write rights',()=>{
  const a=normalizeAccess({role:'member'});
  assert.deepEqual(activeIds(a,500),[]);
  assert.deepEqual(a.permissions,{jobs:false,meters:false,damage:false,plan:false});
});
test('permanent / valid temporary assignments only, expiry exclusive',()=>{
  const a=normalizeAccess({role:'lead',objectIds:['A','A','bad/id'],temporary:{B:ts(1000),C:ts(500),D:42},permissions:{plan:true,meters:'true'}});
  assert.deepEqual(activeIds(a,500),['A','B']);
  assert.deepEqual(activeIds(a,1000),['A']);
  assert.equal(a.permissions.plan,true);
  assert.equal(a.permissions.meters,false);
});
test('filtered snapshot diffs do not create deletions of unseen records',()=>{
  const company={name:'Example',logo:''};
  const data={id:'A',name:'Objekt A'};
  const record={kind:'objects',id:'A',payload:data};
  const s=parseRecords(new Map([['objects_A',record],['company_profile',{kind:'company',id:'profile',payload:company}]]));
  const before=flatten(s); s.objects[0].name='Updated';
  assert.deepEqual(changes(before,flatten(s)).map(x=>x.key),['objects_A']);
});
