'use strict';
const app=document.querySelector('#app'),modal=document.querySelector('#modal'),toastEl=document.querySelector('#toast'),STORE='hausmeister-pro-2';
const $=s=>document.querySelector(s), uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const dt=s=>new Date(s+'T12:00:00'),today=()=>key(new Date()),fmt=(s,opts={weekday:'long',day:'numeric',month:'long'})=>dt(s).toLocaleDateString('de-DE',opts),short=s=>fmt(s,{day:'2-digit',month:'2-digit',year:'numeric'});
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(dt(s))&&key(dt(s))===s;
const cats=['Allgemein','Reinigung','Grünfläche','Winterdienst','Reparatur','Kontrollgang','Müllentsorgung','Wartung','Schadensmeldung','Sonstiges','Grundreinigung','Treppenhausreinigung','Glasreinigung','Zählerablesung','Hausmeisterservice','Außenreinigung'];
function normalizeCats(values,legacy, fallback=[]){
 const source=Array.isArray(values)?values:(typeof legacy==='string'?[legacy]:[]);
 const normalized=[...new Set(source.map(c=>c==='Gartenpflege'||c==='Grünflächenpflege'?'Grünfläche':c).filter(c=>cats.includes(c)))];
 return normalized.length?normalized:[...fallback];
}
const jobCats=t=>normalizeCats(t.categories,t.category,['Allgemein']);
const objectCats=o=>normalizeCats(o?.categories,o?.category);

const prios=['Normal','Dringend','Notfall'], statuses=['Offen','In Arbeit','Erledigt'], repeats=['Nie','Wöchentlich','Monatlich','Jährlich'];
const templates={'Treppenhaus reinigen':['Böden fegen und wischen','Handläufe reinigen','Eingangsbereich prüfen'],'Kontrollgang':['Außenbereich kontrollieren','Beleuchtung prüfen','Schäden dokumentieren'],'Winterdienst':['Gehwege räumen','Streugut aufbringen','Gefahrenstellen kontrollieren'],'Gartenpflege':['Rasen / Beete kontrollieren','Wege von Laub befreien','Grünschnitt entsorgen'],'Mülltonnen bereitstellen':['Tonnen hinausstellen','Standort sauber halten'],'Schadensmeldung':['Schaden beschreiben','Foto aufnehmen','Weiteres Vorgehen notieren']};
const cities=[['Berlin',13.405,52.52],['Hamburg',9.99,53.55],['München',11.58,48.14],['Köln',6.96,50.94],['Frankfurt am Main',8.68,50.11],['Stuttgart',9.18,48.78],['Dresden',13.74,51.05],['Leipzig',12.37,51.34],['Bremen',8.8,53.08],['Hannover',9.73,52.37],['Düsseldorf',6.77,51.23],['Kiel',10.12,54.32],['Rostock',12.14,54.09],['Nürnberg',11.08,49.45],['Saarbrücken',6.99,49.24],['Erfurt',11.03,50.98],['Magdeburg',11.63,52.12],['Potsdam',13.06,52.39],['Dortmund',7.46,51.51],['Freiburg im Breisgau',7.85,48],['Essen',7.01,51.46],['Bonn',7.1,50.74],['Mannheim',8.47,49.49],['Karlsruhe',8.4,49],['Aachen',6.08,50.78],['Wiesbaden',8.24,50.08],['Mainz',8.27,50],['Augsburg',10.9,48.37],['Regensburg',12.1,49.02],['Kassel',9.48,51.31],['Lübeck',10.69,53.87],['Osnabrück',8.05,52.28],['Oldenburg',8.21,53.14],['Cottbus',14.33,51.76],['Schwerin',11.41,53.63],['Chemnitz',12.92,50.83],['Jena',11.59,50.93],['Trier',6.64,49.76],['Ulm',9.99,48.4],['Würzburg',9.94,49.79],['Bielefeld',8.53,52.03],['Münster',7.63,51.96]];
const norm=s=>String(s??'').toLocaleLowerCase('de-DE').trim();
const cityFor=s=>cities.find(c=>norm(c[0])===norm(s))||((norm(s)==='frankfurt')?cities.find(c=>c[0]==='Frankfurt am Main'):null);
const companyFields=['name','contact','position','street','postal','city','country','phone','email','website','tagline'];
const blankCompany=()=>({name:'',contact:'',position:'',street:'',postal:'',city:'',country:'Deutschland',phone:'',email:'',website:'',tagline:'',logo:''});
const blank=()=>({jobs:[],objects:[],materials:[],meters:[],company:blankCompany(),employees:[],privateContacts:{},prefs:{dark:false,name:'',tiles:true}});
let state=blank();

// A rule owns deterministic visit IDs. Pending visits are derived, not written;
// on planning, the existing optimistic Firestore transaction creates that ID once.
const LEGACY_TURNUS_OPTIONS=['Nach Bedarf','Täglich','1x wöchentlich','2x wöchentlich','3x wöchentlich','Alle 14 Tage','1x monatlich','1x jährlich'];
const TURNUS_OPTIONS=[...LEGACY_TURNUS_OPTIONS,'4x wöchentlich','5x wöchentlich','6x wöchentlich','7x wöchentlich','2x monatlich','Vierteljährlich','Halbjährlich','Einmalig','Feste Anzahl im Zeitraum'];
const expandedTurnus=()=>!window.Cloud?.configured||window.Cloud.objectCenterReady?.()===true;
const turnusCount=f=>/^([1-7])x wöchentlich$/.test(f)?Number(f[0]):f==='2x monatlich'?2:1;
const daysBetween=(a,b)=>Math.round((dt(b)-dt(a))/86400000);
function validTurnusCount(r){return Number.isInteger(r.count)&&r.count>=1&&r.count<=99&&validDate(r.end)&&r.end>=r.start&&r.count<=daysBetween(r.start,r.end)+1;}
function frequencyText(r){return r.frequency==='Feste Anzahl im Zeitraum'?r.count+' Einsätze bis '+short(r.end):r.frequency;}

function cleanTurnus(raw,categories){
 if(!Array.isArray(raw))return [];
 const result=[],used=new Set();
 for(const r of raw){if(!r||!categories.includes(r.category)||used.has(r.category)||!TURNUS_OPTIONS.slice(1).includes(r.frequency)||!validDate(r.start)||!/^[-A-Za-z0-9_]{1,60}$/.test(r.id))continue;if(r.frequency==='Feste Anzahl im Zeitraum'&&!validTurnusCount(r))continue;used.add(r.category);result.push({id:r.id,category:r.category,frequency:r.frequency,start:r.start,...(r.separate===true?{separate:true}:{}),...(r.frequency==='Feste Anzahl im Zeitraum'?{count:r.count,end:r.end}:{})});}
 return result;
}
function turnus(o){return cleanTurnus(o.turnus,objectCats(o))}
function turnusPeriods(rule,until){
 const out=[];if(rule.start>until)return out;
 const freq=rule.frequency,x=dt(rule.start),weekly=freq.includes('wöchentlich')||freq==='Alle 14 Tage',step=freq==='Alle 14 Tage'?14:freq==='Täglich'?1:7,count=/^[1-7]x wöchentlich$/.test(freq)?Number(freq[0]):freq==='2x monatlich'?2:1;
 const single=freq==='Einmalig'||freq==='Feste Anzahl im Zeitraum';
 if(single){const n=freq==='Einmalig'?1:rule.count,due=freq==='Einmalig'?rule.start:rule.end;for(let slot=1;slot<=n;slot++)out.push({id:'turnus_'+rule.id+'_'+rule.start.replace(/-/g,'')+'_'+slot,start:rule.start,due,slot,count:n});return out;}
 const months=['1x monatlich','2x monatlich'].includes(freq)?1:freq==='Vierteljährlich'?3:freq==='Halbjährlich'?6:freq==='1x jährlich'?12:0;
 let period=weekly?startOfWeek(rule.start):months?key(new Date(x.getFullYear(),Math.floor(x.getMonth()/months)*months,1,12)):rule.start;
 while(period<=until){
  let d=dt(period),next=months?key(new Date(d.getFullYear(),d.getMonth()+months,1,12)):plusDay(period,step),start=period<rule.start?rule.start:period;
  const due=plusDay(next,-1),n=Math.min(count,Math.round((dt(due)-dt(start))/86400000)+1);
  for(let slot=1;slot<=n;slot++)out.push({id:'turnus_'+rule.id+'_'+period.replace(/-/g,'')+'_'+slot,start,due,slot,count:n});
  if(next<=period)break;period=next;
 }
 return out;
}
function dueVisits(until=plusDay(weekStart,6)){
 const known=new Set(state.jobs.map(t=>t.id)),out=[];
 for(const o of state.objects)if(!o.archivedAt)for(const r of turnus(o))for(const p of turnusPeriods(r,until))if(!known.has(p.id)&&(!o.contractStart||p.due>=o.contractStart))out.push({...p,ruleStart:p.start,start:o.contractStart&&p.start<o.contractStart?o.contractStart:p.start,separate:r.separate===true,objectId:o.id,title:o.name+' – '+r.category,category:r.category,frequency:r.frequency,object:o});
 return out.sort((a,b)=>a.due.localeCompare(b.due)||a.title.localeCompare(b.title,'de')||a.slot-b.slot);
}
function getDueVisit(id){return dueVisits().find(p=>p.id===id)}
// Bundle compatible unscheduled services at the same object. Each rule occurrence
// keeps its original deterministic ID; a group never contains two of one category.
function bundleDueVisits(visits){
 const groups=[],byObject=new Map();
 const sorted=[...visits].sort((a,b)=>a.due.localeCompare(b.due)||a.start.localeCompare(b.start)||a.slot-b.slot||a.category.localeCompare(b.category,'de')||a.id.localeCompare(b.id));
 for(const p of sorted){
  const list=byObject.get(p.objectId)||[];
  // Prefer the matching slot and time window; otherwise use any compatible group.
  const compatible=g=>!p.separate&&!g.members.some(m=>m.separate||m.category===p.category)&&g.start<=p.due&&p.start<=g.due;
  let g=list.find(g=>compatible(g)&&g.members.some(m=>m.slot===p.slot&&m.start===p.start&&m.due===p.due))||list.find(compatible);
  if(g){g.members.push(p);g.start=g.start>p.start?g.start:p.start;g.due=g.due<p.due?g.due:p.due;}
  else{g={id:p.id,objectId:p.objectId,object:p.object,title:p.object.name,start:p.start,due:p.due,members:[p]};list.push(g);groups.push(g);byObject.set(p.objectId,list);}
 }
 return groups.sort((a,b)=>a.due.localeCompare(b.due)||a.title.localeCompare(b.title,'de')||a.id.localeCompare(b.id));
}
function dueBundles(until=plusDay(weekStart,6)){return bundleDueVisits(dueVisits(until))}
function getDueBundle(id){return dueBundles().find(g=>g.id===id)}
const sameMembers=(a,b)=>a.length===b.length&&a.every(x=>b.some(y=>x.id===y.id));
const bundleLabel=members=>[...new Set(members.flatMap(t=>t.category?[t.category]:jobCats(t)))].join(' · ');
function checkVisitDate(start,due,date){
 if(!validDate(date))return false;
 if(start&&date<start){notify('Dieser Einsatz beginnt frühestens am '+short(start)+'.');return false;}
 if(due&&date>due&&window.Cloud?.workflowReady?.()&&!Cloud.canAdmin()){notify('Der Turnus ist überfällig. Bitte die Geschäftsleitung um einen neuen Termin bitten.');return false;}
 if(due&&date>due&&!confirm('Dieser Termin liegt nach der ursprünglichen Fälligkeit ('+short(due)+'). Trotzdem einplanen?'))return false;
 return true;
}
function makeTurnusJob(p,o,date,groupId='',assignee=''){
 const selfPlanning=window.Cloud?.workflowReady?.()&&!Cloud.canAdmin();if(selfPlanning)assignee=Cloud.currentEmail().toLowerCase();
 const ruleIndex=turnus(o).findIndex(r=>p.id.startsWith('turnus_'+r.id+'_')&&p.category===r.category);
 return { ...(selfPlanning&&ruleIndex>=0?{ruleIndex}:{}),id:p.id,title:p.title,date,city:o.city,address:o.address,postal:o.postal,objectId:o.id,categories:[p.category],priority:'Normal',status:'Offen',repeat:'Nie',note:'',assignee,checklist:[],photos:[],nextId:'',lat:o?.lat??null,lon:o?.lon??null,cycleStart:p.ruleStart||p.start,cycleDue:p.due,completedOn:'',completedBy:'',...(groupId?{visitGroup:groupId}:{})};
}
function planDueVisit(p,date,assignee=''){
 if(!p||!checkVisitDate(p.start,p.due,date))return false;
 const current=getDueVisit(p.id),o=getObj(p.objectId);
 if(window.Cloud?.workflowReady?.()&&!Cloud.canAdmin()&&state.jobs.some(t=>t.objectId===p.objectId&&t.date===date&&t.cycleStart&&jobCats(t).includes(p.category))){notify('Diese Leistung ist an diesem Tag bereits eingeplant.');return false;}
 if(!current||!o||getJob(p.id)){notify('Dieser Einsatz wurde bereits eingeplant oder geändert. Bitte Planung aktualisieren.');return false;}
 state.jobs.push(makeTurnusJob(current,o,date,'',assignee));
 selection=date;month=dt(date);weekStart=startOfWeek(date);commit('Turnus-Einsatz für '+short(date)+' eingeplant.');return true;
}
function planDueBundle(g,date,assignee=''){
 if(!g||!validDate(date))return false;
 const current=getDueBundle(g.id),o=getObj(g.objectId);
 if(!current||!o||!sameMembers(g.members,current.members)){notify('Die fälligen Leistungen haben sich geändert. Bitte Planung aktualisieren.');return false;}
 if(!checkVisitDate(current.start,current.due,date))return false;
 if(window.Cloud?.workflowReady?.()&&!Cloud.canAdmin()&&current.members.some(p=>state.jobs.some(t=>t.objectId===p.objectId&&t.date===date&&t.cycleStart&&jobCats(t).includes(p.category)))){notify('Diese Leistung ist an diesem Tag bereits eingeplant. Bitte einen anderen Tag wählen.');return false;}
 if(current.members.some(p=>getJob(p.id))){notify('Ein Teil dieses Einsatzes wurde bereits eingeplant. Bitte aktualisieren.');return false;}
 // All underlying records are created together by the existing Firestore transaction.
 const groupId=current.members.length>1?'visit_'+current.id:'';
 state.jobs.push(...current.members.map(p=>makeTurnusJob(p,o,date,groupId,assignee)));
 selection=date;month=dt(date);weekStart=startOfWeek(date);commit((current.members.length>1?'Gebündelter ':'')+'Einsatz für '+short(date)+' eingeplant.');return true;
}
function validVisitGroup(x){return typeof x==='string'&&/^visit_turnus_[A-Za-z0-9_-]{1,93}$/.test(x)}
function groupedJobs(items){
 const groups=[],map=new Map();
 for(const t of items){
  // Separate by date, object and assignee as a safety net. Historic individual
  // jobs (no group ID) and explicitly split services stay individual.
  const gkey=validVisitGroup(t.visitGroup)&&t.cycleStart&&t.objectId?JSON.stringify([t.visitGroup,t.objectId,t.date,t.assignee||'']):null;
  if(gkey&&map.has(gkey))map.get(gkey).members.push(t);
  else{const g={id:t.id,members:[t],date:t.date};groups.push(g);if(gkey)map.set(gkey,g);}
 }
 for(const g of groups){
  const t=g.members[0];g.id=t.id;g.title=g.members.length>1?(getObj(t.objectId)?.name||t.title):t.title;
  g.objectId=t.objectId;g.assignee=t.assignee;g.done=g.members.filter(x=>x.status==='Erledigt').length;
  g.status=g.done===g.members.length?'Erledigt':g.done||g.members.some(x=>x.status==='In Arbeit')?'In Arbeit':'Offen';
  g.priority=g.members.filter(x=>x.status!=='Erledigt').reduce((p,x)=>prios.indexOf(x.priority)>prios.indexOf(p)?x.priority:p,'Normal');
  g.overdue=g.members.some(late);g.due=g.members.filter(x=>x.status!=='Erledigt'&&validDate(x.cycleDue)).map(x=>x.cycleDue).sort()[0]||'';
 }
 return groups.sort(dateSort);
}
function getVisitGroup(id){const t=getJob(id);if(!t)return null;return groupedJobs(state.jobs.filter(x=>x.date===t.date)).find(g=>g.members.some(m=>m.id===id))||null}
function groupProgress(g){return g.done+'/'+g.members.length+' erledigt'}
function visitList(groups,showDate=true){return groups.length?groups.map(g=>g.members.length===1?work(g.members[0],showDate):groupWork(g,showDate)).join(''):empty('Keine Aufträge','Hier erscheinen deine eingetragenen Aufgaben.',btn('＋ Auftrag','new-job','primary'))}
function groupWork(g,showDate){
 return '<article class="workitem '+(g.status==='Erledigt'?'isdone':'')+'"><button class="check '+(g.status==='Erledigt'?'checked':'')+'" data-action="detail-visit" data-id="'+e(g.id)+'" aria-label="Leistungen öffnen">'+(g.status==='Erledigt'?'✓':'')+'</button><div class="workbody" data-action="detail-visit" data-id="'+e(g.id)+'" role="button" tabindex="0"><div class="worktitle">'+e(g.title)+'</div><div class="visit-services">'+e(bundleLabel(g.members))+'</div><div class="details">'+(showDate?'<span>▦ '+e(short(g.date))+'</span>':'')+(g.assignee?'<span>'+e(g.assignee)+'</span>':'')+'</div><div class="tags">'+badge(groupProgress(g),statusClass(g.status))+(g.overdue?badge('Überfällig','overdue'):'')+'</div></div>'+btn('⋯','detail-visit','icon small','data-id="'+e(g.id)+'" aria-label="Einsatz öffnen"')+'</article>';
}

function completionName(){return window.Cloud?.configured?(Cloud.currentEmail?.()||''):(state.prefs.name||'Lokal');}
function recordCompletion(t,previous){if(t.status==='Erledigt'){if(previous!=='Erledigt'||!t.completedOn){t.completedOn=today();t.completedBy=completionName();}}else{t.completedOn='';t.completedBy='';}}
function turnusForm(o){const saved=turnus(o),full=expandedTurnus();return '<fieldset class="turnus-fieldset"><legend>Leistungen &amp; Turnus</legend><p class="sub">Je Leistung einen Turnus wählen. Passende Einsätze werden gemeinsam eingeplant.</p>'+(!full?'<p class="notice">Weitere Turnusse werden nach Firebase-Freigabe verfügbar.</p>':'')+'<div id="turnus-empty" class="sub">Wähle mindestens eine Leistung.</div>'+cats.map((c,i)=>{const r=saved.find(r=>r.category===c),active=objectCats(o).includes(c);return '<div class="turnus-rule" data-turnus-row="'+i+'" '+(active?'':'hidden')+'><strong>'+e(c)+'</strong><div class="turnus-inputs"><label>Turnus<select class="field" name="turnus_'+i+'">'+opts(full?TURNUS_OPTIONS:[...new Set([...LEGACY_TURNUS_OPTIONS,...(r&&!LEGACY_TURNUS_OPTIONS.includes(r.frequency)?[r.frequency]:[])])],r?.frequency||'Nach Bedarf')+'</select></label><label>Startdatum<input class="field" type="date" name="turnus_start_'+i+'" value="'+e(r?.start||o.contractStart||today())+'" required></label></div><div class="turnus-inputs" data-count-row hidden><label>Anzahl (1–99)<input type="number" min="1" max="99" step="1" class="field" name="turnus_count_'+i+'" value="'+e(r?.count||'')+'" required></label><label>Bis<input type="date" class="field" name="turnus_end_'+i+'" value="'+e(r?.end||'')+'" required></label></div><label class="checkboxrow"><input type="checkbox" name="turnus_separate_'+i+'" '+(r?.separate?'checked':'')+'> Separater Einsatz (Ausnahme)</label></div>'}).join('')+'<p class="sub" id="turnus-preview" aria-live="polite"></p></fieldset>'}
function bindTurnusForm(f){const update=()=>{const chosen=selectedCats(f),counts=[],separate=[];f.querySelectorAll('[data-turnus-row]').forEach(row=>{const i=+row.dataset.turnusRow,active=chosen.includes(cats[i]),sel=f.elements['turnus_'+i],date=f.elements['turnus_start_'+i],count=f.elements['turnus_count_'+i],end=f.elements['turnus_end_'+i],sep=f.elements['turnus_separate_'+i],fixed=sel.value==='Feste Anzahl im Zeitraum';row.hidden=!active;sel.disabled=!active;date.disabled=!active||sel.value==='Nach Bedarf';count.disabled=end.disabled=!active||!fixed;row.querySelector('[data-count-row]').hidden=!fixed;sep.disabled=!active||sel.value==='Nach Bedarf';if(active&&/^[1-7]x wöchentlich$/.test(sel.value))(sep.checked?separate:counts).push(Number(sel.value[0]));});f.querySelector('#turnus-empty').hidden=!!chosen.length;const n=(counts.length?Math.max(...counts):0)+separate.reduce((a,b)=>a+b,0);f.querySelector('#turnus-preview').textContent=n?'Wöchentliche Turnusse: bei gemeinsamer Planung möglichst '+n+' Objektbesuche pro Woche. Weitere Turnusse kommen nach Fälligkeit hinzu.':'';};f.addEventListener('change',update);update();}
function readTurnus(f,o,selected){const old=turnus(o),result=[];for(const c of selected){const i=cats.indexOf(c),frequency=f.elements['turnus_'+i].value,start=f.elements['turnus_start_'+i].value,separate=f.elements['turnus_separate_'+i]?.checked===true,count=Number(f.elements['turnus_count_'+i]?.value),end=f.elements['turnus_end_'+i]?.value;if(frequency==='Nach Bedarf')continue;if(!validDate(start)||!TURNUS_OPTIONS.includes(frequency)||(!expandedTurnus()&&!LEGACY_TURNUS_OPTIONS.includes(frequency)&&!old.some(r=>r.category===c&&r.frequency===frequency)))throw Error('Bitte gültigen, freigeschalteten Turnus und Startdatum wählen.');if(validDate(f.elements.contractStart?.value)&&start<f.elements.contractStart.value)throw Error('Der Turnus darf nicht vor dem Vertragsbeginn starten.');if(frequency==='Feste Anzahl im Zeitraum'&&!validTurnusCount({start,end,count}))throw Error('Anzahl 1–99 und gültigen Zeitraum mit ausreichend Tagen angeben.');const existing=old.find(r=>r.category===c&&r.frequency===frequency&&r.start===start&&(frequency!=='Feste Anzahl im Zeitraum'||r.count===count&&r.end===end));if(!existing&&start<plusDay(today(),-366))throw Error('Das Startdatum eines neuen Turnus darf höchstens ein Jahr zurückliegen.');result.push({id:existing?.id||uid(),category:c,frequency,start,...(separate?{separate:true}:{}),...(frequency==='Feste Anzahl im Zeitraum'?{count,end}:{})});}
 if(old.some(r=>!result.some(n=>n.id===r.id))&&!confirm('Turnus dauerhaft ändern? Noch nicht eingeplante Einsätze des bisherigen Turnus entfallen. Bereits geplante und erledigte Aufträge bleiben bestehen.'))return null;
 return result;}
function turnusSummary(o){const rules=turnus(o);return objectCats(o).length?'<div class="turnus-summary">'+objectCats(o).map(c=>{const r=rules.find(r=>r.category===c);return '<div><strong>'+e(c)+'</strong><span>'+e(r?frequencyText(r)+(r.separate?' · Separat':''):'Nach Bedarf')+'</span></div>'}).join('')+'</div>':''}
function duePool(days,items){const pending=dueBundles(days[6]),latePending=pending.filter(p=>p.due<today()).length,done=items.filter(t=>t.status==='Erledigt').length;
 const card=p=>{const multi=p.members.length>1,slot=p.members.reduce((a,m)=>m.count>a.count?m:a,p.members[0]);return '<article class="week-pool-tile due-visit '+(p.due<today()?'due-overdue':'')+'" data-drag-type="turnus-bundle" data-drag-id="'+e(p.id)+'"><div class="week-tile-name"><span class="drag-handle" aria-hidden="true">⠿</span> '+e(p.title)+'</div><div class="visit-services">'+e(bundleLabel(p.members))+'</div><div class="tags">'+(slot.count>1?badge('Einsatz '+slot.slot+'/'+slot.count):'')+(multi?'':badge(slot.frequency))+'</div><p class="sub">'+(p.due<today()?'Überfällig seit ':'Fällig bis ')+e(short(p.due))+'</p>'+btn('Einplanen','week-plan-bundle','small primary','data-id="'+e(p.id)+'"')+(multi?btn('Aufteilen','split-due-bundle','small','data-id="'+e(p.id)+'"'):'')+'</article>'};
 const oldOpen=groupedJobs(state.jobs.filter(t=>t.date<days[0]&&t.date<today())).filter(g=>g.status!=='Erledigt');
 const laterOverdue=groupedJobs(state.jobs.filter(t=>t.date>days[6])).filter(g=>g.overdue);
 const missed=[...oldOpen,...laterOverdue].map(g=>'<article class="week-pool-tile due-overdue" data-drag-type="'+(g.members.length>1?'visit-group':'job')+'" data-drag-id="'+e(g.id)+'"><div class="week-tile-name"><span class="drag-handle" aria-hidden="true">⠿</span> '+e(g.title)+'</div>'+(g.members.length>1?'<div class="visit-services">'+e(bundleLabel(g.members))+'</div>':'')+'<p class="sub">Überfällig · geplant '+e(short(g.date))+'</p>'+btn(g.members.length>1?'Öffnen':'Verschieben',g.members.length>1?'detail-visit':'week-move-job','small','data-id="'+e(g.id)+'"')+'</article>').join('');
 const overdueCount=latePending+oldOpen.length+laterOverdue.length+items.filter(t=>t.overdue).length;
 return '<div class="turnus-overview"><div class="turnus-counts"><div><strong>'+pending.length+'</strong><span>Noch einzuplanen</span></div><div><strong>'+items.filter(t=>t.status!=='Erledigt').length+'</strong><span>Eingeplant / offen</span></div><div><strong>'+done+'</strong><span>Erledigt</span></div><div class="'+(overdueCount?'count-warning':'')+'"><strong>'+overdueCount+'</strong><span>Überfällig</span></div></div><div class="week-pool-head"><strong>Noch einzuplanende Turnus-Einsätze ('+pending.length+')</strong>'+btn('＋ Objekt','new-object','small')+'</div><div class="week-pool due-pool">'+(pending.length?pending.map(card).join(''):'<p class="muted">✓ Keine fälligen Turnus-Einsätze für diesen Zeitraum offen.</p>')+'</div>'+(missed?'<div class="week-pool-head"><strong>Überfällige Aufträge außerhalb dieser Woche ('+(oldOpen.length+laterOverdue.length)+')</strong></div><div class="week-pool">'+missed+'</div>':'')+'</div>';
}

function sanitize(raw){
 if(!raw||typeof raw!=='object'||!Array.isArray(raw.jobs)||!Array.isArray(raw.objects)||!Array.isArray(raw.materials)||!Array.isArray(raw.meters))throw Error('Keine gültige Auftrag-/Objekt-Sicherung.');
 const str=x=>String(x??'').slice(0,10000), id=x=>/^[\w-]{1,100}$/.test(String(x))?String(x):uid(), photos=x=>Array.isArray(x)?x.filter(p=>typeof p==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p)&&p.length<1800000).slice(0,4):[];
 const jobs=raw.jobs.filter(t=>t&&validDate(t.date)&&String(t.title??'').trim()).slice(0,5000).map(t=>({id:id(t.id),title:str(t.title),date:t.date,city:str(t.city),address:str(t.address),postal:str(t.postal),objectId:str(t.objectId),...(['object','alternate'].includes(t.addressMode)?{addressMode:t.addressMode}:{}),...(window.Release169?.series(t.series,validDate)?{series:Release169.series(t.series,validDate)}:{}),categories:jobCats(t),priority:prios.includes(t.priority)?t.priority:'Normal',status:statuses.includes(t.status)?t.status:'Offen',repeat:repeats.includes(t.repeat)?t.repeat:'Nie',note:str(t.note),assignee:str(t.assignee),checklist:Array.isArray(t.checklist)?t.checklist.slice(0,100).map(c=>({text:str(c?.text),done:!!c?.done})).filter(c=>c.text):[],photos:photos(t.photos),nextId:str(t.nextId),...(/^[A-Za-z0-9_-]{1,100}$/.test(String(t.previousId||''))?{previousId:t.previousId}:{}),...(validDate(t.cycleStart)&&validDate(t.cycleDue)?{cycleStart:t.cycleStart,cycleDue:t.cycleDue}:{}),...(validDate(t.completedOn)?{completedOn:t.completedOn,completedBy:str(t.completedBy).slice(0,200)}:{}),...(validVisitGroup(t.visitGroup)&&validDate(t.cycleStart)&&validDate(t.cycleDue)?{visitGroup:t.visitGroup}:{}),...(Number.isInteger(t.ruleIndex)&&t.ruleIndex>=0&&t.ruleIndex<100?{ruleIndex:t.ruleIndex}:{}),lat:(t.lat!==null&&t.lat!==''&&Number.isFinite(+t.lat)&&+t.lat>=47&&+t.lat<=56)?+t.lat:null,lon:(t.lon!==null&&t.lon!==''&&Number.isFinite(+t.lon)&&+t.lon>=5&&+t.lon<=16)?+t.lon:null}));
 const objects=raw.objects.filter(o=>o&&String(o.name??'').trim()).slice(0,2000).map(o=>({id:id(o.id),name:str(o.name),...(validDate(o.archivedAt)?{archivedAt:o.archivedAt}:{}),categories:objectCats(o),...(typeof o.customer==='string'?{customer:str(o.customer)}:{}),...(validDate(o.contractStart)?{contractStart:o.contractStart}:{}),...(Array.isArray(o.turnus)?{turnus:cleanTurnus(o.turnus,objectCats(o))}:{}),city:str(o.city),address:str(o.address),postal:str(o.postal),contact:str(o.contact),phone:str(o.phone),email:str(o.email),...Object.fromEntries(['emailGeneral','emailTechnical','emailMeters'].filter(k=>typeof o[k]==='string').map(k=>[k,str(o[k]).slice(0,254)])),note:str(o.note),lat:(o.lat!==null&&o.lat!==''&&Number.isFinite(+o.lat)&&+o.lat>=47&&+o.lat<=56)?+o.lat:null,lon:(o.lon!==null&&o.lon!==''&&Number.isFinite(+o.lon)&&+o.lon>=5&&+o.lon<=16)?+o.lon:null}));
 const materials=raw.materials.filter(m=>m&&String(m.name??'').trim()).slice(0,2000).map(m=>({id:id(m.id),name:str(m.name),qty:Math.max(0,Number(m.qty)||0),unit:str(m.unit),min:Math.max(0,Number(m.min)||0),note:str(m.note)}));
 const meters=raw.meters.filter(m=>m&&validDate(m.date)).slice(0,5000).map(m=>({id:id(m.id),name:str(m.name),objectId:str(m.objectId),kind:str(m.kind),value:Math.max(0,Number(m.value)||0),unit:str(m.unit),date:m.date,note:str(m.note),photos:photos(m.photos),...(/^\d{4}-(0[1-9]|1[0-2])$/.test(String(m.period||''))?{period:m.period}:{}),...(/^[\w-]{1,100}$/.test(String(m.meterKey||''))?{meterKey:m.meterKey}:{}),...Object.fromEntries(['owner','location','serial','previousSerial','register'].filter(k=>typeof m[k]==='string').map(k=>[k,str(m[k]).slice(0,200)])),...(m.dateUnknown===true?{dateUnknown:true}:{}),...(m.isDefinition===true?{isDefinition:true}:{}) ,...(m.isDefinition===true&&m.readingRemoved===true?{readingRemoved:true}:{})}));
 const company={...blankCompany()};for(const k of companyFields){if(raw.company&&typeof raw.company[k]==='string')company[k]=str(raw.company[k]).slice(0,200)}
 company.logo=photos([raw.company?.logo])[0]||'';
 if(typeof raw.company?.emailSignature==='string'&&raw.company.emailSignature.trim())company.emailSignature=raw.company.emailSignature.trim().slice(0,2000);
 const employees=Array.isArray(raw.employees)?raw.employees.filter(x=>x&&String(x.name??'').trim()).slice(0,500).map(x=>({id:id(x.id),name:str(x.name).slice(0,120),email:str(x.email).slice(0,200),position:str(x.position).slice(0,100),phone:str(x.phone).slice(0,80),invitedAt:validDate(x.invitedAt)?x.invitedAt:''})):[];
 const privateContacts=Object.fromEntries(Object.entries(raw.privateContacts||{}).filter(([id,v])=>/^[A-Za-z0-9_-]{1,100}$/.test(id)&&typeof v==='string').map(([id,v])=>[id,str(v).slice(0,254)]));
 return {jobs,objects,materials,meters,company,employees,privateContacts,prefs:{dark:!!raw.prefs?.dark,name:str(raw.prefs?.name),tiles:raw.prefs?.tiles!==false}};
}
try{const saved=localStorage.getItem(STORE);if(saved)state=sanitize(JSON.parse(saved));else{let old=JSON.parse(localStorage.getItem('hmpro_tasks')||'[]');if(Array.isArray(old)&&old.length)state=sanitize({...blank(),jobs:old.map(t=>({...t,id:String(t.id),status:t.done?'Erledigt':'Offen'}))});}}catch(err){console.warn(err);}
let page='home',weekStart=startOfWeek(today()),selection=today(),month=dt(today()),calView='week',filters={q:'',status:'all',cat:'all',priority:'all'},mapFilter={type:'all',date:'all',city:'all',status:'all',cat:'all',object:'all'},mapCenter={lon:10.4,lat:51.1,z:5},chosenMapJob=null,placing=null,mapLocation=null,mapLocationBusy=false,mapCleanup=null,toastTimer,modalCancel=null;
function persist(message=''){if(window.Cloud?.configured)return Cloud.write(state,message);try{localStorage.setItem(STORE,JSON.stringify(state));return true;}catch(err){notify('Speicher voll oder gesperrt. Bitte Daten sichern. Änderungen können beim Neuladen verloren gehen.',6000);return false;}}
function notify(msg,ms=2800){if(window.Cloud?.isPending?.())msg=L('Synchronisierung läuft …');toastEl.textContent=L(msg);toastEl.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toastEl.classList.remove('show'),ms)}
function commit(msg){let ok=persist(msg);render();if(ok&&msg&&!window.Cloud?.isPending?.())notify(msg)}
function dateSort(a,b){return a.date.localeCompare(b.date)||a.title.localeCompare(b.title,'de')}
const getJob=id=>state.jobs.find(t=>t.id===id),getObj=id=>state.objects.find(o=>o.id===id);
const late=t=>t.status!=='Erledigt'&&(t.date<today()||(validDate(t.cycleDue)&&t.cycleDue<today()));
const priorityClass=p=>p==='Notfall'?'critical':p==='Dringend'?'high':'normal';
const statusClass=s=>s==='Erledigt'?'done':s==='In Arbeit'?'progress':'normal';
const catIcon=c=>({'Reinigung':'✦','Gartenpflege':'❋','Winterdienst':'❄','Reparatur':'⚒','Kontrollgang':'✓','Müllentsorgung':'▤','Wartung':'⚙','Schadensmeldung':'!'}[c]||'▣');
const categoryBadges=xs=>xs.map(c=>badge(c,c==='Grünfläche'?'done':'normal')).join('');
const badge=(s,c='normal')=>'<span class="badge '+c+'">'+e(s)+'</span>';
const nav=[['home','⌂','Übersicht'],['calendar','▦','Kalender'],['objects','▥','Objekte'],['jobs','☷','Aufträge'],['meters','◴','Zählerstände'],['team','▤','Meldungen'],['map','◎','Karte'],['materials','▧','Material'],['email','✉','E-Mail'],['company','▣','Unternehmen'],['settings','⚙','Einstellungen']];
const navIcon=(key,fallback='')=>window.NavIcons?.icon(key)||fallback;
const mobileNavKeys=['home','calendar','objects','jobs','team'];
const adminPrimaryNav=['home','calendar','objects','jobs','meters','team'];
function adminNavButton([k,i,l]){return '<button data-nav="'+k+'" class="'+(page===k?'current':'')+'" '+(page===k?'aria-current="page"':'')+'><span class="ico" aria-hidden="true">'+navIcon(k,i)+'</span>'+l+'</button>';}
function adminNavigation(){return nav.filter(n=>adminPrimaryNav.includes(n[0])).map(adminNavButton).join('')+'<details class="admin-more-nav" '+(!adminPrimaryNav.includes(page)?'open':'')+'><summary>Weitere Bereiche</summary>'+nav.filter(n=>!adminPrimaryNav.includes(n[0])).map(adminNavButton).join('')+'</details>';}

let installPrompt=null;
window.addEventListener('beforeinstallprompt',ev=>{ev.preventDefault();installPrompt=ev;});
window.addEventListener('appinstalled',()=>{installPrompt=null;notify('App installiert.');});
function mobileMenu(){
 mf('Weitere Bereiche','<nav class="mobile-menu-grid" aria-label="Weitere Bereiche">'+nav.filter(([k])=>!mobileNavKeys.includes(k)).map(([k,i,l])=>'<button type="button" class="menu-tile '+(page===k?'selected':'')+'" data-nav="'+k+'"><span class="menu-icon" aria-hidden="true">'+navIcon(k,i)+'</span><strong>'+l+'</strong></button>').join('')+'<button type="button" class="menu-tile" data-action="install-app"><span class="menu-icon" aria-hidden="true">'+navIcon('install','＋')+'</span><strong>App installieren</strong></button></nav>');
}
async function installApp(){
 if(matchMedia('(display-mode: standalone)').matches||navigator.standalone){notify('Du nutzt die App bereits im App-Modus.');return;}
 if(installPrompt){const prompt=installPrompt;installPrompt=null;await prompt.prompt();await prompt.userChoice;return;}
 mf('App zum Startbildschirm hinzufügen','<div class="stack install-guide"><div><h3>iPhone / iPad</h3><p>Öffne die App in Safari. Tippe auf Teilen und anschließend auf „Zum Home-Bildschirm“.</p></div><div><h3>Android</h3><p>Öffne die App in Chrome. Tippe im Browsermenü auf „App installieren“ oder „Zum Startbildschirm hinzufügen“, falls angeboten.</p></div><p class="notice">Die App läuft als Web-App. '+(window.Cloud?.configured?'Die Unternehmensdaten sind nach Anmeldung auf anderen Geräten verfügbar.':'Deine Daten bleiben auf diesem Gerät.')+' Sie wird nicht über einen App Store installiert.</p></div>',btn('Verstanden','close-modal','primary'));
}
const btn=(label,action,cl='',attrs='')=>'<button type="button" class="btn '+cl+'" data-action="'+action+'" '+attrs+'>'+label+'</button>';
const heading=(title,sub,action='')=>'<div class="heading"><div><h1>'+title+'</h1><p>'+sub+'</p></div>'+action+'</div>';
function empty(title,body,act=''){return '<div class="empty"><span class="big">＋</span><h3>'+title+'</h3><p>'+body+'</p>'+act+'</div>'}
function work(t,showDate=true){const obj=getObj(t.objectId);return '<article class="workitem '+(t.status==='Erledigt'?'isdone':'')+'"><button class="check '+(t.status==='Erledigt'?'checked':'')+'" data-action="toggle-job" data-id="'+e(t.id)+'" aria-label="'+(t.status==='Erledigt'?'Wieder öffnen':'Als erledigt markieren')+'">'+(t.status==='Erledigt'?'✓':'')+'</button><div class="workbody" data-action="detail-job" data-id="'+e(t.id)+'" role="button" tabindex="0"><div class="worktitle">'+e(t.title)+'</div><div class="details">'+(showDate?'<span>▦ '+e(short(t.date))+'</span>':'')+'<span>⌖ '+e(obj?.name||t.city||'Ohne Ort')+'</span>'+(t.assignee?'<span>'+e(staffName(t.assignee))+'</span>':'')+(window.Cloud?.configured&&Cloud.lastEditor('jobs',t.id)?'<span>Zuletzt: '+e(Cloud.lastEditor('jobs',t.id))+'</span>':'')+'</div><div class="tags">'+categoryBadges(jobCats(t))+badge(t.priority,priorityClass(t.priority))+badge(t.status,statusClass(t.status))+(late(t)?badge('Überfällig','overdue'):'')+(t.repeat!=='Nie'?badge('↻ '+t.repeat):'')+'</div></div>'+btn('⋯','detail-job','icon small','data-id="'+e(t.id)+'" aria-label="Auftrag öffnen"')+'</article>'}
function jobList(items,showDate=true){return items.length?items.map(t=>work(t,showDate)).join(''):empty('Keine Aufträge','Hier erscheinen deine eingetragenen Aufgaben.',btn('＋ Auftrag','new-job','primary'))}
function opts(values,current,first){return (first?'<option value="all">'+e(first)+'</option>':'')+values.map(x=>'<option value="'+e(x)+'" '+(x===current?'selected':'')+'>'+e(x)+'</option>').join('')}
function render(){
 if(mapCleanup){mapCleanup();mapCleanup=null}document.body.classList.toggle('darkmode',state.prefs.dark);
 document.body.classList.toggle('wf-worker',!!(window.Workflow&&window.Cloud?.workflowReady?.()&&!Cloud.canAdmin()));
 if(window.Cloud?.configured&&!Cloud.canAdmin()){
  if(window.Workflow&&Cloud.workflowReady?.()){Workflow.renderEmployee();Cloud.decorate();}
  else app.innerHTML='';
  return;
 }
 const displayName=state.company.name||state.prefs.name||'Auftrag / Objekt';const brandImg=state.company.logo?'<img class="header-logo" src="'+state.company.logo+'" alt="Firmenlogo">':'<span class="header-logo fallback" aria-hidden="true">'+e(displayName.split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()).join(''))+'</span>';
 app.innerHTML='<div class="layout"><aside class="sidebar"><div class="brand"><div class="brandmark" aria-hidden="true">'+navIcon('home','⌂')+'</div><div><strong>Auftrag <span style="color:#f3b84d">/ Objekt</span></strong><small>Objekt &amp; Einsatzplanung</small></div></div><div class="navgroup">'+adminNavigation()+'</div><div class="sidefoot"><b>'+(window.Cloud?.configured?'Gemeinsamer Arbeitsbereich</b>Die Unternehmensdaten werden synchronisiert.':'Lokaler Arbeitsbereich</b>Deine Daten bleiben auf diesem Gerät.')+'</div></aside><div class="workspace"><header class="topbar"><button type="button" class="header-brand" data-nav="company" aria-label="Unternehmensdaten öffnen">'+brandImg+'<div class="header-brand-text"><strong class="mobiletitle">'+e(displayName)+'</strong><div class="date">'+e(fmt(today(),{weekday:'long',day:'numeric',month:'long',year:'numeric'}))+'</div></div></button><div class="right">'+btn('Suchen','global-search','small','aria-label="Global suchen"')+btn('＋ Neu','create-menu','primary','aria-label="Auftrag oder Objekt neu erstellen"')+'</div></header>'+(window.AppRelease?.banner('de')||'')+'<main class="content" id="content"></main></div></div><nav class="mobilebar" aria-label="Hauptnavigation">'+mobileNavKeys.map(k=>nav.find(n=>n[0]===k)).map(([k,i,l])=>'<button data-nav="'+k+'" class="'+(page===k?'current':'')+'" '+(page===k?'aria-current="page"':'')+'><span class="ico" aria-hidden="true">'+navIcon(k,i)+'</span><span>'+ (k==='home'?'Start':l)+'</span></button>').join('')+'<button type="button" data-action="mobile-menu" class="'+(!mobileNavKeys.includes(page)?'current':'')+'"><span class="ico" aria-hidden="true">'+navIcon('more','☰')+'</span><span>Mehr</span></button></nav>';
 const c=$('#content');c.innerHTML=({home:home,calendar:calendar,jobs:jobs,map:mapPage,objects:objects,team:adminTeamPage,materials:materials,meters:meters,email:emailPage,company:companyPage,settings:settings}[page]||home)();
 if(page==='objects')c.querySelector('.object-center')?.classList.toggle('mobile-detail',centerMobile);if(page==='calendar'||page==='home'||page==='meters'||page==='team'||page==='objects')refreshPlannerMembers();if(page==='map')initMap();if(page==='company'){drawBusinessCard();bindCompanyLogo();}if(window.Cloud?.configured)Cloud.decorate();
}
function plusDay(d,n){let x=dt(d);x.setDate(x.getDate()+n);return key(x)}
function startOfWeek(d){return plusDay(d,-((dt(d).getDay()+6)%7))}
let dragItem=null;
function weekVisitTile(g){
 if(g.members.length===1){const t=g.members[0];return '<article class="week-tile '+(t.status==='Erledigt'?'week-done':late(t)||t.priority!=='Normal'?'week-urgent':'')+'" data-drag-type="job" data-drag-id="'+e(t.id)+'"><span class="drag-handle" aria-hidden="true">⠿</span><button class="week-tile-title" type="button" data-action="detail-job" data-id="'+e(t.id)+'">'+e(t.title)+'</button><div class="week-tile-sub">'+e(getObj(t.objectId)?.name&&getObj(t.objectId)?.name!==t.title?getObj(t.objectId).name:t.city||'')+'</div><div class="tags">'+categoryBadges(jobCats(t))+'</div><div class="week-tile-bottom">'+badge(t.status,statusClass(t.status))+(t.cycleDue?'<span class="sub">Fällig bis '+e(short(t.cycleDue))+'</span>':'')+(late(t)?badge('Überfällig','overdue'):'')+(t.completedOn?'<span class="sub">✓ '+e(short(t.completedOn))+(t.completedBy?' · '+e(t.completedBy):'')+'</span>':'')+btn(t.status==='Erledigt'?'Wieder öffnen':'✓ Erledigen','toggle-job','small '+(t.status==='Erledigt'?'':'primary'),'data-id="'+e(t.id)+'"')+(t.status==='Erledigt'?'':btn('Verschieben','week-move-job','small','data-id="'+e(t.id)+'"'))+'</div></article>';}
 const done=g.status==='Erledigt';
 return '<article class="week-tile visit-bundle '+(done?'week-done':g.overdue||g.priority!=='Normal'?'week-urgent':'')+'" data-drag-type="visit-group" data-drag-id="'+e(g.id)+'"><span class="drag-handle" aria-hidden="true">⠿</span><button class="week-tile-title" type="button" data-action="detail-visit" data-id="'+e(g.id)+'">'+e(g.title)+'</button><div class="visit-services">'+e(bundleLabel(g.members))+'</div>'+(g.assignee?'<div class="week-tile-sub">'+e(g.assignee)+'</div>':'')+'<div class="week-tile-bottom">'+badge(groupProgress(g),statusClass(g.status))+(g.overdue?badge('Überfällig','overdue'):'')+btn(done?'Details ansehen':'Leistungen öffnen','detail-visit','small '+(done?'':'primary'),'data-id="'+e(g.id)+'"')+'</div></article>';
}
function weekPlanner(){
 const days=Array.from({length:7},(_,i)=>plusDay(weekStart,i)),items=groupedJobs(state.jobs.filter(t=>t.date>=days[0]&&t.date<=days[6]));
 const manual=state.objects.filter(o=>!o.archivedAt&&(!turnus(o).length||manualCategories(o).length)),pool=manual.length?manual.map(o=>'<article class="week-pool-tile" data-drag-type="object" data-drag-id="'+e(o.id)+'"><div class="week-tile-name"><span class="drag-handle" aria-hidden="true">⠿</span> ▥ '+e(o.name)+'</div><div class="tags">'+categoryBadges(manualCategories(o))+'</div>'+btn('Einplanen','week-plan-object','small','data-id="'+e(o.id)+'"')+'</article>').join(''):'<p class="muted">Keine Leistungen nach Bedarf. Einzelaufträge lassen sich weiterhin über ＋ Neu anlegen.</p>';
 return '<section class="card week-planner"><div class="sectionhead week-heading"><div><h2>Wochenplanung</h2><p class="sub">'+e(fmt(days[0],{day:'numeric',month:'short'}))+' – '+e(fmt(days[6],{day:'numeric',month:'short',year:'numeric'}))+' · '+items.length+' '+(items.length===1?'Einsatz':'Einsätze')+'</p></div><div class="inline">'+btn('‹','week-prev','small','aria-label="Vorherige Woche"')+btn('Diese Woche','week-current','small')+btn('›','week-next','small','aria-label="Nächste Woche"')+'</div></div><div class="week-jump" aria-label="Wochentage">'+days.map((d,i)=>'<button type="button" data-action="week-jump" data-date="'+d+'" class="'+(d===today()?'is-today':'')+'" aria-label="'+e(fmt(d))+' · '+items.filter(t=>t.date===d).length+' Einsätze"><span>'+['Mo','Di','Mi','Do','Fr','Sa','So'][i]+'</span><strong>'+dt(d).getDate()+'</strong><small>'+items.filter(t=>t.date===d).length+'</small></button>').join('')+'</div>'+duePool(days,items)+'<details class="manual-pool"><summary>Leistungen nach Bedarf manuell einplanen ('+manual.length+')</summary><div class="week-pool">'+pool+'</div></details><p class="sub week-instruction"><span class="desktop-hint">Ziehe einen fälligen Einsatz auf einen Wochentag oder verschiebe einen geplanten Einsatz.</span><span class="touch-hint">Tippe auf Einplanen oder Verschieben. Alternativ am Griff ziehen.</span></p><div class="week-scroll"><div class="week-board">'+days.map((d,i)=>{const tasks=items.filter(t=>t.date===d).sort(dateSort);return '<section class="week-day '+(d===today()?'week-today':'')+'" data-drop-date="'+d+'" aria-label="'+e(fmt(d))+'"><div class="week-day-head"><div class="week-day-label">'+['Mo','Di','Mi','Do','Fr','Sa','So'][i]+' <strong>'+e(fmt(d,{day:'2-digit',month:'2-digit'}))+'</strong></div>'+btn('+','week-new-job','small icon','data-date="'+d+'" aria-label="Auftrag am '+e(short(d))+' hinzufügen"')+'</div><div class="week-day-count">'+tasks.length+' '+(tasks.length===1?'Einsatz':'Einsätze')+'</div><div class="week-day-body">'+tasks.map(weekVisitTile).join('')+(tasks.length?'':'<div class="week-empty">Hier ablegen</div>')+'</div></section>'}).join('')+'</div></div></section>'
}
function planObject(o,date,assignee=''){
 if(!o||o.archivedAt||!validDate(date))return;if(o.contractStart&&date<o.contractStart){notify('Der Einsatz liegt vor Vertragsbeginn.');return;}
 const existing=state.jobs.find(t=>t.objectId===o.id&&t.date===date&&t.title===o.name&&t.status!=='Erledigt');
 if(existing){notify('Dieses Objekt ist an diesem Tag bereits eingeplant.');return;}
 state.jobs.push({id:uid(),title:o.name,date,city:o.city,address:o.address,postal:o.postal,objectId:o.id,categories:normalizeCats(manualCategories(o),null,['Allgemein']),priority:'Normal',status:'Offen',repeat:'Nie',note:'',assignee,checklist:[],photos:[],nextId:'',lat:o?.lat??null,lon:o?.lon??null});
 selection=date;month=dt(date);weekStart=startOfWeek(date);commit('Objekt für '+short(date)+' eingeplant.');
}
function manualCategories(o){const scheduled=new Set(turnus(o).map(r=>r.category));return objectCats(o).filter(c=>!scheduled.has(c))}
function moveWeekJob(t,date,assignee=t?.assignee||''){
 if(!t||!validDate(date))return false;
 if(t.status==='Erledigt'){notify('Erledigten Einsatz zuerst wieder öffnen.');return false;}
 if(t.date===date&&t.assignee===assignee){notify('Der Einsatz ist bereits so eingeplant.');return false;}
 if(getObj(t.objectId)?.contractStart&&date<getObj(t.objectId).contractStart){notify('Der Einsatz liegt vor Vertragsbeginn.');return false;}if(!checkVisitDate(t.cycleStart,t.cycleDue,date))return false;
 if(t.series&&t.repeat!=='Nie'&&date>=seriesNextDate(t)){notify('Bitte die Serie bearbeiten, wenn der Termin den Folgetermin erreicht.');return false;}if(t.series&&!t.series.anchor)t.series={...t.series,anchor:t.date,day:Number(t.date.slice(8))};t.date=date;t.assignee=assignee;delete t.visitGroup;selection=date;month=dt(date);weekStart=startOfWeek(date);commit('Einsatz auf '+short(date)+' verschoben.');return true;
}
function moveWeekGroup(g,date,assignee=g?.assignee||''){
 if(!g||!validDate(date))return false;
 const current=getVisitGroup(g.id);
 if(!current||!sameMembers(g.members,current.members)){notify('Der Einsatz hat sich geändert. Bitte aktualisieren.');return false;}
 if(current.done){notify('Bereits erledigte Leistungen bleiben am bisherigen Tag. Bitte offene Leistungen einzeln aufteilen.');return false;}
 if(current.date===date&&current.assignee===assignee){notify('Der Einsatz ist bereits so eingeplant.');return false;}
 const start=current.members.map(t=>t.cycleStart).filter(validDate).sort().at(-1)||'';
 if(getObj(current.objectId)?.contractStart&&date<getObj(current.objectId).contractStart){notify('Der Einsatz liegt vor Vertragsbeginn.');return false;}if(!checkVisitDate(start,current.due,date))return false;
 if(current.members.some(t=>t.series&&t.repeat!=='Nie'&&date>=seriesNextDate(t))){notify('Bitte die Serie bearbeiten, wenn der Termin den Folgetermin erreicht.');return false;}for(const t of current.members){if(t.series&&!t.series.anchor)t.series={...t.series,anchor:t.date,day:Number(t.date.slice(8))};t.date=date;t.assignee=assignee;}
 selection=date;month=dt(date);weekStart=startOfWeek(date);commit('Gebündelten Einsatz verschoben.');return true;
}
const assignmentLabel=()=>window.Cloud?.configured?'Zuständig (Mitglieds-E-Mail, optional)':'Zuständig (optional)';
const assignmentOptions=()=>state.employees.filter(x=>!window.Cloud?.configured||x.email).map(x=>'<option value="'+e(window.Cloud?.configured?x.email.toLowerCase():x.name)+'">'+e(x.name)+'</option>').join('');
const employeeInput=value=>inp(assignmentLabel(),'assignee',value,'text','list="visit-employee-options" maxlength="254"')+'<datalist id="visit-employee-options">'+assignmentOptions()+'</datalist>';
async function weekDateDialog(type,id,preset=''){
 const t=type==='job'?getJob(id):type==='turnus'?getDueVisit(id):type==='turnus-bundle'?getDueBundle(id):type==='visit-group'?getVisitGroup(id):getObj(id);if(!t)return;
 const moving=type==='job'||type==='visit-group',bundle=type==='turnus-bundle'||type==='visit-group',turnusType=type==='turnus'||type==='turnus-bundle';
 if(type==='visit-group'&&t.done){notify('Bereits erledigte Leistungen bleiben am bisherigen Tag. Bitte offene Leistungen einzeln aufteilen.');return;}
 const start=turnusType?t.start:'',defaultDate=validDate(preset)?preset:moving?t.date:page==='calendar'&&selection>=weekStart&&selection<=plusDay(weekStart,6)?selection:(today()>=weekStart&&today()<=plusDay(weekStart,6)?today():weekStart);
 const date=start&&defaultDate<start?start:defaultDate,hasAssignee=adminCalendarAccess()||turnusType||type==='visit-group',oid=type==='object'?t.id:t.objectId;
 let assignment=employeeInput(t.assignee||''),eligible=null;
 if(window.Cloud?.configured&&Cloud.canAdmin()){
  const account=Cloud.currentEmail(),openedPage=page;try{eligible=(await Cloud.workflowMembers()).filter(m=>m.objects.includes(oid));}catch(err){notify(err.message);return;}
  if(account!==Cloud.currentEmail()||!Cloud.canAdmin()||page!==openedPage)return;
  const old=t.assignee||(!moving&&eligible.some(m=>m.email===plannerFilters.staff)?plannerFilters.staff:'');
  assignment='<label for="plan-assignee">Mitarbeitende</label><select class="field" id="plan-assignee" name="assignee"><option value="">Noch nicht zugewiesen</option>'+eligible.map(m=>'<option value="'+e(m.email)+'" '+(old.toLowerCase()===m.email.toLowerCase()?'selected':'')+'>'+e(m.name)+'</option>').join('')+(old&&!eligible.some(m=>m.email.toLowerCase()===old.toLowerCase())?'<option value="'+e(old)+'" selected>'+e(old)+' (bisherige Zuordnung)</option>':'')+'</select>';
 }
 mf(moving?'Einsatz verschieben':turnusType?'Turnus-Einsatz einplanen':'Objekt einplanen','<form id="weekdateform"><p><strong>'+e(t.title||t.name)+'</strong></p>'+(bundle?'<p class="visit-services">'+e(bundleLabel(t.members))+'</p>':'')+(!moving&&validDate(preset)?'':'<div class="date-shortcuts" aria-label="Wochentag auswählen">'+Array.from({length:7},(_,i)=>plusDay(weekStart,i)).map(d=>'<button type="button" data-action="week-pick-date" data-date="'+d+'" class="btn '+(d===date?'on':'')+'"><span>'+e(fmt(d,{weekday:'short'}))+'</span><strong>'+e(fmt(d,{day:'2-digit',month:'2-digit'}))+'</strong></button>').join('')+'</div>')+inp('Einsatztag','date',date,'date','required'+(start?' min="'+e(start)+'"':''))+(hasAssignee?assignment:'')+'</form>',btn('Abbrechen','close-modal')+'<button type="submit" class="btn primary" form="weekdateform">'+(moving?'Speichern':'Einplanen')+'</button>');
 $('#weekdateform').onsubmit=ev=>{
  ev.preventDefault();const f=ev.target,date=f.elements.date.value,assignee=f.elements.assignee?f.elements.assignee.value.trim():(t.assignee||'');if(!validDate(date))return;
  if(eligible&&assignee&&!eligible.some(m=>m.email===assignee)){notify('Für dieses Objekt ist die Person nicht freigegeben.');return;}modal.close();if(type==='job')moveWeekJob(getJob(id),date,assignee);else if(type==='turnus')planDueVisit(t,date,assignee);else if(type==='turnus-bundle')planDueBundle(t,date,assignee);else if(type==='visit-group')moveWeekGroup(t,date,assignee);else planObject(getObj(id),date,assignee);
 };
}
function splitDueBundle(id){
 const g=getDueBundle(id);if(!g)return;
 mf('Einsatz aufteilen','<p class="sub">Wähle die Leistung, die du separat einplanen möchtest. Die übrigen Leistungen bleiben offen.</p><div class="visit-detail-list">'+g.members.map(p=>'<div class="visit-detail-row"><div><strong>'+e(p.category)+'</strong><small>Fällig bis '+e(short(p.due))+'</small></div>'+btn('Einzeln einplanen','week-plan-turnus','small','data-id="'+e(p.id)+'"')+'</div>').join('')+'</div>',btn('Zurück','close-modal'));
}
function detailVisit(id){
 const g=getVisitGroup(id);if(!g)return;if(g.members.length===1){detailJob(g.members[0].id);return;}
 const rows=g.members.map(t=>'<div class="visit-detail-row"><label class="visit-check"><input type="checkbox" name="done" value="'+e(t.id)+'" '+(t.status==='Erledigt'?'checked':'')+'><span><strong>'+e(jobCats(t).join(' · '))+'</strong><small>'+e(t.completedOn?'Erledigt am '+short(t.completedOn)+(t.completedBy?' · '+t.completedBy:''):'Fällig bis '+short(t.cycleDue))+'</small></span></label><div class="visit-row-actions">'+btn('Details','detail-job','small','data-id="'+e(t.id)+'"')+(t.status!=='Erledigt'?btn('Aufteilen','split-planned-visit','small','data-id="'+e(t.id)+'"'):'')+'</div></div>').join('');
 mf(g.title,'<p class="sub">'+e(short(g.date))+(g.assignee?' · '+e(g.assignee):'')+'</p><div class="tags">'+badge(groupProgress(g),statusClass(g.status))+(g.overdue?badge('Überfällig','overdue'):'')+'</div><form id="visitform"><p class="sub visit-form-hint">Leistungen einzeln abhaken und speichern.</p><div class="visit-detail-list">'+rows+'</div></form>',btn('Schließen','close-modal')+(g.done===0?btn('Termin / Mitarbeiter','week-move-group','small','data-id="'+e(g.id)+'"'):'')+(canRemoveCalendarGroup(g)?btn('Aus Kalender entfernen','calendar-remove','small','data-id="'+e(g.id)+'"'):'')+'<button class="btn primary" type="submit" form="visitform">Leistungen speichern</button>');
 $('#visitform').onsubmit=ev=>{
  ev.preventDefault();const current=getVisitGroup(id);if(!current||!sameMembers(g.members,current.members)){modal.close();notify('Der Einsatz hat sich geändert. Bitte aktualisieren.');return;}
  const checked=new Set(new FormData(ev.target).getAll('done'));let changed=false;
  for(const t of current.members){const old=t.status;if(checked.has(t.id)&&old!=='Erledigt')t.status='Erledigt';else if(!checked.has(t.id)&&old==='Erledigt')t.status='Offen';if(old!==t.status){recordCompletion(t,old);changed=true;}}
  modal.close();if(changed)commit('Leistungsstatus gespeichert.');else notify('Keine Änderungen.');
 };
}
function splitPlannedVisit(id){
 const t=getJob(id),g=getVisitGroup(id);if(!t||!g||g.members.length<2||t.status==='Erledigt')return;
 mf('Leistung separat planen','<form id="splitvisitform"><p><strong>'+e(jobCats(t).join(' · '))+'</strong> · '+e(g.title)+'</p><p class="sub">Die Leistung bleibt ein eigener Turnus-Auftrag; der Rest des Einsatzes bleibt unverändert.</p>'+inp('Einsatztag','date',t.date,'date','required')+employeeInput(t.assignee||'')+'</form>',btn('Abbrechen','close-modal')+'<button class="btn primary" type="submit" form="splitvisitform">Aufteilen</button>');
 $('#splitvisitform').onsubmit=ev=>{
  ev.preventDefault();const f=ev.target,current=getJob(id),date=f.elements.date.value;
  if(!current||current.status==='Erledigt'||!current.visitGroup){modal.close();notify('Die Leistung wurde bereits geändert.');return;}
  if(!checkVisitDate(current.cycleStart,current.cycleDue,date))return;
  if(current.series&&current.repeat!=='Nie'&&date>=seriesNextDate(current)){notify('Bitte die Serie bearbeiten, wenn der Termin den Folgetermin erreicht.');return;}if(current.series&&!current.series.anchor)current.series={...current.series,anchor:current.date,day:Number(current.date.slice(8))};current.date=date;current.assignee=f.elements.assignee.value.trim();delete current.visitGroup;
  weekStart=startOfWeek(date);selection=date;month=dt(date);modal.close();commit('Leistung separat eingeplant.');
 };
}

function attentionPanel(open){
 const backlog=dueBundles(today()).filter(t=>t.due<today()).length;const urgent=open.filter(t=>t.overdue||t.priority!=='Normal').sort((a,b)=>(a.priority==='Notfall'?0:a.priority==='Dringend'?1:2)-(b.priority==='Notfall'?0:b.priority==='Dringend'?1:2)||dateSort(a,b));
 return '<div class="card attention-card"><div class="sectionhead"><h2>Handlungsbedarf</h2>'+ (urgent.length+backlog?badge((urgent.length+backlog)+' offen','overdue'):'')+'</div>'+(backlog?'<button class="attention-row" data-action="week-current"><div><strong>'+backlog+' überfällige Turnus-Einsätze</strong><span>In der Wochenplanung noch einplanen</span></div>'+badge('Überfällig','overdue')+'</button>':'')+(urgent.length?urgent.slice(0,4).map(t=>'<button class="attention-row" data-action="'+(t.members.length>1?'detail-visit':'detail-job')+'" data-id="'+e(t.id)+'"><div><strong>'+e(t.title)+'</strong><span>'+e([getObj(t.objectId)?.name||t.members[0].city,short(t.date)].filter(Boolean).join(' · '))+'</span></div><div class="tags">'+(t.overdue?badge('Überfällig','overdue'):'')+(t.priority!=='Normal'?badge(t.priority,priorityClass(t.priority)):'')+'</div></button>').join('')+(urgent.length>4?btn('Alle Aufträge','nav-jobs','small'):''):(backlog?'':'<p class="attention-clear">✓ Keine überfälligen oder dringenden Aufträge.</p>'))+'</div>';
}
function adminTeamPage(){
 return heading('Meldungen & Team','Offene Meldungen aller Objekte und Zusatzleistungen.')+(window.Workflow?.objectInbox?.()||window.Workflow?.adminPanel?.(selection)||'<section class="card"><p class="sub">Teamfunktionen sind noch nicht verfügbar.</p></section>')+(window.Extra?.adminSummary?.()||'');
}
function testCandidates(){
 const isTest=v=>/(^|[\s_-])TEST([\s_-]|$)/i.test(String(v||'').trim());
 return [...state.objects.filter(o=>isTest(o.name)).map(o=>({kind:'Objekt',id:o.id,title:o.name,linked:state.jobs.filter(j=>j.objectId===o.id).length+state.meters.filter(m=>m.objectId===o.id).length+(window.Cloud?.workflowData?.()||[]).filter(r=>r.objectId===o.id).length})),...state.jobs.filter(j=>isTest(j.title)).map(j=>({kind:'Auftrag',id:j.id,title:j.title,linked:j.status!=='Offen'||!!(j.note||j.photos?.length||j.checklist?.length||j.previousId||j.nextId)?1:0})),...(window.Cloud?.workflowData?.()||[]).filter(j=>j.kind==='assignment'&&isTest(j.title)).map(j=>({kind:'Zuweisung',id:j.id,title:j.title,linked:j.status!=='Offen'||!!(j.note||j.photos?.length)?1:0}))];
}
function inspectTestRecords(){if(!adminCalendarAccess())return;const rows=testCandidates();mf('Testeinträge prüfen','<p>Nur Suchtreffer mit eigenständigem Wort TEST. Kein Eintrag wird automatisch gelöscht.</p>'+ (rows.length?rows.map(r=>'<div class="test-candidate"><strong>'+e(r.title)+'</strong><p class="sub">'+e(r.kind+' · '+r.id+(r.linked?' · verknüpft / dokumentiert':' · einzeln prüfen'))+'</p>'+btn('Öffnen',r.kind==='Objekt'?'detail-object':r.kind==='Auftrag'?'detail-job':'planner-assignment-detail','small','data-id="'+e(r.id)+'"')+(!r.linked?btn(r.kind==='Objekt'?'Archivieren':'In Papierkorb',r.kind==='Objekt'?'archive-object':r.kind==='Auftrag'?'delete-job':'test-cancel-assignment','small','data-id="'+e(r.id)+'"'):'')+'</div>').join(''):'<p>Keine passenden Einträge gefunden.</p>'),btn('Schließen','close-modal'));}
function globalSearch(){
 const admin=adminCalendarAccess(),mail=window.Cloud?.currentEmail?.()||'',allowed=id=>admin||window.Cloud?.allowed?.(id)===true,own=r=>admin||allowed(r.objectId)&&(!r.assignee||r.assignee===mail);
 const lang=admin?'de':window.Workflow?.language?.()||'de',tr=(de,en,ary)=>lang==='en'?en:lang==='ary'?ary:de;
 const rows=[...state.objects.filter(o=>allowed(o.id)&&(!o.archivedAt||admin)).map(o=>({kind:'object',id:o.id,title:o.name,subtitle:tr('Objekt','Property','المكان')+' · '+[o.address,o.city].filter(Boolean).join(' '),search:o.customer})),...state.jobs.filter(own).map(j=>({kind:'job',id:j.id,title:j.title,subtitle:tr('Auftrag','Job','الخدمة')+' · '+j.date+' · '+(getObj(j.objectId)?.name||''),search:j.note})),...(window.Cloud?.workflowData?.()||[]).filter(r=>['assignment','visit','request'].includes(r.kind)&&(admin||allowed(r.objectId)&&r.assignee===mail)).map(r=>({kind:r.kind,id:r.id,title:r.title,subtitle:(r.kind==='request'?tr('Meldung','Report','بلاغ'):tr('Auftrag','Job','الخدمة'))+' · '+(getObj(r.objectId)?.name||''),search:r.note}))];
 mf(tr('Suchen','Search','قلب'),'<label for="global-search169">'+e(tr('Objekt, Auftrag oder Meldung','Property, job or report','مكان، خدمة ولا بلاغ'))+'</label><input id="global-search169" class="field" type="search" autocomplete="off"><div id="global-results169" role="status" aria-live="polite"></div>');
 const input=$('#global-search169'),out=$('#global-results169');
 const update=()=>{const found=window.Release169?.search(rows,input.value)||[];out.innerHTML=found.map((r,i)=>'<button class="center-object" data-result="'+i+'"><strong>'+e(r.title)+'</strong><span>'+e(r.subtitle)+'</span></button>').join('')||'<p class="sub">'+e(input.value?tr('Keine Treffer','No matches','ما كايناش نتائج'):tr('Suchbegriff eingeben','Enter a search term','دخل كلمة تقلب عليها'))+'</p>';out.onclick=ev=>{const b=ev.target.closest('[data-result]'),r=b&&found[Number(b.dataset.result)];if(!r)return;modal.close();if(!admin){Workflow.openSearchResult?.(r.kind,r.id);return;}if(r.kind==='object'){centerObject=r.id;centerFilter=getObj(r.id)?.archivedAt?'archive':'all';centerTab='data';centerMobile=true;navTo('objects');}else if(r.kind==='job')detailJob(r.id);else if(r.kind==='assignment')Workflow.adminDetail?.(r.id);else if(r.kind==='visit')Workflow.adminVisitDetail?.(r.id);else{const entry=Cloud.workflowData().find(x=>x.id===r.id);if(entry){centerObject=entry.objectId;centerTab='reports';centerMobile=true;navTo('objects');}}};};input.oninput=update;update();input.focus();
}
async function staffPreview(){if(!window.Cloud?.canAdmin())return;try{const members=(await Cloud.workflowMembers()).filter(m=>m.role!=='admin');mf('Mitarbeiteransicht – Vorschau','<p>Nur lesende Simulation; kein Rollenwechsel. Live-Berechtigungen werden separat getestet.</p><label for="preview169">Mitarbeitende</label><select class="field" id="preview169"><option value="">Bitte auswählen</option>'+members.map(m=>'<option value="'+e(m.email)+'">'+e(m.name)+'</option>').join('')+'</select><div id="preview-body169"></div>');$('#preview169').onchange=ev=>{const m=members.find(x=>x.email===ev.target.value),out=$('#preview-body169');if(!m){out.innerHTML='';return;}const objects=state.objects.filter(o=>m.objects.includes(o.id)&&!o.archivedAt),jobs=[...state.jobs.filter(j=>m.objects.includes(j.objectId)&&(!j.assignee||j.assignee===m.email)),...(Cloud.workflowData?.()||[]).filter(r=>['assignment','visit'].includes(r.kind)&&m.objects.includes(r.objectId)&&r.assignee===m.email)];out.innerHTML='<h3>Freigegebene Objekte ('+objects.length+')</h3>'+objects.map(o=>'<p>'+e(o.name)+'</p>').join('')+'<h3>Offene Einsätze ('+jobs.filter(j=>j.status!=='Erledigt').length+')</h3>'+jobs.filter(j=>j.status!=='Erledigt').slice(0,40).map(j=>'<div class="conflict-field"><strong>'+e(j.title)+'</strong><p>'+e(j.date||'Noch einplanen')+'</p></div>').join('');};}catch(err){notify(err.message);}}
function changeHistory(){if(!window.Cloud?.canAdmin())return;const rows=Cloud.lastChanges?.()||[];mf('Letzte Änderungen','<p>Letzter gespeicherter Stand pro Datensatz (kein vollständiges revisionsübergreifendes Protokoll).</p>'+rows.map(r=>'<div class="conflict-field"><strong>'+e(r.title)+'</strong><p>'+e(staffName(r.actor))+' · '+e(new Date(r.at).toLocaleString('de-DE'))+' · Revision '+r.revision+'</p></div>').join('')+(!rows.length?'<p>Keine Änderungen geladen.</p>':''),btn('Schließen','close-modal'));}
function home(){
 const all=calendarEntries(),now=today(),day=all.filter(r=>r.date===now),regular=day.filter(r=>r.type!=='extra'),done=regular.filter(r=>r.status==='Erledigt').length,pool=adminPoolData(all,Array.from({length:7},(_,i)=>plusDay(startOfWeek(now),i)),{staff:'all',object:'all',status:'all'});
 const overdue=all.filter(r=>r.type!=='extra'&&r.overdue&&r.status!=='Erledigt').length+pool.due.filter(r=>r.due<now).length+pool.flex.filter(r=>r.allowedDates?.at(-1)<now).length;
 const requests=(window.Cloud?.workflowData?.()||[]).filter(r=>r.kind==='request'&&r.status!=='Erledigt').length;
 const focus=[['Heute',regular.length,done+' erledigt','admin-today',''],['Einzuplanen',pool.due.filter(r=>r.due>=now).length+pool.flex.filter(r=>r.allowedDates?.at(-1)>=now).length,'Diese Woche','admin-backlog',''],['Überfällig',overdue,'Offene Einsätze','admin-overdue',overdue?'urgent':''],['Offene Meldungen',requests,'Material, Inventar, Schäden','admin-requests',requests?'urgent':'']];
 return '<div class="admin-home">'+heading('Übersicht','')+'<div class="admin-focus">'+focus.map(([label,count,hint,action,cl])=>'<button type="button" class="card admin-focus-card '+cl+'" data-action="'+action+'"><span>'+label+'</span><strong>'+count+'</strong><small>'+hint+'</small></button>').join('')+'</div><section class="card admin-today"><div class="sectionhead"><div><h2>Heute</h2><p class="sub">'+e(fmt(now))+' · '+regular.length+' geplant · '+done+' erledigt</p></div>'+btn('Kalender öffnen','admin-today','small')+'</div>'+adminDayAgenda(day.filter(r=>r.status!=='Erledigt').slice(0,6))+(day.filter(r=>r.status!=='Erledigt').length>6?btn('Alle Einträge ansehen','admin-today','small'):'')+(done?'<details class="completed-archive"><summary>Erledigt ('+done+')</summary>'+adminDayAgenda(day.filter(r=>r.status==='Erledigt'))+'</details>':'')+btn('＋ Einsatz einplanen','planner-pick-object','primary','data-date="'+now+'"')+'</section><div class="admin-shortcuts"><button class="card" data-nav="objects"><strong>Objekte</strong><small>Stammdaten, Bestand &amp; Team</small></button><button class="card" data-nav="meters"><strong>Zählerstände</strong><small>Ablesen &amp; Berichte</small></button><button class="card" data-nav="team"><strong>Meldungen &amp; Team</strong><small>Offene Meldungen &amp; Abrechnung</small></button></div></div>';
}
/* One calendar for recurring visits and explicitly assigned appointments. */
let plannerFilters={staff:'all',object:'all',status:'all'},plannerMembers=[],plannerMemberKey='',plannerMemberAt=0,plannerMemberBusy=false,plannerPoolOpen=false;
function adminCalendarAccess(){return !window.Cloud?.configured||Cloud.canAdmin()}
function staffName(value,fallback='Noch nicht zugewiesen'){
 const v=value||'';if(!v)return fallback;
 const mail=v.toLowerCase(),cloud=adminCalendarAccess()&&plannerMemberKey===(window.Cloud?.currentEmail?.()||'')?plannerMembers.find(m=>m.email.toLowerCase()===mail):null;
 return cloud?.name||state.employees.find(m=>m.email?.toLowerCase()===mail||m.name===v)?.name||v;
}
window.addEventListener?.('object-access-changed',()=>{plannerMemberAt=0;refreshPlannerMembers();});
function refreshPlannerMembers(){
 if(!window.Cloud?.configured||!Cloud.canAdmin()||!Cloud.workflowReady?.()){plannerMembers=[];plannerMemberKey='';plannerMemberAt=0;return;}
 const account=Cloud.currentEmail();if(plannerMemberKey!==account){plannerMembers=[];plannerMemberKey=account;plannerMemberAt=0;}
 if(plannerMemberBusy||Date.now()-plannerMemberAt<60000)return;plannerMemberBusy=true;plannerMemberAt=Date.now();
 Cloud.workflowMembers().then(m=>{if(Cloud.canAdmin()&&Cloud.currentEmail()===account){const changed=JSON.stringify(plannerMembers)!==JSON.stringify(m);plannerMembers=m;if(changed&&!modal.open&&['home','calendar','meters','team','objects'].includes(page))render();}}).catch(()=>{}).finally(()=>{plannerMemberBusy=false;});
}
function calendarEntries(){
 return [...groupedJobs(state.jobs).map(g=>({...g,type:g.members.length>1?'visit-group':'job',services:bundleLabel(g.members)})),...(window.Workflow?.adminAssignments?.()||[]).map(r=>({...r,type:'assignment',priority:'Normal',services:r.fixed?'Festtermin':'Flexibler Auftrag',overdue:r.status!=='Erledigt'&&!!r.date&&r.date<today()})),...(window.Workflow?.adminVisits?.()||[]).map(r=>({...r,type:'visit',priority:'Normal',services:'Objektbesuch',overdue:r.status!=='Erledigt'&&!!r.date&&r.date<today()})),...(window.Extra?.calendarItems?.()||[])].sort(dateSort);
}
function plannerMatches(r){
 return (plannerFilters.object==='all'||r.objectId===plannerFilters.object)&&(plannerFilters.staff==='all'||(r.assignee||'')===plannerFilters.staff)&&(plannerFilters.status==='all'||(plannerFilters.status==='backlog'?false:plannerFilters.status==='extra'?r.type==='extra':r.type!=='extra'&&(plannerFilters.status==='overdue'?r.overdue:r.status===plannerFilters.status)));
}
function plannerSelect(id,label,options,selected){
 return '<label class="planner-filter">'+e(label)+'<select class="field" data-planner-filter="'+id+'">'+options.map(([v,n])=>'<option value="'+e(v)+'" '+(v===selected?'selected':'')+'>'+e(n)+'</option>').join('')+'</select></label>';
}
function plannerStaffFilter(all){
 const staff=[...new Set([...plannerMembers.filter(m=>plannerMemberKey===(window.Cloud?.currentEmail?.()||'')).map(m=>m.email),...all.map(r=>r.assignee).filter(Boolean)])].sort((a,b)=>staffName(a).localeCompare(staffName(b),'de'));
 return plannerSelect('staff','Mitarbeitende',[['all','Alle Mitarbeitenden'],['','Nicht zugewiesen'],...staff.map(v=>[v,staffName(v)])],plannerFilters.staff);
}
function plannerToolbar(){
 return '<div class="planner-toolbar">'+plannerSelect('object','Objekt',[['all','Alle Objekte'],...state.objects.slice().sort((a,b)=>a.name.localeCompare(b.name,'de')).map(o=>[o.id,o.name])],plannerFilters.object)+plannerSelect('status','Status',[['all','Alle'],['Offen','Offen'],['In Arbeit','In Arbeit'],['Erledigt','Erledigt'],['backlog','Noch einzuplanen'],['overdue','Überfällig'],['extra','Notizen / Zusatzeinsätze']],plannerFilters.status)+btn('Filter zurücksetzen','planner-reset','small')+'</div>';
}
function canRemoveCalendarGroup(g){return !!g?.members?.length&&g.members.every(t=>t.status==='Offen'&&!t.note&&!t.photos?.length&&!t.checklist?.length&&!t.nextId&&!t.previousId&&!t.completedOn&&!t.completedBy)&&(!window.Cloud?.configured||Cloud.canAdmin());}
async function removeCalendarGroup(id,single=false){
 const t=getJob(id),g=single&&t?{members:[t],title:t.title}:getVisitGroup(id);if(!canRemoveCalendarGroup(g))return;
 const recurring=g.members.some(t=>t.cycleStart);
 if(window.Cloud?.configured&&Cloud.queueState?.().count){modal.close();Cloud.resumeSync?.();notify('Bitte zuerst wartende Änderungen synchronisieren.');return;}
 if(!confirm(recurring?'Einplanung aufheben? Die Turnusleistungen erscheinen wieder unter „Einzuplanen“, sofern der Turnus noch aktiv ist.':'Diesen offenen Kalendereinsatz entfernen? Das Objekt bleibt erhalten.'))return;
 const ids=new Set(g.members.map(t=>t.id));if(window.Cloud?.configured){try{await Cloud.cancelPlanning('records',[...ids]);}catch(err){notify(err.message||'Einsatz konnte nicht entfernt werden.',5000);}return;}state.jobs=state.jobs.filter(t=>!ids.has(t.id));modal.close();commit('Einsatz aus Kalender entfernt.');
}
function calendarMeterButton(objectId,date){
 return getObj(objectId)?btn('Zählerstände','calendar-meters','small calendar-meter-action','data-object="'+e(objectId)+'" data-date="'+e(date||'')+'"'):'';
}
function plannerTile(r){
 if(r.type==='extra')return window.Extra?.calendarCard?.(r)||'';
 const object=getObj(r.objectId),visit=r.type==='visit',assignment=r.type==='assignment',done=r.status==='Erledigt',title=object?.name||r.title;
 const action=visit?'planner-visit-detail':assignment?'planner-assignment-detail':r.type==='visit-group'?'detail-visit':'detail-job',edit=visit?'planner-visit-move':assignment?'planner-assignment-edit':r.type==='visit-group'?'week-move-group':'week-move-job';
 const attrs='data-id="'+e(r.id)+'"',primary=(!done&&r.date&&adminCalendarAccess()?btn('✓ Erledigt','planner-complete','small calendar-complete-action',attrs+' data-type="'+e(r.type)+'" aria-label="Einsatz als erledigt markieren"'):'')+calendarMeterButton(r.objectId,r.date);
 const move=!done&&(!visit||r.status==='Offen')?btn(!r.date?'Einplanen':assignment?'Bearbeiten':'Verschieben',edit,'small',attrs):'';
 const remove=!done&&(visit||assignment?window.Workflow?.adminCanRemove?.(r.id):canRemoveCalendarGroup(r))?btn('Aus Kalender entfernen',visit||assignment?'planner-appointment-remove':'calendar-remove','small',attrs):'';
 const more=btn('Details öffnen',action,'small',attrs);
 const actions=(primary?'<div class="visit-primary-actions">'+primary+'</div>':'')+((move||more)?'<div class="visit-secondary-actions">'+move+remove+(more?'<details class="visit-more"><summary>Weitere Aktionen</summary><div class="visit-more-body">'+more+'</div></details>':'')+'</div>':'');
 return '<article class="planner-tile '+(done?'week-done':r.overdue?'week-urgent':'')+'" '+(!done&&!visit&&!(assignment&&r.fixed)?'data-drag-type="'+r.type+'" data-drag-id="'+e(r.id)+'"':'')+'><div class="planner-tile-top"><button class="week-tile-title" data-action="'+action+'" data-id="'+e(r.id)+'">'+e(title)+'</button>'+(!done&&!visit&&!(assignment&&r.fixed)?'<span class="drag-handle" aria-label="Verschieben">⠿</span>':'')+'</div><div class="planner-services">'+e((assignment||r.title!==title&&r.members?.length===1?r.title+' · ':'')+r.services)+'</div><div class="planner-person">'+e(staffName(r.assignee))+'</div><div class="planner-tile-meta">'+badge(r.status,statusClass(r.status))+(assignment&&r.fixed?badge('🔒 Festtermin'):'')+(r.overdue?badge('Überfällig','overdue'):'')+'</div><div class="planner-visit-actions">'+actions+'</div></article>';
}
function plannerComplete(id,type,reviewed=false){
 if(!adminCalendarAccess())return;
 if(type==='assignment'||type==='visit'){window.Workflow?.adminComplete?.(id);return;}
 if(!['job','visit-group'].includes(type))return;
 const g=getVisitGroup(id);if(!g?.date)return;
 const pending=g.members.filter(t=>t.status!=='Erledigt');if(!pending.length)return;
 if(!reviewed&&pending.some(t=>t.checklist?.some(c=>!c.done))){
  mf(g.title,'<p>Bitte zuerst die offenen Checklistenpunkte prüfen.</p>'+pending.filter(t=>t.checklist?.some(c=>!c.done)).map(t=>'<div class="visit-detail-row"><div><strong>'+e(jobCats(t).join(' · '))+'</strong>'+t.checklist.filter(c=>!c.done).map(c=>'<p>○ '+e(c.text)+'</p>').join('')+'</div>'+btn('Details','detail-job','small','data-id="'+e(t.id)+'"')+'</div>').join(''),btn('Abbrechen','close-modal')+btn('Alle Leistungen abschließen','planner-complete-confirm','primary','data-id="'+e(id)+'" data-type="'+e(type)+'"'));return;
 }
 for(const t of pending){const previous=t.status;t.status='Erledigt';recordCompletion(t,previous);scheduleNext(t);}
 modal.close();commit('Einsatz erledigt.');
}
function calendarDayRows(rows){return rows.length?'<div class="planner-day-rows">'+(window.Workflow?.orderAdminRows?.(rows)||rows).map(plannerTile).join('')+'</div>':'<p class="sub planner-empty">Keine Einsätze geplant.</p>'}
function adminDayAgenda(rows){
 if(!rows.length)return '<p class="sub planner-empty">Keine Einsätze geplant.</p>';
 const groups=new Map();
 for(const r of rows){const assigned=r.assignee||'';if(!groups.has(assigned))groups.set(assigned,[]);groups.get(assigned).push(r);}
 return '<div class="admin-agenda">'+[...groups].sort(([a],[b])=>staffName(a).localeCompare(staffName(b),'de')).map(([who,rs])=>'<section class="admin-person-group"><div class="admin-person-head"><strong>'+e(staffName(who))+'</strong><small>'+rs.length+' '+(rs.length===1?'Eintrag':'Einträge')+'</small></div>'+calendarDayRows(rs)+'</section>').join('')+'</div>';
}
function adminPoolData(all,days,filters=plannerFilters){
 const relevant=r=>filters.object==='all'||r.objectId===filters.object;
 const due=dueBundles(days[6]).filter(r=>!['Erledigt','In Arbeit','extra'].includes(filters.status)&&relevant(r)&&(filters.status!=='overdue'||r.due<today())&&(filters.status!=='backlog'||r.due>=today()));
 const flex=all.filter(r=>!['Erledigt','In Arbeit','extra'].includes(filters.status)&&r.type==='assignment'&&!r.date&&r.status==='Offen'&&r.allowedDates?.[0]<=days[6]&&relevant(r)&&(filters.staff==='all'||r.assignee===filters.staff)&&(filters.status!=='overdue'||r.allowedDates.at(-1)<today())&&(filters.status!=='backlog'||r.allowedDates.at(-1)>=today()));
 const overdue=all.filter(r=>r.type!=='extra'&&r.overdue&&r.date&&r.date<today()&&(r.date<days[0]||r.date>days[6]||filters.status==='overdue')&&r.status!=='Erledigt'&&relevant(r)&&(filters.staff==='all'||r.assignee===filters.staff)&&(filters.status==='all'||filters.status==='overdue'||filters.status===r.status));
 return {due,flex,overdue};
}
function plannerPool(all,days){
 if(plannerFilters.status==='extra')return '';
 const relevant=r=>plannerFilters.object==='all'||r.objectId===plannerFilters.object;
 const {due,flex,overdue}=adminPoolData(all,days);
 const objects=new Map();
 for(const r of due){if(!objects.has(r.objectId))objects.set(r.objectId,[]);objects.get(r.objectId).push(r);}
 const grouped=[...objects].map(([id,rs])=>'<details class="planner-pool-group"><summary><span>'+e(getObj(id)?.name||rs[0].title)+'</span><strong>'+rs.length+'</strong></summary>'+rs.map(r=>'<div class="planner-pool-row" data-drag-type="turnus-bundle" data-drag-id="'+e(r.id)+'"><span class="drag-handle">⠿</span><div><strong>'+e(bundleLabel(r.members))+'</strong><small class="'+(r.due<today()?'meter-alert':'sub')+'">'+e('Fällig bis '+short(r.due))+'</small></div>'+btn('Einplanen','week-plan-bundle','small primary','data-id="'+e(r.id)+'"')+(r.members.length>1?btn('Aufteilen','split-due-bundle','small','data-id="'+e(r.id)+'"'):'')+'</div>').join('')+'</details>').join('');
 const manual=state.objects.filter(o=>!o.archivedAt&&relevant({objectId:o.id})&&(!turnus(o).length||manualCategories(o).length));
 return '<section class="card planner-pool"><div class="sectionhead"><h2>Einzuplanen</h2><strong>'+ (due.length+flex.length+overdue.length)+'</strong></div><p class="sub">Turnus nach Objekt gebündelt · auch überfällige Einsätze</p>'+(plannerFilters.staff!=='all'?'<p class="sub">Noch nicht zugewiesene Turnus-Einsätze bleiben sichtbar.</p>':'')+(due.length?grouped:'<p class="sub">Keine fälligen Turnus-Einsätze.</p>')+(flex.length?'<h3>Flexible Teamaufträge</h3>'+flex.map(plannerTile).join(''):'')+(overdue.length?'<details class="planner-pool-group"><summary>Frühere überfällige Einsätze <strong>'+overdue.length+'</strong></summary>'+overdue.map(plannerTile).join('')+'</details>':'')+'<details class="planner-pool-group"><summary>Leistungen nach Bedarf <strong>'+manual.length+'</strong></summary>'+manual.map(o=>'<div class="planner-pool-row" data-drag-type="object" data-drag-id="'+e(o.id)+'"><span class="drag-handle">⠿</span><div><strong>'+e(o.name)+'</strong><small>'+e(manualCategories(o).join(' · ')||'Allgemein')+'</small></div>'+btn('Einplanen','week-plan-object','small','data-id="'+e(o.id)+'"')+'</div>').join('')+'</details></section>';
}
if(typeof document!=='undefined')document.addEventListener('toggle',ev=>{if(ev.target?.matches?.('.admin-pool'))plannerPoolOpen=ev.target.open;},true);
function plannerPickObject(date){
 const ds=Array.from({length:7},(_,i)=>plusDay(weekStart,i)),oid=plannerFilters.object;
 const due=dueBundles(ds[6]).filter(r=>r.start<=date&&(oid==='all'||r.objectId===oid)),flex=(window.Workflow?.adminAssignments?.()||[]).filter(r=>!r.date&&r.status==='Offen'&&r.allowedDates?.includes(date)&&(oid==='all'||r.objectId===oid)&&(plannerFilters.staff==='all'||r.assignee===plannerFilters.staff)),manual=state.objects.filter(o=>(oid==='all'||o.id===oid)&&(!turnus(o).length||manualCategories(o).length)&&!state.jobs.some(t=>t.objectId===o.id&&t.date===date&&t.title===o.name&&t.status!=='Erledigt'));
 const groups=new Map();
 for(const r of due.slice().sort((a,b)=>(a.due<date?1:0)-(b.due<date?1:0)||a.due.localeCompare(b.due))){if(!groups.has(r.objectId))groups.set(r.objectId,[]);groups.get(r.objectId).push(r);}
 const row=(title,sub,id,type)=>'<div class="planner-pool-row" data-plan-search-row="'+e(title+' '+sub)+'"><div><strong>'+e(title)+'</strong><small>'+e(sub)+'</small></div>'+btn('Auswählen','planner-place','small primary','data-type="'+type+'" data-id="'+e(id)+'" data-date="'+e(date)+'"')+'</div>';
 mf('Einsatz einplanen · '+short(date),'<div class="planner-pick"><div class="inline">'+btn('＋ Auftrag','planner-new','small','data-date="'+e(date)+'"')+(window.Extra?.newButton?.(date,oid)||'')+'</div><input class="field" type="search" data-plan-search placeholder="Objekt oder Leistung suchen" aria-label="Objekt oder Leistung suchen">'+flex.map(r=>'<div class="planner-pool-row" data-plan-search-row="'+e(r.title+' '+staffName(r.assignee))+'"><div><strong>'+e(r.title)+'</strong><small>'+e(staffName(r.assignee))+'</small></div>'+btn('Auswählen','planner-assignment-edit','small primary','data-id="'+e(r.id)+'" data-date="'+e(date)+'"')+'</div>').join('')+[...groups.values()].map(rs=>{const show=r=>row(r.title,bundleLabel(r.members)+' · '+(r.due<date?'Überfällig seit ':'Fällig bis ')+short(r.due),r.id,'turnus-bundle');return show(rs[0])+(rs.length>1?'<details class="planner-pick-more" data-plan-search-row="'+e(rs[0].title+' '+rs.map(r=>bundleLabel(r.members)).join(' '))+'"><summary>'+ (rs.length-1)+' weitere offene Einsätze</summary>'+rs.slice(1).map(show).join('')+'</details>':'');}).join('')+manual.map(o=>row(o.name,manualCategories(o).join(' · ')||'Nach Bedarf',o.id,'object')).join('')+(!due.length&&!manual.length&&!flex.length?'<p>Keine fälligen oder manuellen Leistungen für diese Auswahl.</p>':'')+'</div>',btn('Schließen','close-modal'));
}
function teamWeekGrid(rows,days){
 const people=[...new Set([...plannerMembers.filter(m=>plannerMemberKey===(window.Cloud?.currentEmail?.()||'')).map(m=>m.email),...rows.map(r=>r.assignee||'')])].filter(w=>plannerFilters.staff==='all'||w===plannerFilters.staff).sort((a,b)=>staffName(a).localeCompare(staffName(b),'de'));
 if(!people.length)return '';
 return '<details class="card team-week"><summary>Team-Wochenübersicht</summary><div class="tablewrap"><table><thead><tr><th>Mitarbeitende</th>'+days.map(d=>'<th>'+e(fmt(d,{weekday:'short',day:'numeric'}))+'</th>').join('')+'</tr></thead><tbody>'+people.map(w=>'<tr><th>'+e(staffName(w))+'</th>'+days.map(d=>{const rs=rows.filter(r=>r.date===d&&(r.assignee||'')===w);return '<td><button class="team-week-cell" data-action="team-week-day" data-date="'+e(d)+'" data-staff="'+e(w)+'">'+(rs.length?rs.map(r=>'<span class="'+(r.status==='Erledigt'?'done':'')+'">'+e(getObj(r.objectId)?.name||r.title)+(r.status==='Erledigt'?' ✓':'')+'</span>').join(''):'<span class="sub">＋</span>')+'</button></td>';}).join('')+'</tr>').join('')+'</tbody></table></div></details>';
}
function calendar(){
 if(!adminCalendarAccess())return legacyCalendar();
 const all=calendarEntries(),filtered=all.filter(plannerMatches),days=Array.from({length:7},(_,i)=>plusDay(weekStart,i)),week=filtered.filter(r=>r.date>=days[0]&&r.date<=days[6]),y=month.getFullYear(),m=month.getMonth(),off=(new Date(y,m,1).getDay()+6)%7,n=Math.ceil((off+new Date(y,m+1,0).getDate())/7)*7;
 const monthRows=filtered.filter(r=>r.date&&dt(r.date).getMonth()===m&&dt(r.date).getFullYear()===y),active=calView==='day'?week.filter(r=>r.date===selection):calView==='week'?week:monthRows;
 const tabs='<div class="viewbutton admin-view-switch">'+[['day','Tag'],['week','Woche']].map(([k,l])=>btn(l,'view-'+k,calView===k?'on':'')).join('')+'</div><details class="admin-other-views" '+(['month','list'].includes(calView)?'open':'')+'><summary>Weitere Ansichten</summary><div class="inline">'+btn('Monat','view-month',calView==='month'?'primary small':'small')+btn('Liste','view-list',calView==='list'?'primary small':'small')+'</div></details>';
 const nav=calView==='day'?'<div class="inline admin-date-nav">'+btn('‹','planner-prev-day','small','aria-label="Vorheriger Tag"')+'<strong>'+e(fmt(selection,{day:'numeric',month:'short'}))+'</strong>'+btn('›','planner-next-day','small','aria-label="Nächster Tag"')+'</div>':calView==='week'?'<div class="inline admin-date-nav">'+btn('‹','week-prev','small','aria-label="Vorherige Woche"')+'<strong>'+e(fmt(days[0],{day:'numeric',month:'short'})+' – '+fmt(days[6],{day:'numeric',month:'short',year:'numeric'}))+'</strong>'+btn('›','week-next','small','aria-label="Nächste Woche"')+'</div>':'<div class="inline admin-date-nav">'+btn('‹','prev-month','small','aria-label="Vorheriger Monat"')+'<strong>'+e(month.toLocaleDateString('de-DE',{month:'long',year:'numeric'}))+'</strong>'+btn('›','next-month','small','aria-label="Nächster Monat"')+'</div>';
 const dayRows=week.filter(r=>r.date===selection),pool=adminPoolData(all,days),poolCount=pool.due.length+pool.flex.length+pool.overdue.length;
 const header=heading('Kalender','')+'<section class="card planner-controls admin-planner-controls"><div class="planner-nav">'+tabs+nav+btn('Heute','today','small')+'</div>'+(calView==='week'?'<div class="planner-days">'+days.map(d=>{const rs=week.filter(r=>r.date===d);return '<button data-action="planner-week-date" data-date="'+d+'" data-drop-date="'+d+'" class="planner-day-tab '+(d===selection?'is-selected':'')+'" aria-pressed="'+(d===selection)+'" aria-label="'+e(fmt(d)+' · '+rs.length+' Einträge')+'"><span>'+e(fmt(d,{weekday:'short'}))+'</span><b>'+dt(d).getDate()+'</b><small>'+rs.length+' '+(rs.length===1?'Einsatz':'Einsätze')+'</small></button>'}).join('')+'</div>':'')+'<div class="admin-quick-filters">'+plannerStaffFilter(all)+'<details class="planner-filter-wrap" '+(plannerFilters.object!=='all'||plannerFilters.status!=='all'?'open':'')+'><summary>Weitere Filter'+(plannerFilters.object!=='all'||plannerFilters.status!=='all'?' · aktiv':'')+'</summary>'+plannerToolbar()+'</details></div></section>';
 if(['day','week'].includes(calView))return header+(calView==='week'&&plannerFilters.status!=='backlog'?teamWeekGrid(week,days):'')+'<div class="admin-calendar-layout"><section class="card admin-day-panel" data-drop-date="'+selection+'"><div class="sectionhead admin-day-head"><div><h2>'+e(fmt(selection,{weekday:'long',day:'numeric',month:'long'}))+'</h2><p class="sub">'+dayRows.length+' Einträge · '+dayRows.filter(r=>r.status==='Erledigt').length+' erledigt</p></div>'+btn('＋ Einplanen','planner-pick-object','primary','data-date="'+selection+'" aria-label="Einsatz hinzufügen"')+'</div>'+adminDayAgenda(dayRows)+'</section><details class="card planner-pool-wrap admin-pool" '+(plannerPoolOpen?'open':'')+'><summary>Einzuplanen &amp; nachholen <strong>'+poolCount+'</strong></summary>'+plannerPool(all,days)+'</details></div>';
 const cells=Array.from({length:n},(_,i)=>{const d=new Date(y,m,1-off+i,12),ds=key(d),rs=filtered.filter(r=>r.date===ds);return '<button class="day '+(d.getMonth()!==m?'out ':'')+(ds===selection?'sel ':'')+(ds===today()?'today':'')+'" data-action="pick-day" data-date="'+ds+'"><span class="daynum">'+d.getDate()+'</span>'+rs.slice(0,2).map(r=>'<span class="daychip '+(r.status==='Erledigt'?'done':'')+'">'+e((r.type==='extra'?'✎ ':'')+(getObj(r.objectId)?.name||r.title))+'</span>').join('')+(rs.length>2?'<span class="more">+'+(rs.length-2)+' weitere</span>':'')+'</button>'}).join('');
 return header+'<div class="calendar-wrap"><section class="card calendar">'+(calView==='month'?'<div class="weekdays">'+['Mo','Di','Mi','Do','Fr','Sa','So'].map(x=>'<div>'+x+'</div>').join('')+'</div><div class="cal-grid">'+cells+'</div>':monthRows.length?[...new Set(monthRows.map(r=>r.date))].map(d=>'<section class="planner-day"><div class="planner-day-head"><strong>'+e(fmt(d))+'</strong></div>'+calendarDayRows(monthRows.filter(r=>r.date===d))+'</section>').join(''):'<p class="sub">Keine Einsätze im Monat.</p>')+'</section><section class="card dayaside"><div class="sectionhead"><h2>'+e(fmt(selection))+'</h2>'+btn('＋','planner-menu','small','data-date="'+e(selection)+'"')+'</div>'+calendarDayRows(filtered.filter(r=>r.date===selection))+'</section></div>';
}

function legacyCalendar(){if(['day','week'].includes(calView))calView='month';
 let y=month.getFullYear(),m=month.getMonth(),off=(new Date(y,m,1).getDay()+6)%7,days=new Date(y,m+1,0).getDate(),n=Math.ceil((off+days)/7)*7;
 let daily=groupedJobs(state.jobs.filter(t=>t.date===selection)),monthJobs=groupedJobs(state.jobs.filter(t=>dt(t.date).getMonth()===m&&dt(t.date).getFullYear()===y));
 const cells=Array.from({length:n},(_,i)=>{let d=new Date(y,m,1-off+i,12),ds=key(d),ts=groupedJobs(state.jobs.filter(t=>t.date===ds)).concat(window.Workflow?Workflow.calendarItems(ds):[]);return '<button class="day '+(d.getMonth()!==m?'out ':'')+(ds===selection?'sel ':'')+(ds===today()?'today':'')+'" data-action="pick-day" data-date="'+ds+'" aria-label="'+e(fmt(ds))+' '+ts.length+' Aufträge"><span class="daynum">'+d.getDate()+'</span>'+ts.slice(0,2).map(t=>'<span class="daychip '+(t.status==='Erledigt'?'done':t.priority!=='Normal'?'high':'')+'">'+e(t.title)+'</span>').join('')+(ts.length>2?'<span class="more">+'+(ts.length-2)+' weitere</span>':'')+'</button>'}).join('');
 return heading('Tageskalender','Plane mehrere ganztägige Aufträge pro Tag.',btn('Wochenplanung','nav-home','small'))+(window.Workflow?Workflow.adminPanel(selection):'')+'<div class="calendar-wrap"><div class="card calendar"><div class="cal-head"><div class="inline">'+btn('‹','prev-month','icon','aria-label="Vorheriger Monat"')+'<span class="cal-title">'+e(month.toLocaleDateString('de-DE',{month:'long',year:'numeric'}))+'</span>'+btn('›','next-month','icon','aria-label="Nächster Monat"')+'</div>'+btn('Heute','today','small')+'</div><div class="cal-head" style="padding-top:0"><div class="viewbutton">'+btn('Monat','view-month',calView==='month'?'on':'')+btn('Liste','view-list',calView==='list'?'on':'')+'</div><small>'+monthJobs.length+' Einsätze</small></div>'+(calView==='month'?'<div class="weekdays">'+['Mo','Di','Mi','Do','Fr','Sa','So'].map(x=>'<div>'+x+'</div>').join('')+'</div><div class="cal-grid">'+cells+'</div>':'<div style="padding:0 15px 15px">'+(monthJobs.length?[...new Set(monthJobs.map(t=>t.date))].map(d=>'<div class="agenda-day"><h3>'+e(fmt(d))+'</h3>'+visitList(monthJobs.filter(t=>t.date===d),false)+'</div>').join(''):empty('Keine Aufträge im Monat','Wähle einen Tag und lege einen Auftrag an.'))+'</div>')+'</div><div class="card dayaside"><div class="sectionhead"><div><small>Ausgewählter Tag</small><h2>'+e(fmt(selection))+'</h2></div>'+btn('＋','new-job','primary icon','aria-label="Auftrag für den ausgewählten Tag"')+'</div>'+visitList(daily,false)+'</div></div>'
}
function jobs(){
 const q=norm(filters.q),all=calendarEntries().filter(r=>r.type!=='extra'),a=all.filter(r=>{const cs=r.members?.flatMap(jobCats)||[r.category];return (filters.status==='all'||(filters.status==='Überfällig'?r.overdue:r.status===filters.status))&&(filters.cat==='all'||cs.includes(filters.cat))&&(filters.priority==='all'||r.priority===filters.priority)&&(!q||norm([r.title,r.services,staffName(r.assignee),getObj(r.objectId)?.name,getObj(r.objectId)?.address,...(r.members||[]).map(t=>t.note),r.note].join(' ')).includes(q));});
 const open=a.filter(r=>r.status!=='Erledigt').sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')),done=a.filter(r=>r.status==='Erledigt').sort((a,b)=>b.date.localeCompare(a.date));
 const rows=rs=>rs.map(r=>'<div class="order-date"><small>'+e(r.date?short(r.date):'Noch einplanen')+'</small>'+plannerTile(r)+'</div>').join('');
 return heading('Aufträge','',btn('＋ Auftrag','planner-new','primary','data-date="'+e(today())+'"'))+'<div class="card"><div class="filters"><input aria-label="Aufträge durchsuchen" id="jobsearch" placeholder="Aufträge durchsuchen…" value="'+e(filters.q)+'"><select id="statusfilter" aria-label="Status">'+opts([...statuses,'Überfällig'],filters.status,'Alle Status')+'</select><select id="catfilter" aria-label="Kategorie">'+opts(cats,filters.cat,'Alle Kategorien')+'</select><select id="priofilter" aria-label="Priorität">'+opts(prios,filters.priority,'Alle Prioritäten')+'</select></div><div class="sectionhead"><h2>Offen ('+open.length+')</h2>'+btn('CSV exportieren','export-csv','small')+'</div>'+(rows(open)||'<p class="sub">Keine offenen Aufträge.</p>')+'<details class="completed-archive" '+(filters.status==='Erledigt'?'open':'')+'><summary>Erledigt ('+done.length+')</summary>'+rows(done)+'</details></div>';
}
let centerObject='',centerTab='data',centerFilter='all',centerHistory=false;
function centerRows(oid){return (window.Cloud?.workflowData?.()||[]).filter(r=>r.objectId===oid&&r.kind==='request');}
function centerCount(oid){return centerRows(oid).filter(r=>r.status!=='Erledigt').length;}
function legacyObjects(){
 return heading('Objekte','Adressen, Ansprechpartner und die Auftragshistorie.',btn('＋ Objekt','new-object','primary'))+'<div class="object-search-area"><input type="search" class="field object-search" data-plan-search placeholder="Objekt, Adresse oder Ansprechpartner suchen" aria-label="Objekte durchsuchen"><div class="grid objects">'+(state.objects.length?state.objects.map(o=>{let ts=state.jobs.filter(t=>t.objectId===o.id);return '<article class="card objectcard" data-plan-search-row="'+e([o.name,o.address,o.postal,o.city,o.contact].join(' '))+'"><div class="objectband"><div class="objecticon">▥</div><div><h2>'+e(o.name)+'</h2><p class="sub">'+e([o.postal,o.city].filter(Boolean).join(' '))+'</p></div></div><p>'+e(o.address||'Keine Straße hinterlegt')+'</p><p class="sub">'+e(o.contact||'Kein Ansprechpartner')+(o.phone?' · '+e(o.phone):'')+'</p><div class="tags">'+categoryBadges(objectCats(o))+badge(ts.filter(t=>t.status!=='Erledigt').length+' offen')+badge(ts.filter(t=>t.status==='Erledigt').length+' erledigt','done')+'</div>'+turnusSummary(o)+'<div class="inline">'+btn('Objekt öffnen','detail-object','small','data-id="'+e(o.id)+'"')+btn('E-Mail','email-object','small','data-id="'+e(o.id)+'"')+btn('＋ Auftrag','object-job','small primary','data-id="'+e(o.id)+'"')+'</div></article>'}).join(''):'<div class="card">'+empty('Noch keine Objekte','Lege ein Gebäude, eine Wohnanlage oder Gewerbefläche an.',btn('＋ Erstes Objekt','new-object','primary'))+'</div>')+'</div></div>'
}
// Keep the identity, contact and navigation in one compact header.
function objectIdentity(o){
 const title=o.address||o.name||'',place=[o.postal,o.city].filter(Boolean).join(' ');
 // Remove only an exact trailing address from conventional "customer - address" names.
 const name=String(o.name||'').trim(),addr=String(o.address||'').trim();
 const shortName=addr&&name.endsWith(' - '+addr)?name.slice(0,-addr.length-3).trim():name;
 const parts=[shortName!==title?shortName:'',o.customer,place].filter(Boolean);
 return {title,subtitle:[...new Set(parts)].join(' · ')};
}
function centerNav(o){
 const tabs=[['data','Stammdaten','settings'],['jobs','Aufträge','jobs'],['reports','Meldungen','team'],['stock','Bestand','materials'],['meters','Zählerstände','meters'],['team','Team','group']];
 return '<nav class="center-tabs" aria-label="Objektbereiche">'+tabs.map(([k,label,icon])=>{
  const count=k==='reports'?centerCount(o.id):0;
  const attrs=k==='meters'?'data-id="'+e(o.id)+'"':'data-id="'+k+'" aria-pressed="'+(centerTab===k)+'"';
  return btn(navIcon(icon)+'<span>'+e(label)+(count?' <span class="center-tab-count">'+count+'</span>':'')+'</span>',k==='meters'?'object-meters':'center-tab',centerTab===k?'primary':'',attrs);
 }).join('')+'</nav>';
}
function objects(){
 if(window.Cloud?.configured&&!Cloud.canAdmin())return legacyObjects();
 const list=state.objects.slice().sort((a,b)=>Number(centerCount(b.id)>0)-Number(centerCount(a.id)>0)||a.name.localeCompare(b.name,'de'));
 const visible=list.filter(r=>centerFilter==='archive'?!!r.archivedAt:!r.archivedAt&&(centerFilter==='all'||centerCount(r.id)));
 const o=visible.find(r=>r.id===centerObject)||visible[0];if(o)centerObject=o.id;
 const identity=o?objectIdentity(o):null;
 return heading('Objekte','',btn('＋ Objekt','new-object','primary'))+'<div class="object-center '+(o?'has-object':'')+'"><aside class="card center-list"><div class="inline"><button class="btn small '+(centerFilter==='all'?'primary':'')+'" data-action="center-filter" data-id="all">Aktiv ('+list.filter(r=>!r.archivedAt).length+')</button><button class="btn small '+(centerFilter==='open'?'primary':'')+'" data-action="center-filter" data-id="open">Handlungsbedarf ('+list.filter(r=>!r.archivedAt&&centerCount(r.id)).length+')</button><button class="btn small '+(centerFilter==='archive'?'primary':'')+'" data-action="center-filter" data-id="archive">Archiv ('+list.filter(r=>r.archivedAt).length+')</button></div><div class="object-search-area"><input class="field" type="search" data-plan-search placeholder="Objekt suchen" aria-label="Objekt suchen">'+visible.map(r=>{const i=objectIdentity(r),count=centerCount(r.id);return '<button class="center-object '+(r.id===o?.id?'selected':'')+'" data-plan-search-row="'+e([r.name,r.customer,r.address,r.city,r.contact].join(' '))+'" data-action="center-object" data-id="'+e(r.id)+'"><strong>'+e(i.title)+'</strong>'+(i.subtitle?'<span>'+e(i.subtitle)+'</span>':'')+(count?badge(count+' offen','overdue'):'')+'</button>';}).join('')+(!visible.length?'<p class="sub">Keine passenden Objekte.</p>':'')+'</div></aside>'+(o?'<section class="center-detail"><button class="btn small center-back" data-action="center-back">‹ Alle Objekte</button><div class="card center-header"><h2>'+e(identity.title)+'</h2>'+(identity.subtitle?'<p class="sub">'+e(identity.subtitle)+'</p>':'')+ (o.archivedAt?badge('Archiviert seit '+short(o.archivedAt)):'')+objectMailAction(o)+btn('Zählerprotokoll (PDF)','object-meter-export','small','data-id="'+e(o.id)+'"')+centerNav(o)+btn(o.archivedAt?'Objekt reaktivieren':'Objekt archivieren','archive-object','small','data-id="'+e(o.id)+'"')+'</div>'+centerDetail(o)+'</section>':(list.length?'<div class="card"><p class="sub">Keine Objekte mit offenen Meldungen.</p></div>':'<div class="card">'+empty('Noch keine Objekte','Erstelle dein erstes Objekt.',btn('＋ Objekt','new-object','primary'))+'</div>'))+'</div>';
}
let centerMobile=false;
function centerDetail(o){
 const detail=window.Cloud?.configured?window.Workflow?.objectCenter?.(o.id,centerTab,centerHistory)||'':'';
 if(centerTab==='jobs')return '<section class="card">'+(window.Cloud?.configured?window.Workflow?.objectJobs?.(o.id)||'<p class="sub">Keine Aufträge verfügbar.</p>':jobList(state.jobs.filter(j=>j.objectId===o.id)))+'</section>';
 if(centerTab==='data'){
  const facts=[['Vertragsbeginn',o.contractStart?short(o.contractStart):''],['Telefon',o.phone],['Verwaltung',o.emailGeneral],['Technik',o.emailTechnical],['Zählerprotokolle',o.emailMeters],['Rechnungen',state.privateContacts?.[o.id]],['Nicht zugeordnet',o.email]].filter(([,v])=>v);
  return '<section class="card center-master"><div class="sectionhead"><h2>Leistungen &amp; Turnus</h2>'+btn('Stammdaten bearbeiten','edit-object','small','data-id="'+e(o.id)+'"')+'</div>'+(turnusSummary(o)||'<p class="sub">Noch keine Leistungen hinterlegt.</p>')+(facts.length?'<dl class="center-compact-facts">'+facts.map(([k,v])=>'<div><dt>'+e(k)+'</dt><dd>'+e(v)+'</dd></div>').join('')+'</dl>':'')+(o.note?'<details class="center-note"><summary>Hinweise &amp; Zugang</summary><p class="preserve">'+e(o.note)+'</p></details>':'')+'</section>';
 }
 if(centerTab==='team'){const members=plannerMembers.filter(m=>m.role!=='admin'&&m.objects.includes(o.id));return '<section class="card"><div class="sectionhead"><h2>Freigegebene Mitarbeiterkonten</h2>'+btn('Zugänge verwalten','center-team','primary','data-id="'+e(o.id)+'"')+'</div>'+(members.length?members.map(m=>'<div class="center-team-row"><strong>'+e(m.name||m.email)+'</strong><span class="sub">'+e(m.role==='admin'?'Administrator':m.role==='lead'?'Teamleitung':'Mitarbeitende')+'</span></div>').join(''):'<p class="sub">Keine Mitglieder geladen bzw. zugeordnet.</p>')+'</section>';}
 return detail||'<section class="card"><p class="sub">Cloud-Funktion noch nicht verfügbar.</p></section>';
}
function materials(){
 return heading('Material','Bestände und Mindestmengen im Blick behalten.',btn('＋ Material','new-material','primary'))+'<div class="card">'+(state.materials.length?'<div class="tablewrap"><table><thead><tr><th>Material</th><th>Bestand</th><th>Mindestmenge</th><th>Status</th><th>Aktionen</th></tr></thead><tbody>'+state.materials.map(m=>'<tr><td><strong>'+e(m.name)+'</strong><br><small>'+e(m.note)+'</small></td><td>'+e(m.qty)+' '+e(m.unit)+'</td><td>'+e(m.min)+'</td><td>'+badge(m.qty<=m.min?'Nachbestellen':'Ausreichend',m.qty<=m.min?'overdue':'done')+'</td><td><div class="inline">'+btn('−','material-minus','small','data-id="'+e(m.id)+'"')+btn('+','material-plus','small','data-id="'+e(m.id)+'"')+btn('Bearbeiten','edit-material','small','data-id="'+e(m.id)+'"')+'</div></td></tr>').join('')+'</tbody></table></div>':empty('Materialliste ist leer','Erfasse Streusalz, Reinigungsmittel, Glühbirnen und Ersatzteile.',btn('＋ Material','new-material','primary')))+'</div>'
}
let meterObjectFilter='all', meterMonth=today().slice(0,7), meterTab='month', meterReturn=null;
const validMeterMonth=p=>typeof p==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(p)&&validDate(p+'-01');
const meterMonthLabel=(p,shortName=false)=>employeeActive()?new Date(p+'-01T12:00:00').toLocaleDateString(Workflow.locale(),{month:shortName?'short':'long',year:'numeric'}):fmt(p+'-01',{month:shortName?'short':'long',year:'numeric'});
const meterMove=(p,n)=>{const d=dt(p+'-01');d.setMonth(d.getMonth()+n);return key(d).slice(0,7)};
const meterNum=v=>Number(v).toLocaleString('de-DE',{maximumFractionDigits:8});
const meterSerialNorm=s=>String(s||'').replace(/\s+/g,'').toUpperCase();
function meterPeriod(m){
 if(validMeterMonth(m.period))return m.period;
 // Older imported documents contain the reporting month explicitly. Preserve the document date.
 const match=String(m.note||'').match(/Angezeigter Stand: (Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)-Spalte/i);
 if(match){const labels=['januar','februar','märz','april','mai','juni','juli','august','september','oktober','november','dezember'];const n=labels.indexOf(match[1].toLowerCase())+1;return m.date.slice(0,4)+'-'+String(n).padStart(2,'0')}
 return m.date.slice(0,7);
}
function meterInfo(m){
 const parts=String(m.name||'').split(' · '),note=String(m.note||'');
 const number=note.match(/neue Zählernummer:\s*([^.;]+)[.;]/i)?.[1]?.trim()||'';
 const old=note.match(/Alte Zählernummer:\s*([^;]+);/i)?.[1]?.trim()||'';
 return {owner:m.owner||parts[0]||m.name,location:m.location||(parts.length>=3?parts[1]:''),serial:typeof m.serial==='string'?m.serial:number||(parts.length>=3?parts.slice(2).join(' · '):''),previousSerial:m.previousSerial||old,register:m.register||note.match(/Register\s+([\d.]+\d)/i)?.[1]||'',note};
}
function meterHistory(m){
 const info=meterInfo(m),note=info.note;
 const source=note.match(/Historie \(kWh, Originalspalten\):\s*([^]*?)\. Vermerk:/i);
 if(!source)return [];
 const names=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
 const firstYear=source[1].match(/(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember) (\d{4}) \d/)?.[1]||m.date.slice(0,4);
 const switchMatch=note.match(/neuer Zähler ab (\d{2})\.(\d{4})/i),switchPeriod=switchMatch?switchMatch[2]+'-'+switchMatch[1]:'';
 const verified=validMeterMonth(switchPeriod)&&switchMatch[2]===firstYear&&!/Jahreszahl unklar/i.test(note);
 const result=[];
 for(const raw of source[1].split(';')){
  const cell=raw.trim().match(/^(Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)(?: (\d{4}))? (\d+(?:[.,]\d+)?)$/i);
  if(!cell)continue; // Inconsistent additional source columns stay in the original note.
  const month=names.findIndex(n=>n.toLowerCase()===cell[1].toLowerCase())+1,p=(cell[2]||firstYear)+'-'+String(month).padStart(2,'0'),v=Number(cell[3].replace(',','.'));
  if(!validMeterMonth(p)||!Number.isFinite(v))continue;
  // When the switch month is ambiguous, never infer meter identity on older readings.
  const serial=verified?(p<switchPeriod?info.previousSerial:p>switchPeriod?info.serial:''):'';
  result.push({period:p,value:v,serial,source:'history',date:'',photos:[],record:null});
 }
 return result;
}
function meterGroups(records=state.meters,filter=meterObjectFilter){
 const grouped=new Map(),roots=new Map(),byId=new Map(records.map(m=>[m.id,m]));
 const sorted=[...records].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
 for(const m of sorted){
  if(m.meterKey)continue;
  const k=JSON.stringify([m.objectId,norm(m.name),norm(m.kind),norm(m.unit)]);
  if(!roots.has(k))roots.set(k,m.id);
 }
 for(const m of sorted){
  if(filter!=='all'&&(filter==='none'?!!getObj(m.objectId):m.objectId!==filter))continue;
  const legacy=JSON.stringify([m.objectId,norm(m.name),norm(m.kind),norm(m.unit)]),anchor=byId.get(m.meterKey),groupId=anchor&&!anchor.meterKey?roots.get(JSON.stringify([anchor.objectId,norm(anchor.name),norm(anchor.kind),norm(anchor.unit)]))||m.meterKey:m.meterKey||roots.get(legacy)||m.id;
  const key=JSON.stringify([m.objectId,groupId]);if(!grouped.has(key))grouped.set(key,{id:groupId,objectId:m.objectId,records:[],readings:new Map()});
  grouped.get(key).records.push(m);
 }
 for(const g of grouped.values()){
  const ordered=[...g.records].sort((a,b)=>meterPeriod(a).localeCompare(meterPeriod(b))||a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
  const root=g.records.find(m=>m.id===g.id)||ordered[0],last=ordered.filter(m=>!m.readingRemoved).at(-1)||ordered.at(-1),info=meterInfo(root),latest=meterInfo(last);
  Object.assign(g,{name:root.name,kind:last.kind,unit:last.unit,owner:latest.owner||info.owner,location:latest.location||info.location,serial:latest.serial||info.serial,previousSerial:latest.previousSerial||info.previousSerial,register:latest.register||info.register,root,last});
  const removed=new Set(ordered.filter(m=>m.isDefinition&&m.readingRemoved).map(meterPeriod));
  for(const m of ordered)for(const h of meterHistory(m))if(!removed.has(h.period)&&!g.readings.has(h.period))g.readings.set(h.period,h);
  for(const m of ordered){
   if(m.isDefinition)continue;
   const p=meterPeriod(m),h=g.readings.get(p),i=meterInfo(m);
   const reading={period:p,value:m.value,serial:typeof m.serial==='string'?m.serial:i.serial||(!m.meterKey?m.name:''),source:'record',date:m.dateUnknown?'':m.date,photos:m.photos||[],record:m,note:m.note};
   if(h?.source==='record'){reading.duplicates=(h.duplicates||0)+1;}
   g.readings.set(p,reading);
  }
  g.latestPeriod=[...g.readings.keys()].sort().pop()||'';
 }
 const floor=s=>/^EG\b/i.test(s)?0:Number(s.match(/^\s*(\d+)\./)?.[1]||99);
 return [...grouped.values()].sort((a,b)=>(getObj(a.objectId)?.name||'').localeCompare(getObj(b.objectId)?.name||'','de')||floor(a.location)-floor(b.location)||a.location.localeCompare(b.location,'de',{numeric:true})||a.owner.localeCompare(b.owner,'de'));
}
function meterReading(g,p){return g.readings.get(p)}
function meterConsumption(g,p){
 const cur=meterReading(g,p),prev=meterReading(g,meterMove(p,-1));
 if(!cur||!prev)return {};
 if(!cur.serial||!prev.serial)return {message:'Zählerzuordnung prüfen'};
 if(meterSerialNorm(cur.serial)!==meterSerialNorm(prev.serial))return {message:'Zählerwechsel'};
 const delta=cur.value-prev.value;
 if(delta<0)return {message:'Stand kleiner als Vormonat',warning:true};
 const before=meterReading(g,meterMove(p,-2)),baseline=before&&meterSerialNorm(before.serial)===meterSerialNorm(prev.serial)?prev.value-before.value:null;
 return {value:delta,...(baseline>0&&delta>baseline*2?{message:'Mehr als doppelt so hoher Verbrauch wie im Vormonat',warning:true}:{})};
}
function meterObjectOptions(selected='all'){return '<option value="all" '+(selected==='all'?'selected':'')+'>Alle Objekte</option><option value="none" '+(selected==='none'?'selected':'')+'>Ohne Objekt</option>'+state.objects.map(o=>'<option value="'+e(o.id)+'" '+(selected===o.id?'selected':'')+'>'+e(o.name)+'</option>').join('');}
function meterAttrs(g,p){return 'data-id="'+e(g.id)+'" data-object="'+e(g.objectId)+'"'+(p?' data-period="'+e(p)+'"':'')}
function meterCell(g,p,selected=false){
 const r=meterReading(g,p);
 const title=r?meterNum(r.value)+' '+g.unit+' – '+meterMonthLabel(p):'Ablesung für '+meterMonthLabel(p)+' erfassen';
 return '<td class="meter-month-cell '+(selected?'active-month':'')+'"><button type="button" class="meter-cell-button '+(r?'has-reading':'missing-reading')+'" data-action="meter-read" '+meterAttrs(g,p)+' aria-label="'+e(g.owner+' – '+title)+'">'+(r?e(meterNum(r.value)):'＋')+(r?.photos?.length?'<span class="meter-has-photo" title="Foto vorhanden">▧</span>':'')+'</button></td>';
}
function meterNameCell(g){return '<th scope="row" class="meter-name-col"><button type="button" class="meter-name-button" data-action="meter-detail" '+meterAttrs(g)+'><strong>'+e(g.owner)+'</strong><span>'+e([g.location,g.kind,g.unit].filter(Boolean).join(' · '))+'</span><small>'+e(g.serial||g.name)+'</small></button></th>'}
function meterTable(gs,year=false){
 const periods=year?Array.from({length:12},(_,i)=>meterMonth.slice(0,4)+'-'+String(i+1).padStart(2,'0')):[meterMove(meterMonth,-1),meterMonth];
 return '<div class="meter-scroll"><table class="meter-table '+(year?'meter-year-table':'meter-month-table')+'"><thead><tr><th scope="col" class="meter-name-col">Zähler / Standort</th>'+periods.map(p=>'<th scope="col" class="'+(p===meterMonth?'active-month':'')+'">'+e(year?fmt(p+'-01',{month:'short'}):meterMonthLabel(p,true))+'</th>').join('')+(year?'':'<th scope="col">Verbrauch</th><th scope="col">Foto</th><th scope="col">Zuletzt bearbeitet</th>')+'</tr></thead><tbody>'+gs.map(g=>{
 const cur=meterReading(g,meterMonth),delta=meterConsumption(g,meterMonth);
 return '<tr>'+meterNameCell(g)+periods.map(p=>meterCell(g,p,p===meterMonth)).join('')+(year?'':'<td class="meter-delta">'+(delta.value!==undefined?'<strong>'+e(meterNum(delta.value))+'</strong> <small>'+e(g.unit)+'</small>':'<span class="muted">–</span>')+(delta.message?'<small class="'+(delta.warning?'meter-alert':'muted')+'">'+e(delta.message)+'</small>':'')+(cur?.duplicates?'<small class="meter-alert">Mehrere Ablesungen prüfen</small>':'')+'</td><td><button class="meter-photo-action" data-action="meter-read" '+meterAttrs(g,meterMonth)+' aria-label="'+e('Zählerfoto '+g.owner)+'">'+(cur?.photos?.length?'▧ '+cur.photos.length:'＋ Foto')+'</button></td><td class="meter-editor">'+e(cur?.record&&window.Cloud?.configured?staffName(Cloud.lastEditor('meters',cur.record.id), '–'):'–')+'</td>')+'</tr>';
 }).join('')+'</tbody></table></div>';
}
function meterPhotos(gs){
 return '<div class="meter-photo-overview">'+gs.map(g=>{const r=meterReading(g,meterMonth);return '<article class="card meter-photo-card"><div><strong>'+e(g.owner)+'</strong><p class="sub">'+e([g.location,r?.serial||g.serial].filter(Boolean).join(' · '))+'</p>'+(r?'<p>'+e(meterNum(r.value)+' '+g.unit)+'</p>':'<p class="sub">Noch nicht abgelesen</p>')+'</div><div class="meter-photo-thumbs">'+(r?.photos.length?r.photos.map((p,i)=>'<button type="button" class="meter-photo" data-action="view-meter-photo" data-id="'+e(r.record.id)+'" data-index="'+i+'" aria-label="Zählerfoto '+(i+1)+' anzeigen"><img src="'+p+'" alt="'+e(g.owner+' Foto '+(i+1))+'"></button>').join(''):'<span class="meter-no-photo">Kein Foto</span>')+'</div>'+btn(r?.photos.length?'Fotos bearbeiten':'＋ Foto hinzufügen','meter-read','small',meterAttrs(g,meterMonth))+'</article>'}).join('')+'</div>';
}
function meterSections(gs){
 const map=new Map();for(const g of gs){const k=g.objectId||'none';if(!map.has(k))map.set(k,[]);map.get(k).push(g)}
 return [...map].map(([k,rs])=>'<section class="card meter-section"><div class="meter-section-head"><div><h2>'+e(getObj(k)?.name||'Ohne Objekt')+'</h2><p class="sub">'+rs.length+' Zähler · '+rs.filter(g=>g.readings.has(meterMonth)).length+' erfasst</p></div>'+(meterTab==='month'?btn('Monat erfassen','meter-bulk','small primary','data-object="'+e(k)+'"'): '')+'</div>'+(meterTab==='photos'?meterPhotos(rs):meterTable(rs,meterTab==='year'))+'</section>').join('');
}
function openCalendarMeters(oid,date=''){
 if(!getObj(oid)||!meterExportAllowed(oid))return false;
 const period=validDate(date)?date.slice(0,7):today().slice(0,7);
 if(window.Cloud?.configured&&!Cloud.canAdmin()){
  workerMeterPeriod=period;workerMeterView='month';openWorkerMeters(oid);return true;
 }
 meterReturn=['home','calendar','objects'].includes(page)?{page,scroll:window.scrollY||0}:null;
 meterObjectFilter=oid;meterMonth=period;meterTab='month';modal.close();page='meters';render();window.scrollTo({top:0,behavior:'instant'});return true;
}
function returnFromMeters(){
 const origin=meterReturn;if(!origin)return;
 meterReturn=null;navTo(origin.page);window.scrollTo({top:origin.scroll,behavior:'instant'});
}
function meters(){
 const gs=meterGroups(),done=gs.filter(g=>g.readings.has(meterMonth)).length,percent=gs.length?Math.round(done/gs.length*100):0;
 return (meterReturn?'<div class="meter-calendar-return">'+btn(meterReturn.page==='home'?'← Zur Übersicht':meterReturn.page==='objects'?'← Zum Objekt':'← Zum Kalender','meter-return','small')+'</div>':'')+heading('Zählerstände',meterReturn?e(getObj(meterObjectFilter)?.name||''):'', '<div class="inline">'+btn('Foto scannen','meter-scan','primary','data-object="'+e(meterObjectFilter)+'" data-period="'+e(meterMonth)+'"')+btn(externalMailAllowed()?'PDF / E-Mail':'PDF herunterladen','meter-export','')+btn('＋ Zähler','new-meter','')+'</div>')+
 '<section class="card meter-controls"><div class="meter-toolbar"><div class="meter-object-control"><label for="meter-filter">Objekt</label><select class="field" id="meter-filter">'+meterObjectOptions(meterObjectFilter)+'</select></div><div class="meter-period-control"><label for="meter-period">'+(meterTab==='year'?'Jahr / Monat':'Ablesemonat')+'</label><div class="meter-period-nav">'+btn('‹','meter-prev','small','aria-label="Vorheriger Zeitraum"')+'<input class="field" type="month" id="meter-period" value="'+e(meterMonth)+'" aria-label="Ablesemonat">'+btn('›','meter-next','small','aria-label="Nächster Zeitraum"')+'</div></div></div>'+
 '<div class="meter-tabs" role="group" aria-label="Zähleransicht">'+[['month','Ablesung'],['year','Jahresübersicht'],['photos','Fotos']].map(([k,label])=>btn(label,'meter-tab',meterTab===k?'primary':'','data-tab="'+k+'" aria-pressed="'+(meterTab===k)+'"')).join('')+'</div>'+
 (meterTab==='month'?'<div class="meter-progress"><div><strong>'+done+' von '+gs.length+' erfasst</strong><span>'+e(meterMonthLabel(meterMonth))+'</span></div><div class="meter-progress-bar" role="progressbar" aria-valuenow="'+percent+'" aria-valuemin="0" aria-valuemax="100" aria-label="Ablesefortschritt"><span style="width:'+percent+'%"></span></div></div>':'')+'</section>'+
 (gs.length?meterSections(gs):'<div class="card">'+empty('Keine Zähler','Lege einen festen Zähler für das Objekt an.',btn('＋ Zähler','new-meter','primary'))+'</div>')+
 (gs.length?'<div class="meter-footer-actions">'+btn('Monatliche Ablesung planen','meter-plan')+'<small>Ein Zähler bleibt in einer Zeile. Tippe auf einen Monatswert, um ihn zu erfassen, zu korrigieren oder zu löschen.</small></div>':'');
}
let workerMeterPeriod=today().slice(0,7),workerMeterView='month';
function openWorkerMeters(oid){
 const o=getObj(oid);if(!o||!Cloud.allowed(oid))return;const gs=meterGroups(state.meters,oid),p=workerMeterPeriod,prev=meterMove(p,-1),periods=workerMeterView==='year'?Array.from({length:12},(_,i)=>p.slice(0,4)+'-'+String(i+1).padStart(2,'0')):[prev,p];
 const tr=key=>Workflow.t(key),label=v=>new Date(v+'-01T12:00:00').toLocaleDateString(Workflow.locale(),{month:'short',year:workerMeterView==='year'?undefined:'numeric'}),num=v=>Number(v).toLocaleString(Workflow.locale(),{maximumFractionDigits:4});
 const control='<label>'+e(tr('meterMonth'))+'<input type="month" id="worker-meter-period" class="field" value="'+e(p)+'"></label><div class="wf-segment">'+['month','year','photos'].map(k=>'<button type="button" class="wf-btn '+(workerMeterView===k?'active':'')+'" data-worker-meter-view="'+k+'">'+e(tr(k))+'</button>').join('')+'</div>';
 const val=(g,period)=>{const r=g.readings.get(period);return '<td class="meter-month-cell '+(period===p?'active-month':'')+'"><button class="meter-cell-button '+(r?'has-reading':'missing-reading')+'" data-action="meter-read" '+meterAttrs(g,period)+' aria-label="'+e(tr('readMeter')+' · '+g.owner+' · '+label(period)+(r?' · '+num(r.value)+' '+g.unit:''))+'" '+(!Cloud.can('meters')?'disabled':'')+'>'+e(r?num(r.value):'＋')+'</button></td>';};
 const table='<div class="meter-scroll worker-meter-scroll"><table class="meter-table"><thead><tr><th class="meter-name-col">'+e(L('Zähler / Standort'))+'</th>'+periods.map(v=>'<th>'+e(label(v))+'</th>').join('')+(workerMeterView==='month'?'<th>'+e(L('Verbrauch'))+'</th>':'')+'</tr></thead><tbody>'+gs.map(g=>'<tr><th scope="row" class="meter-name-col">'+e(g.owner)+'<small style="display:block">'+e(g.location+' · '+g.unit)+'</small></th>'+periods.map(v=>val(g,v)).join('')+(workerMeterView==='month'?'<td>'+e(meterConsumption(g,p).value===undefined?'–':num(meterConsumption(g,p).value))+'</td>':'')+'</tr>').join('')+'</tbody></table></div>';
 const photos=gs.map(g=>{const r=g.readings.get(p);return '<div class="wf-card"><strong>'+e(g.owner)+'</strong><p>'+e(g.location+' · '+g.serial)+'</p>'+((r?.photos||[]).map(v=>'<img class="wf-photo" src="'+e(v)+'" alt="'+e(L('Zählerfoto'))+'">').join('')||'<p>'+e(L('Kein Foto'))+'</p>')+(Cloud.can('meters')?btn(tr('readMeter'),'meter-read','small',meterAttrs(g,p)):'')+'</div>';}).join('');
 mf(tr('meters')+' · '+o.name,control+'<p>'+gs.filter(g=>g.readings.has(p)).length+' / '+gs.length+' '+e(tr('recorded'))+'</p>'+(gs.length?(workerMeterView==='photos'?photos:table):'<p>'+e(tr('noMeters'))+'</p>'),btn(tr('close'),'close-modal')+(Cloud.can('meters')?btn(L('Foto scannen'),'meter-scan','primary','data-object="'+e(oid)+'" data-period="'+e(p)+'"'):'')+(gs.length?btn(L(externalMailAllowed()?'PDF / E-Mail':'PDF herunterladen'),'meter-export','','data-object="'+e(oid)+'" data-period="'+e(p)+'"'):'')+(Cloud.can('meters')&&gs.length?btn(L('Monat erfassen'),'meter-bulk','primary','data-object="'+e(oid)+'"'):''));
 meterMonth=p;document.getElementById('worker-meter-period').onchange=ev=>{if(validMeterMonth(ev.target.value)){workerMeterPeriod=ev.target.value;openWorkerMeters(oid);}};modal.querySelectorAll('[data-worker-meter-view]').forEach(b=>b.onclick=()=>{workerMeterView=b.dataset.workerMeterView;openWorkerMeters(oid);});
}
function selectedMeter(id,objectId){return meterGroups(state.meters,'all').find(g=>g.id===id&&g.objectId===objectId)}
function meterDetail(id,objectId){
 const g=selectedMeter(id,objectId);if(!g||!meterExportAllowed(objectId))return;
 const root=meterInfo(g.root),checks=g.records.filter(m=>m.note&&(!m.readingRemoved||m.note.includes('Originalspalten'))).map(m=>'<details><summary>'+e(meterMonthLabel(meterPeriod(m)))+' – Hinweise</summary><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+e(m.note)+'</p></details>').join('');
 mf(g.owner,'<div class="meter-details"><p><b>Objekt:</b> '+e(getObj(g.objectId)?.name||'Ohne Objekt')+'</p><p><b>Standort:</b> '+e(g.location||'–')+'</p><p><b>Aktuelle Zählernummer:</b> '+e(g.serial||g.name)+'</p><p><b>Alte Zählernummer:</b> '+e(g.previousSerial||root.previousSerial||'–')+'</p><p><b>Register:</b> '+e(g.register||'–')+' · '+e(g.kind+' / '+g.unit)+'</p></div>'+checks,(adminCalendarAccess()?btn('Zähler löschen','meter-remove-group','danger',meterAttrs(g)):'')+btn('Schließen','close-modal')+btn('Ablesung bearbeiten','meter-read','primary',meterAttrs(g,meterMonth)));
}
function meterBuildReading(g,p,value,date,serial,note,photos){
 const existing=meterReading(g,p)?.record||g.records.find(m=>m.isDefinition&&m.readingRemoved&&meterPeriod(m)===p),info=meterInfo(g.root),b=existing||{};
 if(existing?.readingRemoved&&existing.note?.includes('Originalspalten')&&!note.includes(existing.note))note=existing.note+(note?'\nKorrektur: '+note:'');
 const preceding=[...g.readings.values()].filter(r=>r.period<p&&r.serial).sort((a,b)=>b.period.localeCompare(a.period))[0];
 const previous=preceding?.serial||g.serial;
 const r={...b,id:existing?.id||uid(),meterKey:existing?.id===g.id?'':g.id,name:g.name,objectId:g.objectId,kind:g.kind,unit:g.unit,period:p,value,date:date||p+'-01',dateUnknown:!date,owner:g.owner,location:g.location,serial:serial||'',previousSerial:serial&&previous&&meterSerialNorm(serial)!==meterSerialNorm(previous)?previous:b.previousSerial||g.previousSerial||info.previousSerial||'',register:g.register,note,photos};
 delete r.isDefinition;delete r.readingRemoved;
 if(!r.meterKey)delete r.meterKey;
 if(!r.dateUnknown)delete r.dateUnknown;
 // Existing source documentation stays intact, even when the monthly value is corrected.
 return r;
}
function meterApplyRecords(records,message){
 const old=state.meters,byId=new Map(records.map(r=>[r.id,r]));
 if(records.length>100){notify(L('Bitte höchstens 100 Ablesungen gleichzeitig speichern.'));return}
 state.meters=[...old.map(m=>byId.get(m.id)||m),...records.filter(r=>!old.some(m=>m.id===r.id))];
 if(!persist()){state.meters=old;return}modal.close();render();notify(message);
}
function meterWriteAllowed(oid){return meterExportAllowed(oid)&&(!window.Cloud?.configured||Cloud.can('meters'));}
// A removed month stays empty even if the historical import also contains its value.
function meterRemovalRecords(g,p){
 const reading=meterReading(g,p);if(!reading)return [];
 const original=g.records.filter(m=>!m.isDefinition&&meterPeriod(m)===p);
 const targets=original.length?original:[meterBuildReading(g,p,0,'',reading.serial,'',[])];
 return targets.map(m=>({...m,...meterInfo(m),note:m.note?.includes('Originalspalten')?m.note:'',period:p,value:0,photos:[],isDefinition:true,readingRemoved:true}));
}
function meterGroupFingerprint(g){return JSON.stringify([...g.records].sort((a,b)=>a.id.localeCompare(b.id)))}
function meterRemoveReading(id,objectId,p){
 const g=selectedMeter(id,objectId),r=g&&meterReading(g,p);if(!r||!validMeterMonth(p)||!meterWriteAllowed(objectId))return;
 const fingerprint=meterGroupFingerprint(g),account=window.Cloud?.currentEmail?.()||'';
 const summary=e(g.owner)+' · '+e(getObj(g.objectId)?.name||L('Ohne Objekt'))+'<br>'+e(meterMonthLabel(p)+' · '+meterNum(r.value)+' '+g.unit)+(r.serial?'<br>'+e(r.serial):'');
 mf(L('Ablesung löschen?'),'<form id="meter-remove-reading-form"><div class="notice"><strong>'+summary+'</strong></div><p>'+e(L('Nur dieser Monatswert und die zugehörigen Fotos werden aus der Übersicht entfernt. Der Zähler und alle übrigen Monate bleiben erhalten.'))+'</p>'+(r.duplicates?'<p>'+e(L('Für diesen Monat gibt es mehrere Ablesungen. Alle werden entfernt.'))+'</p>':'')+'</form>',btn(L('Abbrechen'),'meter-read','',meterAttrs(g,p))+'<button type="submit" class="btn danger" form="meter-remove-reading-form">'+e(L('Ablesung löschen'))+'</button>');
 $('#meter-remove-reading-form').onsubmit=ev=>{
  ev.preventDefault();const current=selectedMeter(id,objectId);
  if(!current||!meterWriteAllowed(objectId)||account!==(window.Cloud?.currentEmail?.()||'')||meterGroupFingerprint(current)!==fingerprint){notify(L('Die Daten haben sich geändert. Bitte erneut öffnen.'));return;}
  meterApplyRecords(meterRemovalRecords(current,p),L('Ablesung entfernt.'));
 };
}
function meterGroupDeleteReady(){return !window.Cloud?.configured||Cloud.reportReady?.()===true}
function meterRemoveGroup(id,objectId){
 if(!adminCalendarAccess())return;
 const g=selectedMeter(id,objectId);if(!g)return;
 if(!meterGroupDeleteReady()){notify('Bitte zuerst alle Änderungen synchronisieren.');return;}
 if(g.records.length>100){notify('Dieser Zähler enthält mehr als 100 Datensätze. Bitte wende dich an die Administration für eine sichere Sammellöschung.');return;}
 const fingerprint=meterGroupFingerprint(g),account=window.Cloud?.currentEmail?.()||'';
 mf('Zähler vollständig löschen?','<form id="meter-remove-group-form"><div class="notice"><strong>'+e(g.owner)+' · '+e(getObj(g.objectId)?.name||'Ohne Objekt')+'</strong><p>'+e(g.serial||g.name)+'</p></div><p>Dieser Zähler mit '+g.readings.size+' Monatswerten und allen zugehörigen Fotos wird dauerhaft entfernt. Andere Zähler bleiben erhalten.</p><label><input type="checkbox" name="confirmRemoval" required> Ich möchte diesen Zähler vollständig löschen.</label></form>',btn('Abbrechen','meter-detail','',meterAttrs(g))+'<button type="submit" class="btn danger" form="meter-remove-group-form">Zähler endgültig löschen</button>');
 const form=$('#meter-remove-group-form');
 form.onsubmit=ev=>{
  ev.preventDefault();if(!form.elements.confirmRemoval.checked||!adminCalendarAccess()||!meterGroupDeleteReady()||account!==(window.Cloud?.currentEmail?.()||''))return;
  const current=selectedMeter(id,objectId);
  if(!current||meterGroupFingerprint(current)!==fingerprint){notify('Die Daten haben sich geändert. Bitte erneut öffnen.');return;}
  const old=state.meters,ids=new Set(current.records.map(m=>m.id));state.meters=old.filter(m=>!ids.has(m.id));
  if(!persist()){state.meters=old;return;}modal.close();render();notify('Zähler gelöscht.');
 };
}
function meterFormBack(oid){return employeeActive()?btn(L('Zurück'),'worker-meter-back','','data-object="'+e(oid)+'"'):btn(L('Abbrechen'),'close-modal');}
function meterReadForm(id,objectId,p){
 const g=selectedMeter(id,objectId);if(!g||!validMeterMonth(p)||!meterWriteAllowed(objectId))return;
 const r=meterReading(g,p),last=[...g.readings.values()].filter(x=>x.period<p&&x.serial).sort((a,b)=>b.period.localeCompare(a.period))[0],old=r?.record,serial=r?r.serial:last?.serial||g.serial;
 const account=window.Cloud?.currentEmail?.()||'';let pics=[...(r?.photos||[])],busy=false;
 const markup=()=>pics.map((photo,i)=>'<div class="photo-tile"><img src="'+photo+'" alt="'+e(L('Zählerfoto'))+' '+(i+1)+'"><button class="btn small" type="button" data-remove-reading-photo="'+i+'">'+e(L('Entfernen'))+'</button></div>').join('');
 mf(L('Ablesung')+' – '+meterMonthLabel(p),'<form id="recordform"><div class="notice"><strong>'+e(g.owner)+'</strong><p>'+e(g.location+' · '+L(g.kind)+' · '+g.unit)+'</p>'+(last?'<p>'+e(L('Vorheriger dokumentierter Stand'))+': '+e(meterNum(last.value)+' '+g.unit+' ('+meterMonthLabel(last.period)+')')+'</p>':'')+'</div>'+inp(L('Zählerstand')+' ('+g.unit+')','value',r?.value??'','number','required min="0" step="any" inputmode="decimal"')+inp(L('Ablesedatum (optional)'),'date',r?.date||(p===today().slice(0,7)?today():''),'date')+inp(L('Zählernummer (bei Wechsel ändern)'),'serial',serial,'text','maxlength="100"')+'<div id="reading-warning" class="meter-alert" role="status"></div>'+ta(L('Bemerkungen / Zählerwechsel'),'note',old?.note||'','rows="3"')+'<label>'+e(L('Zählerfotos (bis zu 4)'))+'</label><div class="meter-file-row"><label class="btn" for="reading-camera">'+e(L('Kamera öffnen'))+'</label><input id="reading-camera" type="file" accept="image/*" capture="environment" class="sr-only"><label class="btn" for="reading-files">'+e(L('Fotos auswählen'))+'</label><input id="reading-files" type="file" accept="image/*" multiple class="sr-only"></div><div class="photo-grid" id="reading-preview">'+markup()+'</div></form>',(r?btn(L('Ablesung löschen'),'meter-remove-reading','danger',meterAttrs(g,p)):'')+meterFormBack(objectId)+'<button type="submit" class="btn primary" form="recordform">'+e(L('Speichern'))+'</button>');
 const f=$('#recordform'),preview=$('#reading-preview'),save=modal.querySelector('[form="recordform"]'),remove=modal.querySelector('[data-action="meter-remove-reading"]');
 const warning=()=>{const v=f.elements.value.value,s=f.elements.serial.value;$('#reading-warning').textContent=last&&s&&meterSerialNorm(s)!==meterSerialNorm(last.serial)?L('Zählerwechsel – kein Verbrauch über den Wechsel berechnet.'):last&&v!==''&&+v<last.value?L('Achtung: Stand ist niedriger als zuvor. Zählernummer oder Eingabe prüfen.'):'';};
 f.addEventListener('input',warning);warning();
 preview.onclick=ev=>{const b=ev.target.closest('[data-remove-reading-photo]');if(b&&!busy){pics.splice(+b.dataset.removeReadingPhoto,1);preview.innerHTML=markup()}};
 const load=async ev=>{if(busy)return;busy=true;save.disabled=true;if(remove)remove.disabled=true;const files=[...ev.target.files];if(files.length>4-pics.length)notify(L('Maximal 4 Fotos pro Ablesung.'));for(const file of files.slice(0,4-pics.length)){try{pics.push(await compressPhoto(file))}catch{notify(L('Foto konnte nicht gelesen werden.'))}}preview.innerHTML=markup();ev.target.value='';busy=false;save.disabled=false;if(remove)remove.disabled=false;};
 $('#reading-camera').onchange=load;$('#reading-files').onchange=load;
 f.onsubmit=ev=>{ev.preventDefault();if(busy||account!==(window.Cloud?.currentEmail?.()||'')||!meterWriteAllowed(objectId))return;const d=Object.fromEntries(new FormData(f));if(d.value===''||!Number.isFinite(+d.value)||+d.value<0||(d.date&&!validDate(d.date)))return;
  if(last&&meterSerialNorm(d.serial)===meterSerialNorm(last.serial)&&+d.value<last.value&&!confirm(L('Der Stand ist niedriger als zuvor. Trotzdem speichern?')))return;
  const sourceNote=old?.note||'',note=sourceNote.includes('Originalspalten')&&!d.note.includes(sourceNote)?sourceNote+'\nKorrektur: '+d.note:d.note;
  meterApplyRecords([meterBuildReading(g,p,+d.value,d.date,d.serial.trim(),note,pics)],L('Ablesung gespeichert.'));
 };
}
function meterBulk(objectId){
 if(!meterWriteAllowed(objectId))return;const account=window.Cloud?.currentEmail?.()||'';const gs=meterGroups(state.meters,objectId);if(!gs.length)return;
 mf(L('Monat erfassen')+' – '+meterMonthLabel(meterMonth),'<form id="bulk-meter-form">'+inp(L('Ablesedatum für neue Werte (optional)'),'date',meterMonth===today().slice(0,7)?today():'','date')+'<p class="sub">'+e(L('Leere Felder bleiben unverändert. Zählerwechsel und Fotos über die einzelne Ablesung erfassen.'))+'</p><div class="meter-bulk-list">'+gs.map((g,i)=>{const r=meterReading(g,meterMonth),prev=meterReading(g,meterMove(meterMonth,-1));return '<label class="meter-bulk-row"><div><strong>'+e(g.owner)+'</strong><small>'+e(g.location+(prev?' · Vormonat '+meterNum(prev.value)+' '+g.unit:''))+'</small></div><input class="field" type="number" step="any" min="0" inputmode="decimal" name="value_'+i+'" aria-label="'+e(g.owner+' '+g.location+' Zählerstand')+'" value="'+e(r?.value??'')+'" placeholder="–"></label>'}).join('')+'</div></form>',meterFormBack(objectId)+'<button type="submit" class="btn primary" form="bulk-meter-form">'+e(L('Ablesungen speichern'))+'</button>');
 $('#bulk-meter-form').onsubmit=ev=>{ev.preventDefault();if(account!==(window.Cloud?.currentEmail?.()||'')||!meterWriteAllowed(objectId))return;const d=Object.fromEntries(new FormData(ev.target)),records=[];if(d.date&&!validDate(d.date))return;
  for(let i=0;i<gs.length;i++){const g=gs[i],v=d['value_'+i],r=meterReading(g,meterMonth),prev=meterReading(g,meterMove(meterMonth,-1));if(v===''||+v===r?.value)continue;if(!Number.isFinite(+v)||+v<0)return;
   const serial=r?r.serial:prev?.serial||g.serial;if(prev&&serial&&meterSerialNorm(serial)===meterSerialNorm(prev.serial)&&+v<prev.value){notify(L('Niedriger Stand bei')+' '+g.owner+'. '+L('Bitte einzeln prüfen oder Zählerwechsel erfassen.'),6000);return;}
   records.push(meterBuildReading(g,meterMonth,+v,d.date,serial,r?.record?.note||'',r?.photos||[]));
  }
  if(!records.length){modal.close();notify(L('Keine Änderungen.'));return}meterApplyRecords(records,records.length+' '+L('Ablesungen gespeichert.'));
 };
}
function meterPlan(){
 const select=meterObjectFilter!=='none'&&meterObjectFilter!=='all'?meterObjectFilter:'';
 mf('Monatliche Ablesung planen','<form id="meterplanform">'+objectSelect(select)+inp('Erster Termin','date',today(),'date','required')+'<p class="sub">Beim Erledigen des Auftrags wird der nächste monatliche Termin automatisch angelegt.</p></form>',btn('Abbrechen','close-modal')+'<button type="submit" form="meterplanform" class="btn primary">Termin anlegen</button>');
 $('#meterplanform').onsubmit=ev=>{ev.preventDefault();const d=Object.fromEntries(new FormData(ev.target)),o=getObj(d.objectId);if(!o||!validDate(d.date)){notify('Objekt und Datum auswählen.');return}
  if(state.jobs.some(j=>j.objectId===o.id&&j.repeat==='Monatlich'&&j.status!=='Erledigt'&&j.title.startsWith('Zählerablesung –'))){notify('Für dieses Objekt ist bereits eine monatliche Zählerablesung geplant.');return}
  const job={id:uid(),title:'Zählerablesung – '+o.name,date:d.date,objectId:o.id,city:o.city,address:o.address,postal:o.postal,categories:['Kontrollgang'],priority:'Normal',status:'Offen',repeat:'Monatlich',note:'Zählerstände erfassen und Fotodokumentation erstellen.',assignee:'',checklist:[{text:'Zählerstände erfassen',done:false},{text:'Zählerfotos ergänzen',done:false},{text:'Protokoll prüfen / versenden',done:false}],photos:[],nextId:'',lat:o.lat??null,lon:o.lon??null};
  const old=state.jobs;state.jobs=[...old,job];if(!persist()){state.jobs=old;return}modal.close();render();notify('Monatliche Ablesung im Kalender angelegt.');
 };
}
function scanMeterAllowed(oid){
 return meterExportAllowed(oid)&&!!getObj(oid)&&(!window.Cloud?.configured||Cloud.can('meters'));
}
function openMeterScan(oid='',period=meterMonth){
 if(window.Cloud?.configured&&!Cloud.can('meters')){notify(L('Keine Bearbeitungsfreigabe.'));return;}
 const allowedObjects=state.objects.filter(o=>scanMeterAllowed(o.id));
 if(!allowedObjects.length){notify(L('Keine freigegebenen Objekte.'));return;}
 const selected=allowedObjects.some(o=>o.id===oid)?oid:'',account=window.Cloud?.currentEmail?.()||'';
 mf(L('Zähler per Foto erfassen'),'<form id="meter-scan-start">'+(selected?'<p><strong>'+e(getObj(selected).name)+'</strong></p><input type="hidden" name="object" value="'+e(selected)+'">':'<label>'+e(L('Objekt auswählen'))+'<select class="field" name="object" required><option value="">'+e(L('Bitte auswählen'))+'</option>'+allowedObjects.map(o=>'<option value="'+e(o.id)+'">'+e(o.name)+'</option>').join('')+'</select></label>')+inp(L('Ablesemonat'),'period',validMeterMonth(period)?period:today().slice(0,7),'month','required')+'<p class="sub">'+e(L('Fotografiere den Zähler so, dass Nummer und Anzeige gut lesbar sind. Die Erkennung schlägt Werte vor; du prüfst und speicherst sie.'))+'</p><div class="meter-file-row"><label class="btn primary" for="scan-camera">'+e(L('Kamera öffnen'))+'</label><input id="scan-camera" type="file" accept="image/*" capture="environment" class="sr-only"><label class="btn" for="scan-gallery">'+e(L('Fotos auswählen'))+'</label><input id="scan-gallery" type="file" accept="image/*" class="sr-only"></div><p id="scan-message" class="sub" role="status"></p><div id="scan-preview"></div></form>',(selected?meterFormBack(selected):btn(L('Abbrechen'),'close-modal'))+btn(L('Manuell erfassen'),'meter-scan-manual','', 'data-id="'+e(selected)+'"'));
 const f=$('#meter-scan-start'),msg=$('#scan-message');let busy=false;
 const load=async ev=>{
  if(busy)return;const file=ev.target.files[0],objectId=f.elements.object.value,p=f.elements.period.value;if(!file)return;
  if(!scanMeterAllowed(objectId)||!validMeterMonth(p)){notify(L('Bitte ein freigegebenes Objekt auswählen.'));ev.target.value='';return;}
  if(file.size>25000000){notify(L('Foto ist zu groß.'));return;}
  busy=true;for(const el of f.querySelectorAll('input,select'))el.disabled=true;msg.textContent=L('Foto wird gelesen …');
  const current=()=>f.isConnected&&modal.open&&(window.Cloud?.currentEmail?.()||'')===account&&scanMeterAllowed(objectId);
  let photo;try{photo=await compressPhoto(file);}catch{if(current())notify(L('Foto konnte nicht gelesen werden.'));busy=false;for(const el of f.querySelectorAll('input,select'))el.disabled=false;return;}
  if(!current())return;$('#scan-preview').innerHTML='<img class="scan-preview" src="'+e(photo)+'" alt="'+e(L('Zählerfoto'))+'">';
  // The uncompressed image is sent only to the local OCR worker. The saved photo follows existing size limits.
  let result='',failed=false;
  try{result=await MeterOCR.recognize(file,v=>{if(current())msg.textContent=L('Foto wird gelesen …')+(v>0?' '+Math.round(v*100)+' %':'');});}catch{failed=true;}
  if(current())meterScanReview(objectId,p,photo,result,failed);
 };
 $('#scan-camera').onchange=load;$('#scan-gallery').onchange=load;
}
function scanManual(){
 const f=$('#meter-scan-start'),id=f?.elements.object.value,p=f?.elements.period.value;if(!scanMeterAllowed(id)||!validMeterMonth(p)){notify(L('Bitte ein freigegebenes Objekt auswählen.'));return;}
 meterScanReview(id,p,'','',true);
}
function meterScanReview(oid,period,photo,recognized,failed){
 if(!scanMeterAllowed(oid)||!validMeterMonth(period))return;
 const gs=meterGroups(state.meters,oid),known=gs.map(g=>({id:g.id,serials:[...new Set([g.serial,meterReading(g,period)?.serial].filter(Boolean))],register:g.register}));
 const guess=MeterOCR.analyse(recognized,known),matched=gs.find(g=>g.id===guess.meterId),account=window.Cloud?.currentEmail?.()||'';
 mf(L('Zählerstand prüfen'),'<form id="meter-scan-review"><p><strong>'+e(getObj(oid).name)+'</strong> · '+e(meterMonthLabel(period))+'</p>'+(photo?'<img class="scan-preview" src="'+e(photo)+'" alt="'+e(L('Zählerfoto'))+'">':'')+'<p class="notice">'+e(failed?L('Keine automatische Erkennung verfügbar. Du kannst alles manuell eingeben.'):matched?L('Zählernummer erkannt. Bitte Nummer, Zuordnung und Stand prüfen.'):L('Keine eindeutige Zählerzuordnung. Bitte Zähler auswählen oder neu anlegen.'))+'</p><label>'+e(L('Zähler auswählen'))+'<select class="field" name="meter" required><option value="">'+e(L('Bitte auswählen'))+'</option>'+gs.map(g=>'<option value="'+e(g.id)+'" '+(g.id===guess.meterId?'selected':'')+'>'+e([g.owner,g.location,g.serial].filter(Boolean).join(' · '))+'</option>').join('')+'<option value="@new">'+e(L('Neuen Zähler anlegen'))+'</option></select></label><div id="scan-new" hidden>'+inp(L('Zählerbesitzer / Bezeichnung'),'owner','','text','maxlength="120"')+inp(L('Standort / Etage'),'location','','text','maxlength="80"')+'<label>'+e(L('Zählerart'))+'<select class="field" name="kind">'+['Strom','Wasser','Gas','Wärme','Sonstiges'].map(k=>'<option value="'+k+'">'+e(L(k))+'</option>').join('')+'</select></label>'+inp(L('Einheit'),'unit','kWh','text','maxlength="20"')+'</div>'+inp(L('Zählernummer'),'serial',guess.serial||matched?.serial||'','text','required maxlength="100"')+inp(L('Zählerstand'),'value',guess.value??'','number','required min="0" step="any" inputmode="decimal"')+inp(L('Ablesedatum (optional)'),'date',period===today().slice(0,7)?today():'','date')+ta(L('Notizen'),'note','')+'<p id="scan-existing" class="sub"></p>'+(recognized?'<details><summary>'+e(L('Erkannten Text anzeigen'))+'</summary><pre class="scan-raw">'+e(recognized.slice(0,2000))+'</pre></details>':'')+'<label class="checkboxrow"><input type="checkbox" name="confirmed" required><span>'+e(L('Ich habe Zähler, Nummer und Stand kontrolliert.'))+'</span></label></form>',meterFormBack(oid)+btn(L('Neues Foto'),'meter-scan','','data-object="'+e(oid)+'" data-period="'+e(period)+'"')+'<button type="submit" class="btn primary" form="meter-scan-review">'+e(L('Speichern'))+'</button>');
 const f=$('#meter-scan-review');
 function changed(choose=false){
  const g=gs.find(m=>m.id===f.elements.meter.value),isNew=f.elements.meter.value==='@new',r=g&&meterReading(g,period);
  $('#scan-new').hidden=!isNew;for(const el of $('#scan-new').querySelectorAll('input,select'))el.disabled=!isNew;
  f.elements.owner.required=isNew;f.elements.unit.required=isNew;
  if(choose&&g){if(!f.elements.serial.value||!guess.serial||guess.meterId)f.elements.serial.value=g.serial||'';f.elements.confirmed.checked=false;}
  $('#scan-existing').textContent=r?L('Für diesen Monat ist bereits ein Stand gespeichert.')+' '+meterNum(r.value)+' '+g.unit:'';
 }
 changed();f.elements.meter.onchange=()=>changed(true);f.elements.kind.onchange=()=>{f.elements.unit.value=['Wasser','Gas'].includes(f.elements.kind.value)?'m³':'kWh';};
 f.addEventListener('input',ev=>{if(ev.target!==f.elements.confirmed)f.elements.confirmed.checked=false;});
 f.onsubmit=ev=>{
  ev.preventDefault();const d=Object.fromEntries(new FormData(f)),serial=d.serial?.trim(),value=Number(d.value);
  if((window.Cloud?.currentEmail?.()||'')!==account||!scanMeterAllowed(oid)||!d.confirmed||!serial||d.value===''||!Number.isFinite(value)||value<0||(d.date&&!validDate(d.date)))return;
  const fresh=meterGroups(state.meters,oid),g=fresh.find(m=>m.id===d.meter),conflict=fresh.some(m=>m.id!==d.meter&&MeterOCR.normalize(m.serial)===MeterOCR.normalize(serial));
  if(conflict){notify(L('Diese Zählernummer ist bereits einem anderen Zähler dieses Objekts zugeordnet.'));return;}
  let record;
  if(d.meter==='@new'){
   if(!d.owner?.trim()||!d.unit?.trim())return;
   record={id:uid(),objectId:oid,name:[d.owner.trim(),d.location?.trim(),serial].filter(Boolean).join(' · '),owner:d.owner.trim(),location:d.location?.trim()||'',serial,kind:d.kind,unit:d.unit.trim(),register:d.kind==='Strom'?'1.8.0':'',period,value,date:d.date||period+'-01',...(d.date?{}:{dateUnknown:true}),note:d.note,photos:photo?[photo]:[]};
  }else if(g){
   const old=meterReading(g,period),previous=[...g.readings.values()].filter(r=>r.period<period).sort((a,b)=>b.period.localeCompare(a.period))[0];
   if(old?.record&&!confirm(L('Für diesen Monat ist bereits ein Stand gespeichert. Möchtest du ihn aktualisieren?')))return;
   if(g.serial&&MeterOCR.normalize(g.serial)!==MeterOCR.normalize(serial)&&!confirm(L('Die Zählernummer ist anders. Zählerwechsel bestätigen?')))return;
   if(previous&&MeterOCR.normalize(previous.serial)===MeterOCR.normalize(serial)&&value<previous.value&&!confirm(L('Der Stand ist niedriger als zuvor. Trotzdem speichern?')))return;
   const photos=[...(old?.photos||[])];if(photo&&!photos.includes(photo)){if(photos.length>=4){if(!confirm(L('Bereits 4 Fotos vorhanden. Das letzte Foto ersetzen?')))return;photos.pop();}photos.push(photo);}
   const note=[old?.record?.note,d.note].filter(Boolean).join('\n');
   record=meterBuildReading(g,period,value,d.date,serial,note,photos);
  }else return;
  meterMonth=period;workerMeterPeriod=period;if(adminCalendarAccess())meterObjectFilter=oid;
  meterApplyRecords([record],L('Ablesung gespeichert.'));
 };
}

function meterExportAllowed(oid){
 // A role/assignment check is repeated at submission, not only in the UI.
 return !window.Cloud?.configured||Cloud.canAdmin()||!!(oid&&oid!=='all'&&oid!=='none'&&getObj(oid)&&Cloud.allowed(oid));
}
function meterReportReady(){
 return !window.Cloud?.configured||(Cloud.reportReady?.()!==false&&!Cloud.isPending?.()&&!Cloud.queueState?.().count&&navigator.onLine!==false);
}
// The mail client owns the real From address; never add a spoofable From header to mailto.
function externalMailAllowed(){return !window.Cloud?.configured||(Cloud.canExternalMail?.()??(Cloud.canAdmin()||Cloud.role==='lead'));}
function emailSenderHint(){
 const sender=String(state.company.email||'').trim();
 return '<div class="notice email-sender-hint"><strong>'+e(L('Vorgesehenes Absenderkonto'))+'</strong><p dir="ltr">'+e(sender||L('Firmen-E-Mail nicht hinterlegt'))+'</p><small>'+e(L('Im E-Mail-Programm unter „Von“ das Firmenkonto auswählen. Die App kann den Absender nicht automatisch festlegen.'))+'</small></div>';
}
function objectRecipient(o,type){const key={general:'emailGeneral',damage:'emailTechnical',meter:'emailMeters'}[type];return String(o?.[key]||'').trim();}
function buildMeterReport(d){
 const gs=meterGroups(state.meters,d.object);if(!gs.length||!validMeterMonth(d.period))throw Error('empty meter report');
  const periods=d.scope==='year'?Array.from({length:12},(_,i)=>d.period.slice(0,4)+'-'+String(i+1).padStart(2,'0')):[meterMove(d.period,-1),d.period];
  const groups=new Map();for(const g of gs){const o=getObj(g.objectId),k=o?.id||'none';if(!groups.has(k))groups.set(k,{name:o?.name||'Ohne Objekt',address:o?[o.address,o.postal,o.city].filter(Boolean).join(' '):'',rows:[]});
   const r=meterReading(g,d.period);groups.get(k).rows.push({owner:g.owner,location:g.location,serial:r?.serial||g.serial,previousSerial:g.previousSerial,register:g.register,unit:g.unit,values:periods.map(p=>g.readings.has(p)?meterNum(g.readings.get(p).value):''),photos:r?.photos||[],date:r?.date?short(r.date):'',note:r?.record?.note?.includes('Originalspalten')?(r.record.note.match(/Vermerk: ([^.]+\.\d{4}(?: \(Jahreszahl unklar, prüfen\))?)/)?.[1]||'Historische Angaben aus Dokumentation; Zählerwechsel prüfen.')+(r.record.note.includes('Juni 2027')?' · Zusätzliche Juni-Spalte mit unklarer Datierung.':''):r?.note||''});
  }
 const blob=window.createMeterOverviewPdf({company:state.company,groups:[...groups.values()],months:periods.map(p=>fmt(p+'-01',{month:'short',year:'2-digit'})),period:meterMonthLabel(d.period),created:short(today())});
 const name=d.object==='all'?'Alle-Objekte':(getObj(d.object)?.name||'Ohne-Objekt').replace(/[^\p{L}\p{N}-]+/gu,'-').slice(0,80),filename='Zaehlerprotokoll-'+name+'-'+d.period+'.pdf',subject='Zählerprotokoll – '+(getObj(d.object)?.name||'Objekte')+' – '+meterMonthLabel(d.period),body='Guten Tag,\n\nanbei das Zählerprotokoll für '+meterMonthLabel(d.period)+'.\n\n'+companyEmailSignature();
 return {blob,filename,subject,body,recipient:String(d.recipient||'').trim(),object:d.object,period:d.period,count:gs.length};
}
// Keep the object URL alive while Safari/Files processes the download.
function downloadMeterReport(report){
 const a=document.createElement('a'),url=URL.createObjectURL(report.blob);
 a.href=url;a.download=report.filename;document.body.appendChild(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
}
function meterShareData(report){
 if(typeof File!=='function'||typeof navigator.share!=='function'||typeof navigator.canShare!=='function')return null;
 try{
  const files=[new File([report.blob],report.filename,{type:'application/pdf'})],data={files,title:report.subject,text:report.body};
  if(!navigator.canShare({files}))return null;
  return navigator.canShare(data)?data:{files};
 }catch{return null;}
}
async function shareMeterReport(report,guard=()=>true){
 if(!externalMailAllowed()||!guard()){notify(L('Keine Bearbeitungsfreigabe.'));return false;}
 const data=meterShareData(report);if(!data){notify(L('Teilen nicht möglich. Bitte PDF herunterladen.'));return false;}
 try{await navigator.share(data);return true;}catch(err){if(err?.name!=='AbortError')notify(L('Teilen nicht möglich. Bitte PDF herunterladen.'));return false;}
}
function meterReportMailDialog(report,guard,back,logoCopied=false){
 const originalGuard=guard;guard=()=>externalMailAllowed()&&originalGuard();if(!guard()){notify(L('Keine Bearbeitungsfreigabe.'));return;}
 const shareable=!!meterShareData(report);
 mf(L('Zählerprotokoll per E-Mail'),'<div id="meterreportmail" class="stack"><div><strong>'+e(report.filename)+'</strong><p class="sub">'+e(report.count+' '+L('Zähler'))+' · PDF</p></div><div><label for="meterreportrecipient">'+e(L('Empfänger'))+'</label><input id="meterreportrecipient" class="field" type="email" dir="ltr" value="'+e(report.recipient)+'" placeholder="name@beispiel.de" required></div>'+emailSenderHint()+'<p class="sub" id="meterreportlogo"></p>'+emailLogoPreview()+'<button type="button" class="btn" id="meterreportcopy">'+e(L('Logo erneut kopieren'))+'</button>'+(shareable?'<p>'+e(L('Optional: PDF über das Teilen-Menü anhängen. Der Empfänger wird dort nicht übernommen.'))+'</p>':'')+'<details id="meterreportmanual" open><summary>'+e(L('1. PDF speichern · 2. E-Mail öffnen'))+'</summary><p class="sub">'+e(L('PDF herunterladen, E-Mail öffnen und die Datei aus Downloads anhängen.'))+'</p><div class="inline"><button type="button" class="btn" id="meterreportdownload">'+e(L('PDF herunterladen'))+'</button><button type="button" class="btn primary" id="meterreportopen">'+e(L('E-Mail öffnen'))+'</button></div></details></div>', '<button type="button" class="btn" id="meterreportback">'+e(L('Zurück'))+'</button>'+(shareable?'<button type="button" class="btn" id="meterreportshare">'+e(L('PDF teilen (ohne Empfänger)'))+'</button>':''));
 const host=$('#meterreportmail'),recipient=$('#meterreportrecipient'),share=$('#meterreportshare'),open=$('#meterreportopen'),copy=$('#meterreportcopy'),download=$('#meterreportdownload');
 let copiedLogo=logoCopied?emailLogo()?.src:null,busy=false;
 const valid=()=>$('#meterreportmail')===host&&guard();
 const hasLogo=()=>!!copiedLogo&&emailLogo()?.src===copiedLogo;
 const update=()=>{const ok=hasLogo();$('#meterreportlogo').textContent=L(ok?'Logo kopiert. In der E-Mail am Ende der Signatur einsetzen.':'Bitte Firmenlogo vor dem E-Mail-Versand kopieren.');copy.disabled=busy;open.disabled=!ok||busy;if(share)share.disabled=!ok||busy;};
 update();
 copy.onclick=async()=>{if(busy||!valid())return;busy=true;update();const logo=emailLogo();try{copiedLogo=await copyEmailLogo(valid)?logo.src:null;}finally{busy=false;if(valid())update();}};
 if(share)share.onclick=()=>{if(busy||!valid()||!hasLogo()){notify(L('Keine Bearbeitungsfreigabe.'));return;}busy=true;update();shareMeterReport(report,valid).then(ok=>{if(!ok&&valid())$('#meterreportmanual').open=true;}).finally(()=>{busy=false;if(valid())update();});};
 download.onclick=()=>{if(!valid()){notify(L('Keine Bearbeitungsfreigabe.'));return;}try{downloadMeterReport(report);notify(L('PDF erstellt.'));}catch{notify(L('PDF konnte nicht erstellt werden.'));}};
 open.onclick=()=>{if(!valid()||!hasLogo()){notify(L('Keine Bearbeitungsfreigabe.'));return;}try{const uri=emailMailto(recipient.value,report.subject,report.body);openMailUri(uri);notify(L('Bitte die PDF in der E-Mail anhängen.'));}catch{notify(L('Bitte Empfänger, Betreff, Nachricht und Firmenlogo prüfen.'));}};
 $('#meterreportback').onclick=back;
}
function meterExportDialog(selected=meterObjectFilter,period=meterMonth,{locked=false,backTo=null,preferredScope=null}={}){
 if(!meterExportAllowed(selected)){notify(L('Keine Bearbeitungsfreigabe.'));return;}
 if(typeof window.createMeterOverviewPdf!=='function'){notify(L('PDF konnte nicht erstellt werden.'));return;}
 const worker=!!(window.Cloud?.configured&&!Cloud.canAdmin()),fixed=worker||locked,account=window.Cloud?.currentEmail?.()||'',mailAllowed=externalMailAllowed();
 const chosenScope=preferredScope||'year';
 const back=()=>{if(backTo)backTo();else if(worker)openWorkerMeters(selected);else modal.close();};
 const scope='<label for="export-scope">'+e(L('Tabellenumfang'))+'</label><select class="field" id="export-scope" name="scope"><option value="year" '+(chosenScope==='year'?'selected':'')+'>'+e(L('Jahresübersicht'))+'</option><option value="month" '+(chosenScope==='month'?'selected':'')+'>'+e(L('Monat mit Vormonat'))+'</option></select>';
 mf(L('Zählerprotokoll erstellen'),'<form id="meterexportform">'+(fixed?'<p><strong>'+e(getObj(selected)?.name||'')+'</strong></p><input type="hidden" name="object" value="'+e(selected)+'">':'<label for="export-object">'+e(L('Objekt auswählen'))+'</label><select class="field" id="export-object" name="object">'+meterObjectOptions(selected)+'</select>')+inp(L('Berichtsmonat'),'period',validMeterMonth(period)?period:meterMonth,'month','required')+scope+(mailAllowed?inp(L('E-Mail-Empfänger (optional)'),'recipient',objectRecipient(getObj(selected),'meter'),'email'):'')+'<p class="sub">'+e(L('Alle Zähler des gewählten Objekts, mit Tabelle und Fotos des Berichtsmonats.'))+'</p>'+(mailAllowed?emailLogoPreview()+emailLogoHelp():'<p class="sub">'+e(L('Zählerstände werden mit der Verwaltung synchronisiert. Für externe Nachrichten bitte „Melden“ verwenden.'))+'</p>')+'</form>',(backTo?'<button type="button" class="btn" id="meterexportback">'+e(L('Zurück'))+'</button>':worker?btn(L('Zurück'),'worker-meter-back','','data-object="'+e(selected)+'"'):btn('Abbrechen','close-modal'))+(mailAllowed?'<button type="submit" value="mail" form="meterexportform" class="btn primary" '+(emailLogo()?'':'disabled')+'>'+e(L('PDF per E-Mail vorbereiten'))+'</button>':'')+'<button type="submit" value="download" form="meterexportform" class="btn '+(mailAllowed?'':'primary')+'" formnovalidate>'+e(L('PDF herunterladen'))+'</button>');
 const form=$('#meterexportform');if(!fixed&&mailAllowed)form.elements.object.onchange=()=>{form.elements.recipient.value=objectRecipient(getObj(form.elements.object.value),'meter');};
 if(backTo)$('#meterexportback').onclick=back;
 let busy=false;
 form.onsubmit=async ev=>{
  ev.preventDefault();if(busy)return;
  const d=Object.fromEntries(new FormData(ev.target));
  const guard=()=> (window.Cloud?.currentEmail?.()||'')===account&&meterExportAllowed(d.object)&&(!fixed||d.object===selected)&&(!worker||!Cloud.canAdmin())&&meterReportReady();
  if(!guard()){notify(L(meterReportReady()?'Keine Bearbeitungsfreigabe.':'Bitte zuerst die Ablesungen mit der Cloud synchronisieren.'));return;}
  if(!validMeterMonth(d.period)||!meterGroups(state.meters,d.object).length){notify(L('Keine Zähler für diese Auswahl.'));return;}
  if(ev.submitter?.value==='mail'){
   if(!externalMailAllowed()){notify(L('Keine Bearbeitungsfreigabe.'));return;}
   const mailGuard=()=>guard()&&externalMailAllowed();
   if(!getObj(d.object)){notify(L('Bitte ein einzelnes Objekt für den E-Mail-Versand auswählen.'));return;}
   if(!emailLogo()){notify(L('Firmenlogo fehlt. Bitte in den Unternehmensdaten hinterlegen.'));return;}
   busy=true;const button=ev.submitter;if(button)button.disabled=true;
   // Clipboard writes start directly from this submit gesture. Sharing itself
   // gets a fresh gesture in the next dialog, which is essential on iOS.
   try{
    const logo=emailLogo()?.src;
    const valid=()=>$('#meterexportform')===form&&mailGuard();
    const copied=await copyEmailLogo(valid);
    if(!valid()){return;}
    const report=buildMeterReport(d);
    meterReportMailDialog(report,mailGuard,()=>meterExportDialog(d.object,d.period,{locked,backTo,preferredScope:d.scope}),copied&&emailLogo()?.src===logo);
   }catch(err){console.error(err);notify(L('PDF konnte nicht erstellt werden.'));}finally{busy=false;if(button)button.disabled=!emailLogo();}
   return;
  }
  try{const report=buildMeterReport(d);downloadMeterReport(report);back();notify(L('PDF erstellt.'));}catch(err){console.error(err);notify(L('PDF konnte nicht erstellt werden.'));}
 };
}


function vEscape(value){return String(value??'').replace(/\\/g,'\\\\').replace(/\r?\n|\r/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,')}
function companyVCard(c=state.company){
 const fn=c.contact||c.name;const lines=['BEGIN:VCARD','VERSION:3.0','FN:'+vEscape(fn),'N:'+vEscape(c.contact||c.name)+';;;;','ORG:'+vEscape(c.name)];
 if(c.position)lines.push('TITLE:'+vEscape(c.position));
 if(c.phone)lines.push('TEL;TYPE=WORK,VOICE:'+vEscape(c.phone));
 if(c.email)lines.push('EMAIL;TYPE=INTERNET,WORK:'+vEscape(c.email));
 if(c.street||c.city||c.postal)lines.push('ADR;TYPE=WORK:;;'+[c.street,c.city,'',c.postal,c.country].map(vEscape).join(';'));
 if(c.website&&/^https?:\/\//i.test(c.website))lines.push('URL:'+vEscape(c.website));
 if(c.tagline)lines.push('NOTE:'+vEscape(c.tagline));
 return lines.concat('END:VCARD','').join('\r\n');
}
function companyPage(){
 const c=state.company, initials=c.name.trim().split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()).join('')||'AO';
 const field=(label,k,type='text',extra='')=>inp(label,k,c[k],type,'maxlength="200" '+extra);
 return heading('Unternehmen','Firmendaten, digitale Visitenkarte und Mitarbeitende verwalten.')+'<div class="grid columns company-layout"><div class="card"><h2>Firmendaten</h2><form id="companyform" class="company-form">'+field('Firmenname','name','text','required placeholder="z. B. Müller Hausservice"')+'<div class="company-logo-editor"><label for="company-logo-input">Firmenlogo</label><div class="logo-controls"><div id="logo-preview">'+logoPreview(c.logo,initials)+'</div><div><input type="file" id="company-logo-input" class="field" accept="image/*"><button type="button" class="btn small" id="remove-company-logo" '+(c.logo?'':'disabled')+'>Logo entfernen</button></div></div><p class="sub">Das Logo erscheint im Kopfbereich, auf der Visitenkarte, im PDF und in E-Mail-Vorlagen mit Logo.</p></div><div class="formgrid"><div>'+field('Ansprechpartner','contact')+'</div><div>'+field('Funktion','position')+'</div></div>'+field('Straße / Hausnummer','street')+'<div class="formgrid"><div>'+field('Postleitzahl','postal')+'</div><div>'+field('Stadt','city')+'</div></div>'+field('Land','country')+'<div class="formgrid"><div>'+field('Telefon','phone','tel')+'</div><div>'+field('E-Mail','email','email')+'</div></div>'+field('Webseite','website','text','placeholder="https://…"')+field('Leistungsbeschreibung (optional)','tagline','text')+'<fieldset class="company-signature"><legend>E-Mail-Standard-Signatur</legend><p class="sub">Wird in alle neuen E-Mail-Vorlagen übernommen. Leer lassen, um die Signatur automatisch aus den Firmendaten zu erstellen.</p>'+ta('Individuelle Signatur (optional)','emailSignature',c.emailSignature||'','rows="5" maxlength="2000" placeholder="'+e(defaultEmailSignature(c))+'"')+'<details><summary>Aktuelle Signatur anzeigen</summary><p class="preserve signature-preview">'+e(companyEmailSignature())+'</p></details></fieldset><button type="submit" class="btn primary">Firmendaten speichern</button></form></div><div class="card company-card-panel"><h2>Digitale Visitenkarte</h2><p class="muted" style="margin-top:5px">Die gespeicherten Kontaktdaten lassen sich per QR-Code direkt ins Adressbuch übernehmen.</p>'+(c.name?'<div class="business-card"><div class="business-brand"><div class="business-mark">'+(c.logo?'<img src="'+c.logo+'" alt="Firmenlogo">':e(initials))+'</div><div><h2>'+e(c.name)+'</h2>'+(c.tagline?'<p>'+e(c.tagline)+'</p>':'')+'</div></div><div class="business-info">'+(c.contact?'<div><strong>'+e(c.contact)+'</strong>'+(c.position?'<p>'+e(c.position)+'</p>':'')+'</div>':'')+(c.phone?'<p>☎ '+e(c.phone)+'</p>':'')+(c.email?'<p>✉ '+e(c.email)+'</p>':'')+([c.street,c.postal,c.city].some(Boolean)?'<p>⌖ '+e([c.street,[c.postal,c.city].filter(Boolean).join(' '),c.country].filter(Boolean).join(' · '))+'</p>':'')+(c.website?'<p>◎ '+e(c.website)+'</p>':'')+'</div><div class="business-qr"><canvas id="businessqr" aria-label="QR-Code der digitalen Visitenkarte"></canvas><div id="qr-message" class="sub">Mit der Handykamera scannen</div></div></div><div class="inline" style="margin-top:13px">'+btn('QR-Code PNG','download-business-qr','primary')+btn('Visitenkarte (.vcf)','download-vcard')+'</div>':'<div class="empty"><span class="big">▣</span><h3>Noch keine Firmendaten</h3><p>Speichere zuerst deinen Firmennamen und deine Kontaktdaten.</p></div>')+'</div></div><section class="card company-team"><div class="sectionhead"><div><h2>Mitarbeitende</h2><p class="sub">'+state.employees.length+' Einträge in deiner Mitarbeiterliste</p></div>'+btn('＋ Mitarbeitende','new-employee','primary')+'</div><p class="notice">'+(window.Cloud?.configured?'Die Mitarbeiterliste ist mit der Cloud synchronisiert. Den tatsächlichen Zugriff verwaltet die Geschäftsleitung über Cloud-Team. Einladungen werden als E-Mail-Entwurf geöffnet.':'Die Einladungen öffnen die App und können einen Firmennamen vorgeben. Die Mitarbeiterliste ist lokal; Rollen sind Funktionsbezeichnungen, keine Zugriffsrechte. Für einen privaten ChatGPT-Site-Link musst du den Zugang zusätzlich freigeben. Gemeinsame, synchronisierte Aufträge erfordern eine Online-Datenbank.')+'</p>'+(state.employees.length?'<div class="grid objects" style="margin-top:14px">'+state.employees.map(x=>'<div class="card employee-card"><div class="objectband"><div class="objecticon">'+e(x.name.trim()[0]?.toUpperCase()||'M')+'</div><div><h3>'+e(x.name)+'</h3><p class="sub">'+e(x.position||'Mitarbeitende')+'</p></div></div><p style="overflow-wrap:anywhere">'+e(x.email||'Keine E-Mail hinterlegt')+'</p>'+(x.phone?'<p class="sub">'+e(x.phone)+'</p>':'')+'<div class="tags">'+badge(window.Cloud?.configured?'Zugang im Cloud-Team prüfen':x.invitedAt?'Einladung vorbereitet · '+short(x.invitedAt):'Noch nicht eingeladen',x.invitedAt?'progress':'normal')+'</div><div class="inline" style="margin-top:12px">'+btn(window.Cloud?.configured?'Cloud-Zugang freigeben':'Einladung vorbereiten','invite-employee','small primary','data-id="'+e(x.id)+'"')+btn('Bearbeiten','edit-employee','small','data-id="'+e(x.id)+'"')+'</div></div>').join('')+'</div>':empty('Noch keine Mitarbeitenden','Lege Namen und E-Mail-Adressen an, um Einladungen vorzubereiten.'))+'</section>'
}
function drawBusinessCard(){
 const canvas=$('#businessqr'),message=$('#qr-message');if(!canvas)return;
 try{const modules=window.LocalQR(companyVCard()),scale=Math.max(4,Math.floor(560/(modules.length+8)));canvas.width=canvas.height=(modules.length+8)*scale;const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#111';modules.forEach((row,y)=>row.forEach((dark,x)=>{if(dark)ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale)}));canvas.dataset.ready='true';}
 catch(err){canvas.hidden=true;message.textContent='QR-Code konnte nicht erstellt werden. '+err.message;}
}
function employeeForm(id=null){
 const old=state.employees.find(x=>x.id===id),x=old||{name:'',email:'',position:'',phone:'',invitedAt:''};
 mf(old?'Mitarbeitende bearbeiten':'Mitarbeitende hinzufügen','<form id="employeeform">'+inp('Name','name',x.name,'text','required maxlength="120"')+inp('E-Mail','email',x.email,'email','required maxlength="200"')+inp('Funktion / Tätigkeit','position',x.position,'text','maxlength="100" placeholder="z. B. Reinigung"')+inp('Telefon (optional)','phone',x.phone,'tel','maxlength="80"')+'</form>',(old?btn('Entfernen','delete-employee','danger','data-id="'+e(x.id)+'"'):'')+btn('Abbrechen','close-modal')+'<button type="submit" form="employeeform" class="btn primary">Speichern</button>');
 $('#employeeform').onsubmit=ev=>{ev.preventDefault();const d=Object.fromEntries(new FormData(ev.target));d.name=d.name.trim();d.email=d.email.trim();if(!d.name||!d.email)return;if(state.employees.some(t=>t.id!==id&&norm(t.email)===norm(d.email))){notify('Diese E-Mail-Adresse ist bereits eingetragen.');return}if(old){if(norm(old.email)!==norm(d.email))old.invitedAt='';Object.assign(old,d)}else state.employees.push({...d,id:uid(),invitedAt:''});modal.close();commit('Mitarbeitende gespeichert.');}
}
function inviteLink(){
 const u=new URL(location.href);u.search='';u.hash='';if(state.company.name)u.hash='beitreten='+encodeURIComponent(state.company.name);return u.href;
}
function inviteEmployee(id){if(window.Cloud?.configured){const emp=state.employees.find(x=>x.id===id);Cloud.memberForm(emp?.email||'');return;}
 const x=state.employees.find(t=>t.id===id);if(!x)return;
 const company=state.company.name||state.prefs.name||'Auftrag / Objekt',link=inviteLink(),subject='Einladung zur App – '+company,body='Hallo '+x.name+',\n\nich lade dich ein, die App Auftrag / Objekt für '+company+' zu nutzen.\n\nÖffne diesen Link: '+link+'\n\nHinweis: Die App speichert Daten derzeit lokal auf deinem Gerät. Es gibt noch keinen gemeinsam synchronisierten Arbeitsbereich.\n\n'+companyEmailSignature();
 mf('Einladung vorbereiten','<form id="inviteform">'+inp('Empfänger','recipient',x.email,'email','required')+inp('Betreff','subject',subject,'text','required')+ta('Nachricht','body',body,'rows="9" required')+'<label>Einladungslink</label><input class="field" readonly value="'+e(link)+'"><p class="sub">Der Link enthält nur den Firmennamen. Keine Kunden- oder Auftragsdaten werden übertragen.</p>'+emailLogoPreview()+emailLogoHelp()+'</form>',btn('Abbrechen','close-modal')+btn('Link kopieren','copy-invite-link')+emailSendButtons('inviteform'));
 const inviteForm=$('#inviteform');inviteForm.onsubmit=async ev=>{ev.preventDefault();const f=ev.target.elements;if(!await openLogoMail(f.recipient.value,f.subject.value,f.body.value,{guard:()=>$('#inviteform')===inviteForm&&state.employees.includes(x)}))return;x.invitedAt=today();persist();modal.close();render();notify('Logo kopiert. Bitte in der Einladung am Ende der Signatur einsetzen.');};
}
function acceptCompanyInvite(){
 if(!location.hash.startsWith('#beitreten='))return;
 let name='';try{name=decodeURIComponent(location.hash.slice(11)).trim().slice(0,200)}catch{}
 if(!name)return;page='company';render();
 mf('Einladung von '+name,'<p>Du kannst den Firmennamen in deinem eigenen lokalen Arbeitsbereich übernehmen. Es werden keine Aufträge oder Zugriffsrechte übertragen.</p>',btn('Überspringen','dismiss-company-invite')+btn('Firmenname übernehmen','accept-company-invite','primary','data-company="'+e(name)+'"'));
}
function settings(){return heading('Einstellungen','Gestalte deinen Arbeitsbereich und sichere deine Daten.')+'<div class="grid columns"><div class="card"><h2>Arbeitsbereich</h2><div class="settings-row split"><div><strong>Auf dem Startbildschirm</strong><p class="sub">App ohne Browserleiste öffnen.</p></div>'+btn('Installieren','install-app','small')+'</div><div class="settings-row split"><div><strong>Dunkles Design</strong><p class="sub">Heller oder dunkler Modus</p></div>'+btn(state.prefs.dark?'Hell':'Dunkel','toggle-theme','small')+'</div><div class="settings-row"><form id="nameform"><label>Eigener Name / Firmenname</label><input class="field" name="name" value="'+e(state.prefs.name)+'" maxlength="80" placeholder="z. B. Hausservice Müller"><button class="btn dark" type="submit">Speichern</button></form></div><div class="settings-row split"><div><strong>Straßenkarte</strong><p class="sub">OpenStreetMap-Kartenbilder bei bestehender Internetverbindung laden.</p></div>'+btn(state.prefs.tiles?'Deaktivieren':'Aktivieren','toggle-tiles','small')+'</div></div><div class="card"><h2>Datensicherung</h2><div class="settings-row split"><div><strong>Sicherung herunterladen</strong><p class="sub">'+(window.Cloud?.configured?'Aktuellen Cloud-Datenstand als JSON-Datei sichern.':'Alle lokalen Daten als JSON-Datei.')+'</p></div>'+btn('Export','export-json','small')+'</div><div class="settings-row"><strong>Sicherung wiederherstellen</strong><p class="sub">'+(window.Cloud?.configured?'Nur in einen leeren Cloud-Arbeitsbereich importieren.':'Ersetzt die aktuellen Daten nach Bestätigung.')+'</p><div class="inline" style="margin-top:8px">'+btn('Import','import-json','small')+'</div></div><div class="settings-row"><strong>Rechnungsdaten ergänzen</strong><p class="sub">Private Importdatei mit Objekten und historischen Aufträgen hinzufügen. Bestehende Daten bleiben erhalten.</p><div class="inline" style="margin-top:8px">'+btn('Rechnungsimport','import-invoices','small')+'</div></div><div class="settings-row"><strong>Beispieldaten ausprobieren</strong><p class="sub">Füge drei ausdrücklich als Demo markierte Aufträge hinzu.</p><div class="inline" style="margin-top:8px">'+btn('Demo hinzufügen','demo','small')+'</div></div><div class="notice">'+(window.Cloud?.configured?'Die Unternehmensdaten werden in Firebase synchronisiert. Die App benötigt eine Internetverbindung zum Speichern. Erstelle regelmäßig eine Sicherung.':'Die App speichert Daten nur lokal im Browser. Kein gemeinsamer Teamzugriff und keine automatische Cloud-Synchronisierung. Erstelle regelmäßig eine Sicherung.')+'</div></div>'+(window.AppRelease?'<div class="card">'+AppRelease.panel('de')+btn('Testeinträge prüfen','test-audit','small')+btn('Papierkorb','trash','small')+btn('Mitarbeiter-Vorschau','staff-preview','small')+btn('Letzte Änderungen','change-history','small')+'</div>':'')+'</div>'}
function mapJobs(){return state.jobs.filter(t=>{
 const o=getObj(t.objectId),city=t.city||o?.city||'';
 return (mapFilter.type!=='object')&&(mapFilter.date==='all'||(mapFilter.date==='today'?t.date===today():mapFilter.date==='week'?t.date>=startOfWeek(today())&&t.date<=plusDay(startOfWeek(today()),6):t.date===selection))&&(mapFilter.city==='all'||city===mapFilter.city)&&(mapFilter.status==='all'||(mapFilter.status==='Überfällig'?late(t):t.status===mapFilter.status))&&(mapFilter.cat==='all'||jobCats(t).includes(mapFilter.cat))&&(mapFilter.object==='all'||(mapFilter.object==='none'?!o:t.objectId===mapFilter.object));
 }).sort(dateSort)}
function mapObjects(){return mapFilter.type==='job'?[]:state.objects.filter(o=>(mapFilter.city==='all'||o.city===mapFilter.city)&&(mapFilter.cat==='all'||objectCats(o).includes(mapFilter.cat))&&(mapFilter.object==='all'||o.id===mapFilter.object)).sort((a,b)=>a.name.localeCompare(b.name,'de'))}
function mapItems(){return [...mapObjects().map(t=>({type:'object',t,key:'object:'+t.id})),...mapJobs().map(t=>({type:'job',t,key:'job:'+t.id}))]}
function itemFor(key){const i=key.indexOf(':'),type=key.slice(0,i),id=key.slice(i+1),t=type==='object'?getObj(id):type==='job'?getJob(id):null;return t?{type,t,key}:null}
function mapAddress(t){const o=getObj(t.objectId);return window.Release169?.address(t,o)||{address:t.address||o?.address||'',postal:t.postal||o?.postal||'',city:t.city||o?.city||''}}
function explicitCoord(t){if(Number.isFinite(t.lat)&&Number.isFinite(t.lon))return [t.lon,t.lat];const o=getObj(t.objectId);if(o&&Number.isFinite(o.lat)&&Number.isFinite(o.lon)&&(!t.address||norm(t.address)===norm(o.address))&&(!t.city||norm(t.city)===norm(o.city))&&(!t.postal||norm(t.postal)===norm(o.postal)))return [o.lon,o.lat];return null}
function coord(t){const p=explicitCoord(t);if(p)return p;const c=cityFor(mapAddress(t).city);return c?[c[1],c[2]]:null}
function navLink(t,mode='driving'){const a=mapAddress(t),p=explicitCoord(t);const dest=a.address&&a.city?[a.address,a.postal,a.city,'Deutschland'].filter(Boolean).join(', '):p?p[1]+','+p[0]:[a.address,a.postal,a.city,'Deutschland'].filter(Boolean).join(', ');return 'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(dest)+'&travelmode='+encodeURIComponent(mode)+'&dir_action=navigate'}
function mapItemCard(item){const {type,t,key}=item,a=mapAddress(t),exact=explicitCoord(t),position=coord(t),name=t.title||t.name,attrs='data-key="'+e(key)+'"',route=(a.address||a.city||exact);return '<article class="map-entry '+type+'"><button class="map-entry-name" data-action="map-select" '+attrs+'><span class="map-type '+type+'">'+(type==='object'?'Objekt':'Auftrag')+'</span><strong>'+e(name)+'</strong><span class="sub">'+e([a.address,[a.postal,a.city].filter(Boolean).join(' '),type==='job'?short(t.date):''].filter(Boolean).join(' · ')||'Keine Adresse')+'</span></button><div class="tags">'+(type==='job'?badge(t.status,statusClass(t.status))+categoryBadges(jobCats(t)):categoryBadges(objectCats(t)))+(exact?'':badge(position?'Stadtposition (ungefähr)':'Ohne Kartenposition','overdue'))+'</div><div class="inline map-entry-actions">'+btn('Details',type==='object'?'detail-object':'detail-job','small','data-id="'+e(t.id)+'"')+btn(exact?'Pin ändern':'Pin setzen','map-place','small',attrs)+(route?'<a class="btn primary small" href="'+e(navLink(t))+'" target="_blank" rel="noopener noreferrer" title="Route ab aktuellem Standort in Google Maps öffnen">Route</a>':'')+'</div></article>'}
function mapPage(){const ts=mapItems(),mapped=ts.filter(x=>coord(x.t)),unmapped=ts.length-mapped.length,cityOpts=[...new Set([...state.objects,...state.jobs].map(t=>mapAddress(t).city).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'de')),active=mapFilter.type!=='object';
 const select=(id,label,options)=>'<label class="map-filter-field"><span>'+label+'</span><select id="'+id+'" aria-label="'+label+'">'+options+'</select></label>';
 const option=(value,label,current)=>'<option value="'+e(value)+'" '+(value===current?'selected':'')+'>'+e(label)+'</option>';
 return heading('Deutschlandkarte','Objekte und Aufträge finden und zum Einsatz navigieren.')+'<div class="card map-filters"><div class="map-filter-row">'+select('maptype','Anzeigen',[['all','Alle Standorte'],['object','Nur Objekte'],['job','Nur Aufträge']].map(([v,l])=>option(v,l,mapFilter.type)).join(''))+select('mapcity','Stadt',opts(cityOpts,mapFilter.city,'Alle Städte'))+select('mapcat','Kategorie',opts(cats,mapFilter.cat,'Alle Kategorien'))+select('mapobject','Objekt',option('all','Alle Objekte',mapFilter.object)+state.objects.map(o=>option(o.id,o.name,mapFilter.object)).join('')+option('none','Ohne Objekt',mapFilter.object))+(active?select('mapdate','Auftragsdatum',[['all','Alle Tage'],['today','Heute'],['week','Diese Woche'],['selected','Kalendertag: '+short(selection)]].map(([v,l])=>option(v,l,mapFilter.date)).join(''))+select('mapstatus','Auftragsstatus',opts([...statuses,'Überfällig'],mapFilter.status,'Alle Status')):'')+'</div><div class="map-filter-bottom"><div class="map-legend"><span><i class="legend-dot object"></i> Objekt</span><span><i class="legend-dot job"></i> Auftrag</span><span><i class="legend-dot location"></i> Mein Standort</span></div><div class="inline">'+btn('Filter zurücksetzen','map-clear-filters','small')+btn(state.prefs.tiles?'Straßenkarte an':'Straßenkarte aus','toggle-tiles','small '+(state.prefs.tiles?'on':''))+'</div></div></div><div class="map-layout"><div class="card map-card"><div class="map-locationbar">'+btn(mapLocationBusy?'Standort wird ermittelt …':mapLocation?'Mein Standort aktualisieren':'Mein Standort','map-locate','small','aria-label="Eigenen GPS-Standort anzeigen"')+(mapLocation?btn('Standort ausblenden','map-hide-location','small'):'')+'<span class="sub">'+(mapLocation?'GPS-Position · ca. '+Math.round(mapLocation.accuracy)+' m Genauigkeit':'Standort nur auf Anfrage')+'</span></div>'+(placing?'<div class="map-place-banner">Pin für <strong>'+e(itemFor(placing)?.t.title||itemFor(placing)?.t.name||'Standort')+'</strong> setzen: Karte verschieben, zoomen und gewünschte Stelle antippen. '+btn('Abbrechen','map-cancel-place','small')+'</div>':'')+'<div class="map" id="map" aria-label="Deutschlandkarte"><canvas id="mapcanvas"></canvas><div class="tiles" id="tiles"></div><div class="markers" id="markers"></div><div class="map-controls">'+btn('+','map-plus','icon','aria-label="Hineinzoomen"')+btn('−','map-minus','icon','aria-label="Herauszoomen"')+btn('⌂','map-reset','icon','aria-label="Deutschland anzeigen"')+'</div><div class="map-attribution" id="attribution">Schematische Deutschlandkarte</div></div><div class="map-status">'+mapped.length+' Standorte auf der Karte · '+unmapped+' ohne Position. Ungefähre Pins liegen in der Stadtmitte. Die Route öffnet Google Maps mit der hinterlegten Adresse bzw. dem gesetzten Pin.</div></div><div class="card map-sidebar"><div class="sectionhead"><h2>Standorte ('+ts.length+')</h2></div>'+(ts.length?ts.map(mapItemCard).join(''):empty('Keine passenden Standorte','Filter ändern oder ein Objekt bzw. einen Auftrag anlegen.'))+'</div></div>';
}
function locateMap(){if(mapLocationBusy)return;if(!navigator.geolocation){notify('Dieses Gerät unterstützt keine Standortbestimmung.');return}mapLocationBusy=true;render();navigator.geolocation.getCurrentPosition(p=>{mapLocationBusy=false;if(page!=='map')return;mapLocation={lat:p.coords.latitude,lon:p.coords.longitude,accuracy:p.coords.accuracy};mapCenter={lat:Math.max(-80,Math.min(80,mapLocation.lat)),lon:mapLocation.lon,z:13};render();notify('Dein Standort wurde angezeigt.')},err=>{mapLocationBusy=false;if(page==='map'){render();notify(err.code===1?'Standortfreigabe verweigert. Erlaube den Zugriff in den Browser-Einstellungen.':'Standort konnte nicht bestimmt werden. Bitte erneut versuchen.',5000)}},{enableHighAccuracy:true,timeout:12000,maximumAge:30000})}

function L(s){return window.EmployeeText?.text(s)||s;}
function employeeActive(){return !!(window.Cloud?.configured&&!Cloud.canAdmin()&&Cloud.workflowReady?.());}
function mf(title,body,foot=''){if(modal.open)modal.close();modal.dir=employeeActive()&&window.Workflow?.language?.()==='ary'?'rtl':'ltr';modal.lang=employeeActive()?Workflow.language():'de';modal.innerHTML='<div class="modalhead"><h2>'+e(title)+'</h2>'+btn('×','close-modal','icon','aria-label="'+e(L('Schließen'))+'"')+'</div><div class="modalbody">'+body+'</div>'+(foot?'<div class="modalfoot">'+foot+'</div>':'');modal.showModal();window.Cloud?.filterUI?.(modal)}
const inp=(label,name,val='',type='text',extra='')=>'<label for="f_'+name+'">'+e(label)+'</label><input id="f_'+name+'" class="field" name="'+name+'" type="'+type+'" value="'+e(val)+'" '+extra+'>';
const ta=(label,name,val='',extra='')=>'<label for="f_'+name+'">'+e(label)+'</label><textarea class="field" id="f_'+name+'" name="'+name+'" '+extra+'>'+e(val)+'</textarea>';
const sel=(label,name,values,val)=>'<label for="f_'+name+'">'+e(label)+'</label><select class="field" id="f_'+name+'" name="'+name+'">'+opts(values,val)+'</select>';
function objectSelect(v){return '<label for="f_objectId">Objekt (optional)</label><select class="field" id="f_objectId" name="objectId"><option value="">Kein Objekt</option>'+state.objects.filter(o=>!o.archivedAt||o.id===v).map(o=>'<option value="'+e(o.id)+'" '+(o.id===v?'selected':'')+'>'+e(o.name)+'</option>').join('')+'</select>'}
function categoryPicker(values){
 const selected=new Set(values);
 return '<fieldset class="category-picker"><legend>Kategorien – Mehrfachauswahl</legend><div class="category-options">'+cats.map(c=>'<label class="category-choice"><input type="checkbox" name="categories" value="'+e(c)+'" '+(selected.has(c)?'checked':'')+'><span>'+e(c)+'</span></label>').join('')+'</div></fieldset>';
}
const selectedCats=form=>normalizeCats(new FormData(form).getAll('categories'),null);
function applyCategories(form,values){const selected=new Set(values);form.querySelectorAll('input[name="categories"]').forEach(input=>{input.checked=selected.has(input.value)});}
const cityInput=v=>inp('Stadt','city',v,'text','list="cities" placeholder="z. B. Berlin"')+'<datalist id="cities">'+cities.map(c=>'<option value="'+e(c[0])+'">').join('')+'</datalist>';
const formfoot=(deleteAction,id)=> (id&&deleteAction?btn('Löschen',deleteAction,'danger','data-id="'+e(id)+'"'):'')+btn('Abbrechen','close-modal')+'<button type="submit" class="btn primary" form="recordform">Speichern</button>';
function workerJobForm(id,damageObject=''){
 const old=id?getJob(id):null,isNew=!id;
 if(!isNew&&(!old||(!Cloud.can('jobs')&&!(Cloud.can('damage')&&jobCats(old).includes('Schadensmeldung'))))){notify(L('Keine Bearbeitungsfreigabe.'));return}
 if(isNew&&window.Cloud?.configured&&!Cloud.can('damage')&&!Cloud.can('plan'))return;
 const pics=[...(old?.photos||[])];
 const photoMarkup=()=>pics.map((p,i)=>'<div class="photo-tile"><img src="'+p+'" alt="'+e(L('Foto'))+' '+(i+1)+'"><button data-remove-photo="'+i+'" type="button" aria-label="'+e(L('Foto entfernen'))+'">×</button></div>').join('');
 const form='<form id="recordform">'+(isNew?inp(L('Schaden / Beschreibung'),'title','','text','required maxlength="200"')+objectSelect(damageObject):'<label for="f_status">'+e(L('Status'))+'</label><select class="field" id="f_status" name="status">'+statuses.map(v=>'<option value="'+e(v)+'" '+(v===old.status?'selected':'')+'>'+e(window.Workflow?.stat(v)||v)+'</option>').join('')+'</select>')+ta(L('Notizen'),'note',old?.note||'')+'<label>'+e(L('Fotos (max. 4)'))+'</label><input type="file" id="photos" class="field" accept="image/*" multiple><div class="photo-grid" id="photopreview">'+photoMarkup()+'</div></form>';
 mf(isNew?L('Schaden melden'):L('Auftrag dokumentieren'),form,btn(L('Abbrechen'),'close-modal')+'<button type="submit" class="btn primary" form="recordform">'+e(L('Speichern'))+'</button>');
 const f=$('#recordform'),preview=$('#photopreview');
 preview.onclick=ev=>{const b=ev.target.closest('[data-remove-photo]');if(b){pics.splice(+b.dataset.removePhoto,1);preview.innerHTML=photoMarkup()}};
 $('#photos').onchange=async ev=>{for(const file of [...ev.target.files].slice(0,4-pics.length)){try{pics.push(await compressPhoto(file))}catch(err){notify(L('Foto konnte nicht gelesen werden.'))}}preview.innerHTML=photoMarkup();ev.target.value=''};
 f.onsubmit=ev=>{ev.preventDefault();const d=Object.fromEntries(new FormData(f));
 if(isNew){const o=getObj(d.objectId);if(!o||!d.title.trim()){notify(L('Bitte ein freigegebenes Objekt und einen Titel wählen.'));return}state.jobs.push({id:uid(),title:d.title.trim(),date:today(),city:o.city,address:o.address,postal:o.postal,objectId:o.id,categories:['Schadensmeldung'],priority:'Normal',status:'Offen',repeat:'Nie',note:d.note,assignee:'',checklist:[],photos:pics,nextId:'',lat:o.lat??null,lon:o.lon??null})}
 else{const previous=old.status;old.status=d.status;old.note=d.note;old.photos=pics;recordCompletion(old,previous);if(old.status==='Erledigt')scheduleNext(old)}
 modal.close();commit(isNew?L('Schadensmeldung gespeichert.'):L('Auftrag dokumentiert.'))};
}
function newOrder(objectId='',date=''){if(window.Cloud?.configured&&Cloud.canAdmin()&&Cloud.workflowReady?.())return Workflow.adminNew(date,objectId);return openJob(null,'',objectId,date);}
function createSingleJob(d,id){
 if(!adminCalendarAccess()||!validDate(d.date)||!d.title?.trim()||(d.objectId&&(!getObj(d.objectId)||getObj(d.objectId).archivedAt))||(!d.objectId&&d.assignee)||state.jobs.some(j=>j.id===id)||window.Cloud?.isPending?.())return false;
 const o=getObj(d.objectId),job={id,title:d.title.trim(),date:d.date,objectId:o?.id||'',city:o?.city||'',postal:o?.postal||'',address:o?.address||'',addressMode:d.objectId?'object':'alternate',categories:objectCats(o).length?objectCats(o):['Allgemein'],priority:prios.includes(d.priority)?d.priority:'Normal',status:'Offen',repeat:repeats.includes(d.repeat)?d.repeat:'Nie',note:d.note||'',assignee:d.assignee||'',checklist:(d.checklist||'').split('\n').map(text=>text.trim()).filter(Boolean).map(text=>({text,done:false})),photos:[],nextId:'',lat:o?.lat??null,lon:o?.lon??null};
 if(d.addressMode==='alternate'||!o){job.addressMode='alternate';for(const k of ['address','postal','city'])job[k]=d[k]||'';}
 if(job.repeat!=='Nie'&&window.Release169){const series=Release169.series({id:id.slice(0,70),ordinal:1,end:d.seriesEnd,count:Number(d.seriesCount)||0,anchor:d.date,day:Number(d.date.slice(8))},validDate);if(series)job.series=series;}
 if(window.Release169?.duplicate({...job,mode:'single'},[...state.jobs,...(window.Cloud?.workflowData?.()||[]).filter(r=>r.kind==='assignment')])){notify('Ein gleichartiger offener Auftrag ist bereits vorhanden.');return false;}
 state.jobs.push(job);selection=job.date;weekStart=startOfWeek(job.date);month=dt(job.date);modal.close();commit('Auftrag gespeichert.');return true;
}
function seriesNextDate(j){return window.Release169?.shiftDate(j.series?.anchor||j.date,j.repeat,1,j.series?.day)||nextDate(j.date,j.repeat);}
function seriesTail(j){const visited=new Set();while(j?.nextId&&!visited.has(j.id)){visited.add(j.id);const next=getJob(j.nextId);if(!next)break;j=next;}return j;}
function seriesSettings(id){
 if(!adminCalendarAccess())return;const origin=getJob(id);if(!origin||origin.cycleStart||(!origin.series&&origin.repeat==='Nie'&&!origin.nextId))return;
 const j=seriesTail(origin),date=j.repeat!=='Nie'?seriesNextDate(j):'',hasNext=date&&window.Release169?.nextSeries(j.series,date)!==false&&!j.nextId;
 const rows=j.series?state.jobs.filter(r=>r.series?.id===j.series.id).sort((a,b)=>a.series.ordinal-b.series.ordinal):[origin,...(origin.id!==j.id?[j]:[])];
 const editable=!j.nextId&&j.status==='Offen';
 mf('Auftragsserie','<p><strong>'+e(j.title)+'</strong></p><p>'+e(j.repeat)+(j.series?' · Termin '+j.series.ordinal+(j.series.count?' / '+j.series.count:'')+(j.series.end?' · bis '+short(j.series.end):''):'')+'</p><p>'+e(editable?'Aktueller Termin: '+short(j.date):'Letzter Termin: '+short(j.date))+' · '+e(hasNext?'Nächster Einsatz: '+short(date):'Kein weiterer Termin vorgesehen')+'</p><details><summary>Terminhistorie ('+rows.length+')</summary>'+rows.map(r=>'<p>'+e(short(r.date))+' · '+e(r.status)+'</p>').join('')+'</details><p class="sub">Vergangene Termine bleiben erhalten. Nur der letzte offene Termin kann die zukünftige Serie ändern.</p>',btn('Schließen','close-modal')+(editable?btn('Nur diesen Termin verschieben','series-move-one','','data-id="'+e(j.id)+'"')+btn('Diesen und zukünftige Termine bearbeiten','edit-job','','data-id="'+e(j.id)+'"'):'')+(editable&&hasNext?btn('Serie nach diesem Einsatz beenden','series-stop','primary','data-id="'+e(j.id)+'"'):''));
}
function seriesMoveOne(id){
 if(!adminCalendarAccess())return;const j=getJob(id);if(!j||j.status!=='Offen'||j.nextId||j.cycleStart||j.repeat==='Nie')return;
 mf('Nur diesen Termin verschieben','<form id="series-move169">'+inp('Neues Datum','date',j.date,'date','required')+'<p class="sub">Der Rhythmus der folgenden Termine bleibt unverändert.</p></form>',btn('Abbrechen','close-modal')+'<button type="submit" form="series-move169" class="btn primary">Verschieben</button>');
 $('#series-move169').onsubmit=ev=>{ev.preventDefault();const date=ev.target.elements.date.value;if(!validDate(date)||date>=seriesNextDate(j)||getObj(j.objectId)?.contractStart>date){notify('Datum muss vor dem nächsten Serientermin und nach Vertragsbeginn liegen.');return;}const before=j.date;if(!j.series)j.series={id:j.id.slice(0,70),ordinal:1,end:'',count:0};j.series={...j.series,anchor:j.series.anchor||before,day:j.series.day||Number(before.slice(8))};j.date=date;modal.close();selection=date;weekStart=startOfWeek(date);month=dt(date);commit('Einzeltermin verschoben.');};
}

async function openJob(id=null,template='',objectId='',dateOverride=''){
 if(window.Cloud?.configured&&!Cloud.can('plan')){if(id)workerJobForm(id);else if(template==='Schadensmeldung')workerJobForm(null,objectId);return}
 let old=id?getJob(id):null,o=getObj(objectId),t=old||{title:template,date:validDate(dateOverride)?dateOverride:page==='calendar'?selection:today(),city:o?.city||'',postal:o?.postal||'',address:o?.address||'',objectId:o?.id||'',categories:objectCats(o).length?objectCats(o):[({'Treppenhaus reinigen':'Reinigung','Kontrollgang':'Kontrollgang','Winterdienst':'Winterdienst','Gartenpflege':'Grünfläche','Mülltonnen bereitstellen':'Müllentsorgung','Schadensmeldung':'Schadensmeldung'})[template]||'Allgemein'],priority:'Normal',status:'Offen',repeat:'Nie',note:'',assignee:'',checklist:(templates[template]||[]).map(text=>({text,done:false})),photos:[],nextId:'',lat:o?.lat??null,lon:o?.lon??null};
 const stableId=old?.id||uid(), cloudAssignment=!!(window.Cloud?.configured&&Cloud.canAdmin());
 let members=null;
 if(cloudAssignment){const account=Cloud.currentEmail(),openedPage=page;try{notify('Mitglieder werden geladen …');members=await Cloud.workflowMembers();}catch(err){notify(err.message);return;}if(account!==Cloud.currentEmail()||!Cloud.canAdmin()||page!==openedPage)return;}
 const eligible=oid=>members?.filter(m=>m.objects.includes(oid))||[];
 const memberOptions=(oid,selected)=>'<option value="">Noch nicht zugewiesen</option>'+eligible(oid).map(m=>'<option value="'+e(m.email)+'" '+(m.email===selected?'selected':'')+'>'+e(m.name||m.email)+'</option>').join('')+(selected&&!eligible(oid).some(m=>m.email===selected)?'<option value="'+e(selected)+'" selected>⚠ Bisherige Zuordnung nicht freigegeben</option>':'');
 const assignmentInput=cloudAssignment?'<label for="job-assignee">Mitarbeitende</label><select class="field" id="job-assignee" name="assignee">'+memberOptions(t.objectId,t.assignee)+'</select>':window.Cloud?.configured?'<input type="hidden" name="assignee" value="'+e(t.assignee||Cloud.currentEmail())+'">':inp(assignmentLabel(),'assignee',t.assignee,'text','list="employee-options" maxlength="254"')+'<datalist id="employee-options">'+assignmentOptions()+'</datalist>';
 let pics=[...t.photos];
 const photoMarkup=()=>pics.map((p,i)=>'<div class="photo-tile"><img src="'+p+'" alt="Auftragsfoto '+(i+1)+'" data-photo="'+i+'"><button data-remove-photo="'+i+'" type="button" aria-label="Foto entfernen">×</button></div>').join('');
 const form='<form id="recordform">'+inp('Auftrag / Objekt','title',t.title,'text','required maxlength="200" placeholder="z. B. Heizung kontrollieren"')+'<div class="formgrid"><div>'+inp('Datum','date',t.date,'date','required')+'</div><div>'+sel('Priorität','priority',prios,t.priority)+'</div><div>'+sel('Status','status',statuses,t.status)+'</div></div>'+objectSelect(t.objectId)+categoryPicker(jobCats(t))+'<label class="checkboxrow"><input type="checkbox" name="alternate" '+(!t.objectId||t.addressMode==='alternate'||(!t.addressMode&&t.objectId&&['address','postal','city'].some(k=>t[k]&&norm(t[k])!==norm(getObj(t.objectId)?.[k])))?'checked':'')+'> Abweichender Einsatzort</label>'+inp('Straße / Hausnummer','address',mapAddress(t).address)+'<div class="formgrid"><div>'+inp('PLZ','postal',mapAddress(t).postal,'text','maxlength="10" inputmode="numeric"')+'</div><div>'+cityInput(mapAddress(t).city)+'</div></div>'+assignmentInput+sel('Wiederholung nach Erledigung','repeat',repeats,t.repeat)+inp('Serie endet am (optional)','seriesEnd',t.series?.end||'','date')+inp('Maximale Serientermine (optional)','seriesCount',t.series?.count||'','number','min="1" max="999"')+'<p class="sub" style="margin:-8px 0 15px">Bei Erledigung wird der nächste Termin automatisch erstellt.</p>'+ta('Notizen','note',t.note)+ta('Checkliste – ein Punkt pro Zeile','checklist',t.checklist.map(x=>x.text).join('\n'))+'<label>Fotos (maximal 4 pro Auftrag)</label><input type="file" id="photos" class="field" accept="image/*" multiple><div class="photo-grid" id="photopreview">'+photoMarkup()+'</div><small>Fotos werden verkleinert und lokal gespeichert.</small></form>';
 mf(old?'Auftrag bearbeiten':'Neuer Auftrag',form,formfoot(old?'delete-job':null,id));
 const f=$('#recordform'),preview=$('#photopreview');
 const addressFields=()=>{const own=!f.elements.objectId.value||f.elements.alternate.checked;for(const k of ['address','postal','city'])f.elements[k].readOnly=!own;const ob=getObj(f.elements.objectId.value);if(!own&&ob)for(const k of ['address','postal','city'])f.elements[k].value=ob[k]||'';};f.elements.alternate.onchange=addressFields;addressFields();

 f.elements.objectId.onchange=()=>{if(cloudAssignment)f.elements.assignee.innerHTML=memberOptions(f.elements.objectId.value,f.elements.assignee.value);let obj=getObj(f.elements.objectId.value);if(obj){f.elements.city.value=obj.city;f.elements.address.value=obj.address;f.elements.postal.value=obj.postal;if(objectCats(obj).length)applyCategories(f,objectCats(obj));}addressFields();};
 preview.onclick=ev=>{let b=ev.target.closest('[data-remove-photo]');if(b){pics.splice(+b.dataset.removePhoto,1);preview.innerHTML=photoMarkup();}};
 $('#photos').onchange=async ev=>{let files=[...ev.target.files].slice(0,4-pics.length);for(let file of files){try{pics.push(await compressPhoto(file))}catch(err){notify('Foto konnte nicht gelesen werden.')}}preview.innerHTML=photoMarkup();ev.target.value='';};
 f.onsubmit=async ev=>{
  ev.preventDefault();if(f.dataset.saving)return;let data=Object.fromEntries(new FormData(f));data.addressMode=!data.objectId||f.elements.alternate.checked?'alternate':'object';delete data.alternate;const seriesEnd=data.seriesEnd,seriesCount=Number(data.seriesCount)||0;delete data.seriesEnd;delete data.seriesCount;delete data.checklist;delete data.categories;data.categories=normalizeCats(selectedCats(f),null,['Allgemein']);data.title=data.title.trim();if(cloudAssignment&&data.assignee&&!eligible(data.objectId).some(m=>m.email===data.assignee)){notify('Für dieses Objekt ist die Person nicht freigegeben.');return;}if(!data.title||!validDate(data.date)){notify('Titel und Datum sind erforderlich.');return;}
  const checks=f.elements.checklist.value.split('\n').map(s=>s.trim()).filter(Boolean).slice(0,100).map(text=>({text,done:!!t.checklist.find(c=>c.text===text)?.done}));
  let obj=getObj(data.objectId),locChanged=t.city!==data.city||t.address!==data.address||t.postal!==data.postal||t.objectId!==data.objectId;
  if(!old&&getObj(data.objectId)?.archivedAt){notify('Dieses Objekt ist archiviert.');return;}
  if(data.repeat!=='Nie'&&((seriesEnd&&seriesEnd<data.date)||(seriesCount&&seriesCount<(t.series?.ordinal||1)))){notify('Serienende und Anzahl prüfen.');return;}
  f.dataset.saving='1';let newIdentity=stableId;try{if(!old&&window.Release169)newIdentity=await Release169.orderId({...data,mode:'single'},'job');}catch{notify('Auftragsidentität konnte nicht erstellt werden.');delete f.dataset.saving;return;}delete f.dataset.saving;if(!f.isConnected)return;
  if(!old&&(getJob(newIdentity)||window.Release169?.duplicate({...data,mode:'single'},[...state.jobs,...(window.Cloud?.workflowData?.()||[]).filter(r=>r.kind==='assignment')]))){notify('Ein gleichartiger Auftrag ist bereits vorhanden.');return;}
  let updated={...t,...data,id:newIdentity,checklist:checks,photos:pics,lat:locChanged?(obj&&norm(data.address)===norm(obj.address)&&norm(data.city)===norm(obj.city)&&norm(data.postal)===norm(obj.postal)?obj.lat??null:null):t.lat,lon:locChanged?(obj&&norm(data.address)===norm(obj.address)&&norm(data.city)===norm(obj.city)&&norm(data.postal)===norm(obj.postal)?obj.lon??null:null):t.lon};
  if(data.repeat!=='Nie'&&window.Release169&&!updated.cycleStart){updated.series=Release169.series({id:t.series?.id||newIdentity.slice(0,70),ordinal:t.series?.ordinal||1,end:seriesEnd,count:seriesCount,anchor:data.date,day:Number(data.date.slice(8))},validDate)||undefined;}
  const previousStatus=old?.status||'';if(old?.nextId&&['date','objectId','assignee','repeat','title'].some(k=>updated[k]!==old[k])){notify('Historische Serientermine bleiben unverändert. Bitte den letzten offenen Termin bearbeiten.');return;}if(old?.nextId&&old.series)updated.series=old.series;if(old?.cycleStart&&(updated.objectId!==old.objectId||JSON.stringify(jobCats(updated))!==JSON.stringify(jobCats(old)))){notify('Objekt und Kategorie eines Turnus-Einsatzes bleiben fest. Erstelle bei Bedarf einen einzelnen Auftrag.');return;}if(updated.cycleStart&&updated.date<updated.cycleStart){notify('Datum liegt vor dem Beginn des Turnus.');return;}if(updated.cycleStart)updated.repeat='Nie';if(old?.visitGroup&&(updated.date!==old.date||updated.assignee!==old.assignee)){delete old.visitGroup;delete updated.visitGroup;}if(old){Object.assign(old,updated);updated=old;}else state.jobs.push(updated);
  recordCompletion(updated,previousStatus);if(updated.status==='Erledigt')scheduleNext(updated);
  selection=updated.date;month=dt(selection);if(['home','calendar'].includes(page))weekStart=startOfWeek(updated.date);modal.close();commit('Auftrag gespeichert.');
 };
}
function compressPhoto(file){return new Promise((resolve,reject)=>{let url=URL.createObjectURL(file),im=new Image();im.onload=()=>{try{let sc=Math.min(1,900/Math.max(im.width,im.height)),c=document.createElement('canvas'),out='';for(let i=0;i<8;i++){c.width=Math.max(1,Math.round(im.width*sc));c.height=Math.max(1,Math.round(im.height*sc));const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height);out=c.toDataURL('image/jpeg',Math.max(.45,.78-i*.04));if(out.length<=170000)break;sc*=.83}if(out.length>170000)throw Error('Foto zu groß');resolve(out);}catch(err){reject(err)}finally{URL.revokeObjectURL(url)}};im.onerror=()=>{URL.revokeObjectURL(url);reject(Error('image'))};im.src=url;});}
function nextDate(d,r){let x=dt(d),day=x.getDate();if(r==='Wöchentlich'){x.setDate(day+7);return key(x)}if(r==='Monatlich'||r==='Jährlich'){x.setDate(1);x.setMonth(x.getMonth()+(r==='Monatlich'?1:12));x.setDate(Math.min(day,new Date(x.getFullYear(),x.getMonth()+1,0).getDate()));return key(x)}return d;}
function scheduleNext(t){if(t.cycleStart||t.repeat==='Nie'||t.nextId)return;const date=seriesNextDate(t),series=window.Release169?.nextSeries(t.series,date);if(series===false)return;let n={...t,id:series?'series_'+series.id+'_'+series.ordinal:uid(),...(series?{series}:{}),previousId:t.id,date,status:'Offen',checklist:t.checklist.map(c=>({...c,done:false})),photos:[],nextId:'',completedOn:'',completedBy:''};t.nextId=n.id;state.jobs.push(n);}
function toggleJob(t){if(!t)return;if(window.Cloud?.configured&&!Cloud.can('jobs')&&!Cloud.can('plan')&&!(Cloud.can('damage')&&jobCats(t).includes('Schadensmeldung'))){notify('Keine Bearbeitungsfreigabe.');return;}const previous=t.status;if(t.status==='Erledigt')t.status='Offen';else{t.status='Erledigt';scheduleNext(t)}recordCompletion(t,previous);commit(t.status==='Erledigt'?'Auftrag erledigt.':'Auftrag wieder geöffnet.')}
function detailJob(id){let t=getJob(id);if(!t)return;let o=getObj(t.objectId);mf(t.title,'<div class="tags">'+badge(t.status,statusClass(t.status))+badge(t.priority,priorityClass(t.priority))+categoryBadges(jobCats(t))+'</div><div class="stack" style="margin-top:15px"><div><strong>Datum</strong><p>'+e(fmt(t.date,{weekday:'long',day:'numeric',month:'long',year:'numeric'}))+'</p></div>'+(t.cycleDue?'<div><strong>Turnus-Zeitraum</strong><p>'+e(short(t.cycleStart))+' bis '+e(short(t.cycleDue))+'</p></div>':'')+(t.completedOn?'<div><strong>Erledigt am</strong><p>'+e(short(t.completedOn))+(t.completedBy?' · '+e(t.completedBy):'')+'</p></div>':'')+'<div><strong>Einsatzort</strong><p>'+e([o?.name,...Object.values(mapAddress(t))].filter(Boolean).join(' · ')||'Kein Einsatzort')+'</p>'+(t.city||t.address?'<a class="actiontext" href="'+navLink(t)+'" target="_blank" rel="noopener noreferrer">Navigation öffnen</a>':'')+'</div>'+(t.assignee?'<div><strong>Zuständig</strong><p>'+e(staffName(t.assignee))+'</p></div>':'')+(t.repeat!=='Nie'?'<div><strong>Wiederholung</strong><p>'+e(t.repeat)+'</p></div>':'')+(t.note?'<div><strong>Notizen</strong><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+e(t.note)+'</p></div>':'')+(t.checklist.length?'<div><h3>Checkliste ('+t.checklist.filter(c=>c.done).length+'/'+t.checklist.length+')</h3>'+t.checklist.map((c,i)=>'<label class="checkboxrow"><input type="checkbox" data-check-job="'+e(t.id)+'" data-index="'+i+'" '+(c.done?'checked':'')+'><span>'+e(c.text)+'</span></label>').join('')+'</div>':'')+(t.photos.length?'<div><h3>Fotos</h3><div class="photo-grid">'+t.photos.map((p,i)=>'<img src="'+p+'" data-action="view-photo" data-id="'+e(t.id)+'" data-index="'+i+'" alt="Auftragsfoto '+(i+1)+'">').join('')+'</div></div>':'')+'</div>',btn('Bearbeiten','edit-job','', 'data-id="'+e(id)+'"')+(canRemoveCalendarGroup({members:[t]})?btn('Aus Kalender entfernen','calendar-remove-single','','data-id="'+e(id)+'"'):'')+(o?btn('E-Mail','email-object','','data-id="'+e(o.id)+'" data-job="'+e(id)+'"'):'')+(jobCats(t).includes('Schadensmeldung')?btn('Schaden melden','email-damage','','data-id="'+e(id)+'"'):'')+(adminCalendarAccess()&&!t.cycleStart&&(t.series||t.repeat!=='Nie'||t.nextId)?btn('Serie','series-settings','','data-id="'+e(id)+'"'):'')+btn('Duplizieren','duplicate-job','','data-id="'+e(id)+'"')+(t.status==='Offen'?btn('In Arbeit','start-job','','data-id="'+e(id)+'"'):'')+btn(t.status==='Erledigt'?'Wieder öffnen':'✓ Erledigen','toggle-job','primary','data-id="'+e(id)+'"'))}
function objectForm(id=null){const o=getObj(id)||{name:'',categories:[],city:'',postal:'',address:'',contact:'',phone:'',email:'',note:'',lat:null,lon:null};
 mf(id?'Objekt bearbeiten':'Neues Objekt','<form id="recordform">'+inp('Auftrag / Objekt','name',o.name,'text','required maxlength="160"')+inp('Kunde / Auftraggeber','customer',o.customer||'')+inp('Vertragsbeginn (optional)','contractStart',o.contractStart||'','date')+inp('Straße / Hausnummer','address',o.address)+'<div class="formgrid"><div>'+inp('PLZ','postal',o.postal)+'</div><div>'+cityInput(o.city)+'</div></div>'+inp('Ansprechpartner','contact',o.contact)+inp('Telefon','phone',o.phone,'tel')+'<fieldset class="purpose-contacts"><legend>E-Mail-Kontakte nach Zweck</legend>'+inp('Verwaltung / allgemeine Anliegen','emailGeneral',o.emailGeneral||'','email','maxlength="254"')+inp('Technik / Schäden','emailTechnical',o.emailTechnical||'','email','maxlength="254"')+inp('Zählerprotokolle','emailMeters',o.emailMeters||'','email','maxlength="254"')+inp('Rechnungen','emailBilling',state.privateContacts?.[o.id]||'','email','maxlength="254"')+(o.email?'<p class="sub">Bisherige, nicht zugeordnete Adresse: '+e(o.email)+' – bitte oben den passenden Zweck hinterlegen.</p>':'')+'</fieldset>'+ta('Zugang und Hinweise','note',o.note)+'<h3>Leistungskatalog</h3>'+categoryPicker(objectCats(o))+turnusForm(o)+'</form>',formfoot(null,id));
 bindTurnusForm($('#recordform'));$('#recordform').onsubmit=ev=>{ev.preventDefault();let d=Object.fromEntries(new FormData(ev.target));delete d.categories;d.categories=selectedCats(ev.target);if(!d.name.trim())return;try{const rules=readTurnus(ev.target,o,d.categories);if(rules===null)return;d.turnus=rules;for(const k of Object.keys(d))if(k.startsWith('turnus_'))delete d[k];}catch(err){notify(err.message);return;}let changed=o.city!==d.city||o.address!==d.address||o.postal!==d.postal;const billing=d.emailBilling;delete d.emailBilling;let r={...o,...d,id:id||uid(),lat:changed?null:o.lat,lon:changed?null:o.lon};if(billing!==undefined){state.privateContacts??={};if(billing.trim())state.privateContacts[r.id]=billing.trim();else delete state.privateContacts[r.id];}if(!validDate(r.contractStart))delete r.contractStart;if(id){delete o.contractStart;Object.assign(o,r);}else state.objects.push(r);modal.close();commit('Objekt gespeichert.')};
}
function detailObject(id){let o=getObj(id);if(!o)return;let ts=state.jobs.filter(t=>t.objectId===id).sort(dateSort);mf(o.name,'<div class="tags">'+(objectCats(o).length?categoryBadges(objectCats(o)):badge('Keine Kategorien'))+'</div>'+turnusSummary(o)+'<div class="stack" style="margin-top:15px"><div><strong>Adresse</strong><p>'+e([o.address,o.postal,o.city].filter(Boolean).join(' ')||'Keine Adresse')+'</p></div><div><strong>Ansprechpartner</strong><p>'+e(o.contact||'–')+'</p>'+(o.phone?'<p>'+e(o.phone)+'</p>':'')+(o.email?'<p>'+e(o.email)+'</p>':'')+'</div>'+(o.note?'<div><strong>Hinweise</strong><p style="white-space:pre-wrap">'+e(o.note)+'</p></div>':'')+'<div><h3>Auftragshistorie ('+ts.length+')</h3>'+jobList(ts)+'</div></div>',btn('Bearbeiten','edit-object','','data-id="'+e(id)+'"')+btn('E-Mail schreiben','email-object','','data-id="'+e(id)+'"')+btn('Zählerstände','object-meters','','data-id="'+e(id)+'"')+btn('Schaden melden','new-damage','','data-id="'+e(id)+'"')+(o.archivedAt?'':btn('＋ Auftrag','object-job','primary','data-id="'+e(id)+'"'))+ (adminCalendarAccess()?btn(o.archivedAt?'Reaktivieren':'Archivieren','archive-object','small','data-id="'+e(id)+'"'):'') )}
// A plain-text signature is intentionally compatible with every local mail client.
function defaultEmailSignature(c, fallback=''){
 const clean=v=>typeof v==='string'?v.trim():'';
 return ['Mit freundlichen Grüßen','',clean(c.name)||clean(fallback),clean(c.street),[clean(c.postal),clean(c.city)].filter(Boolean).join(' '),clean(c.phone)?'Tel.: '+clean(c.phone):'',clean(c.email)?'E-Mail: '+clean(c.email):'',clean(c.website)].filter((line,i)=>line||i===1).join('\n').trimEnd();
}
function companyEmailSignature(){return state.company.emailSignature?.trim()||defaultEmailSignature(state.company,state.prefs.name);}
function emailLogo(logo=state.company.logo){
 const m=typeof logo==='string'&&logo.length<1800000&&/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(logo);
 return m&&m[1].length%4===0?{src:logo,data:m[1]}:null;
}
function emailLogoPreview(){
 const logo=emailLogo();return logo?'<div class="email-logo-preview"><img src="'+e(logo.src)+'" alt="'+e(L('Firmenlogo'))+'"><small>'+e(L('Firmenlogo zum Einsetzen'))+'</small></div>':'';
}
// Copy a real PNG, not HTML or a link: mailto can only carry plain text.
function logoPng(src){
 return new Promise((resolve,reject)=>{
  const im=new Image();
  im.onerror=()=>reject(Error('invalid logo'));
  im.onload=()=>{try{
   const w=im.naturalWidth,h=im.naturalHeight;if(!w||!h)throw Error('invalid logo');
   const scale=Math.min(1,240/Math.max(w,h)),canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
   canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height);
   canvas.toBlob(blob=>blob&&blob.type==='image/png'?resolve(blob):reject(Error('PNG')), 'image/png');
  }catch(err){reject(err)}};
  im.src=src;
 });
}
function emailMailto(recipient,subject,body){
 const to=String(recipient||'').trim(),title=String(subject||'').trim(),message=String(body||'').trimEnd();
 if(!/^[A-Za-z0-9.!#$%&'*/+=?^_`{|}~-]+@[A-Za-z0-9.-]+$/.test(to)||to.length>254||!/^[^\r\n]+$/.test(title)||title.length>998||!message.trim())throw Error('invalid draft');
 return 'mailto:'+encodeURIComponent(to).replace('%40','@')+'?subject='+encodeURIComponent(title)+'&body='+encodeURIComponent(message.replace(/\r\n|\r|\n/g,'\r\n')+'\r\n\r\n');
}
function openMailUri(uri){window.location.href=uri;}
async function copyEmailLogo(guard=()=>true){
 if(!guard()){notify(L('Keine Bearbeitungsfreigabe.'));return false;}
 const logo=emailLogo();
 if(!logo){notify(L('Firmenlogo fehlt. Bitte in den Unternehmensdaten hinterlegen.'));return false;}
 if(!navigator.clipboard?.write||typeof ClipboardItem!=='function'){notify(L('Bild-Zwischenablage nicht verfügbar. Bitte Safari oder einen aktuellen Browser verwenden.'));return false;}
 try{await navigator.clipboard.write([new ClipboardItem({'image/png':logoPng(logo.src)})]);}
 catch{notify(L('Logo konnte nicht kopiert werden. Bitte Zwischenablage erlauben und erneut versuchen.'));return false;}
 if(!guard()||emailLogo()?.src!==logo.src){notify(L('Keine Bearbeitungsfreigabe.'));return false;}
 return true;
}
let emailOpening=false;
async function openLogoMail(recipient,subject,body,{guard=()=>true,beforeOpen=()=>{}}={}){
 if(emailOpening)return false;
 const originalGuard=guard;guard=()=>externalMailAllowed()&&originalGuard();
 if(!guard()){notify(L('Keine Bearbeitungsfreigabe.'));return false;}
 if(!emailLogo()){notify(L('Firmenlogo fehlt. Bitte in den Unternehmensdaten hinterlegen.'));return false;}
 let uri;
 try{uri=emailMailto(recipient,subject,body);}catch{notify(L('Bitte Empfänger, Betreff, Nachricht und Firmenlogo prüfen.'));return false;}
 emailOpening=true;
 try{
  if(!await copyEmailLogo(guard))return false;
  if(!guard()){notify(L('Keine Bearbeitungsfreigabe.'));return false;}
  beforeOpen();
  notify(L('Logo kopiert. In der E-Mail am Ende der Signatur einsetzen.'));
  openMailUri(uri);return true;
 }catch{notify(L('E-Mail oder PDF konnte nicht geöffnet werden. Bitte erneut versuchen.'));return false;}finally{emailOpening=false;}
}
function emailLogoHelp(){
 return '<p class="sub email-logo-help">'+e(L(emailLogo()?'Logo wird kopiert. Im E-Mail-Programm am Ende der Signatur auf „Einsetzen“ tippen.':'Firmenlogo fehlt. Bitte in den Unternehmensdaten hinterlegen.'))+'</p>';
}
function emailSendButtons(formId){
 return '<button type="submit" class="btn primary" form="'+formId+'" value="logo" '+(emailLogo()?'':'disabled')+'>'+e(L('E-Mail öffnen & Logo kopieren'))+'</button>';
}
function emailObjectAllowed(id){return externalMailAllowed()&&!!getObj(id)&&(!window.Cloud?.configured||Cloud.canAdmin()||Cloud.allowed(id));}
function objectMailAction(o){
 if(!emailObjectAllowed(o.id))return '';
 return '<div class="object-mail-contact"><div class="object-mail-recipient">'+(o.contact?'<strong>'+e(o.contact)+'</strong>':'')+'<small>'+e(objectRecipient(o,'general')||L('Verwaltungskontakt nicht hinterlegt'))+'</small></div>'+btn(navIcon('email','✉')+' '+e(L('E-Mail schreiben')),'email-object','object-mail-btn','data-id="'+e(o.id)+'"')+'</div>';
}
let emailDraft={type:'general',objectId:'',recordId:'',recipient:'',subject:'',body:''};
function mailDamageRecords(){
 if(!externalMailAllowed())return [];
 const own=String(window.Cloud?.currentEmail?.()||'').toLowerCase();
 const old=state.jobs.filter(x=>jobCats(x).includes('Schadensmeldung')&&(!x.objectId||emailObjectAllowed(x.objectId)));
 const reports=(window.Cloud?.workflowData?.()||[]).filter(r=>r.kind==='request'&&r.category==='Schaden'&&emailObjectAllowed(r.objectId)&&(!window.Cloud?.configured||Cloud.canAdmin()||r.assignee===own)).map(r=>({...r,id:'wf:'+r.id,date:r.createdOn,priority:r.urgent?'Dringend':'Normal',photos:r.photos||[]}));
 return [...old,...reports];
}
function mailDamageRecord(id){return mailDamageRecords().find(r=>r.id===id);}
function emailRecordChoices(d){
 if(d.type==='damage')return mailDamageRecords().filter(x=>!d.objectId||x.objectId===d.objectId).sort(dateSort).map(x=>({id:x.id,label:x.title+' · '+short(x.date)}));
 return [];
}
function prepareEmail(d){
 let r=d.type==='damage'?mailDamageRecord(d.recordId):null;
 if(r&&d.objectId&&r.objectId!==d.objectId){r=null;d.recordId='';}
 if(r&&r.objectId)d.objectId=r.objectId;
 let o=emailObjectAllowed(d.objectId)?getObj(d.objectId):null,greeting='Guten Tag'+(d.type==='general'&&o?.contact?' '+o.contact:'')+',',signature=companyEmailSignature();
 d.recipient=objectRecipient(o,d.type);
 const objectLine=o?.name||r?.city||'';
 if(d.type==='damage'&&r){d.subject='Schadensmeldung – '+r.title+(objectLine?' · '+objectLine:'');d.body=[greeting,'','ich möchte folgenden Schaden melden:','','Objekt / Einsatzort: '+([objectLine,r.address||o?.address,r.postal||o?.postal,r.city||o?.city].filter(Boolean).join(' · ')||'–'),'Schaden: '+r.title,'Datum: '+short(r.date),'Priorität: '+r.priority,'Status: '+r.status,'Beschreibung: '+(r.note||'Bitte ergänzen.'),r.photos?.length?'Fotodokumentation: '+r.photos.length+' Foto(s) vorhanden. Bei Bedarf separat anhängen.':'','',''+signature].join('\n');}
 else{d.subject=(d.type==='meter'?'Zählerstand':d.type==='damage'?'Schadensmeldung':'Nachricht')+(objectLine?' – '+objectLine:'');d.body=greeting+'\n\n\n'+signature;}
}
function emailPage(){
 if(!externalMailAllowed())return heading('E-Mail','Nur Teamleitung und Verwaltung können externe E-Mails vorbereiten.');
 const d=emailDraft,choices=emailRecordChoices(d),r=d.type==='damage'?mailDamageRecord(d.recordId):null;
 return heading('E-Mail','Nachrichten, Zählerstände und Schadensmeldungen an deine Ansprechpartner.')+'<div class="grid columns"><div class="card"><h2>Neue E-Mail</h2><form id="mailcenter" style="margin-top:14px"><label for="mailtype">Vorlage</label><select class="field" id="mailtype"><option value="general" '+(d.type==='general'?'selected':'')+'>Allgemeine Nachricht</option><option value="damage" '+(d.type==='damage'?'selected':'')+'>Schadensmeldung</option></select><label for="mailobject">Objekt</label><select class="field" id="mailobject"><option value="">Objekt auswählen</option>'+state.objects.filter(o=>emailObjectAllowed(o.id)).map(o=>'<option value="'+e(o.id)+'" '+(o.id===d.objectId?'selected':'')+'>'+e(o.name)+'</option>').join('')+'</select>'+(d.type!=='general'?'<label for="mailrecord">'+(d.type==='meter'?'Zählerstand':'Schaden')+'</label><select class="field" id="mailrecord"><option value="">Eintrag auswählen</option>'+choices.map(c=>'<option value="'+e(c.id)+'" '+(c.id===d.recordId?'selected':'')+'>'+e(c.label)+'</option>').join('')+'</select>'+(!choices.length?'<p class="sub" style="margin:-6px 0 15px">Noch kein passender Eintrag vorhanden.</p>':''):'')+inp('Empfänger','recipient',d.recipient,'email','required placeholder="name@beispiel.de"')+inp('Betreff','subject',d.subject,'text','required maxlength="200"')+ta('Nachricht','body',d.body,'rows="8" required')+emailSenderHint()+emailLogoPreview()+emailLogoHelp()+'<div class="inline email-send-actions">'+emailSendButtons('mailcenter')+'</div></form></div><div class="stack"><div class="card"><h2>Versand</h2><p class="muted" style="margin-top:8px">Empfänger, Betreff und Nachricht werden im E-Mail-Programm geöffnet. Das Firmenlogo wird als Bild kopiert. Setze es am Ende der Signatur ein und versende die E-Mail dort.</p></div>'+(r?.photos.length?'<div class="card"><h2>Schadensfotos</h2><p class="sub">Lade die Fotos herunter und hänge sie in deiner E-Mail an.</p><div class="photo-grid">'+r.photos.map((p,i)=>'<div class="photo-tile"><img src="'+p+'" alt="Schadensfoto '+(i+1)+'">'+btn('Foto '+(i+1),'mail-photo','small','data-index="'+i+'" data-id="'+e(r.id)+'"')+'</div>').join('')+'</div></div>':'')+'</div></div>'
}
function openEmailCenter(type='general',id=''){
 if(!externalMailAllowed()){notify(L('Keine Bearbeitungsfreigabe.'));return;}
 if(type==='meter'){const m=state.meters.find(x=>x.id===id);const oid=m?.objectId||'all';meterExportDialog(oid,m?meterPeriod(m):meterMonth,{locked:oid!=='all'});return;}
 emailDraft={type,objectId:'',recordId:id,recipient:'',subject:'',body:''};prepareEmail(emailDraft);navTo('email');
}
function syncEmailForm(){const f=$('#mailcenter');if(!f)return;emailDraft.recipient=f.elements.recipient.value;emailDraft.subject=f.elements.subject.value;emailDraft.body=f.elements.body.value}
function composeEmail(id,jobId){
 if(!emailObjectAllowed(id)){notify(L('Keine Bearbeitungsfreigabe.'));return;}
 const o=getObj(id),t=jobId?getJob(jobId):null,account=window.Cloud?.currentEmail?.()||'';
 const d={type:'general',objectId:id,recordId:'',recipient:'',subject:'',body:''};
 prepareEmail(d);
 if(t&&t.objectId===id){d.subject='Zum Auftrag: '+t.title+' – '+o.name;d.body='Guten Tag'+(o.contact?' '+o.contact:'')+',\n\nich melde mich wegen des Auftrags „'+t.title+'“ am '+short(t.date)+'.\n\n'+companyEmailSignature();}
 const types=[['general','Allgemeine Nachricht'],['damage','Technik / Schadensmeldung']];
 mf(L('E-Mail an Ansprechpartner'),'<form id="emailform"><p class="object-mail-context"><strong>'+e(o.name)+'</strong>'+(o.contact?' · '+e(o.contact):'')+'</p><label for="objectmailtype">'+e(L('Vorlage (Deutsch)'))+'</label><select class="field" id="objectmailtype" name="type">'+types.map(([k,label])=>'<option value="'+k+'">'+e(L(label))+'</option>').join('')+'</select><div id="objectmailrecords" hidden><label for="objectmailrecord">'+e(L('Eintrag auswählen'))+'</label><select class="field" id="objectmailrecord" name="record"></select><p class="sub" id="objectmailhint"></p></div>'+inp(L('Empfänger'),'recipient',d.recipient,'email','required placeholder="name@beispiel.de"')+inp(L('Betreff'),'subject',d.subject,'text','required')+ta(L('Nachricht'),'body',d.body,'rows="8" required')+emailSenderHint()+emailLogoPreview()+'<div id="objectmailphotos"></div>'+emailLogoHelp()+'</form>','<div class="email-compose-controls">'+emailSendButtons('emailform')+'</div>');
 const form=$('#emailform'),f=form.elements;
 for(const el of [f.recipient,f.subject,f.body])el.dir='ltr';
 const hasEdits=()=>f.recipient.value!==d.recipient||f.subject.value!==d.subject||f.body.value!==d.body;
 const replaceDraft=()=>!hasEdits()||confirm(L('Vorlage wechseln und bisherigen Entwurf ersetzen?'));
 const access=()=>$('#emailform')===form&&account===(window.Cloud?.currentEmail?.()||'')&&emailObjectAllowed(id)&&(!d.recordId||emailRecordChoices(d).some(r=>r.id===d.recordId));
 const allowed=()=>{if(access())return true;notify(L('Keine Bearbeitungsfreigabe.'));return false;};
 const refresh=()=>{
  prepareEmail(d);f.recipient.value=d.recipient;f.subject.value=d.subject;f.body.value=d.body;
  const r=d.type==='damage'?mailDamageRecord(d.recordId):null;
  $('#objectmailphotos').innerHTML=r?.photos?.length?'<p class="sub">'+e(L('Fotos herunterladen und bei Bedarf in der E-Mail anhängen.'))+'</p><div class="inline">'+r.photos.map((_,i)=>btn(e(L('Foto'))+' '+(i+1),'mail-photo','small','data-index="'+i+'" data-id="'+e(r.id)+'"')).join('')+'</div>':'';
 };
 f.type.onchange=()=>{
  if(!access()||!replaceDraft()){f.type.value=d.type;return;}
  if(f.type.value==='meter'){f.type.value=d.type;meterExportDialog(id,meterObjectFilter===id?meterMonth:today().slice(0,7),{locked:true,backTo:()=>composeEmail(id,jobId),preferredScope:'year'});return;}
  d.type=f.type.value;d.recordId='';
  const choices=emailRecordChoices(d);$('#objectmailrecords').hidden=d.type==='general';
  f.record.innerHTML='<option value="">'+e(L('Eintrag auswählen'))+'</option>'+choices.map(c=>'<option value="'+e(c.id)+'">'+e(c.label)+'</option>').join('');
  $('#objectmailhint').textContent=choices.length?'':L('Noch kein passender Eintrag vorhanden.');
  if(choices.length===1){d.recordId=choices[0].id;f.record.value=d.recordId;}
  refresh();
 };
 f.record.onchange=()=>{if(emailObjectAllowed(id)&&replaceDraft()){d.recordId=f.record.value;refresh();}else f.record.value=d.recordId;};
 form.onsubmit=ev=>{ev.preventDefault();if(allowed())return openLogoMail(f.recipient.value,f.subject.value,f.body.value,{guard:access});};
}
function materialForm(id=null){let m=state.materials.find(t=>t.id===id)||{name:'',qty:0,min:0,unit:'Stück',note:''};mf(id?'Material bearbeiten':'Neues Material','<form id="recordform">'+inp('Material','name',m.name,'text','required')+'<div class="formgrid"><div>'+inp('Bestand','qty',m.qty,'number','required min="0" step="any"')+'</div><div>'+inp('Mindestbestand','min',m.min,'number','required min="0" step="any"')+'</div></div>'+inp('Einheit','unit',m.unit)+ta('Notizen','note',m.note)+'</form>',formfoot(id?'delete-material':null,id));$('#recordform').onsubmit=ev=>{ev.preventDefault();let d=Object.fromEntries(new FormData(ev.target));if(!d.name.trim())return;let r={...d,id:id||uid(),qty:+d.qty,min:+d.min};if(id)Object.assign(m,r);else state.materials.push(r);modal.close();commit('Material gespeichert.')};}
function meterRegisterForm(){
 const objectId=meterObjectFilter==='all'||meterObjectFilter==='none'?'':meterObjectFilter;
 mf('Neuen Zähler anlegen','<form id="recordform">'+objectSelect(objectId)+inp('Zählerbesitzer / Bezeichnung','owner','','text','required maxlength="120"')+inp('Standort / Etage','location','','text','maxlength="80"')+inp('Zählernummer','serial','','text','required maxlength="100"')+inp('Alte Zählernummer (optional)','previousSerial','','text','maxlength="100"')+sel('Zählerart','kind',['Strom','Wasser','Gas','Wärme','Sonstiges'],'Strom')+'<div class="formgrid"><div>'+inp('Einheit','unit','kWh','text','required maxlength="20"')+'</div><div>'+inp('Register','register','1.8.0','text','maxlength="30"')+'</div></div>'+inp('Erster Zählerstand (optional)','value','','number','min="0" step="any" inputmode="decimal"')+inp('Ablesemonat','period',meterMonth,'month','required')+inp('Ablesedatum (optional)','date',meterMonth===today().slice(0,7)?today():'','date')+ta('Bemerkung','note','')+'</form>',btn('Abbrechen','close-modal')+'<button type="submit" class="btn primary" form="recordform">Zähler anlegen</button>');
 const f=$('#recordform');f.elements.kind.onchange=()=>{f.elements.unit.value=['Wasser','Gas'].includes(f.elements.kind.value)?'m³':'kWh';f.elements.register.value=f.elements.kind.value==='Strom'?'1.8.0':'';};
 f.onsubmit=ev=>{ev.preventDefault();const d=Object.fromEntries(new FormData(f));for(const k of ['owner','location','serial','previousSerial','unit','register'])d[k]=d[k].trim();if(!d.owner||!d.serial||!d.unit||!validMeterMonth(d.period)||(d.date&&!validDate(d.date)))return;
  if(meterGroups(state.meters,'all').some(g=>g.objectId===d.objectId&&meterSerialNorm(g.serial)===meterSerialNorm(d.serial))){notify('Dieser Zähler ist für das Objekt bereits vorhanden.');return}
  if(d.value!==''&&(!Number.isFinite(+d.value)||+d.value<0))return;const r={...d,id:uid(),name:[d.owner,d.location,d.serial].filter(Boolean).join(' · '),value:d.value===''?0:+d.value,date:d.date||d.period+'-01',photos:[],...(d.value===''?{isDefinition:true}:{}),...(!d.date?{dateUnknown:true}:{})};
  meterMonth=d.period;meterObjectFilter=d.objectId||'none';meterApplyRecords([r],'Zähler angelegt.');
 };
}

function meterForm(id=null){
 if(!id){meterRegisterForm();return;}
 const m=state.meters.find(t=>t.id===id)||{name:'',objectId:meterObjectFilter!=='all'&&meterObjectFilter!=='none'?meterObjectFilter:'',kind:'Strom',unit:'kWh',value:'',date:today(),note:'',photos:[]};
 let pics=[...(m.photos||[])],busy=false;
 const markup=()=>pics.map((p,i)=>'<div class="photo-tile"><img src="'+p+'" alt="Zählerfoto '+(i+1)+'"><button type="button" class="btn small" data-remove-meter-photo="'+i+'">Entfernen</button></div>').join('');
 mf(id?'Zählerstand bearbeiten':'Neuer Zählerstand','<form id="recordform">'+inp('Zählernummer / Bezeichnung','name',m.name,'text','required maxlength="200"')+objectSelect(m.objectId)+sel('Zählerart','kind',['Strom','Wasser','Gas','Wärme','Sonstiges'],m.kind)+'<div class="formgrid"><div>'+inp('Zählerstand','value',m.value,'number','required min="0" step="any"')+'</div><div>'+inp('Einheit','unit',m.unit)+'</div></div>'+inp('Ablesedatum','date',m.date,'date','required')+ta('Notizen','note',m.note)+'<label>Zählerfotos (bis zu 4)</label><div class="meter-file-row"><label class="btn" for="meter-camera">Kamera öffnen</label><input id="meter-camera" type="file" accept="image/*" capture="environment" class="sr-only"><label class="btn" for="meter-files">Fotos auswählen</label><input id="meter-files" type="file" accept="image/*" multiple class="sr-only"></div><div class="photo-grid" id="meter-preview">'+markup()+'</div><p class="sub">Fotos werden verkleinert und lokal gespeichert. Sie erscheinen im PDF.</p></form>',formfoot(id?'delete-meter':null,id));
 const f=$('#recordform'),preview=$('#meter-preview'),save=modal.querySelector('[form="recordform"]');
 $('#f_kind').onchange=ev=>{$('#f_unit').value=['Wasser','Gas'].includes(ev.target.value)?'m³':'kWh'};
 preview.onclick=ev=>{const b=ev.target.closest('[data-remove-meter-photo]');if(b&&!busy){pics.splice(+b.dataset.removeMeterPhoto,1);preview.innerHTML=markup()}};
 const load=async ev=>{if(busy)return;busy=true;save.disabled=true;const files=[...ev.target.files];if(files.length>4-pics.length)notify('Maximal 4 Fotos pro Zählerstand.');for(const file of files.slice(0,4-pics.length)){try{pics.push(await compressPhoto(file))}catch{notify('Foto konnte nicht gelesen werden. Bitte JPEG oder PNG auswählen.')}}preview.innerHTML=markup();ev.target.value='';busy=false;save.disabled=false;};
 $('#meter-camera').onchange=load;$('#meter-files').onchange=load;
 f.onsubmit=ev=>{ev.preventDefault();if(busy)return;const d=Object.fromEntries(new FormData(f));if(!d.name.trim()||!validDate(d.date)||!Number.isFinite(+d.value))return;const r={...m,...d,id:id||uid(),value:+d.value,photos:pics};const old=state.meters;state.meters=id?old.map(x=>x.id===id?r:x):[...old,r];if(!persist()){state.meters=old;return}modal.close();render();notify('Zählerstand gespeichert.');};
}
let companyLogoDraft='';
function logoPreview(logo,initials='AO'){return logo?'<img class="logo-preview-img" src="'+logo+'" alt="Firmenlogo Vorschau">':'<div class="logo-preview-img fallback">'+e(initials)+'</div>'}
function bindCompanyLogo(){const field=$('#company-logo-input'),remove=$('#remove-company-logo'),preview=$('#logo-preview'),form=$('#companyform');if(!field||!remove)return;companyLogoDraft=state.company.logo||'';const change=()=>{preview.innerHTML=logoPreview(companyLogoDraft);remove.disabled=!companyLogoDraft};remove.onclick=()=>{companyLogoDraft='';field.value='';change()};field.onchange=async()=>{const file=field.files[0];if(!file)return;const save=form.querySelector('button[type="submit"]');save.disabled=true;remove.disabled=true;try{const logo=await compressPhoto(file);if(!form.isConnected)return;companyLogoDraft=logo;change()}catch{notify('Logo konnte nicht geladen werden. Bitte JPEG oder PNG wählen.');change()}finally{save.disabled=false;field.value=''}};}
const outline=[[6,51],[6.1,51.8],[6.8,52.4],[7,53.3],[8,53.7],[8.6,53.5],[8.6,54.8],[9.6,54.9],[10.1,54.4],[10.8,54.3],[11.3,54.5],[12.2,54.5],[13.5,54.7],[14.3,53.9],[14.1,53.1],[14.7,52.5],[14.6,51.9],[15,51],[14.3,50.8],[13,50.5],[12.1,50.2],[12.5,49.5],[13.8,48.8],[13,47.5],[12,47.7],[11,47.4],[10.4,47.3],[9.5,47.6],[8.6,47.6],[7.6,47.6],[7.5,48.1],[8.2,49],[7.3,49.2],[6.3,49.5],[6.1,50.2]];
const merc=(lon,lat,z)=>{let s=256*2**z,r=lat*Math.PI/180;return[(lon+180)/360*s,(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*s]};
const unmerc=(x,y,z)=>{let s=256*2**z;return[x/s*360-180,Math.atan(Math.sinh(Math.PI*(1-2*y/s)))*180/Math.PI]};
let redrawMap=()=>{};
function initMap(){
 const el=$('#map'),canvas=$('#mapcanvas'),tiles=$('#tiles'),marks=$('#markers'),attrib=$('#attribution');if(!el)return;
 let w=1,h=1,origin=[0,0],drag=null,items=mapItems(),tileKey='',tileGeneration=0,raf=0;mapCenter.z=Math.max(4,Math.min(16,mapCenter.z));
 const position=(lon,lat)=>{let p=merc(lon,lat,mapCenter.z);return[p[0]-origin[0],p[1]-origin[1]]};
 function draw(){
  w=el.clientWidth;h=el.clientHeight;let dpr=devicePixelRatio||1;canvas.width=w*dpr;canvas.height=h*dpr;let ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);let center=merc(mapCenter.lon,mapCenter.lat,mapCenter.z);origin=[center[0]-w/2,center[1]-h/2];
  ctx.fillStyle='#d5e5e6';ctx.fillRect(0,0,w,h);ctx.beginPath();outline.forEach(([lon,lat],i)=>{let [x,y]=position(lon,lat);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.closePath();ctx.fillStyle='#e5ead7';ctx.fill();ctx.strokeStyle='#6e9488';ctx.lineWidth=2;ctx.stroke();
  ctx.fillStyle='#506b70';ctx.font='12px system-ui';ctx.textAlign='left';for(let [n,lon,lat] of cities){let [x,y]=position(lon,lat);if(x<0||y<0||x>w||y>h)continue;if(mapCenter.z<6&&!['Berlin','Hamburg','München','Köln','Frankfurt am Main','Stuttgart','Dresden','Hannover','Bremen','Kiel','Rostock','Nürnberg','Saarbrücken','Erfurt'].includes(n))continue;ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fill();ctx.fillText(n,x+4,y-4);}
  if(state.prefs.tiles){
   let z=mapCenter.z,limit=2**z,x0=Math.max(0,Math.floor(origin[0]/256)),x1=Math.min(limit-1,Math.floor((origin[0]+w)/256)),y0=Math.max(0,Math.floor(origin[1]/256)),y1=Math.min(limit-1,Math.floor((origin[1]+h)/256)),k=z+':'+x0+':'+x1+':'+y0+':'+y1;
   if(tileKey!==k){tileKey=k;let gen=++tileGeneration;let loaded=0;tiles.innerHTML='';attrib.textContent='Schematische Karte · Straßenkarte lädt';for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){let img=document.createElement('img');img.alt='';img.draggable=false;img.dataset.x=x;img.dataset.y=y;img.onload=()=>{loaded++;if(gen===tileGeneration)attrib.innerHTML='© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap-Mitwirkende</a>'};img.onerror=()=>{img.style.display='none';if(gen===tileGeneration&&!loaded)attrib.textContent='Schematische Karte · Straßenkarte nicht erreichbar'};img.src='https://tile.openstreetmap.org/'+z+'/'+x+'/'+y+'.png';tiles.append(img)}}
   [...tiles.children].forEach(img=>{img.style.left=(+img.dataset.x*256-origin[0])+'px';img.style.top=(+img.dataset.y*256-origin[1])+'px'});
  }else{tileKey='';tiles.innerHTML='';attrib.textContent='Schematische Deutschlandkarte'}
  const groups=new Map();items.forEach(item=>{const p=coord(item.t);if(!p)return;const k=p.join(',');if(!groups.has(k))groups.set(k,{p,ts:[]});groups.get(k).ts.push(item)});
  marks.innerHTML=[...groups.values()].map(({p,ts})=>{const [x,y]=position(...p);if(x<-30||y<-30||x>w+30||y>h+30)return '';const obs=ts.filter(i=>i.type==='object').length,jobs=ts.length-obs,cl=obs&&jobs?'mixed':obs?'object':'job',sel=ts.some(i=>i.key===chosenMapJob);return '<button class="marker '+cl+' '+(sel?'selected':'')+'" style="left:'+x+'px;top:'+y+'px" data-action="map-group" data-ids="'+e(ts.map(i=>i.key).join(','))+'" aria-label="'+e(obs+' Objekte, '+jobs+' Aufträge')+'">'+(obs&&jobs?'▥'+obs+' · '+jobs:obs?'▥'+obs:'●'+jobs)+'</button>'}).join('')+(mapLocation?(()=>{const [x,y]=position(mapLocation.lon,mapLocation.lat);return '<span class="my-location" style="left:'+x+'px;top:'+y+'px" title="Mein Standort" aria-label="Mein Standort"></span>'})():'');

 }
 redrawMap=draw;
 let resize=new ResizeObserver(()=>draw());resize.observe(el);draw();
 function queue(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw()})}
 const pointerDown=ev=>{if(ev.target.closest('button,a'))return;drag={x:ev.clientX,y:ev.clientY,center:merc(mapCenter.lon,mapCenter.lat,mapCenter.z),moved:false};el.setPointerCapture(ev.pointerId)};
 const pointerMove=ev=>{if(!drag)return;let dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4)drag.moved=true;if(!drag.moved)return;let [lon,lat]=unmerc(drag.center[0]-dx,drag.center[1]-dy,mapCenter.z);mapCenter.lon=Math.max(-20,Math.min(40,lon));mapCenter.lat=Math.max(35,Math.min(65,lat));queue()};
 const pointerUp=ev=>{if(!drag)return;if(!drag.moved&&placing){let r=el.getBoundingClientRect(),[lon,lat]=unmerc(origin[0]+ev.clientX-r.left,origin[1]+ev.clientY-r.top,mapCenter.z),item=itemFor(placing),t=item?.t;if(t){if(lon<5||lon>16||lat<47||lat>56){notify('Bitte einen Standort in Deutschland auswählen.')}else{t.lat=+lat.toFixed(5);t.lon=+lon.toFixed(5);placing=null;commit('Kartenposition gespeichert.');}}}drag=null;};
 const wheel=ev=>{ev.preventDefault();mapCenter.z=Math.max(4,Math.min(16,mapCenter.z+(ev.deltaY<0?1:-1)));queue()};
 el.addEventListener('pointerdown',pointerDown);el.addEventListener('pointermove',pointerMove);el.addEventListener('pointerup',pointerUp);el.addEventListener('pointercancel',()=>{drag=null});el.addEventListener('wheel',wheel,{passive:false});
 mapCleanup=()=>{resize.disconnect();if(raf)cancelAnimationFrame(raf);redrawMap=()=>{}};
}
function groupDetails(ids){const ts=ids.split(',').map(itemFor).filter(Boolean);if(!ts.length)return;mf('Standorte auf der Karte',ts.map(mapItemCard).join(''),btn('Schließen','close-modal'))}
function download(name,data,type){let blob=new Blob([data],{type}),a=document.createElement('a');let url=URL.createObjectURL(blob);a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function exportCsv(){const quote=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};let rows=[['Datum','Auftrag / Objekt','Status','Kategorien','Priorität','Objekt','Straße','PLZ','Stadt','Zuständig','Notizen'],...state.jobs.slice().sort(dateSort).map(t=>[t.date,t.title,t.status,jobCats(t).join(', '),t.priority,getObj(t.objectId)?.name||'',t.address,t.postal,t.city,t.assignee,t.note]),...calendarEntries().filter(r=>['assignment','visit'].includes(r.type)).map(r=>{const o=getObj(r.objectId);return [r.date,r.title,r.status,r.category||r.services,r.priority,o?.name||'',o?.address,o?.postal,o?.city,r.assignee,r.note]})];download('Auftrag-Objekt-Auftraege.csv','\ufeff'+rows.map(r=>r.map(quote).join(';')).join('\r\n'),'text/csv;charset=utf-8');notify('CSV exportiert.')}
function addDemo(){if(state.jobs.some(t=>t.title.startsWith('[Demo]'))){notify('Beispielaufträge sind bereits vorhanden.');return}let o={id:uid(),name:'[Demo] Wohnanlage am Park',categories:['Reinigung','Grünfläche'],city:'Berlin',address:'',postal:'',contact:'',phone:'',email:'',note:'Fiktives Beispielobjekt',lat:null,lon:null};state.objects.push(o);let a=[['Treppenhaus reinigen','Reinigung','Normal','Offen',today(),'Berlin'],['Heizung kontrollieren','Wartung','Dringend','In Arbeit',today(),'Hamburg'],['Gartenpflege','Gartenpflege','Normal','Erledigt',today(),'Potsdam']];for(let [title,category,priority,status,date,city] of a)state.jobs.push({id:uid(),title:'[Demo] '+title,categories:normalizeCats(null,category,['Allgemein']),priority,status,date,city,address:'',postal:'',objectId:city==='Berlin'?o.id:'',repeat:'Nie',note:'Fiktiver Beispielauftrag',assignee:'',checklist:(templates[title]||[]).map(text=>({text,done:false})),photos:[],nextId:'',lat:null,lon:null});commit('Drei Beispielaufträge hinzugefügt.')}
function navTo(p){if(p==='email'&&!externalMailAllowed()){notify(L('Keine Bearbeitungsfreigabe.'));return;}if(window.Cloud?.configured&&!Cloud.canNav(p)){notify('Dieser Bereich ist nicht freigegeben.');return}if(!nav.some(n=>n[0]===p))return;meterReturn=null;page=p;modal.close();placing=null;if(p==='email'&&!emailDraft.subject)prepareEmail(emailDraft);render();window.scrollTo({top:0,behavior:'instant'})}
document.addEventListener('click',ev=>{
 let n=ev.target.closest('[data-nav]');if(n){navTo(n.dataset.nav);return}
 if(ev.target.closest('a'))return;let b=ev.target.closest('[data-action]');if(!b)return;let a=b.dataset.action,id=b.dataset.id;
 if(window.Cloud?.configured&&!Cloud.canAction(a)){notify('Für diese Aktion fehlt die Freigabe.');return}
 if(a.startsWith('nav-')){navTo(a.slice(4));return}
 if(window.Cloud?.configured&&!Cloud.canAdmin()&&(/^(delete-|new-employee$|edit-employee$|invite-employee$|import-json$|import-invoices$|demo$|accept-company-invite$)/.test(a))){notify('Nur die Geschäftsleitung darf diese Aktion ausführen.');return;}
 switch(a){
 case 'new-damage':workerJobForm(null,id||'');break;
 case 'mobile-menu':mobileMenu();break;
 case 'test-audit':inspectTestRecords();break;
 case 'test-cancel-assignment':{if(!adminCalendarAccess()||!testCandidates().some(r=>r.id===id&&r.kind==='Zuweisung'&&!r.linked))break;if(confirm('Geprüften Testauftrag in den Papierkorb verschieben?'))Cloud.cancelPlanning('workflows',[id]).catch(err=>notify(err.message));break;}
 case 'archive-object':{if(!adminCalendarAccess())break;const o=getObj(id);if(!o)break;if(o.archivedAt){if(!confirm('Objekt wieder in die aktive Planung aufnehmen?'))break;delete o.archivedAt;centerFilter='all';commit('Objekt reaktiviert.');}else{const open=state.jobs.some(j=>j.objectId===id&&j.status!=='Erledigt')||(window.Cloud?.workflowData?.()||[]).some(r=>r.objectId===id&&['assignment','visit'].includes(r.kind)&&r.status!=='Erledigt');if(open){notify('Bitte zuerst offene Einsätze abschließen oder entfernen.');break;}if(!confirm('Objekt archivieren? Stammdaten, Zähler und Historie bleiben erhalten.'))break;o.archivedAt=today();centerFilter='archive';modal.close();commit('Objekt archiviert.');}break;}
 case 'global-search':globalSearch();break;
 case 'trash':Cloud.openTrash?.();break;
 case 'staff-preview':staffPreview();break;case 'change-history':changeHistory();break;
 case 'create-menu':mf('Neu erstellen','<div class="mobile-menu-grid"><button type="button" class="menu-tile" data-action="new-job"><span class="menu-icon">☷</span><strong>Auftrag</strong><span class="sub">Einsatz oder Aufgabe planen</span></button><button type="button" class="menu-tile" data-action="new-object"><span class="menu-icon">▥</span><strong>Objekt</strong><span class="sub">Gebäude oder Standort anlegen</span></button><button type="button" class="menu-tile" data-action="new-damage"><span class="menu-icon">!</span><strong>Schadensmeldung</strong></button></div>');break;
 case 'install-app':installApp();break;
 case 'week-jump':document.querySelector('[data-drop-date="'+b.dataset.date+'"]')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});break;
 case 'week-pick-date':{const f=$('#weekdateform');if(f&&validDate(b.dataset.date)){f.elements.date.value=b.dataset.date;f.querySelectorAll('[data-action="week-pick-date"]').forEach(x=>x.classList.toggle('on',x===b));}break;}
 case 'week-prev':case 'week-next':weekStart=plusDay(weekStart,a==='week-prev'?-7:7);selection=weekStart;month=dt(selection);render();break;case 'week-current':weekStart=startOfWeek(today());selection=today();month=dt(selection);if(adminCalendarAccess()&&page==='home'){calView='week';navTo('calendar');}else render();break;case 'week-new-job':newOrder('',b.dataset.date);break;case 'week-plan-object':weekDateDialog('object',id);break;case 'week-plan-turnus':weekDateDialog('turnus',id);break;case 'week-plan-bundle':weekDateDialog('turnus-bundle',id);break;case 'split-due-bundle':splitDueBundle(id);break;case 'detail-visit':detailVisit(id);break;case 'week-move-group':weekDateDialog('visit-group',id);break;case 'split-planned-visit':splitPlannedVisit(id);break;case 'week-move-job':weekDateDialog('job',id);break;case 'new-employee':employeeForm();break;case 'edit-employee':employeeForm(id);break;case 'delete-employee':if(confirm('Mitarbeitende aus der lokalen Liste entfernen?')){state.employees=state.employees.filter(x=>x.id!==id);modal.close();commit('Mitarbeitende entfernt.')}break;case 'invite-employee':inviteEmployee(id);break;case 'copy-invite-link':{navigator.clipboard.writeText(inviteLink()).then(()=>notify('Einladungslink kopiert.')).catch(()=>notify('Bitte den Link manuell kopieren.'));break;}case 'download-vcard':if(state.company.name)download('Visitenkarte.vcf',companyVCard(),'text/vcard;charset=utf-8');break;case 'download-business-qr':{const c=$('#businessqr');if(c?.dataset.ready==='true'){c.toBlob(blob=>{if(!blob)return;const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download='Visitenkarte-QR.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)},'image/png')}else notify('Kein QR-Code verfügbar.');break;}case 'dismiss-company-invite':history.replaceState(null,'',location.pathname+location.search);modal.close();break;case 'accept-company-invite':if(state.company.name&&state.company.name!==b.dataset.company&&!confirm('Vorhandenen Firmennamen ersetzen?'))break;state.company.name=b.dataset.company;history.replaceState(null,'',location.pathname+location.search);modal.close();commit('Firmenname übernommen.');break;case 'new-job':newOrder();break;case 'template-job':openJob(null,b.dataset.template);break;case 'object-job':newOrder(id);break;case 'detail-job':detailJob(id);break;case 'edit-job':openJob(id);break;case 'toggle-job':modal.close();toggleJob(getJob(id));break;case 'start-job':{let t=getJob(id);if(window.Cloud?.configured&&!Cloud.can('jobs')&&!Cloud.can('plan')&&!(Cloud.can('damage')&&jobCats(t).includes('Schadensmeldung'))){notify('Keine Bearbeitungsfreigabe.');break;}if(t){t.status='In Arbeit';modal.close();commit('Auftrag in Arbeit.')}break}case 'duplicate-job':{let t=getJob(id);if(t){const {cycleStart,cycleDue,ruleIndex,previousId,completedOn,completedBy,visitGroup,series,...copy}=t;state.jobs.push({...copy,id:uid(),repeat:'Nie',status:'Offen',title:t.title+' (Kopie)',nextId:'',checklist:t.checklist.map(c=>({...c,done:false})),photos:[]});modal.close();commit('Auftrag dupliziert.')}break}
 case 'calendar-remove':removeCalendarGroup(id);break;case 'calendar-remove-single':removeCalendarGroup(id,true);break;
 case 'series-settings':seriesSettings(id);break;case 'series-move-one':seriesMoveOne(id);break;case 'series-stop':{const j=getJob(id);if(adminCalendarAccess()&&j&&j.status==='Offen'&&!j.nextId&&!j.cycleStart&&confirm('Nach diesem Einsatz keine weiteren Serientermine anlegen?')){j.repeat='Nie';modal.close();commit('Serie beendet.');}break;}
 case 'delete-job':if(!getJob(id)||!canRemoveCalendarGroup({members:[getJob(id)]})){notify('Dokumentierte oder verknüpfte Aufträge bleiben erhalten.');break;}removeCalendarGroup(id,true);break;
 case 'prev-month':case 'next-month':month=new Date(month.getFullYear(),month.getMonth()+(a==='prev-month'?-1:1),1,12);selection=key(month);weekStart=startOfWeek(selection);render();break;
 case 'today':selection=today();month=dt(selection);weekStart=startOfWeek(selection);render();break;
 case 'pick-day':selection=b.dataset.date;month=dt(selection);weekStart=startOfWeek(selection);render();break;
 case 'view-day':case 'view-week':case 'view-month':case 'view-list':calView=a.slice(5);if(['day','week'].includes(calView))weekStart=startOfWeek(selection);render();break;
 case 'planner-prev-day':case 'planner-next-day':selection=plusDay(selection,a==='planner-prev-day'?-1:1);weekStart=startOfWeek(selection);month=dt(selection);render();break;
 case 'team-week-day':selection=b.dataset.date;plannerFilters.staff=b.dataset.staff;render();break;
 case 'admin-today':case 'admin-backlog':case 'admin-overdue':selection=today();weekStart=startOfWeek(selection);month=dt(selection);calView=a==='admin-today'?'day':'week';plannerFilters={staff:'all',object:'all',status:a==='admin-overdue'?'overdue':a==='admin-backlog'?'backlog':'all'};plannerPoolOpen=a!=='admin-today';navTo('calendar');break;
 case 'center-object':if(getObj(id)){centerObject=id;centerTab='data';centerMobile=true;centerHistory=false;render();}break;
 case 'center-back':centerMobile=false;render();break;
 case 'center-filter':centerFilter=['open','archive'].includes(id)?id:'all';centerMobile=false;render();break;
 case 'center-tab':if(['data','reports','stock','team','jobs'].includes(id)){centerTab=id;centerHistory=false;centerMobile=true;render();}break;
 case 'center-history':centerHistory=!centerHistory;render();break;
 case 'center-team':if(getObj(id)&&Cloud.canAdmin())Cloud.objectTeam?.(id);break;
 case 'center-reports':if(getObj(id)){centerObject=id;centerTab='reports';centerMobile=true;centerHistory=false;navTo('objects');}break;
 case 'center-jobs':if(getObj(id)){centerObject=id;centerTab='jobs';render();}break;
 case 'admin-requests':window.Workflow?.selectAdminTab?.('request');navTo('team');break;
 case 'planner-reset':plannerFilters={staff:'all',object:'all',status:'all'};render();break;
 case 'planner-week-date':selection=b.dataset.date;month=dt(selection);render();break;
 case 'planner-new':{if(window.Workflow?.adminNew&&window.Cloud?.workflowReady?.())Workflow.adminNew(b.dataset.date,plannerFilters.object==='all'?'':plannerFilters.object);else openJob(null,'',plannerFilters.object==='all'?'':plannerFilters.object,b.dataset.date);break;}
 case 'planner-menu':{const d=b.dataset.date;mf('Einsatz am '+short(d),'<div class="stack">'+btn('Objekt aus Planung wählen','planner-pick-object','primary','data-date="'+e(d)+'"')+btn('Neuer Einzelauftrag','planner-new','', 'data-date="'+e(d)+'"')+(window.Extra?.newButton?.(d,plannerFilters.object)||'')+'</div>',btn('Schließen','close-modal'));break;}
 case 'planner-pick-object':plannerPickObject(b.dataset.date);break;
 case 'planner-place':weekDateDialog(b.dataset.type,id,b.dataset.date);break;
 case 'planner-assignment-edit':Workflow.adminEdit?.(id,b.dataset.date||'');break;
 case 'planner-assignment-detail':Workflow.adminDetail?.(id);break;
 case 'planner-visit-move':Workflow.adminVisitMove?.(id);break;
 case 'planner-visit-detail':Workflow.adminVisitDetail?.(id);break;
 case 'planner-complete':case 'planner-complete-confirm':plannerComplete(id,b.dataset.type,a==='planner-complete-confirm');break;
 case 'planner-appointment-remove':if(adminCalendarAccess())Workflow.adminRemove?.(id);break;
 case 'calendar-meters':openCalendarMeters(b.dataset.object,b.dataset.date);break;
 case 'meter-return':returnFromMeters();break;
 case 'worker-meter-back':openWorkerMeters(b.dataset.object);break;
 case 'object-meter-export':meterExportDialog(id,meterObjectFilter===id?meterMonth:today().slice(0,7),{locked:true});break;case 'email-object':composeEmail(id,b.dataset.job);break;case 'email-meter':openEmailCenter('meter',id);break;case 'email-damage':openEmailCenter('damage',id);break;case 'mail-photo':{const p=mailDamageRecord(id)?.photos[+b.dataset.index];if(p){const a=document.createElement('a');a.href=p;a.download='Schadensfoto-'+(+b.dataset.index+1)+'.jpg';a.click()}break;}case 'new-object':objectForm();break;case 'edit-object':objectForm(id);break;case 'detail-object':if(getObj(id)&&(!window.Cloud?.configured||Cloud.canAdmin())){centerObject=id;centerTab='data';centerMobile=true;navTo('objects');}else detailObject(id);break;
 case 'delete-object':if(state.jobs.some(j=>j.objectId===id)||state.meters.some(m=>m.objectId===id)){notify('Objekt besitzt verknüpfte Aufträge oder Zähler. Stammdaten bleiben geschützt.');break;}if((window.Cloud?.workflowData?.()||[]).some(r=>r.objectId===id&&['device','assignment','request','visit','extra','inventory_event'].includes(r.kind))){notify('Dieses Objekt besitzt verknüpfte Cloud-Einträge. Bitte die Einträge zuerst verwalten.');break;}if(confirm('Nur dieses unverknüpfte Objekt löschen?')){if(state.privateContacts)delete state.privateContacts[id];state.objects=state.objects.filter(o=>o.id!==id);if(meterObjectFilter===id)meterObjectFilter='all';state.jobs.forEach(t=>{if(t.objectId===id)t.objectId=''});state.meters.forEach(m=>{if(m.objectId===id)m.objectId=''});modal.close();commit('Objekt gelöscht.')}break;
 case 'new-material':materialForm();break;case 'edit-material':materialForm(id);break;case 'material-minus':case 'material-plus':{let m=state.materials.find(m=>m.id===id);if(m){m.qty=Math.max(0,m.qty+(a==='material-plus'?1:-1));commit('Bestand aktualisiert.')}break}
 case 'delete-material':if(confirm('Material löschen?')){state.materials=state.materials.filter(m=>m.id!==id);modal.close();commit('Material gelöscht.')}break;
 case 'meter-tab':if(['month','year','photos'].includes(b.dataset.tab)){meterTab=b.dataset.tab;render();}break;
 case 'meter-prev':case 'meter-next':meterMonth=meterMove(meterMonth,(a==='meter-prev'?-1:1)*(meterTab==='year'?12:1));render();break;
 case 'meter-read':meterReadForm(id,b.dataset.object,b.dataset.period);break;
 case 'meter-detail':meterDetail(id,b.dataset.object);break;
 case 'meter-remove-reading':meterRemoveReading(id,b.dataset.object,b.dataset.period);break;
 case 'meter-remove-group':meterRemoveGroup(id,b.dataset.object);break;
 case 'meter-bulk':meterBulk(b.dataset.object);break;
 case 'meter-plan':meterPlan();break;
 case 'object-meters':openCalendarMeters(id,meterMonth+'-01');break;
 case 'meter-scan':openMeterScan(b.dataset.object||'',b.dataset.period||meterMonth);break;case 'meter-scan-manual':scanManual();break;
 case 'meter-export':meterExportDialog(b.dataset.object||meterObjectFilter,b.dataset.period||meterMonth);break;case 'view-meter-photo':{const m=state.meters.find(t=>t.id===id),p=m?.photos?.[+b.dataset.index];if(p)mf('Zählerfoto','<img class="meter-photo-full" src="'+p+'" alt="Zählerfoto">',btn('Schließen','close-modal'));break;}case 'new-meter':meterForm();break;case 'edit-meter':meterForm(id);break;case 'delete-meter':{const m=state.meters.find(t=>t.id===id),g=m&&meterGroups(state.meters,m.objectId||'none').find(g=>g.records.some(t=>t.id===id));if(g){if(m.isDefinition)meterRemoveGroup(g.id,g.objectId);else meterRemoveReading(g.id,g.objectId,meterPeriod(m));}break;}
 case 'close-modal':modal.close();break;
 case 'view-photo':{let t=getJob(id),p=t?.photos[+b.dataset.index];if(p)mf('Auftragsfoto','<img style="max-width:100%;max-height:70vh;display:block;margin:auto" src="'+p+'" alt="Auftragsfoto">',btn('Zurück','detail-job','','data-id="'+e(id)+'"'));break}
 case 'toggle-theme':state.prefs.dark=!state.prefs.dark;commit('Design geändert.');break;case 'toggle-tiles':state.prefs.tiles=!state.prefs.tiles;commit(state.prefs.tiles?'Straßenkarte aktiviert.':'Schematische Karte aktiviert.');break;
 case 'export-json':download('Auftrag-Objekt-Sicherung-'+today()+'.json',JSON.stringify(state,null,2),'application/json');notify('Sicherung heruntergeladen.');break;case 'export-csv':exportCsv();break;case 'import-json':$('#importfile').click();break;case 'import-invoices':openInvoiceImport();break;case 'demo':addDemo();break;
 case 'map-plus':case 'map-minus':mapCenter.z=Math.max(4,Math.min(16,mapCenter.z+(a==='map-plus'?1:-1)));redrawMap();break;case 'map-reset':mapCenter={lon:10.4,lat:51.1,z:5};chosenMapJob=null;redrawMap();break;
 case 'map-select':{const item=itemFor(b.dataset.key||'job:'+id),p=item&&coord(item.t);if(p){if(modal.open)modal.close();chosenMapJob=item.key;mapCenter.lon=p[0];mapCenter.lat=p[1];mapCenter.z=Math.max(explicitCoord(item.t)?14:10,mapCenter.z);redrawMap()}else notify('Für diesen Standort ist noch kein Pin gesetzt.');break}
 case 'map-group':groupDetails(b.dataset.ids);break;
 case 'map-place':{const item=itemFor(b.dataset.key||'job:'+id);if(!item)break;modal.close();placing=item.key;const p=coord(item.t);if(p){mapCenter.lon=p[0];mapCenter.lat=p[1];mapCenter.z=Math.max(13,mapCenter.z)}render();$('#map')?.scrollIntoView({block:'center',behavior:'smooth'});break}
 case 'map-cancel-place':placing=null;render();break;
 case 'map-locate':locateMap();break;case 'map-hide-location':mapLocation=null;render();break;
 case 'map-clear-filters':mapFilter={type:'all',date:'all',city:'all',status:'all',cat:'all',object:'all'};placing=null;chosenMapJob=null;render();break;

 }
});
let activePointer=null,dragGhost=null,suppressDragClickUntil=0;
function clearDrag(){
 if(dragGhost){dragGhost.remove();dragGhost=null}document.querySelectorAll('.drop-active,.dragging').forEach(x=>x.classList.remove('drop-active','dragging'));activePointer=null;dragItem=null;
}
document.addEventListener('pointerdown',ev=>{
 if(window.Cloud?.configured&&!Cloud.can('plan'))return;
 const el=ev.target.closest('[data-drag-type]');if(!el||el.classList.contains('week-done')||!['home','calendar'].includes(page)||ev.button!==0||ev.target.closest('button:not(.week-tile-title),a,input'))return;
 if(ev.pointerType==='touch'&&!ev.target.closest('.drag-handle'))return;
 const rect=el.getBoundingClientRect();
 activePointer={id:ev.pointerId,el,x:ev.clientX,y:ev.clientY,dx:Math.min(ev.clientX-rect.left,rect.width/2),dy:Math.min(ev.clientY-rect.top,rect.height/2),moved:false};
});
document.addEventListener('pointermove',ev=>{
 const p=activePointer;if(!p||p.id!==ev.pointerId)return;
 if(!p.moved&&Math.hypot(ev.clientX-p.x,ev.clientY-p.y)<7)return;
 if(!p.moved){
  p.moved=true;dragItem={type:p.el.dataset.dragType,id:p.el.dataset.dragId};
  p.el.classList.add('dragging');dragGhost=p.el.cloneNode(true);dragGhost.classList.remove('dragging');dragGhost.classList.add('drag-ghost');dragGhost.style.width=p.el.getBoundingClientRect().width+'px';document.body.appendChild(dragGhost);
 }
 ev.preventDefault();dragGhost.style.left=(ev.clientX-p.dx)+'px';dragGhost.style.top=(ev.clientY-p.dy)+'px';
 const day=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('[data-drop-date]');document.querySelectorAll('[data-drop-date].drop-active').forEach(x=>{if(x!==day)x.classList.remove('drop-active')});if(day)day.classList.add('drop-active');
},{passive:false});
document.addEventListener('pointerup',ev=>{
 const p=activePointer;if(!p||p.id!==ev.pointerId)return;
 const item=dragItem,day=p.moved?document.elementFromPoint(ev.clientX,ev.clientY)?.closest('[data-drop-date]'):null;
 if(p.moved){ev.preventDefault();suppressDragClickUntil=Date.now()+250}
 clearDrag();if(!item||!day)return;
 if(page==='calendar'&&adminCalendarAccess()){if(item.type==='assignment'){Workflow.adminEdit?.(item.id,day.dataset.dropDate);}else weekDateDialog(item.type,item.id,day.dataset.dropDate);return;}
 if(item.type==='job')moveWeekJob(getJob(item.id),day.dataset.dropDate);else if(item.type==='object')planObject(getObj(item.id),day.dataset.dropDate);else if(item.type==='turnus')planDueVisit(getDueVisit(item.id),day.dataset.dropDate);else if(item.type==='turnus-bundle')planDueBundle(getDueBundle(item.id),day.dataset.dropDate);else if(item.type==='visit-group')moveWeekGroup(getVisitGroup(item.id),day.dataset.dropDate);
});
document.addEventListener('pointercancel',clearDrag);
document.addEventListener('click',ev=>{if(Date.now()<suppressDragClickUntil){ev.preventDefault();ev.stopImmediatePropagation()}},true);
document.addEventListener('keydown',ev=>{if((ev.key==='Enter'||ev.key===' ')&&ev.target.matches('[role="button"][data-action]')){ev.preventDefault();ev.target.click()}});
document.addEventListener('change',ev=>{
 if(ev.target.id==='meter-filter'){meterObjectFilter=ev.target.value;render();return;} if(ev.target.id==='meter-period'){if(validMeterMonth(ev.target.value)){meterMonth=ev.target.value;render()}return;} 
 const el=ev.target;if(el.dataset.plannerFilter){plannerFilters[el.dataset.plannerFilter]=el.value;render();return;}if(['mailtype','mailobject','mailrecord'].includes(el.id)){if(!externalMailAllowed())return;if(el.id==='mailtype'){if(el.value==='meter'){el.value=emailDraft.type;meterExportDialog(emailDraft.objectId||'all',today().slice(0,7),{locked:!!emailDraft.objectId,preferredScope:'year'});return;}emailDraft.type=el.value;emailDraft.recordId=''}else if(el.id==='mailobject'){emailDraft.objectId=el.value;emailDraft.recordId=''}else emailDraft.recordId=el.value;prepareEmail(emailDraft);render();return;}if(el.dataset.checkJob){let t=getJob(el.dataset.checkJob);if(window.Cloud?.configured&&!Cloud.can('jobs')&&!Cloud.can('plan')&&!(Cloud.can('damage')&&jobCats(t).includes('Schadensmeldung'))){el.checked=!el.checked;notify('Keine Bearbeitungsfreigabe.');return}let c=t?.checklist[+el.dataset.index];if(c){c.done=el.checked;persist();if(employeeActive())Workflow.legacyDetail(t.id);else detailJob(t.id)}}
 const f={statusfilter:'status',catfilter:'cat',priofilter:'priority'};if(f[el.id]){filters[f[el.id]]=el.value;render()}
 const mf={maptype:'type',mapdate:'date',mapcity:'city',mapstatus:'status',mapcat:'cat',mapobject:'object'};if(mf[el.id]){mapFilter[mf[el.id]]=el.value;placing=null;chosenMapJob=null;render()}
});
document.addEventListener('input',ev=>{if(ev.target.closest('#mailcenter')&&['recipient','subject','body'].includes(ev.target.name))syncEmailForm();if(ev.target.id==='jobsearch'){let pos=ev.target.selectionStart;filters.q=ev.target.value;render();let i=$('#jobsearch');i.focus();i.setSelectionRange(pos,pos)}});
document.addEventListener('submit',ev=>{if(ev.target.id==='companyform'){ev.preventDefault();const form=ev.target,d=Object.fromEntries(new FormData(form));for(const k of companyFields)d[k]=String(d[k]||'').trim().slice(0,200);if(!d.name)return;if(d.website&&!/^https?:\/\//i.test(d.website))d.website='https://'+d.website;if(d.website){try{const u=new URL(d.website);if(!['http:','https:'].includes(u.protocol)||!u.hostname.includes('.'))throw Error();d.website=u.href.slice(0,200)}catch{notify('Bitte eine gültige Webseite eingeben.');return}}if(window.Cloud?.configured&&!Cloud.canAdmin())return;d.emailSignature=String(d.emailSignature||'').trim().slice(0,2000);if(!d.emailSignature)delete d.emailSignature;d.logo=companyLogoDraft;const old=state.company;state.company=d;if(!persist()){state.company=old;return}render();notify('Firmendaten und Visitenkarte gespeichert.');}else if(ev.target.id==='mailcenter'){ev.preventDefault();if(!externalMailAllowed()){notify(L('Keine Bearbeitungsfreigabe.'));return;}syncEmailForm();if(emailDraft.objectId&&!emailObjectAllowed(emailDraft.objectId)){notify(L('Keine Bearbeitungsfreigabe.'));return;}const d={...emailDraft},form=ev.target,account=window.Cloud?.currentEmail?.()||'';openLogoMail(d.recipient,d.subject,d.body,{guard:()=>externalMailAllowed()&&$('#mailcenter')===form&&account===(window.Cloud?.currentEmail?.()||'')&&(!d.objectId||emailObjectAllowed(d.objectId))&&(!d.recordId||emailRecordChoices(d).some(r=>r.id===d.recordId))});}else if(ev.target.id==='nameform'){ev.preventDefault();state.prefs.name=ev.target.elements.name.value.trim().slice(0,80);commit('Name gespeichert.')}});
// Import only operational records from a private file; customer master data stays in the file.
// Stable source IDs and exact address checks avoid double-import and destructive restores.
function planInvoiceMerge(packet, current, onDate=today()){
 const bad=msg=>{throw Error(msg)};
 if(!packet||packet.format!=='hausmeister-invoice-merge-v1'||!Array.isArray(packet.objects)||!Array.isArray(packet.jobs))bad('Keine gültige Rechnungsimport-Datei.');
 if(packet.objects.length+packet.jobs.length>90)bad('Maximal 90 Objekte/Aufträge je Datei. Bitte in kleinere Pakete teilen.');
 const sourceObjects=packet.objects,sourceJobs=packet.jobs;
 const seen=new Set(),ids=new Set(),cnum=v=>typeof v==='string'&&/^\d{1,20}$/.test(v);
 const field=(v,max=10000)=>typeof v==='string'&&v.length<=max;
 for(const o of sourceObjects){
  if(!o||!/^invobj-[A-Za-z0-9_-]{1,90}$/.test(o.id)||seen.has(o.id)||!field(o.name,160)||!o.name.trim()||!field(o.address,240)||!o.address.trim()||!field(o.city,100)||!field(o.postal,20)||!cnum(o.customerNumber)||!field(o.customerName,300)||!field(o.note)||!Array.isArray(o.categories)||!o.categories.length||!o.categories.every(c=>cats.includes(c))||!Array.isArray(o.turnus)||cleanTurnus(o.turnus,o.categories).length!==o.turnus.length)bad('Ungültiger oder doppelter Objektdatensatz.');
  seen.add(o.id);ids.add(o.id);
 }
 for(const j of sourceJobs){
  if(!j||!/^inv-\d{1,30}$/.test(j.id)||seen.has(j.id)||!field(j.title,200)||!j.title.trim()||!validDate(j.date)||j.date>onDate||j.status!=='Erledigt'||j.repeat!=='Nie'||!cnum(j.customerNumber)||!field(j.customerName,300)||!field(j.note)||!Array.isArray(j.categories)||!j.categories.length||!j.categories.every(c=>cats.includes(c))||!(j.objectId===''||ids.has(j.objectId)))bad('Ungültiger oder doppelter historischer Auftrag.');
  if(j.objectId&&sourceObjects.find(o=>o.id===j.objectId).customerNumber!==j.customerNumber)bad('Auftrag und Objekt haben unterschiedliche Kundennummern.');
  seen.add(j.id);
 }
 const clean=sanitize({...blank(),objects:sourceObjects,jobs:sourceJobs});
 if(clean.objects.length!==sourceObjects.length||clean.jobs.length!==sourceJobs.length)bad('Importdatei enthält unvollständige Datensätze.');
 const normalizeStreet=s=>norm(s).replace(/straße|strasse|str\./g,'str').replace(/[\s.,–-]/g,'');
 const keyAddress=o=>normalizeStreet(o.address)+'|'+norm(o.postal)+'|'+norm(o.city);
 const sourceById=new Map(sourceObjects.map(o=>[o.id,o]));
 const existingById=new Map(current.objects.map(o=>[o.id,o]));
 const mapped=new Map(), descriptions=[], warnings=[], newObjects=[], newJobs=[];
 const seenNewAddr=new Set();
 const nextMonday=plusDay(startOfWeek(onDate),7);
 for(const o of clean.objects){
  const raw=sourceById.get(o.id),marker='Kundennr. '+raw.customerNumber+' – '+raw.customerName;
  // Do not match street alone on incomplete addresses; flag possible duplicates.
  const possible=current.objects.filter(r=>normalizeStreet(r.address)===normalizeStreet(o.address)&&(!r.postal||!o.postal||norm(r.postal)===norm(o.postal))&&(!r.city||!o.city||norm(r.city)===norm(o.city)));
  const exact=existingById.get(o.id);
  if(exact){if(keyAddress(exact)!==keyAddress(o)&&!norm(exact.note).includes(norm(marker))){warnings.push(o.name+': vorhandene Import-ID abweichend; bitte manuell prüfen.');continue;}mapped.set(o.id,exact.id);descriptions.push({name:o.name,what:'Vorhanden – unverändert'});continue;}
  if(possible.length){
   // A clearly labelled matching customer may reuse their existing object.
   const own=possible.filter(r=>keyAddress(r)===keyAddress(o)&&norm(r.note).includes(norm(marker)));
   if(possible.length===1&&own.length===1){mapped.set(o.id,own[0].id);descriptions.push({name:o.name,what:'Vorhanden – unverändert'});continue;}
   warnings.push(o.name+': mögliche Dublette. Objekt und zugehörige neue Aufträge nicht automatisch anlegen; bitte bestehendes Objekt prüfen.');continue;
  }
  if(seenNewAddr.has(keyAddress(o)))bad('Mehrdeutige Objektadresse in der Importdatei. Bitte prüfen.');
  seenNewAddr.add(keyAddress(o));
  // An old proposed planning date would wrongly create overdue visits. Start future planning instead.
  o.turnus=(o.turnus||[]).map(r=>({...r,start:r.start<onDate?nextMonday:r.start}));
  newObjects.push(o);mapped.set(o.id,o.id);
  descriptions.push({name:o.name,what:'Neu'+(o.turnus.length?' – '+o.turnus.map(r=>r.category+' '+r.frequency+' ab '+short(r.start)).join(', '):'')});
 }
 let skippedJobs=0;
 const known=new Set(current.jobs.map(j=>j.id));
 for(const j of clean.jobs){
  const docNo=j.id.slice(4),sourceMarker=new RegExp('(?:^|\\n)Rechnung '+docNo+'(?:\\s|$)');
  if(known.has(j.id)||current.jobs.some(x=>sourceMarker.test(x.note||''))){skippedJobs++;continue;}
  if(j.objectId&&!mapped.has(j.objectId)){warnings.push(j.title+' (Rechnung '+docNo+'): Objektzuordnung prüfen; Auftrag vorerst übersprungen.');skippedJobs++;continue;}
  if(j.objectId)j.objectId=mapped.get(j.objectId);
  j.photos=[];j.checklist=[];j.repeat='Nie';j.status='Erledigt';j.nextId='';
  newJobs.push(j);
 }
 if(current.objects.length+newObjects.length>2000||current.jobs.length+newJobs.length>5000)bad('Die Datenmenge würde das App-Limit überschreiten.');
 return {next:{...current,objects:[...current.objects,...newObjects],jobs:[...current.jobs,...newJobs]},newObjects,newJobs,descriptions,warnings,skippedJobs};
}
function openInvoiceImport(){
 if(window.Cloud?.configured&&(!Cloud.canAdmin()||Cloud.isPending())){notify('Nur die Geschäftsleitung kann bei aktiver Cloud-Verbindung Rechnungsdaten importieren.');return;}
 const file=document.createElement('input');file.type='file';file.accept='.json,application/json';file.style.display='none';document.body.appendChild(file);
 file.onchange=async()=>{const f=file.files[0];file.remove();if(!f)return;
  try{
   if(f.size>3e6)throw Error('Datei ist zu groß.');
   const packet=JSON.parse(await f.text());
   const plan=planInvoiceMerge(packet,state);
   const preview=(plan.descriptions.length?'<div class="stack">'+plan.descriptions.map(x=>'<div class="settings-row"><strong>'+e(x.name)+'</strong><p class="sub">'+e(x.what)+'</p></div>').join('')+'</div>':'');
   const missing=plan.newJobs.filter(j=>!j.objectId).length;
   mf('Rechnungsdaten ergänzen','<p>Neue Objekte: <strong>'+plan.newObjects.length+'</strong> · Neue historische Aufträge: <strong>'+plan.newJobs.length+'</strong> · Bereits vorhandene / übersprungene Aufträge: '+plan.skippedJobs+'</p><p class="notice">Bestehende Daten bleiben unverändert. Historische Aufträge sind als erledigt gespeichert. '+missing+' Auftrag/​Aufträge ohne bestätigten Einsatzort bleiben ohne Objekt. Kundenstammdaten in der Datei dienen als Referenz.</p>'+preview+(plan.warnings.length?'<div class="notice"><strong>Bitte prüfen</strong><ul>'+plan.warnings.map(x=>'<li>'+e(x)+'</li>').join('')+'</ul></div>':'')+'<div class="stack">'+plan.newJobs.map(j=>'<div class="settings-row"><strong>'+e(j.title)+'</strong><p class="sub">Rechnung '+e(j.id.slice(4))+' · '+e(j.address||'Einsatzort offen')+'</p></div>').join('')+'</div>',btn('Abbrechen','close-modal')+((plan.newObjects.length||plan.newJobs.length)?'<button class="btn primary" id="invoice-import-confirm">Daten ergänzen</button>':''));
   const confirmButton=$('#invoice-import-confirm');if(confirmButton)confirmButton.onclick=()=>{
    try{
     if(window.Cloud?.configured&&(!Cloud.canAdmin()||Cloud.isPending()))throw Error('Cloud nicht bereit.');
     const fresh=planInvoiceMerge(packet,state);
     if(JSON.stringify([fresh.newObjects,fresh.newJobs,fresh.warnings])!==JSON.stringify([plan.newObjects,plan.newJobs,plan.warnings]))throw Error('Datenstand geändert. Bitte Import erneut öffnen.');
     const old=state;state=fresh.next;if(!persist()){state=old;throw Error('Änderung nicht gespeichert.');}
     modal.close();render();notify(window.Cloud?.configured?'Import zur Cloud-Synchronisierung übergeben.':'Rechnungsdaten ergänzt.');
    }catch(err){notify('Import nicht durchgeführt: '+err.message,5000)}
   }
  }catch(err){notify('Import fehlgeschlagen: '+err.message,5000)}
 };
 file.click();
}

$('#importfile').onchange=async ev=>{let f=ev.target.files[0];ev.target.value='';if(!f)return;try{if(window.Cloud?.configured&&(!Cloud.canAdmin()||Cloud.hasRecords()))throw Error('Import ist nur für Administratoren in einem leeren Cloud-Arbeitsbereich möglich.');if(f.size>20e6)throw Error('Datei ist zu groß.');let next=sanitize(JSON.parse(await f.text()));if(window.Cloud?.configured){for(const r of [...next.jobs,...next.meters]){r.photos=await Promise.all(r.photos.map(async p=>p.length>170000?compressPhoto(await (await fetch(p)).blob()):p))}if(next.company.logo.length>170000)next.company.logo=await compressPhoto(await (await fetch(next.company.logo)).blob());}if(confirm('Sicherung laden und aktuelle Daten durch '+next.jobs.length+' Aufträge und '+next.objects.length+' Objekte ersetzen?')){let old=state;state=next;if(!persist()){state=old;notify('Import nicht gespeichert. Bisherige Daten bleiben erhalten.',5000);return}render();notify('Sicherung wiederhergestellt.')}}catch(err){notify('Import fehlgeschlagen: '+err.message,5000)}};
if(window.Extra)Extra.attach({state:()=>state,getObj,today,validDate,escape:e,notify,mf,modal,render,staffName,download,uid,short,onSaved:d=>{selection=d;month=dt(d);weekStart=startOfWeek(d);if(!adminCalendarAccess())Workflow.showDate?.(d);else render();}});
if(window.Workflow)Workflow.attach({app,modal,staffName,createSingleJob,globalSearch,state:()=>state,today,plusDay,startOfWeek,validDate,fmt,short,setWeek:d=>{weekStart=startOfWeek(d)},escape:e,notify,render,groupedJobs,dueBundles,turnus,frequencyText,jobCats,bundleLabel,getJob,getObj,planDueBundle,planDueVisit,commit,recordCompletion,scheduleNext,workerJobForm,detailJob,detailVisit,meters:()=>{page='meters';return meters();},meterDetail,uid,openMeter:(id)=>{meterObjectFilter=id;return meters();},openWorkerMeters,openCalendarMeters,openMeterScan,objectIdentity,objectMailAction,mf,compressPhoto});
if(window.TeamChat)TeamChat.attach({app,modal,mf,state:()=>state,escape:e,uid,getJob,detailJob,compressPhoto});
if(window.Cloud?.configured)app.hidden=true;
render();
if(window.Cloud?.configured){
 const prefKey='auftrag-objekt-cloud-prefs';
 let cloudPrefs={dark:false,name:'',tiles:true};
 try{cloudPrefs={...cloudPrefs,...JSON.parse(localStorage.getItem(prefKey)||'{}')}}catch{}
 const localBackup=JSON.parse(JSON.stringify(state));
 const originalHasData=localBackup.jobs.length||localBackup.objects.length||localBackup.meters.length||localBackup.materials.length||localBackup.employees.length||localBackup.company.name;
 let dirty=false;
 document.addEventListener('input',ev=>{if(ev.target.closest('#companyform,#nameform,#mailcenter'))dirty=true;});
 // If cloud data arrives while a form is being edited, keep the form intact until saved or refreshed.
 Cloud.start({
  get:()=>state,
  localBackup:()=>originalHasData?localBackup:null,
  clear:()=>{centerObject='';centerTab='data';centerMobile=false;centerHistory=false;centerFilter='all';clearDrag();plannerFilters={staff:'all',object:'all',status:'all'};plannerMembers=[];plannerMemberKey='';plannerMemberAt=0;state=blank();state.prefs=cloudPrefs;dirty=false;page='home';emailDraft={type:'general',objectId:'',recordId:'',recipient:'',subject:'',body:''};filters={q:'',status:'all',cat:'all',priority:'all'};placing=null;chosenMapJob=null;companyLogoDraft='';meterObjectFilter='all';meterMonth=today().slice(0,7);meterTab='month';meterReturn=null;workerMeterPeriod=today().slice(0,7);workerMeterView='month';render();},
  normalize:s=>sanitize(s),
  set:s=>{state=s;dirty=false;render();},
  refresh:render,
  prefs:()=>cloudPrefs,
  savePrefs:p=>{cloudPrefs={...p};dirty=false;try{localStorage.setItem(prefKey,JSON.stringify(p))}catch{}},
  isEditing:()=>dirty,
  notify,
  modal:mf,
  emailInvitation:(recipient,subject,body)=>{const account=window.Cloud?.currentEmail?.()||'';return openLogoMail(recipient,subject,body+'\n\n'+companyEmailSignature(),{guard:()=>Cloud.canAdmin()&&account===(Cloud.currentEmail?.()||'')});},
  emailLogoReady:()=>!!emailLogo()
 });
}else acceptCompanyInvite();
// Cache only the public GitHub Pages app shell, never private hosted pages.
if('serviceWorker' in navigator&&location.protocol==='https:'&&location.hostname.endsWith('.github.io'))navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(err=>console.warn('Offline-Modus nicht verfügbar',err));
// Update notifications never interrupt edits; a restart requires an explicit click.
if(window.AppRelease){
 const dirtyReleaseForms=new WeakSet();
 document.addEventListener('input',ev=>{const f=ev.target.closest?.('form');if(f)dirtyReleaseForms.add(f);});
 AppRelease.start(()=>!modal.open&&!dragItem&&!placing&&
  !Array.from(document.querySelectorAll('form')).some(f=>!f.closest('[hidden]')&&dirtyReleaseForms.has(f))&&
  (!window.Cloud?.configured||Cloud.canReloadForUpdate?.()===true));
}
