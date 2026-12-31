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
 // Two removed appointments can be recovered together, preserving exact contents.
 const sourceIds=['jobs_new','jobs_after_reactivate'];
 const snapshots=await Promise.all(sourceIds.map(async id=>(await getDoc(doc(a,'records',id))).data()));
 const multi=writeBatch(a);
 sourceIds.forEach((id,i)=>{multi.set(doc(a,'recycle_bin','multi_'+i),{collection:'records',sourceId:id,snapshot:snapshots[i],deletedBy:'admin-uid',deletedEmail:adminMail,deletedAt:serverTimestamp()});multi.delete(doc(a,'records',id));});
 await assertSucceeds(multi.commit());
 const recover=writeBatch(a);
 sourceIds.forEach((id,i)=>{recover.set(doc(a,'records',id),{...snapshots[i],revision:1,updatedBy:'admin-uid',updatedEmail:adminMail,updatedAt:serverTimestamp()});recover.delete(doc(a,'recycle_bin','multi_'+i));});
 await assertSucceeds(recover.commit());
 // The same deterministic identity cannot exist in both collections.
 const modern='job_'+'a'.repeat(64), reverse='job_'+'b'.repeat(64);
 const assignment=id=>({id,kind:'assignment',objectId:'A',assignee:email,title:'Test',note:'',status:'Offen',date:'2027-01-02',allowedDates:['2027-01-02'],fixed:true,category:'',qty:'',unit:'',serial:'',urgent:false,photos:[],createdOn:'2026-12-31',revision:1,updatedBy:'admin-uid',updatedEmail:adminMail,updatedAt:serverTimestamp()});
 await assertSucceeds(setDoc(doc(a,'records','jobs_'+modern),job(modern,'A',email)));
 await assertFails(setDoc(doc(a,'workflows',modern),assignment(modern)));
 await assertSucceeds(setDoc(doc(a,'workflows',reverse),assignment(reverse)));
 await assertFails(setDoc(doc(a,'records','jobs_'+reverse),job(reverse,'A',email)));
 const both='job_'+'c'.repeat(64),atomic=writeBatch(a);
 atomic.set(doc(a,'records','jobs_'+both),job(both,'A',email));atomic.set(doc(a,'workflows',both),assignment(both));await assertFails(atomic.commit());
 const base=job('serie','A',email);
 base.payload={...base.payload,repeat:'Wöchentlich',series:{id:'serie',ordinal:1,end:'2027-01-15',count:2}};
 await assertSucceeds(setDoc(doc(a,'records','jobs_serie'),base));
 function nextSeries(ordinal){
   const b=writeBatch(w),meta={updatedBy:'worker-uid',updatedEmail:email,updatedAt:serverTimestamp()};
   b.set(doc(w,'records','jobs_serie'),{...base,revision:2,payload:{...base.payload,status:'Erledigt',nextId:'series_serie_2',completedOn:'2027-01-02',completedBy:'Test'},...meta});
   b.set(doc(w,'records','jobs_series_serie_2'),{...base,id:'series_serie_2',payload:{...base.payload,id:'series_serie_2',previousId:'serie',date:'2027-01-09',series:{...base.payload.series,ordinal}},...meta});
   return b.commit();
 }
 await assertFails(nextSeries(3));
 await assertSucceeds(nextSeries(2));
 // New planned series: a worker may only consume the exact next authorized window.
 const wfSeries={...assignment('planned_series'),title:'Serienauftrag',site:{address:'Einsatzweg 2',postal:'12345',city:'Berlin'},series:{id:'planned_series',ordinal:1,repeat:'Wöchentlich',slots:[{days:['2027-01-02']},{days:['2027-01-09']}]}};
 await assertSucceeds(setDoc(doc(a,'workflows','planned_series'),wfSeries));
 const workerMeta={revision:2,updatedBy:'worker-uid',updatedEmail:email,updatedAt:serverTimestamp()};
 const wfDone={...wfSeries,status:'Erledigt',nextId:'wseries_planned_series_2',...workerMeta};
 const wfNext={...wfSeries,id:'wseries_planned_series_2',previousId:'planned_series',nextId:'',date:'2027-01-09',allowedDates:['2027-01-09'],series:{...wfSeries.series,ordinal:2},...workerMeta,revision:1};
 await assertFails(setDoc(doc(w,'workflows','planned_series'),wfDone));
 await assertFails(setDoc(doc(w,'workflows','wseries_planned_series_2'),wfNext));
 await assertFails(setDoc(doc(w,'workflows','planned_series'),{...wfSeries,site:{...wfSeries.site,address:'Falsch'},...workerMeta}));
 const finishSeries=next=>{const batch=writeBatch(w);batch.set(doc(w,'workflows','planned_series'),wfDone);batch.set(doc(w,'workflows','wseries_planned_series_2'),next);return batch.commit();};
 await assertFails(finishSeries({...wfNext,date:'2027-01-10',allowedDates:['2027-01-10']}));
 await assertFails(finishSeries({...wfNext,objectId:'B'}));
 await assertFails(finishSeries({...wfNext,site:{...wfNext.site,address:'Falsch'}}));
 await assertSucceeds(finishSeries(wfNext));
 await assertFails(deleteDoc(doc(a,'workflows','wseries_planned_series_2')));
 await assertSucceeds(setDoc(doc(w,'workflows','wseries_planned_series_2'),{...wfNext,status:'Erledigt',...workerMeta}));
 assert.equal((await getDoc(doc(a,'workflows','wseries_planned_series_2'))).data().date,'2027-01-09');
 console.log('9 planned-series and alternate-site authorization assertions passed.');
 // Own untouched worker visit: archive and restore atomically; other bins remain private.
 const visitId='visit_own_recycle',visitRef=doc(w,'workflows',visitId);
 const visit={...assignment(visitId),kind:'visit',title:'Objektbesuch',category:'Objektbesuch',fixed:false,allowedDates:[],revision:1,updatedBy:'worker-uid',updatedEmail:email,updatedAt:serverTimestamp()};
 await assertSucceeds(setDoc(visitRef,visit));
 const visitSnapshot=(await getDoc(visitRef)).data(),workerBin=doc(w,'recycle_bin','worker_visit_bin');
 const workerTrash={collection:'workflows',sourceId:visitId,snapshot:visitSnapshot,deletedBy:'worker-uid',deletedEmail:email,deletedAt:serverTimestamp()};
 const wrm=writeBatch(w);wrm.set(workerBin,workerTrash);wrm.delete(visitRef);await assertSucceeds(wrm.commit());
 await assertSucceeds(getDoc(workerBin));
 await assertFails(getDoc(doc(db('other-uid',other),'recycle_bin','worker_visit_bin')));
 const wrestore=writeBatch(w);wrestore.set(visitRef,{...visitSnapshot,revision:1,updatedBy:'worker-uid',updatedEmail:email,updatedAt:serverTimestamp()});wrestore.delete(workerBin);await assertSucceeds(wrestore.commit());
 console.log('5 employee undo authorization assertions passed.');
 console.log('10 additional group recovery, uniqueness and series assertions passed.');
 
 await env.withSecurityRulesDisabled(async c=>setDoc(doc(c.firestore(),'members',email),member([])));
 await assertFails(getDoc(doc(w,'records','objects_A')));
 console.log('17 separate Firestore authorization assertions passed in the emulator.');
 }finally{await env.cleanup();}
})().catch(err=>{console.error(err);process.exitCode=1;});
