/* Meter OCR: local browser worker; no photo is sent to an OCR service.
 * Engine model download is on demand. All suggestions require manual review. */
(function(root){
'use strict';
const normalize=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function serialMatches(text,serial){
 const n=normalize(serial);if(n.length<6||!/[0-9]{2}/.test(n))return false;
 return new RegExp('(?:^|[^A-Z0-9])'+[...n].map(esc).join('[ \\t.-]*')+'(?=$|[^A-Z0-9])','i').test(text);
}
function number(raw){
 const s=String(raw).trim();if(!/^\d{1,12}(?:[.,]\d{1,6})?$/.test(s))return null;
 const n=Number(s.replace(',','.'));return Number.isFinite(n)&&n>=0?n:null;
}
function analyse(text,meters){
 text=String(text||'').slice(0,20000).replace(/\r/g,'');const lines=text.split('\n').map(l=>l.trim()).filter(Boolean);
 const matches=meters.filter(m=>(m.serials||[m.serial]).some(s=>serialMatches(text,s)));
 const meter=matches.length===1?matches[0]:null;
 const serialHits=meter?(meter.serials||[meter.serial]).filter(s=>serialMatches(text,s)):[],known=serialHits.length===1?serialHits[0]:'';
 let labelled=lines.flatMap(line=>{const m=line.match(/(?:ZÄHLERNUMMER|ZAEHLERNUMMER|SERIAL(?:\s*(?:NO|NUMBER))?|S\s*\/\s*N|(?:ZÄHLER\s*)?NR\.?|NO\.)\s*[:#-]?\s*([A-Z0-9][A-Z0-9 .-]{5,35})/i);return m?[m[1].trim()]:[]}).filter(v=>normalize(v).length>=6&&/\d{3}/.test(normalize(v)));
 labelled=[...new Set(labelled)];
 const unit='(?:k\\s*w\\s*h|m\\s*[³3]|mwh|wh)';const token='(\\d{1,12}(?:[.,]\\d{1,6})?)';
 const candidates=[];
 for(let i=0;i<lines.length;i++){
  const line=lines[i];if(/(?:SERIAL|ZÄHLERNUMMER|ZAEHLERNUMMER|S\s*\/\s*N|\bNR\.?|\bNO\.)/i.test(line))continue;
  const re=new RegExp('(?:^|[^0-9.,A-Z])'+token+'\\s*'+unit+'(?=$|[^A-Z0-9])','ig');
  for(const m of line.matchAll(re)){const v=number(m[1]);if(v!==null)candidates.push({v,line});}
  const labelledValue=line.match(/(?:ZÄHLERSTAND|ZAEHLERSTAND|READING|STAND)\s*[:=]?\s*(\d{1,12}(?:[.,]\d{1,6})?)(?![\d.,])/i);
  if(labelledValue){const v=number(labelledValue[1]);if(v!==null)candidates.push({v,line});}
  if(new RegExp('^'+unit+'$','i').test(line)&&i>0){const v=number(lines[i-1]);if(v!==null)candidates.push({v,line:lines[i-1]+' '+line});}
 }
 // No reading suggestion if several values are present (e.g. multiple OBIS registers).
 // A known register can disambiguate only when explicitly printed on the same row.
 let preferred=candidates;
 if(meter?.register&&candidates.some(c=>c.line.includes(meter.register)))preferred=candidates.filter(c=>c.line.includes(meter.register));
 if(!preferred.length){for(const line of lines){if(!/^\d{2,12}(?:[.,]\d{1,6})?$/.test(line))continue;if(meters.some(m=>(m.serials||[m.serial]).some(s=>normalize(s)===normalize(line))))continue;const v=number(line);if(v!==null)preferred.push({v,line});}}
 const values=[...new Set(preferred.map(c=>c.v))];
 return {meterId:meter?.id||'',serial:known||(labelled.length===1?labelled[0]:''),value:values.length===1?values[0]:null,ambiguous:matches.length>1||values.length>1,values};
}
let enginePromise=null;
function loadEngine(){
 if(root.Tesseract?.createWorker)return Promise.resolve(root.Tesseract);
 if(enginePromise)return enginePromise;
 enginePromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src=new URL('vendor/ocr/tesseract.min.js',document.baseURI).href;script.onload=()=>root.Tesseract?.createWorker?resolve(root.Tesseract):reject(Error('OCR library missing'));script.onerror=()=>reject(Error('OCR library not available'));document.head.appendChild(script);
 }).catch(err=>{enginePromise=null;throw err});
 return enginePromise;
}
async function recognize(file,onProgress=()=>{}){
 const engine=await loadEngine();let worker,expired=false,timeout;
 const task=(async()=>{
  worker=await engine.createWorker('eng',1,{workerPath:new URL('vendor/ocr/worker.min.js',document.baseURI).href,corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0',logger:m=>onProgress(m.status==='recognizing text'?m.progress:0)});
  if(expired){await worker.terminate();throw Error('OCR timeout');}
  const result=await worker.recognize(file);return result.data.text;
 })();
 try{return await Promise.race([task,new Promise((_,reject)=>{timeout=setTimeout(()=>{expired=true;reject(Error('OCR timeout'));},60000)})]);}
 finally{clearTimeout(timeout);if(worker)try{await worker.terminate()}catch{}}
}
root.MeterOCR={analyse,normalize,serialMatches,number,recognize};
if(typeof module!=='undefined'&&module.exports)module.exports=root.MeterOCR;
})(typeof window==='undefined'?globalThis:window);
