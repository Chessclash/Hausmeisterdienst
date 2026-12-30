const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'),plain=v=>JSON.parse(JSON.stringify(v));
const me='me@example.test',a='anna@example.test',b='bela@example.test',c='chris@example.test';
function transport({offline=false}={}){
 const docs=new Map(),written=[],store=new Map(),queued=[],transactions=[],fail=new Set(),pending={};
 const O={...require('../offline.js'),replace:async(key,seq,entries)=>{queued.splice(0,queued.length,...plain(entries));return {seq:seq+1,entries};}};
 const F={doc:(db,col,id)=>id,serverTimestamp:()=>({seconds:100}),runTransaction:async(db,fn)=>{const writes=[];await fn({get:async id=>{if(fail.has(id))throw Error('denied');return {exists:()=>docs.has(id),data:()=>docs.get(id)};},set:(id,data)=>writes.push([id,data])});transactions.push(writes.length);for(const [id,d] of writes){docs.set(id,d);written.push(plain(d));}}};
 const window={FIREBASE_CONFIG:{projectId:'test'},OfflineOutbox:O,addEventListener(){}},context={window,document:{getElementById:()=>null},navigator:{onLine:!offline},localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},setTimeout:()=>0,console};
 const src=read('cloud.js').replace('root.Cloud={','root.__setup=(f,off)=>{F=f;current={uid:"actor",email:"'+me+'"};role=off?"member":"admin";chatReady=true;connected=true;queueReady=true;offlineEnabled=off;verifiedAt=Date.now();queueKey="test|actor";};root.__seed=items=>{chatIncoming=[items];remote.set("objects_X",{});};root.Cloud={');
 vm.runInNewContext(src,context);window.__setup(F,offline);return {C:window.Cloud,docs,written,fail,queued,transactions,store,seed:window.__seed};
}
const msg=(id,to)=>({id,kind:'direct',to,objectId:'',jobId:'',urgent:false,text:'Hallo',photos:[]});
test('multi-send writes distinct individual private documents, stops on a denied recipient, retries the same ID without duplicate',async()=>{
 const f=transport();f.fail.add('m2');let out=await f.C.chatSendMany([msg('m1',a),msg('m2',b),msg('m3',c)]);
 assert.deepEqual(plain(out.accepted),['m1']);assert.equal(out.state,'sent');assert.equal(f.written.length,1);assert.equal(f.written[0].to,a);assert.equal(f.written[0].from,me);
 f.fail.clear();out=await f.C.chatSendMany([msg('m1',a),msg('m2',b),msg('m3',c)]);assert.deepEqual(plain(out.accepted),['m1','m2','m3']);assert.equal(f.written.length,3);assert.deepEqual(f.written.map(d=>d.to),[a,b,c]);assert.ok(f.transactions.every(n=>n<=1));
 await assert.rejects(f.C.chatSendMany([msg('m4',a),msg('m5',a)]));await assert.rejects(f.C.chatSendMany([msg('m4',me)]));await assert.rejects(f.C.chatSendMany([{...msg('m4',a),kind:'announcement'}]));assert.equal(f.written.length,3);
});
test('offline multi-send records distinct private messages atomically in durable outbox and deduplicates retry',async()=>{
 const f=transport({offline:true}),messages=[msg('m1',a),msg('m2',b)];let out=await f.C.chatSendMany(messages);
 assert.equal(out.state,'queued');assert.deepEqual(plain(out.accepted),['m1','m2']);assert.equal(f.written.length,0);assert.equal(f.queued.length,2);assert.ok(f.queued.every(op=>op.items.length===1));assert.deepEqual(f.queued.map(op=>op.items[0].target.to),[a,b]);
 await f.C.chatSendMany(messages);assert.equal(f.queued.length,2);
});
test('opening one conversation marks only its incoming messages read, preserving other counts',()=>{
 const f=transport();f.seed([{key:'direct:'+a,stamp:10},{key:'direct:'+a,stamp:15},{key:'direct:'+b,stamp:12},{key:'object:X',stamp:13}]);
 assert.equal(f.C.chatUnread('direct',a),2);f.C.chatMarkThread('direct',a,15);assert.equal(f.C.chatUnread('direct',a),0);assert.equal(f.C.chatUnread('direct',b),1);assert.equal(f.C.chatUnread('object','X'),1);assert.equal(f.C.chatBadge(),2);
 assert.deepEqual(JSON.parse(f.store.get('hm-chat-thread-seen:test|actor')),[['direct:'+a,15]]);
});
function ui({isAdmin=false,language='de'}={}){
 const modal={open:false,addEventListener(){}},snapshots=[],marked=[],calls=[],boxes=[],steps=[],objects=[{id:'X',name:'Objekt X',address:'Musterweg'},{id:'Y',name:'Gesperrtes Objekt'}],contacts=[{mail:me,name:'Ich'},{mail:a,name:'Anna',role:'member'},{mail:b,name:'Bela',role:'lead'},{mail:c,name:'Chris',admin:true}];let handler,update,markup='',form=null,n=0;
 const panel={querySelector:s=>s==='#chat-compose'?form:null,querySelectorAll:s=>s==='[data-chat-recipient]'?boxes:[],set innerHTML(html){markup=html;form=null;boxes.length=0;for(const m of html.matchAll(/data-chat-recipient="([^"]+)"\s*(checked)?/g))boxes.push({dataset:{chatRecipient:m[1]},checked:!!m[2]});if(html.includes('id="chat-compose"')){const text=html.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)?.[1]||'';form={elements:Object.assign([{name:'text'}],{text:{value:text}}),remove(){form=null;}};}},get innerHTML(){return markup}};
 const selection={textContent:0},allBtn={},sendBtn={};
 const document={activeElement:null,addEventListener:(k,fn)=>handler=fn,getElementById:id=>({'chat-panel':panel,'chat-compose':form,'chat-selected':selection,'chat-all':markup.includes('id="chat-all"')?allBtn:null,'chat-send':sendBtn})[id],querySelector:s=>s==='#chat-compose'?form:null};
 const Cloud={canAdmin:()=>isAdmin,currentEmail:()=>me,allowed:id=>id==='X',chatReady:()=>true,chatPending:()=>[],chatUnread:(kind,id)=>id===a?2:0,chatMarkThread:(...args)=>marked.push(args),chatWatch:cb=>{update=cb;window.TeamChat.contacts(contacts);cb(snapshots);return ()=>{};},chatSendMany:async messages=>{calls.push(plain(messages));return steps.shift()?.(messages)||{accepted:messages.map(d=>d.id),state:'sent'};}};
 const window={Cloud,Workflow:{language:()=>language}};vm.runInNewContext(read('nav-icons.js'),{window});vm.runInNewContext(read('chat.js'),{window,document,navigator:{onLine:true},console});
 const api={modal,escape:s=>String(s??'').replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v])),state:()=>({objects,jobs:[]}),mf(){modal.open=true;},uid:()=> 'm'+(++n)};
 window.TeamChat.attach(api);
 const click=(name,value)=>handler({target:{closest:s=>s==='[data-chat-'+name+']'?{dataset:{chatRoom:value,chatThread:value}}:null}});
 const open=()=>window.TeamChat.open(),setText=s=>{form.elements.text.value=s;form.elements.text.oninput();},submit=()=>form.onsubmit({preventDefault(){}}),toggle=id=>{const box=boxes.find(b=>b.dataset.chatRecipient===id);box.checked=!box.checked;box.onchange();};
 return {open,click,setText,submit,toggle,allBtn,sendBtn,steps,calls,marked,markup:()=>markup,push:r=>{snapshots.push(r);if(update)update(snapshots);}};
}
test('inbox identifies actual sender, hides announcements and foreign conversations, opens rooms with proper scope',async()=>{
 const f=ui();f.push({...msg('a1',me),from:a,text:'Hallo Kollegin',updatedAt:{seconds:100}});f.push({...msg('foreign',b),from:c,text:'PRIVATE FOREIGN',updatedAt:{seconds:101}});f.push({id:'ann',kind:'announcement',from:c,text:'OLD ANNOUNCEMENT'});f.open();
 assert.match(f.markup(),/Anna: Hallo Kollegin/);assert.match(f.markup(),/2 ungelesen/);assert.doesNotMatch(f.markup(),/Mitteilungen|OLD ANNOUNCEMENT|PRIVATE FOREIGN/);assert.equal(f.marked.length,0);
 await f.click('thread',a);assert.match(f.markup(),/Anna/);assert.equal(f.marked.length,1);await f.click('back');await f.click('room','object');assert.match(f.markup(),/Objekt X/);assert.doesNotMatch(f.markup(),/Gesperrtes Objekt/);
});
test('recipient checkboxes and select-all send identical text as separate direct messages; partial retry keeps draft and original unsent ID',async()=>{
 const f=ui();f.open();await f.click('new');assert.match(f.markup(),/Jede Person erhält die Nachricht einzeln/);assert.equal(f.sendBtn.disabled,undefined);f.allBtn.onclick();f.setText('Bitte morgen prüfen');assert.match(f.sendBtn.textContent,/3 Personen/);f.steps.push(ms=>({accepted:[ms[0].id],state:'sent',error:'denied'}));await f.submit();
 assert.equal(f.calls[0].length,3);assert.deepEqual(f.calls[0].map(m=>m.to),[a,b,c]);assert.ok(f.calls[0].every(m=>m.text==='Bitte morgen prüfen'&&m.kind==='direct'&&m.objectId===''));
 assert.match(f.markup(),/1 von 3 angenommen/);assert.match(f.markup(),/Bitte morgen prüfen/);await f.submit();assert.deepEqual(f.calls[1].map(m=>m.id),f.calls[0].slice(1).map(m=>m.id));assert.match(f.markup(),/An 2 Personen gesendet/);
});
test('recipient UI translated for English and Darija, and admin uses same interface',async()=>{
 for(const [language,expect] of [['en','New message'],['ary','رسالة جديدة']]){const f=ui({language});f.open();await f.click('new');assert.ok(f.markup().includes(expect));}
 const f=ui({isAdmin:true});f.open();await f.click('room','object');assert.match(f.markup(),/Objekt X/);await f.click('new');assert.match(f.markup(),/Neue Nachricht/);assert.match(f.markup(),/Geschäftsleitung/);
});
test('all main menu icons use one line-based vector style, have no emoji or external dependency',()=>{
 const window={};vm.runInNewContext(read('nav-icons.js'),{window});const keys=['home','calendar','objects','jobs','meters','team','map','materials','email','company','settings','more','chat','profile','report','install'];
 const all=keys.map(k=>window.NavIcons.icon(k));assert.equal(new Set(all).size,keys.length);assert.ok(all.every(s=>s.includes('viewBox="0 0 24 24"')&&s.includes('aria-hidden="true"')&&!s.includes('<image')));
 assert.match(read('app.js'),/navIcon\(k,i\)/);assert.match(read('workflow.js'),/root.NavIcons\?\.icon/);
});
