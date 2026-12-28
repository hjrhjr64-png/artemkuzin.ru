import { inflateSync } from '../fflate.js';

const MiB=1024*1024;
const locked='Книга защищена. Поддерживаются только файлы без защиты.';
const unsupported='Поддерживается обычный текст PalmDOC или MOBI7 без защиты со сжатием PalmDOC или без сжатия.';
function check(ok,message='Не удалось прочитать книгу. Проверьте формат и целостность файла.') {
  if (!ok) throw new Error(message);
}

// Extra record data is outside each MOBI text stream. Entries are counted from
// the end, and an optional final partial UTF-8 character is a duplicate.
function textBlock(record,flags) {
  let end=record.length;
  for (let mask=flags>>>1;mask;mask>>>=1) {
    if (!(mask&1)) continue;
    let length=0,i=0;
    for (;;) {
      check(++i<=4 && i<=end);
      const n=record[end-i];
      length+=(n&127)*128**(i-1);
      if (n&128) break;
    }
    check(length>=i && length<=end);
    end-=length;
  }
  if (flags&1) {
    check(end);
    end-=(record[end-1]&3)+1;
  }
  check(end>=0);
  return record.subarray(0,end);
}

// Each record has its own PalmDOC history. Validate references and the output
// budget before writing, including overlapping copies.
function decompress(data,output,start,capacity) {
  const end=Math.min(output.length,start+capacity);
  let p=start;
  for (let i=0;i<data.length;) {
    const b=data[i++];
    if (b>=1 && b<=8) {
      check(i+b<=data.length && p+b<=end);
      output.set(data.subarray(i,i+b),p);
      i+=b;
      p+=b;
    } else if (b<128) {
      check(p<end);
      output[p++]=b;
    } else if (b<192) {
      check(i<data.length);
      const code=((b&63)<<8)|data[i++];
      const back=code>>>3, n=(code&7)+3;
      check(back>0 && back<=p-start && p+n<=end);
      for (let j=0;j<n;j++,p++) output[p]=output[p-back];
    } else {
      check(p+2<=end);
      output[p++]=32;
      output[p++]=b^128;
    }
  }
  return p;
}

export function palmText(bytes,source,readHTML) {
  const hint=source==='azw3'?'Для AZW3 нужен открытый KF8 без сжатия или со сжатием PalmDOC.':unsupported;
  check(bytes.length>=96 && bytes.length<=32*MiB);
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u16=i=>view.getUint16(i),u32=i=>view.getUint32(i);
  const id=String.fromCharCode(...bytes.subarray(60,68));
  const mobi=id==='BOOKMOBI';
  check(source==='pdb' ? id==='TEXtREAd' : ['azw','azw3'].includes(source) ? mobi : mobi||id==='TEXtREAd',hint);
  const records=u16(76);
  check(records>=2 && records<=20000 && 78+records*8<=bytes.length && !u32(72));
  const offsets=[];
  for (let i=0;i<records;i++) {
    const p=u32(78+i*8);
    check(p>=(i?offsets[i-1]:78+records*8) && p<=bytes.length);
    offsets.push(p);
  }
  offsets.push(bytes.length);
  const base=offsets[0],headerSize=offsets[1]-base;
  check(headerSize>=16);
  const compression=u16(base),length=u32(base+4),count=u16(base+8),capacity=u16(base+10)||4096;
  if (mobi) check(u16(base+12)===0,locked);
  check(compression===1 || compression===2,hint);
  check(length && length<=8*MiB && count && count<records && count<=8192 && capacity<=16384 && length<=count*capacity,
    'Текст книги слишком велик или повреждён. Выберите книгу до 8 МБ текста.');
  let encoding,flags=0;
  if (mobi) {
    check(headerSize>=40 && u32(base+16)===0x4d4f4249,hint);
    const size=u32(base+20),version=u32(base+36);
    check(size>=24 && size+16<=headerSize && (source==='azw3' ? version===8 && size>=228 : version>=1 && version<=7),hint);
    if (size>=168) {
      const offset=u32(base+168);
      check((offset===0xffffffff || offset===0) && !u32(base+172) && !u32(base+176) && !u32(base+180),locked);
    }
    if (size>=228 && version>=5) flags=u16(base+242);
    const cp=u32(base+28);
    if (cp===65001) encoding='utf-8';
    else if (cp>=1250 && cp<=1258) encoding='windows-'+cp;
    else if (cp===0) encoding='windows-1252';
    else throw new Error('В книге неподдерживаемая кодировка. Выберите UTF-8 или Windows-1250–1258.');
  }
  const output=new Uint8Array(length);
  let cursor=0;
  for (let n=1;n<=count;n++) {
    const data=textBlock(bytes.subarray(offsets[n],offsets[n+1]),flags);
    if (compression===2) cursor=decompress(data,output,cursor,capacity);
    else {
      check(data.length<=capacity && cursor+data.length<=length);
      output.set(data,cursor);
      cursor+=data.length;
    }
  }
  check(cursor===length);
  let text;
  if (source==='azw3') {
    // Limit KF8 to its main flow. Other FDST flows contain styles and resources.
    const index=u32(base+192);
    let end=length;
    if (index!==0xffffffff && index!==0) {
      check(index>count && index<records && offsets[index+1]-offsets[index]>=20);
      const p=offsets[index];
      check(u32(p)===0x46445354 && u32(p+12)===0);
      end=u32(p+16);
      check(end>0 && end<=length);
    }
    text=new TextDecoder(encoding,{fatal:true}).decode(output.subarray(0,end));
  } else if (encoding) text=new TextDecoder(encoding,{fatal:true}).decode(output);
  else {
    // Traditional PalmDOC has no character set field. Prefer Unicode and
    // distinguish Cyrillic prose from Western Latin with occasional accents.
    try { text=new TextDecoder('utf-8',{fatal:true}).decode(output); }
    catch {
      const sample=new TextDecoder('windows-1251').decode(output.subarray(0,16384));
      const cyrillic=sample.match(/[А-Яа-яЁё]/g)?.length||0;
      const latin=sample.match(/[a-z]/ig)?.length||0;
      text=new TextDecoder(cyrillic>latin?'windows-1251':'windows-1252').decode(output);
    }
  }
  return mobi ? readHTML(text) : text;
}

function crc32(bytes) {
  const table=new Uint32Array(256);
  for (let i=0;i<256;i++) {
    let v=i;
    for (let j=0;j<8;j++) v=(v>>>1)^((v&1)?0xedb88320:0);
    table[i]=v;
  }
  let crc=-1;
  for (const byte of bytes) crc=(crc>>>8)^table[(crc^byte)&255];
  return (~crc)>>>0;
}

// A single FB2 member, optionally accompanied by cover art. No paths are
// created. Inspect both headers before inflating to a bounded output buffer.
export function fbz(bytes) {
  check(bytes.length>=22 && bytes.length<=32*MiB);
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
  let end=bytes.length-22;
  const min=Math.max(0,end-65535);
  while (end>=min && (u32(end)!==0x06054b50 || end+22+u16(end+20)!==bytes.length)) end--;
  check(end>=min && !u16(end+4) && !u16(end+6));
  const count=u16(end+10);
  let p=u32(end+16),book;
  check(count>0 && count<=256 && count===u16(end+8) && p+u32(end+12)===end);
  for (let i=0;i<count;i++) {
    check(p+46<=end && u32(p)===0x02014b50);
    const flags=u16(p+8),method=u16(p+10),crc=u32(p+16),size=u32(p+20),length=u32(p+24);
    const nameLength=u16(p+28),offset=u32(p+42),next=p+46+nameLength+u16(p+30)+u16(p+32);
    check(!(flags&0x2041),locked);
    check(next<=end && nameLength<=2048 && !u16(p+34));
    const raw=bytes.subarray(p+46,p+46+nameLength);
    const name=new TextDecoder().decode(raw);
    if (/\.fb2$/i.test(name) && !name.startsWith('__MACOSX/') && !/(^|\/)\._/.test(name)) {
      check(!book,'В архиве несколько книг. Оставьте одну книгу FB2.');
      check(!/[\\:\0]/.test(name) && !name.startsWith('/') && !name.split('/').includes('..'));
      check(length && length<=12*MiB,'Для FB2 допустимо до 12 МБ после извлечения.');
      check(offset+30<=u32(end+16) && u32(offset)===0x04034b50);
      check(!(u16(offset+6)&0x2041),locked);
      check(u16(offset+6)===flags && u16(offset+8)===method && (method===0 || method===8));
      const start=offset+30+u16(offset+26)+u16(offset+28);
      check(start+size<=u32(end+16) && u16(offset+26)===nameLength && raw.every((b,j)=>bytes[offset+30+j]===b));
      book={start,size,length,method,crc};
    }
    p=next;
  }
  check(p===end && book,'В архиве не найдена книга FB2.');
  const {start,size,length,method,crc}=book;
  const data=bytes.subarray(start,start+size);
  const xml=method===0?data:inflateSync(data,{out:new Uint8Array(length+1)});
  check(xml.length===length && crc32(xml)===crc,'Книга в архиве повреждена.');
  return xml;
}
