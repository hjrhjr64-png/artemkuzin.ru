import {unzlibSync} from '../fflate.js';

const limit=8*1024*1024;
const locked='Можно читать только книги без защиты.';
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const ascii=b=>new TextDecoder('windows-1252').decode(b);
function valid(value,message='Не удалось разобрать структуру книги. Проверьте её формат и целостность.') {
  if (!value) throw new Error(message);
}
function unpack(data,size) {
  valid(size>0 && size<=limit);
  const bytes=unzlibSync(data,{out:new Uint8Array(size+1)});
  valid(bytes.length===size);
  return bytes;
}

// Psion TCR has a fixed dictionary of 256 variable-size byte strings.
function tcr(data) {
  valid(ascii(data.subarray(0,9))==='!!8-Bit!!');
  let p=9,n=0;
  const dict=[];
  for (let i=0;i<256;i++) {
    const length=data[p++];
    valid(p+length<=data.length);
    dict.push(data.subarray(p,p+length));
    p+=length;
  }
  valid(data.length-p<=1200000);
  const decoded=new Uint8Array(1200000);
  for (;p<data.length;p++) {
    const part=dict[data[p]];
    valid(n+part.length<=decoded.length);
    decoded.set(part,n);
    n+=part.length;
  }
  const bytes=decoded.subarray(0,n);
  try {return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
  catch {
    const sample=new TextDecoder('windows-1251').decode(bytes.subarray(0,4096));
    return (sample.match(/[А-Яа-яЁё]/g)||[]).length>(sample.match(/[a-z]/ig)||[]).length ?
      new TextDecoder('windows-1251').decode(bytes) : ascii(bytes);
  }
}

// Rocket eBook directory entries are little-endian. Only visit HTML members.
function rocket(data,readHTML) {
  const v=view(data),u=i=>v.getUint32(i,true);
  valid(u(0)===0x0cb00cb0 && v.getUint16(4,true)===2 && ascii(data.subarray(6,10))==='NUVO' && u(28)===data.length);
  const dir=u(24),n=u(dir);
  valid(n>0 && n<=3000 && dir+4+n*44<=data.length);
  const pages=[];
  let budget=limit;
  for (let i=0;i<n;i++) {
    const p=dir+4+44*i;
    const name=ascii(data.subarray(p,p+32)).split('\0')[0];
    const size=u(p+32),start=u(p+36),flags=u(p+40);
    valid(start+size<=data.length);
    valid([0,2,8].includes(flags),locked);
    if (!/\.html?$/i.test(name)) continue;
    valid(flags!==2,locked);
    if (!flags) {
      valid((budget-=size)>=0);
      pages.push(readHTML(ascii(data.subarray(start,start+size))));
      continue;
    }
    const chunks=u(start),plain=u(start+4);
    valid(chunks && chunks<=2048 && (budget-=plain)>=0 && chunks===Math.ceil(plain/4096));
    let offset=start+8+chunks*4;
    const html=[];
    for (let j=0;j<chunks;j++) {
      const len=u(start+8+j*4);
      valid(len && offset+len<=start+size);
      html.push(ascii(unpack(data.subarray(offset,offset+len),Math.min(4096,plain-j*4096))));
      offset+=len;
    }
    valid(offset===start+size);
    pages.push(readHTML(html.join('')));
  }
  return pages.join('\n\n');
}

// Shanda SNB has a compressed file table and a separate block directory.
// Ignore the binary stream, decompress text blocks into a bounded buffer.
async function shanda(data,{parse,decode}) {
  const v=view(data),u=i=>v.getUint32(i);
  valid(ascii(data.subarray(0,8))==='SNBP000B' && ascii(data.subarray(-8))==='SNBP000B' && u(8)===32768);
  valid(!u(16) && !u(40),locked);
  const count=u(20),fileSize=u(24),compressed=u(28),bin=u(32),size=u(36);
  const stop=u(data.length-12),tail=u(data.length-16);
  valid(count && count<=3000 && fileSize>12*count && size>0 && size<=limit);
  valid(44+compressed+bin<=stop && stop+tail===data.length-16);
  const nf=Math.ceil(bin/32768),np=Math.ceil(size/32768),dir=4*(nf+np);
  const fat=unpack(data.subarray(44,44+compressed),fileSize);
  const parts=unpack(data.subarray(stop,stop+tail),dir+count*8);
  const index=view(parts),files=view(fat),plain=new Uint8Array(size);
  const {unpack:decodeBlock}=await import('./readers/bzip.js');
  const begin=i=>i===np?stop:index.getUint32((nf+i)*4);
  for (let i=0;i<np;i++) {
    const a=begin(i),b=begin(i+1);
    valid(a>=44+compressed+bin && a<b && b<=stop);
    const block=data.subarray(a,b),out=plain.subarray(i*32768,(i+1)*32768);
    if (ascii(block.subarray(0,3))==='BZh') decodeBlock(block,out);
    else { valid(block.length===out.length); out.set(block); }
  }
  const docs=new Map();
  let total=0;
  for (let i=0;i<count;i++) {
    const kind=files.getUint32(i*12);
    valid(kind===0x41000000 || kind===0x01000000,locked);
    if (kind!==0x41000000) continue;
    const nameAt=count*12+files.getUint32(i*12+4);
    const end=fat.indexOf(0,nameAt);
    valid(end>nameAt && end-nameAt<=1024);
    const name=decode(fat.subarray(nameAt,end));
    const length=files.getUint32(i*12+8),p=dir+i*8;
    const start=(index.getUint32(p)-nf)*32768+index.getUint32(p+4);
    valid(start>=0 && start+length<=size && !docs.has(name) && (total+=length)<=size);
    docs.set(name,plain.subarray(start,start+length));
  }
  const order=new Set(),sections=[];
  valid(docs.has('snbf/toc.snbf'));
  parse(decode(docs.get('snbf/toc.snbf')),(tag,a)=>{if (a.src) order.add('snbc/'+a.src);});
  for (const name of order) {
    valid(docs.has(name));
    let capture=false;
    parse(decode(docs.get(name)),tag=>{if (tag==='text') capture=true;},tag=>{
      if (tag==='text') {capture=false;sections.push('\n');}
    },s=>{if (capture) sections.push(s);});
  }
  return sections.join('');
}

function sonyText(bytes) {
  const v=view(bytes),w=i=>v.getUint16(i,true);
  const decode=new TextDecoder('utf-16le',{fatal:true});
  const out=[];
  for (let i=0;i<bytes.length;) {
    if (bytes[i+1]!==0xf5) {
      const p=i;
      do {i+=2;} while (i<bytes.length && bytes[i+1]!==0xf5);
      out.push(decode.decode(bytes.subarray(p,i)));
      continue;
    }
    const tag=bytes[i]; i+=2;
    if (tag===0xcc || tag===0x16) {
      const n=w(i);
      if (tag===0xcc) out.push(decode.decode(bytes.subarray(i+2,i+2+n)));
      i+=2+n;
    } else if (tag===0xa2 || tag===0xd2) out.push('\n');
    else if ([0xa1,0xa7,0x17,0x18,0xd8,0xf2,0xf3].includes(tag)) i+=4;
    else if (tag===0xd1) i+=12;
    else if (tag===0xd7) i+=14;
    else if (tag===0xd9) i+=8;
    else if (tag===0x29) i+=6;
    else if ((tag>=0x11 && tag<=0x1e) || (tag>=0x21 && tag<=0x2c) ||
      [0xc3,0xc5,0xc6,0xc8,0xca,0xd4,0xda,0xdb,0xdc,0xdd,0xf1,0xf4].includes(tag)) i+=2;
    else valid(tag===0x81 || tag===0x82 || tag===0xa6 || (tag>=0xa8 && tag<=0xae) ||
      (tag>=0xb1 && tag<=0xbe) || [0xc1,0xc2,0xc4,0xc7,0xc9,0xd6].includes(tag),'В LRF есть неподдерживаемые команды вёрстки.');
    valid(i<=bytes.length);
  }
  return out.join('');
}

// BBeB object index. Read only plain or zlib-compressed Text/SimpleText objects.
function sony(data) {
  const v=view(data),u=i=>v.getUint32(i,true),w=i=>v.getUint16(i,true);
  valid(u(0)===0x0052004c && u(4)===0x46 && !u(20) && !u(28));
  const n=u(16),index=u(24);
  valid(n>0 && n<=30000 && index>=80 && index+16*n<=data.length);
  const sections=[];
  let budget=limit;
  for (let i=0;i<n;i++) {
    const record=index+16*i,start=u(record+4),end=start+u(record+8);
    valid(start>=80 && start+10<=end && end<=index && w(start)===0xf500 && u(start+2)===u(record));
    if (![10,29].includes(w(start+6))) continue;
    let p=start+8;
    while (p+12<=end && !(w(p)===0xf554 && w(p+4)===0xf504 && w(p+10)===0xf505)) p+=2;
    valid(p+12<=end);
    const flags=w(p+2),length=u(p+6);
    valid(flags===0 || flags===256,locked);
    const next=p+12+length;
    valid(next+4<=end && w(next)===0xf506 && w(next+2)===0xf501);
    const size=flags?u(p+12):length;
    valid((budget-=size)>=0);
    const body=flags?unpack(data.subarray(p+16,next),size):data.subarray(p+12,next);
    sections.push(sonyText(body));
  }
  return sections.join('\n').replace(/\n{3,}/g,'\n\n');
}

export function readBook(bytes,source,tools) {
  if (source==='tcr') return tcr(bytes);
  if (source==='rb') return rocket(bytes,tools.readHTML);
  if (source==='snb') return shanda(bytes,tools);
  if (source==='lrf') return sony(bytes);
  valid(false);
}
