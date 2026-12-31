/* Local compatibility checks for the calendar predicates in firestore.rules.
 * This small adapter models the relevant date/string operations in JS; it is
 * not a Firestore compiler or a substitute for Emulator permission tests. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const rules = fs.readFileSync(path.join(__dirname,'../firestore.rules'),'utf8');
const app = fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
function extract(name){
 const m=rules.match(new RegExp('    function '+name+'\\(([^]*?)\\n    \\}'));
 assert.ok(m, name);return 'function '+name+'('+m[1]+'\n}';
}
const src=['dateValue','datePartsValid','dateString','validCalendarDate','periodDateString','mondayOf','nextMonthStart','fortnightAligned','periodMatches','exactTurnusWindow','ownLegacyJob'].map(extract).join('\n')
 .replace(/(\w+)\[([^:\[\]]+):([^\]]+)\]/g,'$1.slice($2,$3)')
 .replace(/(\w+) is string/g,"typeof $1 === 'string'")
 .replace(/frequency in (\[[^\]]+\])/g,'$1.includes(frequency)');
const ctx=vm.createContext({});
vm.runInContext(`
 const ts=(y,m,d)=>{const a=new Date(0);a.setUTCFullYear(y,m-1,d);a.setUTCHours(0,0,0,0);return +a;};
 const timestamp={date:ts,value:n=>n},duration={value:(n,u)=>n*86400000},int=v=>Number(v),email=()=> 'max@example.test';
 Number.prototype.year=function(){return new Date(+this).getUTCFullYear()};
 Number.prototype.month=function(){return new Date(+this).getUTCMonth()+1};
 Number.prototype.day=function(){return new Date(+this).getUTCDate()};
 Number.prototype.dayOfWeek=function(){return (new Date(+this).getUTCDay()+6)%7+1};
 Number.prototype.toMillis=function(){return +this};
 String.prototype.size=function(){return this.length};
 String.prototype.matches=function(p){return new RegExp('^(?:'+p+')$').test(this)};
 ${src}
 globalThis.check=(id,p,r)=>exactTurnusWindow(id,p,r);
 globalThis.calendarDate=validCalendarDate;
 globalThis.owner=a=>ownLegacyJob({payload:{get:(_k,fallback)=>a===undefined?fallback:a}});
 String.prototype.lower=function(){return this.toLowerCase()};
`,ctx);
// Use the original application generator as the compatibility reference.
const gen=app.slice(app.indexOf('function turnusPeriods('),app.indexOf('function dueVisits('));
const frontend=vm.createContext({});
vm.runInContext(`const dt=d=>new Date(d+'T12:00:00Z'),key=d=>d.toISOString().slice(0,10),plusDay=(d,n)=>key(new Date(+dt(d)+n*86400000)),startOfWeek=d=>plusDay(d,-((dt(d).getUTCDay()+6)%7));\n${gen.replaceAll('getFullYear()','getUTCFullYear()').replaceAll('getMonth()','getUTCMonth()')}\nglobalThis.generate=turnusPeriods;`,frontend);
const r={id:'rule-with_underscores',start:'2026-12-30',frequency:'3x wöchentlich'};
const check=(id,start,end,day,rule=r)=>ctx.check(id,{cycleStart:start,cycleDue:end,date:day},rule);
test('all real frontend-generated frequencies and partial first periods match the rules',()=>{
 for(const frequency of ['Täglich','1x wöchentlich','2x wöchentlich','3x wöchentlich','Alle 14 Tage','1x monatlich','1x jährlich']) {
  const rule={...r,frequency}; const periods=frontend.generate(rule,'2028-03-05');assert.ok(periods.length>0);
  for(const p of periods){assert.ok(check(p.id,p.start,p.due,p.start,rule),JSON.stringify({frequency,p}));assert.ok(check(p.id,p.start,p.due,p.due,rule));}
 }
});
test('forged period key or wider date window cannot add an extra weekly cycle',()=>{
 assert.equal(check('turnus_rule-with_underscores_20261229_1','2026-12-30','2027-01-03','2027-01-02'),false);
 assert.equal(check('turnus_rule-with_underscores_20261228_1','2026-12-30','2027-01-10','2027-01-04'),false);
 assert.equal(check('turnus_rule-with_underscores_20270104_1','2026-12-30','2027-01-10','2027-01-03'),false);
 assert.equal(check('turnus_rule-with_underscores_20261228_1','2026-12-28','2027-01-03','2026-12-29'),false);
 assert.ok(check('turnus_rule-with_underscores_20261228_3','2026-12-30','2027-01-03','2027-01-03'));
});
test('14-day anchor, leap-year month end and invalid calendar dates',()=>{
 const bi={...r,frequency:'Alle 14 Tage'};
 assert.equal(check('turnus_rule-with_underscores_20270104_1','2027-01-04','2027-01-17','2027-01-09',bi),false);
 assert.ok(check('turnus_rule-with_underscores_20270111_1','2027-01-11','2027-01-24','2027-01-24',bi));
 const mo={...r,start:'2028-02-01',frequency:'1x monatlich'};
 assert.ok(check('turnus_rule-with_underscores_20280201_1','2028-02-01','2028-02-29','2028-02-29',mo));
 assert.equal(check('turnus_rule-with_underscores_20280201_1','2028-02-01','2028-02-30','2028-02-29',mo),false);
});
test('legacy write ownership is based on verified email rather than name',()=>{
 assert.equal(ctx.owner('max@example.test'),true);assert.equal(ctx.owner('MAX@example.test'),true);
 assert.equal(ctx.owner(''),true);assert.equal(ctx.owner(undefined),true);
 assert.equal(ctx.owner('other@example.test'),false);assert.equal(ctx.owner('Max'),false);assert.equal(ctx.owner(null),false);
});
test('turnus create paths reserve occurrence IDs and job updates always check ownership',()=>{
 const create=extract('mayCreate'),update=extract('mayUpdate');
 assert.match(create,/isTurnusJob\(d\) \?\s*\(\(jobs \|\| plan\) && ownTurnus\(d\)\)/);
 assert.match(create,/ownLegacyJob\(d\) .*previousId/);assert.match(create,/followup\(d\)/);
 assert.match(create,/assignedFor\(m, d.payload.objectId\)/);
 assert.match(update,/ownLegacyJob\(old\) && ownLegacyJob\(next\)/);
 assert.match(update,/plan && !isTurnusJob\(old\) && !isTurnusJob\(next\)/);
});

test('fast calendar validation agrees with a real Gregorian calendar across century and leap-year boundaries',()=>{
 for(const y of [1,4,99,100,400,1900,1999,2000,2024,2026,2027,2028,2100,2400,9999]){
  for(let m=0;m<=13;m++)for(let d=0;d<=32;d++){
   const input=String(y).padStart(4,'0')+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');
   const date=new Date(0);date.setUTCFullYear(y,m-1,d);date.setUTCHours(0,0,0,0);
   assert.equal(ctx.calendarDate(input),date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d,input);
  }
 }
 for(const v of ['0000-02-29','2026-1-01','2026-01-1','2026-02-29','not a date','2026-01-01extra',null])assert.equal(ctx.calendarDate(v),false);
});

test('expanded recurrence generation matches exact rule windows including 10 fixed slots',()=>{
 for(const frequency of ['4x wöchentlich','5x wöchentlich','6x wöchentlich','7x wöchentlich','2x monatlich','Vierteljährlich','Halbjährlich','Einmalig','Feste Anzahl im Zeitraum']){
  const rule={...r,frequency,count:10,end:'2027-01-31'};
  const periods=frontend.generate(rule,'2028-03-05');assert.ok(periods.length>0,frequency);
  for(const p of periods){assert.ok(check(p.id,p.start,p.due,p.start,rule),JSON.stringify({frequency,p}));assert.ok(check(p.id,p.start,p.due,p.due,rule));}
  if(frequency==='Feste Anzahl im Zeitraum'){assert.equal(periods.length,10);assert.match(periods.at(-1).id,/_10$/);assert.equal(check(periods[0].id,periods[0].start,'2027-02-01',periods[0].start,rule),false);}
 }
});
test('fixed occurrence cap and inventory lifecycle are protected by server predicates',()=>{
 assert.match(extract('ownTurnus'),/turnusSlot\(d.id\) <= rule.count/);
 assert.match(extract('inventoryEvent'),/d.snapshot == before/);
 assert.match(extract('inventoryEvent'),/getAfter\(ref\).data.objectId == d.targetObjectId/);
 assert.match(extract('inventoryEvent'),/!existsAfter\(ref\)/);
 assert.match(rules,/match \/inventory_history\/\{id\} \{\s*allow read: if admin\(\);\s*allow create: if admin\(\) && inventoryEvent\(id\);\s*allow update, delete: if false/);
});

test('partial first week cannot produce more visits than remaining days',()=>{
 const rule={...r,start:'2027-01-03',frequency:'7x wöchentlich'};
 const first=frontend.generate(rule,'2027-01-03');
 assert.equal(first.length,1);assert.equal(first[0].start,'2027-01-03');assert.equal(first[0].due,'2027-01-03');
});
