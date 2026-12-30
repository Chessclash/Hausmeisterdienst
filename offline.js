/* Employee outbox. Only explicitly activated devices retain pending changes.
 * No full cloud snapshot or credentials are stored. Atomic writes and revision
 * checks make retries safe even when the response to a commit was lost. */
(function(root){
'use strict';
const copy=v=>JSON.parse(JSON.stringify(v));
const empty=()=>({seq:0,entries:[]});
const canonical=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
const content=(collection,v)=>{if(!v)return null;if(collection==='records')return {kind:v.kind,id:v.id,payload:v.payload};const {revision,updatedBy,updatedEmail,updatedAt,...p}=v;return p;};
const stamp=v=>v?.updatedAt&&Number.isInteger(v.updatedAt.seconds)?[v.updatedAt.seconds,v.updatedAt.nanoseconds||0]:null;
function item(collection,id,prev,next){return {collection,id,expected:prev?.revision||0,before:canonical(content(collection,prev)),beforeStamp:stamp(prev),target:copy(next)};}
function classify(entry,actual,uid,mail){
 const rev=actual?.revision||0,body=canonical(content(entry.collection,actual));
 if(actual&&rev===entry.expected+1&&actual.updatedBy===uid&&actual.updatedEmail===mail&&body===canonical(entry.target))return 'applied';
 if(rev===entry.expected&&body===entry.before&&(!entry.beforeStamp||canonical(stamp(actual))===canonical(entry.beforeStamp)))return 'ready';
 return 'conflict';
}
function disposition(items,actual,uid,mail){const states=items.map((e,i)=>classify(e,actual[i],uid,mail));return states.every(s=>s==='applied')?'applied':states.every(s=>s==='ready')?'ready':'conflict';}
function operation(items){if(!items.length||items.length>100)throw Error('offlineLimit');return {id:root.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2),items};}
function validateEntries(entries){if(entries.length>80||new TextEncoder().encode(JSON.stringify(entries)).length>25_000_000)throw Error('offlineLimit');return entries;}
let opening;
function db(){if(!opening)opening=new Promise((resolve,reject)=>{if(!root.indexedDB){reject(Error('offlineStorage'));return}const r=root.indexedDB.open('auftrag-objekt-outbox-v1',1);r.onupgradeneeded=()=>{r.result.createObjectStore('outboxes')};r.onsuccess=()=>{const d=r.result;d.onversionchange=()=>{d.close();opening=null};resolve(d)};r.onerror=()=>reject(Error('offlineStorage'));r.onblocked=()=>reject(Error('offlineStorage'));}).catch(e=>{opening=null;throw e});return opening;}
async function read(key){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('outboxes','readonly'),r=t.objectStore('outboxes').get(key);r.onsuccess=()=>resolve(r.result||empty());r.onerror=()=>reject(Error('offlineStorage'));});}
async function replace(key,seq,entries){validateEntries(entries);const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('outboxes','readwrite'),s=t.objectStore('outboxes'),r=s.get(key);let next,problem='offlineStorage';r.onsuccess=()=>{const prior=r.result||empty();if(prior.seq!==seq){problem='offlineOtherTab';t.abort();return}next={seq:seq+1,entries:copy(entries)};s.put(next,key)};t.oncomplete=()=>resolve(next);t.onabort=()=>reject(Error(problem));t.onerror=()=>{};});}
// An operation is atomic; discarding an earlier write with a later dependent
// revision would break the outbox. Independent operations remain untouched.
function canDiscard(entries,id){
 const i=entries.findIndex(o=>o.id===id);if(i<0)return false;
 const keys=new Set(entries[i].items.map(e=>e.collection+'/'+e.id));
 return !entries.slice(i+1).some(o=>o.items.some(e=>keys.has(e.collection+'/'+e.id)));
}
root.OfflineOutbox={canDiscard,read,replace,empty,item,operation,disposition,canonical,validateEntries};
if(typeof module!=='undefined')module.exports=root.OfflineOutbox;
})(typeof window==='undefined'?globalThis:window);
