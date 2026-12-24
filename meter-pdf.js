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
root.createMeterPdf=createMeterPdf;
})(typeof window==='undefined'?globalThis:window);
