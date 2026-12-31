const fs=require('node:fs'),assert=require('node:assert/strict');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,getDocs,collection,query,where,deleteDoc,serverTimestamp}=require('firebase/firestore');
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
 await env.withSecurityRulesDisabled(async c=>setDoc(doc(c.firestore(),'members',email),member([])));
 await assertFails(getDoc(doc(w,'records','objects_A')));
 console.log('17 separate Firestore authorization assertions passed in the emulator.');
 }finally{await env.cleanup();}
})().catch(err=>{console.error(err);process.exitCode=1;});
