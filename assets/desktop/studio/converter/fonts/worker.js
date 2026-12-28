import {zlibSync,unzlibSync} from '../fflate.js';

const woff=0x774f4646,woff2=0x774f4632,otto=0x4f54544f,head=0x68656164;
const view=data=>new DataView(data.buffer,data.byteOffset,data.byteLength);
const pad=n=>Math.ceil(n/4)*4;
const invalid='Выберите исправный одиночный TTF, OTF, WOFF или WOFF2.';
const check=ok=>{if (!ok) throw new Error(invalid);};
const max=24*1024*1024;

// Rebuild the table directory. WOFF uses compressed lengths and sfnt uses
// the sum of the padded table lengths and a font-wide adjustment in head.
function repackage(bytes,unpack) {
  const d=view(bytes),count=d.getUint16(unpack?12:4);
  check(count>0&&count<=512);
  const flavor=d.getUint32(unpack?4:0);
  check([0x10000,otto,0x74727565].includes(flavor));
  const records=[],tags=new Set();
  let total=12+16*count;
  for (let i=0;i<count;i++) {
    const pos=unpack?44+i*20:12+i*16;
    const tag=d.getUint32(pos),checksum=d.getUint32(pos+(unpack?16:4));
    const offset=d.getUint32(pos+(unpack?4:8)),length=d.getUint32(pos+12);
    const size=unpack?d.getUint32(pos+8):length;
    total+=pad(length);
    check(!tags.has(tag)&&total<=max&&size<=length&&offset+size<=bytes.length);
    tags.add(tag);
    let data=bytes.subarray(offset,offset+size);
    if (unpack && size<length) {
      data=unzlibSync(data,{out:new Uint8Array(length+1)});
      check(data.length===length);
    } else if (!unpack) {
      const compact=zlibSync(data);
      if (compact.length<length) data=compact;
    }
    records.push({tag,length,data,checksum});
  }
  check(tags.has(head)&&tags.has(0x636d6170)&&tags.has(0x6d617870));
  records.sort((a,b)=>a.tag-b.tag);
  let offset=unpack?12+16*count:44+20*count;
  const output=new Uint8Array(offset+records.reduce((sum,r)=>sum+pad(r.data.length),0)),out=view(output);
  if (unpack) {
    check(output.length===total&&total===d.getUint32(16));
    const exp=Math.floor(Math.log2(count)),range=16*(2**exp);
    out.setUint32(0,flavor);out.setUint16(4,count);out.setUint16(6,range);
    out.setUint16(8,exp);out.setUint16(10,16*count-range);
  } else {
    out.setUint32(0,woff);out.setUint32(4,flavor);out.setUint32(8,output.length);
    out.setUint16(12,count);out.setUint32(16,total);out.setUint16(20,1);
  }
  let adjust;
  for (const [i,{tag,data,length,checksum}] of records.entries()) {
    const pos=unpack?12+i*16:44+i*20;
    out.setUint32(pos,tag);
    out.setUint32(pos+4,unpack?checksum:offset);
    out.setUint32(pos+8,unpack?offset:data.length);
    out.setUint32(pos+12,length);
    if (!unpack) out.setUint32(pos+16,checksum);
    output.set(data,offset);
    if (tag===head) {check(length>=54);adjust=offset+8;}
    offset+=pad(data.length);
  }
  if (unpack) {
    out.setUint32(adjust,0);
    let sum=0;
    for (let i=0;i<output.length;i+=4) sum=(sum+out.getUint32(i))>>>0;
    out.setUint32(adjust,(0xb1b0afba-sum)>>>0);
  }
  return output;
}
self.onmessage=async({data:{file,target,options:{source}}})=>{
  const legacy=['dfont','bin','t42','t11','pfa','pfb','cff','sfd','ufo'].includes(source);
  try {
    let bytes=new Uint8Array(await file.arrayBuffer());
    if(source==='pt3'||source==='cid'){
      const {glyphs}=await import('./glyphs.js');
      postMessage({blob:await glyphs(bytes,source,target),ext:target});
      return;
    }
    if(source==='afm'){
      const {metrics}=await import('./metrics.js');
      postMessage({blob:metrics(bytes,target),ext:target});
      return;
    }
    if (legacy) bytes=await (await import('./outline/index.js')).convert(bytes,source);
    const d=view(bytes),sig=d.getUint32(0);
    check(source==='woff'?sig===woff:source==='woff2'?sig===woff2:[otto,0x10000,0x74727565].includes(sig));
    if (sig===woff || sig===woff2) {
      check(d.getUint32(16)<=max&&d.getUint32(8)===file.size&&d.getUint16(12)<=512);
      bytes=sig===woff?repackage(bytes,true):await (await import('./wawoff2.js')).decompress(bytes);
    }
    const flavor=view(bytes).getUint32(0);
    check([0x10000,otto,0x74727565].includes(flavor));
    postMessage({progress:.45});
    if (target==='woff2') bytes=await (await import('./wawoff2.js')).compress(bytes);
    else if (target==='woff') bytes=repackage(bytes,false);
    const ext=target==='sfnt'?(flavor===otto?'otf':'ttf'):target;
    postMessage({blob:new Blob([bytes],{type:'font/'+ext}),ext});
  } catch {
    if(source==='pt3'||source==='cid'){
      postMessage({error:source==='pt3'?'Для Type 3 нужны простые контуры в CharProcs. Программы и растровые маски не поддерживаются.':'Нужен корректный CID-шрифт с доступными контурами. Проверьте формат и количество глифов.'});
      return;
    }
    postMessage({error:source==='afm'?'Не удалось прочитать таблицу метрик AFM.':legacy?'Не удалось извлечь шрифт. Проверьте формат, таблицу символов и наличие простых контуров без компонентов.':invalid});
  }
};
