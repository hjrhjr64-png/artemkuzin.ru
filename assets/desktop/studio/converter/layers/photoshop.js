// Photoshop File Formats specification, sections "Layer and mask information"
// and "Image data". Copy opaque payloads verbatim. Only rewrite container
// lengths, tagged block signatures and PackBits scanline counts. Worker only.
const wide = new Set(['LMsk','Lr16','Lr32','Layr','Mt16','Mt32','Mtrn','Alph','FMsk','lnk2',
  'FEid','FXid','PxSD','lnk3','lnkE','pths','extd','extn','FELS','artd','cinf']);
const layers = new Set(['Layr','Lr16','Lr32']);
const mime='image/vnd.adobe.photoshop';
const invalid='Не удалось проверить структуру PSD или PSB. Проверьте, что файл сохранён полностью.';
const needsPSB='Макет превышает возможности PSD. Оставьте его в формате PSB.';
function ensure(ok,message=invalid) {
  if (!ok) throw new Error(message);
}

export class Source {
  constructor(file) {
    this.file=file;
    this.reader=new FileReaderSync();
    this.base=-1;
    this.view=new DataView(new ArrayBuffer(0));
  }
  bytes(at,n) {
    ensure(at>=0 && n>=0 && at+n<=this.file.size);
    const data=this.reader.readAsArrayBuffer(this.file.slice(at,at+n));
    ensure(data.byteLength===n);
    return data;
  }
  num(at,n=4) {
    if (at<this.base || at+n>this.base+this.view.byteLength) {
      this.view=new DataView(this.bytes(at,Math.min(65536,this.file.size-at)));
      this.base=at;
    }
    const p=at-this.base;
    ensure(p+n<=this.view.byteLength);
    if (n===1) return this.view.getUint8(p);
    if (n===2) return this.view.getUint16(p);
    if (n===4) return this.view.getUint32(p);
    const count=Number(this.view.getBigUint64(p));
    ensure(Number.isSafeInteger(count));
    return count;
  }
  tag(at) {
    const n=this.num(at);
    return String.fromCharCode(n>>>24,n>>>16&255,n>>>8&255,n&255);
  }
  header(source) {
    const channels=this.num(12,2),height=this.num(14),width=this.num(18),depth=this.num(22,2);
    const psb=source==='psb',max=psb?300000:30000;
    ensure(this.tag(0)==='8BPS' && this.num(4,2)===(psb?2:1) && width>0 && height>0 &&
      width<=max && height<=max && channels>=1 && channels<=56 && [1,8,16,32].includes(depth),
      'Проверьте заголовок и расширение PSD или PSB.');
    const resources=30+this.num(26);
    const section=resources+4+this.num(resources);
    const data=section+(psb?8:4);
    const composite=data+this.num(section,psb?8:4);
    ensure(composite+2<=this.file.size);
    return {width,height,depth,channels,mode:this.num(24,2),section,data,composite,psb};
  }
}

// Track changes with source offsets, not destination offsets. Blob slices
// retain the unmodified ranges without allocating a second copy of the file.
class Edits {
  parts=[];
  end=0;
  delta=0;
  constructor(file) { this.file=file; }
  replace(pos,n,bytes) {
    ensure(pos>=this.end && pos+n<=this.file.size);
    if (pos>this.end) this.parts.push(this.file.slice(this.end,pos));
    this.parts.push(bytes);
    this.end=pos+n;
    this.delta+=(bytes instanceof Blob?bytes.size:bytes.byteLength)-n;
  }
  field(pos,oldSize,newSize) {
    const value=new DataView(new ArrayBuffer(newSize));
    this.replace(pos,oldSize,value);
    return count=>{
      ensure(count>=0 && Number.isSafeInteger(count));
      if (newSize===8) value.setBigUint64(0,BigInt(count));
      else { ensure(count<=0xffffffff,needsPSB);value.setUint32(0,count); }
    };
  }
  finish(psb) {
    ensure(psb || this.file.size+this.delta<=0x7fffffff,needsPSB);
    this.parts.push(this.file.slice(this.end));
    const result=new Blob(this.parts,{type:mime});
    ensure(result.size===this.file.size+this.delta);
    return result;
  }
}

export function transplant(file,source,target,progress=()=>{}) {
  const src=new Source(file),edits=new Edits(file);
  const {width,height,channels,depth,psb,section,data,composite}=src.header(source);
  const large=target==='psb',a=psb?8:4,b=large?8:4;
  if (!large) ensure(width<=30000 && height<=30000,needsPSB);
  if (psb===large) return file.slice(0,file.size,mime);
  edits.replace(4,2,new Uint8Array([0,large?2:1]));
  let blocks=0,records=0;
  let previous=0;
  function report(at) {
    const n=Math.floor(at/file.size*100);
    if (n>previous) {previous=n; progress(n/100);}
  }
  function signature(pos) {
    return src.num(pos)===0x3842494d || src.num(pos)===0x38423634;
  }
  function tags(pos,end,global) {
    while (pos+12<=end) {
      if (!signature(pos)) {
        // Some producers put the even/4-byte padding outside the length.
        let skip=0;
        while (skip<4 && src.num(pos+skip,1)===0) skip++;
        ensure(skip>0 && pos+skip+12<=end && signature(pos+skip));
        pos+=skip;
      }
      ensure(++blocks<=500000);
      const key=src.tag(pos+4),big=wide.has(key);
      const old=src.tag(pos)==='8B64'||(psb&&big)?8:4;
      const next=large&&big?8:4;
      const start=pos+8+old,len=src.num(pos+8,old),limit=start+len;
      ensure(limit<=end);
      if (old===8 || next===8) {
        ensure(big,'В документе есть неизвестный блок PSB. Сохраните исходный файл.');
        edits.replace(pos,4,new TextEncoder().encode(next===8?'8B64':'8BIM'));
        const set=edits.field(pos+8,old,next);
        const previous=edits.delta;
        if (layers.has(key)) {
          ensure(global);
          if (len) layerData(start,limit);
        }
        const output=len+edits.delta-previous;
        set(output);
        if (global && output%4!==len%4) {
          const pad=(4-len%4)%4;
          ensure(limit+pad<=end);
          edits.replace(limit,pad,new Uint8Array((4-output%4)%4));
          pos=limit+pad;
          continue;
        }
      }
      pos=limit;
      if (global && pos%4!==start%4 && pos+12<=end && !signature(pos)) pos+=(4-len%4)%4;
    }
    ensure(pos<=end && end-pos<12);
  }

  function channel(pos,end,rows) {
    const code=src.num(pos,2);
    ensure(code<=3 && pos+2<=end);
    if (code!==1) return;
    // Uncompressed/ZIP data and PackBits packets themselves do not change.
    const size=a/2,out=b/2;
    let offset=pos+2,remaining=end-offset,n=0;
    while (remaining>0 && (rows===null || n<rows)) {
      const count=Math.min(32768,rows===null?Math.floor(remaining/size):rows-n);
      ensure(count>0 && count*size<=remaining);
      const bytes=new DataView(src.bytes(offset,count*size));
      const result=new DataView(new ArrayBuffer(count*out));
      let i=0;
      for (;i<count && remaining>0;i++) {
        const length=psb?bytes.getUint32(i*size):bytes.getUint16(i*size);
        ensure(large||length<=65535,needsPSB);
        if (large) result.setUint32(i*out,length); else result.setUint16(i*out,length);
        remaining-=size+length;
      }
      edits.replace(offset,i*size,new Uint8Array(result.buffer,0,i*out));
      offset+=i*size;n+=i;
      ensure(n<=16800000);
    }
    ensure(remaining===0 && (rows===null || n===rows));
  }

  function layerData(pos,end) {
    const raw=src.num(pos,2),count=raw>32767?65536-raw:raw;
    ensure(count<=32767 && pos+2<=end);
    pos+=2;
    const queue=[];
    for (let i=0;i<count;i++) {
      const top=src.num(pos)|0,bottom=src.num(pos+8)|0,num=src.num(pos+16,2);
      ensure(bottom>=top && num<=56);
      pos+=18;
      for (let j=0;j<num;j++) {
        const id=src.num(pos,2),len=src.num(pos+2,a);
        ensure(++records<=500000);
        // Pixel and real-user masks can have their own bounds.
        queue.push({len,rows:id===65534||id===65533?null:bottom-top,set:edits.field(pos+2,a,b)});
        pos+=a+2;
      }
      ensure(src.tag(pos)==='8BIM');
      const lengthAt=pos+12,length=src.num(lengthAt),stop=lengthAt+4+length;
      ensure(stop<=end);
      const set=edits.field(lengthAt,4,4);
      const before=edits.delta;
      pos=lengthAt+4;
      pos+=4+src.num(pos); // mask
      pos+=4+src.num(pos); // blending ranges
      pos+=Math.ceil((src.num(pos,1)+1)/4)*4; // Pascal name
      ensure(pos<=stop);
      tags(pos,stop,false);
      set(length+edits.delta-before);
      pos=stop;
    }
    for (const {len,rows,set} of queue) {
      ensure(pos+len<=end);
      const before=edits.delta;
      if (len) channel(pos,pos+len,rows);
      set(len+edits.delta-before);
      pos+=len;
      report(pos);
    }
    ensure(end-pos<=3);
  }
  const setSize=edits.field(section,a,b),before=edits.delta;
  if (composite>data) {
    const length=src.num(data,a),start=data+a;
    ensure(start+length<=composite);
    const setLayer=edits.field(data,a,b),prev=edits.delta;
    if (length) layerData(start,start+length);
    setLayer(length+edits.delta-prev);
    let pos=start+length;
    if (pos+4<=composite && !signature(pos)) pos+=4+src.num(pos);
    tags(pos,composite,true);
  }
  setSize(composite-data+edits.delta-before);
  report(composite);
  if (src.num(composite,2)===0) ensure(composite+2+Math.ceil(width*depth/8)*height*channels<=file.size);
  channel(composite,file.size,height*channels);
  return edits.finish(large);
}

// Only consume our own ag-psd template. Each liFD is a version 2 embedded
// link with a four-byte placeholder and no open descriptor. Keep the actual
// File as an immutable range in the Blob instead of buffering it twice.
export function insertOriginals(template,originals) {
  const src=new Source(template),edits=new Edits(template);
  const {section,data,composite}=src.header('psd');
  const setSection=edits.field(section,4,4);
  let pos=data+4+src.num(data);
  pos+=4+src.num(pos); // global mask
  ensure(pos+12<=composite && src.tag(pos)==='8BIM' && src.tag(pos+4)==='lnk2');
  const length=src.num(pos+8),setLinks=edits.field(pos+8,4,4);
  pos+=12;
  const end=pos+length;
  ensure(end<=composite);
  const remaining=new Map(originals);
  while (pos<end) {
    const start=pos+8,size=src.num(pos,8),pad=(4-size%4)%4;
    ensure(start+size+pad<=end && src.tag(start)==='liFD' && src.num(start+4)===2 && src.num(start+8,1)===36);
    const id=new TextDecoder().decode(src.bytes(start+9,36));
    const file=remaining.get(id);
    ensure(file?.size);
    remaining.delete(id);
    const lenAt=start+49+2*src.num(start+45)+8;
    const at=lenAt+9;
    ensure(at+4===start+size && src.num(lenAt,8)===4 && src.num(lenAt+8,1)===0);
    const updated=size-4+file.size,newPad=(4-updated%4)%4;
    edits.field(pos,8,8)(updated);
    edits.field(lenAt,8,8)(file.size);
    edits.replace(at,4+pad,file);
    pos=start+size+pad;
    if (newPad) edits.replace(pos,0,new Uint8Array(newPad));
  }
  ensure(pos===end && remaining.size===0);
  setLinks(length+edits.delta);
  setSection(composite-data+edits.delta);
  return edits.finish(false);
}
