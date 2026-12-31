const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
// Actual cloud coordinator and render guard, with manually delivered server snapshots.
// Deliberately no Firebase project or production data is used.
function fixture({deny=false,denyPlanner=false}={}){
 const nodes=new Map(),renders=[],events=[],listeners=[],resets=[];
 const node=id=>{if(!nodes.has(id))nodes.set(id,{hidden:true,inert:true,innerHTML:'',open:false,close(){this.open=false;},remove(){},querySelector(){return null;}});return nodes.get(id)};
 const app=node('app'),gate=node('cloud-gate');
 const state=()=>({jobs:[],objects:[],materials:[],meters:[],employees:[],company:{name:'Beispiel'},prefs:{}});
 const window={FIREBASE_CONFIG:{apiKey:'testing',projectId:'testing',authDomain:'testing',appId:'testing'}};
 window.window=window;Object.assign(window,{document:{getElementById:node,body:{classList:{toggle(){}}}},navigator:{onLine:true},localStorage:{getItem(){return null},setItem(){}},console,setTimeout,clearTimeout,app,mapCleanup:null,state:state()});
 window.Workflow={resetSession(){resets.push(true)},language:()=> 'de',renderEmployee(){app.innerHTML='EMPLOYEE';renders.push({kind:'employee',hidden:app.hidden,gateHidden:gate.hidden});}};
 const ctx=vm.createContext(window);
 const sdk={
  collection:(_,name)=>({name}),doc:(_,name,id)=>({name,id}),where:(field,op,value)=>({field,op,value}),query:(col,...filters)=>({...col,filters}),
  getDocFromServer:async ref=>{if(ref.name==='workflow_meta'&&(deny&&ref.id==='access'||denyPlanner&&ref.id==='planner'))throw Object.assign(Error('deny'),{code:'permission-denied'});return {exists:()=>false};},
  getDocsFromServer:async()=>({docs:[]}),setDoc:async()=>{},serverTimestamp:()=>0,
  onSnapshot(ref,options,next,error){const l={ref,next,error,active:true};listeners.push(l);return ()=>{l.active=false;}}};
 const adapter={clear(){window.state=state();window.render();},prefs:()=>({}),normalize:s=>s,set(s){window.state=s;events.push('set');window.render()},refresh(){window.render()},isEditing:()=>false,notify(){}};
 // Test-only injection; leave the shipped cloud API unchanged.
 const source=read('cloud.js').replace('root.Cloud={',`root.__loginTest={setup:(a,f)=>{adapter=a;F=f;db={};auth={};},refreshUser,connected:()=>connected,reloadBlock:(k,v)=>{if(k==='pending')pending=v;if(k==='workflowPending')workflowPending=v;if(k==='draining')draining=v;if(k==='queue')queue=v;if(k==='failure')failure=v;if(k==='queueHold')queueHold=v;}};\nroot.Cloud={`);
 vm.runInContext(source,ctx);
 const appSource=read('app.js'),start=appSource.indexOf('function render(){'),end=appSource.indexOf(' const displayName=',start);
 assert.ok(start>=0&&end>start,'render guard not found');
 vm.runInContext(appSource.slice(start,end)+'app.innerHTML="LEGACY";renders.push({kind:"legacy",hidden:app.hidden});}',vm.createContext(window));
 window.renders=renders;window.__loginTest.setup(adapter,sdk);
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 const user={uid:'employee-uid',email:'worker@example.test',emailVerified:true,getIdToken:async()=>{}};
 const snapshot=(docs=[],fromCache=false)=>({metadata:{fromCache,hasPendingWrites:false},docs});
 const docs=(ref,r)=>r==='records'?(ref.filters?.some(f=>f.field==='kind'&&f.value==='company')||!ref.filters?[{id:'company_profile',data:()=>({kind:'company',id:'profile',payload:{name:'Beispiel'}})}]:[]):[];
 const deliver=(r,fromCache=false)=>{for(const l of listeners.filter(l=>l.active&&l.ref.name===r))l.next(snapshot(docs(l.ref,r),fromCache));};
 const membership=async(role='member',objectIds=['A'])=>{const l=listeners.findLast(l=>l.active&&l.ref.name==='members');assert.ok(l);l.next({...snapshot(),exists:()=>true,data:()=>({role,objectIds,permissions:{jobs:true,meters:true}})});await tick();};
 const signIn=async(role='member',ids=['A'])=>{await window.__loginTest.refreshUser(user);await membership(role,ids)};
 return {window,app,gate,renders,events,resets,listeners,tick,deliver,signIn,membership,user,connected:window.__loginTest.connected,refresh:window.__loginTest.refreshUser};
}
const loading=f=>{assert.equal(f.app.hidden,true);assert.equal(f.app.inert,true);assert.equal(f.gate.hidden,false);assert.equal(f.app.innerHTML,'');assert.equal(f.connected(),false);assert.equal(f.events.length,0);assert.ok(!f.renders.some(v=>v.kind==='legacy'));};
const ready=f=>{assert.equal(f.app.hidden,false);assert.equal(f.app.inert,false);assert.equal(f.gate.hidden,true);assert.equal(f.app.innerHTML,'EMPLOYEE');assert.equal(f.connected(),true);assert.ok(!f.renders.some(v=>v.kind==='legacy'));assert.ok(f.renders[0].hidden,'employee shell rendered before revealing app');};
test('records arrive first: keep gate visible until all employee workflow queries complete',async()=>{
 const f=fixture();await f.signIn();f.deliver('records');loading(f);
 f.deliver('workflows',true);loading(f);f.deliver('workflows');ready(f);assert.equal(f.events.length,1);
});
test('workflow arrives first: do not reveal employee shell before scoped records',async()=>{
 const f=fixture();await f.signIn();f.deliver('workflows');loading(f);
 f.deliver('records',true);loading(f);f.deliver('records');ready(f);assert.equal(f.events.length,1);
});
test('member with no assigned properties reaches employee plan without workflow queries',async()=>{
 const f=fixture();await f.signIn('member',[]);assert.equal(f.listeners.filter(l=>l.active&&l.ref.name==='workflows').length,0);
 f.deliver('records');ready(f);
});
test('denied workflow capability or failed snapshot never exposes legacy shell; retry remains available',async()=>{
 const f=fixture({deny:true});await f.signIn();assert.match(f.gate.innerHTML,/Cloud nicht verfügbar/);assert.match(f.gate.innerHTML,/Erneut versuchen/);loading(f);
 const g=fixture();await g.signIn();g.deliver('records');const listener=g.listeners.find(l=>l.active&&l.ref.name==='workflows');listener.error(Object.assign(Error('denied'),{code:'permission-denied'}));assert.match(g.gate.innerHTML,/Cloud nicht verfügbar/);loading(g);
 // A late snapshot from the stopped scope cannot reveal the UI.
 listener.next({metadata:{fromCache:false,hasPendingWrites:false},docs:[]});loading(g);
});
test('administrator is not blocked by optional workflow loading',async()=>{
 const f=fixture();await f.signIn('admin');f.deliver('records');assert.equal(f.app.hidden,true);f.deliver('private_contacts');assert.equal(f.app.hidden,false);assert.equal(f.app.innerHTML,'LEGACY');assert.equal(f.connected(),true);
});
test('same-account reconnect keeps the current tab; actual logout and new login reset the session',async()=>{
 const f=fixture();await f.signIn();f.deliver('records');f.deliver('workflows');ready(f);assert.equal(f.resets.length,1);
 await f.refresh(f.user);await f.membership();assert.equal(f.resets.length,1);
 await f.refresh(null);assert.equal(f.app.hidden,true);assert.equal(f.resets.length,2);
 await f.signIn();assert.equal(f.resets.length,3);f.deliver('records');f.deliver('workflows');ready(f);
});

test('update restart guard blocks writes, unsynced outbox, recovery and dialogs',async()=>{
 const f=fixture(),guard=f.window.Cloud.canReloadForUpdate,block=f.window.__loginTest.reloadBlock;
 await f.signIn();assert.equal(guard(),false);f.deliver('records');f.deliver('workflows');ready(f);assert.equal(guard(),true);
 for(const k of ['pending','workflowPending','draining','queueHold','failure']){block(k,true);assert.equal(guard(),false,k);block(k,false);assert.equal(guard(),true,k);}
 block('queue',{entries:[{}]});assert.equal(guard(),false);block('queue',{entries:[]});assert.equal(guard(),true);
 f.window.document.getElementById('modal').open=true;assert.equal(guard(),false);
});

test('new capability listens only for own route and visits within each authorized object; old rules keep existing session usable',async()=>{
 const f=fixture();await f.signIn('member',['A']);const q=f.listeners.filter(l=>l.active&&l.ref.name==='workflows').map(l=>l.ref.filters);
 const get=kind=>q.find(filters=>filters.some(x=>x.field==='kind'&&x.value===kind));
 assert.deepEqual(Array.from(get('route'),x=>[x.field,x.value]),[['kind','route'],['assignee','worker@example.test']]);
 assert.deepEqual(Array.from(get('visit'),x=>[x.field,x.value]),[['kind','visit'],['objectId','A'],['assignee','worker@example.test']]);
 f.deliver('records');f.deliver('workflows');ready(f);assert.equal(f.window.Cloud.plannerReady(),true);
 const old=fixture({denyPlanner:true});await old.signIn();old.deliver('records');old.deliver('workflows');ready(old);
 assert.equal(old.window.Cloud.plannerReady(),false);
 assert.equal(old.listeners.filter(l=>l.ref.name==='workflows'&&l.ref.filters.some(x=>x.value==='route'||x.value==='visit')).length,0);
});
