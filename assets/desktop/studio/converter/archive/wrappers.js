// The wrapper only processes a single bounded TAR stream. Directory and link
// validation stays in the archive worker on the extracted TAR itself.
const max=64*1024**2;
const check=ok=>{if (!ok) throw new Error('Проверьте сжатый TAR и его контрольную сумму.');};
const table=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++) n=(n>>>1)^((n&1)?0xedb88320:0);
  return n;
});
export function crc32(bytes) {
  let n=-1;
  for(let i=0;i<bytes.length;i++) n=(n>>>8)^table[(n^bytes[i])&255];
  return (~n)>>>0;
}
function adler32(bytes) {
  let a=1,b=0;
  for(let i=0;i<bytes.length;i++) {
    a=(a+bytes[i])%65521;
    b=(b+a)%65521;
  }
  return (b<<16|a)>>>0;
}
function join(parts) {
  const size=parts.reduce((n,part)=>n+part.length,0);
  const bytes=new Uint8Array(size);
  let i=0;
  for (const part of parts) {bytes.set(part,i);i+=part.length;}
  return bytes;
}

// UNIX compress with a bounded 16-bit dictionary. Width changes follow
// complete eight-code groups. The dictionary freezes when it is full.
function unixCompress(data) {
  const out=new Uint8Array(8+2*data.length);
  out.set([0x1f,0x9d,0x90]);
  let cursor=24,width=9;
  const dict=new Map();
  function emit(value) {
    const index=cursor>>3,bit=cursor&7;
    out[index]|=value<<bit;
    out[index+1]=value>>(8-bit);
    if (width+bit>16) out[index+2]=value>>(16-bit);
    cursor+=width;
    if (width<16 && 257+dict.size>=2**width) width++;
  }
  let current=data[0];
  for(let i=1;i<data.length;i++) {
    const next=data[i],key=current*256+next;
    if (dict.has(key)) current=dict.get(key);
    else {
      emit(current);
      if (dict.size<65536-257) dict.set(key,257+dict.size);
      current=next;
    }
  }
  emit(current);
  return out.slice(0,Math.ceil(cursor/8));
}

// Lzip's LZMA1 stream has fixed lc/lp/pb values and its own member trailer.
// Reframe it for the locally bundled 7-Zip decoder and verify the decoded CRC.
export function readLzip(data) {
  const v=new DataView(data.buffer,data.byteOffset,data.byteLength);
  const n=data.length,d=data[5]&31;
  check(n>=36 && v.getUint32(0)===0x4c5a4950 && data[4]===1 && d>=12 && d<=26);
  const dict=2**d-(data[5]>>5)*2**(d-4);
  const length=v.getUint32(n-16,true);
  check(dict>=4096 && length<=max && !v.getUint32(n-12,true) &&
    v.getUint32(n-8,true)===n && !v.getUint32(n-4,true));
  const header=new DataView(new ArrayBuffer(13));
  header.setUint8(0,0x5d);
  header.setUint32(1,dict,true);
  header.setUint32(5,length,true);
  return {bytes:join([new Uint8Array(header.buffer),data.subarray(6,n-20)]),length,crc:v.getUint32(n-20,true)};
}

async function lzma(data,lzip) {
  const {compress}=await import('./lzma.js');
  const coded=Uint8Array.from(compress(data,1));
  if (!lzip) return coded;
  const bits=Math.log2(new DataView(coded.buffer).getUint32(1,true));
  check(coded[0]===0x5d && Number.isInteger(bits));
  const tail=new DataView(new ArrayBuffer(20));
  tail.setUint32(0,crc32(data),true);
  tail.setUint32(4,data.length,true);
  tail.setUint32(12,coded.length+13,true);
  return join([Uint8Array.of(76,90,73,80,1,bits),coded.subarray(13),new Uint8Array(tail.buffer)]);
}

const magic=[0x89,0x4c,0x5a,0x4f,0,13,10,26,10];
async function lzop(data) {
  const {lzo1xCompress}=await import('./lzo.js');
  const head=new Uint8Array(38),v=new DataView(head.buffer);
  head.set(magic);
  v.setUint16(9,0x1030);
  v.setUint16(11,0x20a0);
  v.setUint16(13,0x0940);
  v.setUint8(15,1);
  v.setUint8(16,3);
  v.setUint32(17,0x03000001);
  v.setUint32(21,0x81a4);
  v.setUint32(34,adler32(head.subarray(9,34)));
  const parts=[head];
  const block=256*1024;
  for(let i=0;i<data.length;i+=block) {
    const raw=data.subarray(i,i+block),compressed=lzo1xCompress(raw);
    const bytes=compressed.length<raw.length?compressed:raw;
    const h=new DataView(new ArrayBuffer(12));
    h.setUint32(0,raw.length);
    h.setUint32(4,bytes.length);
    h.setUint32(8,adler32(raw));
    parts.push(new Uint8Array(h.buffer),bytes);
  }
  parts.push(new Uint8Array(4));
  return join(parts);
}

export async function readLzop(data) {
  const {lzo1xDecompress}=await import('./lzo.js');
  const v=new DataView(data.buffer,data.byteOffset,data.byteLength);
  check(magic.every((x,i)=>data[i]===x) && v.getUint16(9)>=0x940 && [1,2,3].includes(data[15]));
  const flags=v.getUint32(17);
  check(!(flags&0x840));
  let i=34+data[33],total=0;
  const uint=()=>{const n=v.getUint32(i);i+=4;return n;};
  check((flags&0x1000?crc32:adler32)(data.subarray(9,i))===uint());
  const parts=[];
  while(true) {
    const size=uint();
    if (!size) break;
    const packed=uint();
    total+=size;
    check(size<=max && packed>0 && packed<=size && total<=max && parts.length<8192);
    const plainSum=flags&0x101?uint():null;
    const codedSum=(flags&0x202)&&packed<size?uint():null;
    check(i+packed<=data.length);
    const encoded=data.subarray(i,i+packed);
    i+=packed;
    if (codedSum!==null) check(codedSum===(flags&0x200?crc32:adler32)(encoded));
    const bytes=packed===size?encoded:lzo1xDecompress(encoded,size);
    if (plainSum!==null) check(plainSum===(flags&0x100?crc32:adler32)(bytes));
    parts.push(bytes);
  }
  check(i===data.length && total>0);
  return join(parts);
}

export async function wrap(data,format) {
  if (data.length>max) throw new Error('После упаковки в TAR получилось больше 64 МБ.');
  if (format==='Z') return unixCompress(data);
  if (format==='lzo') return lzop(data);
  return lzma(data,format==='lzip');
}
