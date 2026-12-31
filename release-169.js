/* Release 16.9: deterministic new-order identities, safe draft journal and
 * shared object/search/series helpers. No production writes in this module. */
(function(root){
'use strict';
const normalize=v=>String(v??'').trim().normalize('NFKC').toLocaleLowerCase('de').replace(/\s+/g,' ');
const stable=v=>root.OfflineOutbox?.canonical(v)??JSON.stringify(v);
function fingerprint(d){const site=d.site||d;const alternate=!!d.site||d.addressMode==='alternate'||!d.objectId;return stable([normalize(d.title),String(d.objectId||''),normalize(d.assignee),d.mode==='flex'?'flex':'date',d.mode==='flex'?(d.allowedDates||[]).slice().sort():String(d.date||''),alternate?normalize(site.address):'',alternate?normalize(site.postal):'',alternate?normalize(site.city):'']);}
async function orderId(d,prefix='order'){
 const buffer=await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(fingerprint(d)));
 return prefix+'_'+Array.from(new Uint8Array(buffer),v=>v.toString(16).padStart(2,'0')).join('');
}
function duplicate(d,rows){return rows.some(r=>r.id!==d.id&&r.status!=='Erledigt'&&!r.cycleStart&&fingerprint({...r,mode:r.kind==='assignment'&&!r.fixed?'flex':'single'})===fingerprint(d));}
function address(job,object){const alternate=job.addressMode==='alternate'||(!job.addressMode&&object&&['address','postal','city'].some(k=>job[k]&&normalize(job[k])!==normalize(object[k])));
 const source=object&&!alternate?object:job;return Object.fromEntries(['address','postal','city'].map(k=>[k,source[k]||'']));}
function search(rows,query){const q=normalize(query).split(' ').filter(Boolean);return q.length?rows.filter(r=>q.every(t=>normalize(r.search+' '+r.title+' '+r.subtitle).includes(t))).slice(0,100):[];}
function series(raw,validDate){if(!raw||!/^[A-Za-z0-9_-]{1,70}$/.test(raw.id)||!Number.isInteger(raw.ordinal)||raw.ordinal<1||raw.ordinal>999)return null;return {id:raw.id,ordinal:raw.ordinal,end:validDate(raw.end)?raw.end:'',count:Number.isInteger(raw.count)&&raw.count>=raw.ordinal&&raw.count<=999?raw.count:0,...(validDate(raw.anchor)?{anchor:raw.anchor}:{}),...(Number.isInteger(raw.day)&&raw.day>=1&&raw.day<=31?{day:raw.day}:{})};}
function nextSeries(s,date){if(!s)return null;if((s.end&&date>s.end)||(s.count&&s.ordinal>=s.count)||s.ordinal>=999)return false;return {...s,ordinal:s.ordinal+1,...(s.anchor?{anchor:date}:{})};}
// Finite work-planning series: the admin authorizes each exact window once.
 // Nested arrays are not supported by Firestore; use a map per slot.
const dateKey=d=>d.toISOString().slice(0,10);
function shiftDate(date,repeat,step=1,anchorDay){const d=new Date(date+'T00:00:00Z'),day=anchorDay||d.getUTCDate();if(repeat==='Wöchentlich'){d.setUTCDate(d.getUTCDate()+7*step);}else if(repeat==='Monatlich'||repeat==='Jährlich'){d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+step*(repeat==='Monatlich'?1:12));d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));}return dateKey(d);}
function windowFor(date,fixed){if(fixed)return [date];const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return Array.from({length:7},(_,i)=>{const a=new Date(d);a.setUTCDate(a.getUTCDate()+i);return dateKey(a);});}
function workflowSeries({id,date,fixed,repeat,end,count,previous}){
 if(repeat==='Nie')return previous?{...previous,slots:previous.slots.slice(0,previous.ordinal)}:null;
 if(!['Wöchentlich','Monatlich','Jährlich'].includes(repeat)||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Wiederholung und Datum prüfen.');
 const prefix=previous?previous.slots.slice(0,previous.ordinal-1):[],limit=104-prefix.length;
 if(!end&&!count)throw Error('Bitte Enddatum oder Anzahl angeben (maximal 104 Serientermine).');
 if((count&&(!Number.isInteger(count)||count<1||count>limit))||(end&&end<date))throw Error('Seriengrenzen prüfen (maximal 104 Serientermine).');
 const slots=[...prefix];for(let i=0;i<limit;i++){const day=shiftDate(date,repeat,i);if((end&&day>end)||(count&&i>=count))break;slots.push({days:windowFor(day,fixed)});}
 if(slots.length===prefix.length||(!count&&end&&shiftDate(date,repeat,limit)<=end))throw Error('Die Serie überschreitet 104 Termine.');
 return {id:previous?.id||id,ordinal:prefix.length+1,repeat,slots};
}
function workflowNext(data){const s=data.series;if(data.kind!=='assignment'||!s||data.status!=='Erledigt'||data.nextId||s.ordinal>=s.slots.length)return null;
 const allowedDates=s.slots[s.ordinal].days.slice(),id='wseries_'+s.id+'_'+(s.ordinal+1);
 return {...data,id,series:{...s,ordinal:s.ordinal+1},previousId:data.id,nextId:'',status:'Offen',date:data.fixed?allowedDates[0]:'',allowedDates,note:'',photos:[]};
}
function scopedKey(project,uid){return 'draft-169|'+project+'|'+uid;}
async function journalChange(key,fn){const O=root.OfflineOutbox;if(!O||!key)throw Error('draftStorage');for(let n=0;n<4;n++){const q=await O.read(key);try{return await O.replace(key,q.seq,fn(q.entries));}catch(e){if(e.message!=='offlineOtherTab'||n===3)throw e;}}}
const draftAdd=(key,entry)=>journalChange(key,rows=>[...rows,entry]);
const draftRemove=(key,id)=>journalChange(key,rows=>rows.filter(r=>r.id!==id));
const draftRead=key=>root.OfflineOutbox.read(key).then(r=>r.entries);
root.Release169={normalize,fingerprint,orderId,duplicate,address,search,series,nextSeries,shiftDate,windowFor,workflowSeries,workflowNext,scopedKey,draftAdd,draftRemove,draftRead};
if(typeof module!=='undefined')module.exports=root.Release169;
})(typeof window==='undefined'?globalThis:window);
