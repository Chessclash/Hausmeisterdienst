/* Local, dependency-free PDF export. All records and photos remain in the browser. */
(function(root){
'use strict';
const enc=new TextEncoder(), ascii=s=>enc.encode(s);
const CP={'€':128,'‚':130,'ƒ':131,'„':132,'…':133,'†':134,'‡':135,'ˆ':136,'‰':137,'Š':138,'‹':139,'Œ':140,'Ž':142,'‘':145,'’':146,'“':147,'”':148,'•':149,'–':150,'—':151,'˜':152,'™':153,'š':154,'›':155,'œ':156,'ž':158,'Ÿ':159};
function hex(s){return Array.from(String(s).normalize('NFC'),c=>{const n=c.codePointAt(0);return (CP[c]??(n>=32&&n<=255?n:63)).toString(16).padStart(2,'0')}).join('')}
function wrap(s,max){const lines=[];for(const p of String(s??'').split(/\r?\n/)){let line='';for(const word of p.split(/\s+/)){let w=word;while(w.length>max){if(line){lines.push(line);line=''}lines.push(w.slice(0,max));w=w.slice(max)}if(line&&line.length+1+w.length>max){lines.push(line);line=w}else line+=(line?' ':'')+w}lines.push(line)}return lines;}
function jpeg(data){if(!/^data:image\/jpeg;base64,/.test(data||''))return null;try{const bytes=Uint8Array.from(atob(data.slice(data.indexOf(',')+1)),c=>c.charCodeAt(0));if(bytes[0]!==255||bytes[1]!==216)return null;for(let i=2;i+8<bytes.length;){if(bytes[i++]!==255)return null;while(bytes[i]===255)i++;const m=bytes[i++];if(m===217||m===218)break;const l=bytes[i]*256+bytes[i+1];if(l<2||i+l>bytes.length)break;if([192,193,194].includes(m)){const h=bytes[i+3]*256+bytes[i+4],w=bytes[i+5]*256+bytes[i+6],c=bytes[i+7];if(w&&h&&[1,3].includes(c))return {bytes,w,h,c};return null}i+=l}}catch{}return null;}
function createMeterPdf({company={},groups=[],period='',created=''}){
 const objects=[null];const add=o=>(objects.push(o),objects.length-1);
 const font=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
 const bold=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
 const pages=add(''), catalogue=add('<< /Type /Catalog /Pages '+pages+' 0 R >>'), pageRefs=[];
 const W=595.28,H=841.89,M=40,R=555,footer=804;let ops=[],imgs={},y=0,group=null,pageNo=0;
 const stream=(head,bytes)=>[ascii(head+' /Length '+bytes.length+' >>\nstream\n'),bytes,ascii('\nendstream')];
 const num=n=>Number(n.toFixed(2));
 const text=(s,x,top,size=11,b=false,color='0.09 0.16 0.22')=>ops.push('BT /'+(b?'B':'F')+' '+size+' Tf '+color+' rg 1 0 0 1 '+num(x)+' '+num(H-top-size)+' Tm <'+hex(s)+'> Tj ET');
 const line=(x,top,x2)=>ops.push('0.78 0.83 0.86 RG 0.7 w '+num(x)+' '+num(H-top)+' m '+num(x2)+' '+num(H-top)+' l S');
 const rect=(x,top,w,h,color)=>ops.push(color+' rg '+num(x)+' '+num(H-top-h)+' '+num(w)+' '+num(h)+' re f');
 function pic(image,x,top,w,h){if(!image)return;let n=add(stream('<< /Type /XObject /Subtype /Image /Width '+image.w+' /Height '+image.h+' /ColorSpace /'+(image.c===1?'DeviceGray':'DeviceRGB')+' /BitsPerComponent 8 /Filter /DCTDecode',image.bytes)),key='I'+n;imgs[key]=n;let scale=Math.min(w/image.w,h/image.h),dw=image.w*scale,dh=image.h*scale;ops.push('q '+num(dw)+' 0 0 '+num(dh)+' '+num(x+(w-dw)/2)+' '+num(H-top-(h-dh)/2-dh)+' cm /'+key+' Do Q');}
 const logo=jpeg(company.logo);
 function finish(){if(!ops.length)return;line(M,footer,R);text('Zählerprotokoll · '+created,M,footer+7,9,false,'0.36 0.44 0.49');text('Seite '+pageNo,R-52,footer+7,9);const c=add(stream('<<',ascii(ops.join('\n'))));const p=add('<< /Type /Page /Parent '+pages+' 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F '+font+' 0 R /B '+bold+' 0 R >> /XObject << '+Object.entries(imgs).map(([k,v])=>'/'+k+' '+v+' 0 R').join(' ')+' >> >> /Contents '+c+' 0 R >>');pageRefs.push(p);ops=[];imgs={};}
 function newPage(g,continued=false){finish();group=g;pageNo++;rect(0,0,W,8,'0.95 0.72 0.3');if(logo)pic(logo,R-75,25,75,60);let top=28;for(const l of wrap(company.name||'Auftrag / Objekt',logo?42:52)){text(l,M,top,13,true);top+=16}text('Zählerprotokoll',M,top+6,25,true);top+=39;if(period){text(period,M,top,10,false,'0.36 0.44 0.49');top+=18}line(M,top,R);top+=14;for(const l of wrap(g.name+(continued?' (Fortsetzung)':''),43)){text(l,M,top,17,true);top+=21}for(const l of wrap(g.address||'',72).filter(Boolean).slice(0,5)){text(l,M,top,10);top+=13}y=top+13;}
 function ensure(n){if(y+n>footer-12)newPage(group,true);}
 function write(s,size=11,b=false,color){for(const l of wrap(s,Math.floor((R-M)/(size*.72)))){ensure(size+4);text(l,M,y,size,b,color);y+=size+4;}}
 for(const g of groups){newPage(g);for(const r of g.records){const needed=95+wrap(r.note||'',65).length*15+Math.ceil((r.photos||[]).length/2)*170+22;ensure(Math.min(needed,610));rect(M,y,R-M,23,'0.92 0.95 0.96');text(r.date+'  |  '+r.kind,M+8,y+5,10,true);y+=31;write(r.name,15,true);write('Zählerstand: '+r.value+' '+r.unit,14,true);if(r.note)write('Notiz: '+r.note,11);const photos=(r.photos||[]).map(jpeg);if(photos.length){write('Fotodokumentation ('+photos.length+')',10,true);for(let i=0;i<photos.length;i+=2){if(y+175>footer-12){newPage(group,true);write(r.name+' · '+r.date,12,true);}for(let j=0;j<2&&i+j<photos.length;j++){let x=M+j*260;rect(x,y,245,145,'0.96 0.97 0.97');if(photos[i+j])pic(photos[i+j],x+4,y+4,237,137);else text('Foto nicht lesbar',x+8,y+60,11);text('Foto '+(i+j+1),x,y+148,9)}y+=170;}}y+=8;ensure(5);line(M,y,R);y+=14;}}
 finish();objects[pages]='<< /Type /Pages /Count '+pageRefs.length+' /Kids ['+pageRefs.map(x=>x+' 0 R').join(' ')+'] >>';
 let parts=[ascii('%PDF-1.4\n%'),Uint8Array.of(226,227,207,211),ascii('\n')],offset=parts.reduce((n,p)=>n+p.length,0),offsets=[0];for(let i=1;i<objects.length;i++){offsets.push(offset);const a=[ascii(i+' 0 obj\n'),...(Array.isArray(objects[i])?objects[i]:[ascii(objects[i])]),ascii('\nendobj\n')];parts.push(...a);offset+=a.reduce((n,p)=>n+p.length,0)}parts.push(ascii('xref\n0 '+objects.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+objects.length+' /Root '+catalogue+' 0 R >>\nstartxref\n'+offset+'\n%%EOF\n'));return new Blob(parts,{type:'application/pdf'});
}
/* Landscape ledger plus separate, labelled photo sheets. */
function createMeterOverviewPdf({company={},groups=[],months=[],period='',created=''}){
 const objects=[null],add=o=>(objects.push(o),objects.length-1);
 const font=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
 const bold=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
 const rootPages=add(''),catalog=add('<< /Type /Catalog /Pages '+rootPages+' 0 R >>'),pageRefs=[];
 const W=841.89,H=595.28,M=26,R=W-M,footer=H-24;let ops=[],imgs={},pageNo=0,y=0;
 const num=n=>Number(n.toFixed(2)),stream=(head,bytes)=>[ascii(head+' /Length '+bytes.length+' >>\nstream\n'),bytes,ascii('\nendstream')];
 const safe=s=>String(s??'').replace(/[ğĞşŞıİ]/g,c=>({'ğ':'g','Ğ':'G','ş':'s','Ş':'S','ı':'i','İ':'I'}[c]));
 const text=(s,x,top,size=10,b=false,color='0.09 0.16 0.22')=>ops.push('BT /'+(b?'B':'F')+' '+size+' Tf '+color+' rg 1 0 0 1 '+num(x)+' '+num(H-top-size)+' Tm <'+hex(safe(s))+'> Tj ET');
 const rect=(x,top,w,h,color)=>ops.push(color+' rg '+num(x)+' '+num(H-top-h)+' '+num(w)+' '+num(h)+' re f');
 const line=(x,y1,x2,y2)=>ops.push('0.76 0.82 0.85 RG 0.45 w '+num(x)+' '+num(H-y1)+' m '+num(x2)+' '+num(H-y2)+' l S');
 function pic(image,x,top,w,h){if(!image)return;let n=add(stream('<< /Type /XObject /Subtype /Image /Width '+image.w+' /Height '+image.h+' /ColorSpace /'+(image.c===1?'DeviceGray':'DeviceRGB')+' /BitsPerComponent 8 /Filter /DCTDecode',image.bytes)),k='I'+n;imgs[k]=n;let scale=Math.min(w/image.w,h/image.h),dw=image.w*scale,dh=image.h*scale;ops.push('q '+num(dw)+' 0 0 '+num(dh)+' '+num(x+(w-dw)/2)+' '+num(H-top-(h-dh)/2-dh)+' cm /'+k+' Do Q');}
 const logo=jpeg(company.logo);
 function finish(){if(!ops.length)return;line(M,footer,R,footer);text('Zählerprotokoll · erstellt '+created,M,footer+4,8,false,'0.37 0.43 0.46');text('Seite '+pageNo,R-42,footer+4,8);const c=add(stream('<<',ascii(ops.join('\n'))));pageRefs.push(add('<< /Type /Page /Parent '+rootPages+' 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F '+font+' 0 R /B '+bold+' 0 R >> /XObject << '+Object.entries(imgs).map(([k,v])=>'/'+k+' '+v+' 0 R').join(' ')+' >> >> /Contents '+c+' 0 R >>'));ops=[];imgs={};}
 function start(g,title){finish();pageNo++;rect(0,0,W,7,'0.95 0.72 0.3');if(logo)pic(logo,R-70,16,70,53);text(company.name||'Auftrag / Objekt',M,20,10,true);text(title,M,35,19,true);text(g.name+' · '+period,M,61,12,true);if(g.address)text(g.address,M,78,9);y=96;}
 // Meter numbers and register remain distinct; empty readings are shown as dashes.
 const fixed=[105,54,94,88,31,27],available=R-M-fixed.reduce((a,b)=>a+b,0),monthWidth=available/Math.max(1,months.length);
 const widths=[...fixed,...months.map(()=>monthWidth)],header=['Zählerbesitzer','Standort','Zählernummer','Alte Zählernr.','Reg.','Einh.',...months];
 function makeLines(s,w,size){return wrap(String(s??''),Math.max(2,Math.floor((w-7)/(size*.54))));}
 function tableRow(cells,headerRow,index){
  const size=headerRow?7.5:7.8,lh=size+3,lines=cells.map((c,i)=>makeLines(c,widths[i],size)),height=Math.max(22,Math.max(...lines.map(a=>a.length))*lh+8);
  if(!headerRow&&y+height>footer-8)return false;
  rect(M,y,R-M,height,headerRow?'0.79 0.88 0.91':index%2?'0.91 0.95 0.96':'0.99 0.99 0.99');
  let x=M;for(let i=0;i<widths.length;i++){for(let j=0;j<lines[i].length;j++)text(lines[i][j],x+4,y+4+j*lh,size,headerRow||i===0);line(x,y,x,y+height);x+=widths[i];}
  line(R,y,R,y+height);line(M,y,R,y);line(M,y+height,R,y+height);y+=height;return true;
 }
 for(const g of groups){
  start(g,'Zählerstände');tableRow(header,true,0);
  for(let i=0;i<g.rows.length;i++){const r=g.rows[i],cells=[r.owner,r.location,r.serial,r.previousSerial,r.register,r.unit,...r.values.map(v=>v===''?'–':v)];if(!tableRow(cells,false,i)){start(g,'Zählerstände – Fortsetzung');tableRow(header,true,0);tableRow(cells,false,i)}}
  const notices=g.rows.filter(r=>r.note);
  if(notices.length){
   // Notes live after the ledger; avoid making the table unreadably wide.
   if(y+49>footer-8)start(g,'Hinweise');else y+=13;
   text('Hinweise',M,y,10,true);y+=15;
   for(const r of notices){const lines=wrap(r.owner+': '+r.note,140);for(const l of lines){if(y+12>footer-8)start(g,'Hinweise – Fortsetzung');text(l,M,y,8.5);y+=12}}
  }
  const photos=[];for(const r of g.rows)for(const [i,p] of (r.photos||[]).entries())photos.push({r,i,im:jpeg(p)});
  start(g,'Fotodokumentation');
  text(g.rows.filter(r=>r.photos?.length).length+' von '+g.rows.length+' Zählern mit Foto im Berichtsmonat.',M,y,10,false,'0.37 0.43 0.46');y+=18;
  if(!photos.length){text('Für diesen Monat sind noch keine Zählerfotos hinterlegt.',M,y,12);continue}
  const cols=3,gap=10,cw=(R-M-(cols-1)*gap)/cols,ch=205;
  for(let i=0;i<photos.length;i++){
   if(i>0&&i%6===0){start(g,'Fotodokumentation – Fortsetzung');y+=18}
   const item=photos[i],j=i%6,x=M+(j%cols)*(cw+gap),top=y+Math.floor(j/cols)*(ch+8);
   rect(x,top,cw,ch,j%2?'0.91 0.95 0.96':'0.95 0.97 0.97');
   const label=wrap(item.r.owner+' · '+item.r.location,39);for(let z=0;z<Math.min(label.length,2);z++)text(label[z],x+7,top+5+z*11,9,true);
   text(item.r.serial+' · Foto '+(item.i+1)+(item.r.date?' · '+item.r.date:''),x+7,top+31,8);
   if(item.im)pic(item.im,x+6,top+46,cw-12,ch-53);else text('Foto nicht lesbar',x+8,top+80,10);
  }
 }
 finish();objects[rootPages]='<< /Type /Pages /Count '+pageRefs.length+' /Kids ['+pageRefs.map(x=>x+' 0 R').join(' ')+'] >>';
 let parts=[ascii('%PDF-1.4\n%'),Uint8Array.of(226,227,207,211),ascii('\n')],offset=parts.reduce((n,p)=>n+p.length,0),offsets=[0];for(let i=1;i<objects.length;i++){offsets.push(offset);const a=[ascii(i+' 0 obj\n'),...(Array.isArray(objects[i])?objects[i]:[ascii(objects[i])]),ascii('\nendobj\n')];parts.push(...a);offset+=a.reduce((n,p)=>n+p.length,0)}parts.push(ascii('xref\n0 '+objects.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+objects.length+' /Root '+catalog+' 0 R >>\nstartxref\n'+offset+'\n%%EOF\n'));return new Blob(parts,{type:'application/pdf'});
}
root.createMeterOverviewPdf=createMeterOverviewPdf;

root.createMeterPdf=createMeterPdf;
})(typeof window==='undefined'?globalThis:window);
