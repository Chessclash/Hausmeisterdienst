const fs=require('node:fs'),assert=require('node:assert/strict');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,getDocs,collection,query,where,deleteDoc,serverTimestamp,writeBatch,updateDoc}=require('firebase/firestore');
(async()=>{
 if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Only use the local Firestore emulator.');
 const env=await initializeTestEnvironment({projectId:'demo-hausmeister-167',firestore:{rules:fs.readFileSync('firestore.rules','utf8')}});
 try{
 const email='worker@example.test',adminMail='admin@example.test',other='other@example.test';
 const permissions={jobs:true,meters:true,damage:true,plan:false};
 const member=(objectIds)=>({role:'member',name:'Test',objectIds,temporary:{},permissions});
 const record=(kind,id,payload)=>({kind,id,payload:{id,...payload},revision:1,updatedBy:'admin-uid',updatedEmail:adminMail,updatedAt:serverTimestamp()});
 const job=(id,objectId,assignee,status='Offen',note='')=>record('jobs',id,{objectId,assignee,title:'Test',date:'2027-01-02',status,note,repeat:'Nie',categories:['Reinigung'],photos:[],checklist:[],nextId:'',previousId:''});
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();await Promise.all([
   setDoc(doc(db,'members',adminMail),{role:'admin'}),
   setDoc(doc(db,'members',email),member(['A'])),
   setDoc(doc(db,'members',other),member(['B'])),
   setDoc(doc(db,'records','objects_A'),record('objects','A',{name:'Objekt A'})),
   setDoc(doc(db,'records','objects_B'),record('objects','B',{name:'Objekt B'})),
   setDoc(doc(db,'records','jobs_done'),job('done','A',email,'Erledigt','dokumentiert')),
   setDoc(doc(db,'records','jobs_open'),job('open','A',email)),
   setDoc(doc(db,'private_contacts','billing_A'),record('billing','A',{address:'invoice@example.test'}))
  ]);
 });
 const db=(uid,mail,verified=true)=>env.authenticatedContext(uid,{email:mail,email_verified:verified}).firestore();
 const a=db('admin-uid',adminMail),w=db('worker-uid',email),unverified=db('worker-uid',email,false);
 await assertSucceeds(getDoc(doc(w,'records','objects_A')));
 await assertFails(getDoc(doc(w,'records','objects_B')));
 await assertFails(getDoc(doc(unverified,'records','objects_A')));
 await assertFails(getDoc(doc(w,'private_contacts','billing_A')));
 await assertFails(getDocs(collection(w,'private_contacts')));
 await assertSucceeds(getDoc(doc(a,'private_contacts','billing_A')));
 await assertFails(setDoc(doc(w,'private_contacts','billing_B'),record('billing','B',{address:'invoice@example.test'})));
 await assertSucceeds(setDoc(doc(a,'private_contacts','billing_B'),record('billing','B',{address:'invoice@example.test'})));
 await assertSucceeds(getDocs(query(collection(w,'records'),where('kind','==','objects'),where('id','==','A'))));
 await assertFails(getDocs(collection(w,'records')));
 await assertSucceeds(setDoc(doc(a,'records','jobs_new'),job('new','A',email)));
 await assertFails(setDoc(doc(a,'records','jobs_wrong'),job('wrong','A',other)));
 await assertFails(setDoc(doc(a,'records','jobs_unknown'),job('unknown','A','unknown@example.test')));
 await assertFails(deleteDoc(doc(w,'records','jobs_open')));
 await assertFails(deleteDoc(doc(a,'records','jobs_done')));
 await assertSucceeds(deleteDoc(doc(a,'records','jobs_open')));
 // 16.9: exact snapshots, atomic removal/recovery, denial for workers,
 // documented work and archived-object scheduling.
 const original=(await getDoc(doc(a,'records','jobs_new'))).data();
 const bin=doc(a,'recycle_bin','test_open'),target=doc(a,'records','jobs_new');
 const trash={collection:'records',sourceId:'jobs_new',snapshot:original,deletedBy:'admin-uid',deletedEmail:adminMail,deletedAt:serverTimestamp()};
 await assertFails(setDoc(bin,trash)); // cannot create a fake standalone trash record
 await assertFails(getDocs(collection(w,'recycle_bin')));
 const rm=writeBatch(a);rm.set(bin,trash);rm.delete(target);await assertSucceeds(rm.commit());
 await assertSucceeds(getDoc(bin));await assertFails(getDoc(doc(w,'recycle_bin','test_open')));
 await assertFails(deleteDoc(bin)); // can't purge the saved snapshot
 const tamper=writeBatch(a);tamper.set(target,{...original,payload:{...original.payload,title:'Changed'},revision:1,updatedBy:'admin-uid',updatedEmail:adminMail,updatedAt:serverTimestamp()});tamper.delete(bin);await assertFails(tamper.commit());
 const restore=writeBatch(a);restore.set(target,{...original,revision:1,updatedBy:'admin-uid',updatedEmail:adminMail,updatedAt:serverTimestamp()});restore.delete(bin);await assertSucceeds(restore.commit());
 assert.equal((await getDoc(target)).data().payload.title,original.payload.title);
 const oldObj=(await getDoc(doc(a,'records','objects_A'))).data();
 await assertSucceeds(setDoc(doc(a,'records','objects_A'),{...oldObj,payload:{...oldObj.payload,archivedAt:'2026-12-31'},revision:2,updatedAt:serverTimestamp()}));
 await assertFails(setDoc(doc(a,'records','jobs_archived'),job('archived','A',email)));
 await assertSucceeds(getDoc(doc(w,'records','objects_A')));
 await assertSucceeds(getDoc(doc(w,'records','jobs_done')));
 await assertSucceeds(setDoc(doc(a,'records','objects_A'),{...oldObj,revision:3,updatedAt:serverTimestamp()}));
 await assertSucceeds(setDoc(doc(a,'records','jobs_after_reactivate'),job('after_reactivate','A',email)));
 console.log('13 additional archive and recycle-bin assertions passed.');
 await env.withSecurityRulesDisabled(async c=>setDoc(doc(c.firestore(),'members',email),member([])));
 await assertFails(getDoc(doc(w,'records','objects_A')));
 console.log('17 separate Firestore authorization assertions passed in the emulator.');
 }finally{await env.cleanup();}
})().catch(err=>{console.error(err);process.exitCode=1;});
