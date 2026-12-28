import {inflateSync,zipSync} from '../fflate.js';
import {crc32} from './wrappers.js';

const ensure=ok=>{if (!ok) throw new Error('Проверьте архив. Размер или контрольная сумма не совпадают.');};

function crc16(bytes) {
  let n=0;
  for (const byte of bytes) {
    n^=byte;
    for(let i=0;i<8;i++) n=(n>>>1)^((n&1)?0xa001:0);
  }
  return n;
}

function unpack(data,size) {
  const out=new Uint8Array(size);
  let d=0;
  for(let i=0;i<data.length;i++) {
    if (data[i]!==0x90) out[d++]=data[i];
    else {
      ensure(++i<data.length);
      const n=data[i];
      if (!n) out[d++]=0x90;
      else {
        ensure(d>0 && d+n-1<=size);
        out.fill(out[d-1],d,d+n-1);
        d+=n-1;
      }
    }
  }
  ensure(d===size);
  return out;
}

// Parse only ordinary files and directories. Normalize to an in-memory ZIP
// so every entry still passes the shared archive checks before repacking.
export function normalize(data,source,safe,lzw) {
  const v=new DataView(data.buffer,data.byteOffset,data.byteLength);
  const files=Object.create(null),seen=new Set();
  let total=0,pos=0;
  function add(raw,size,dir=false) {
    const name=safe(raw);
    ensure(name && !seen.has(name) && !name.split('/').some(s=>!s || s==='.' || Object.hasOwn(Object.prototype,s)));
    seen.add(name);
    total+=size;
    if (total>64*1024**2 || seen.size>1000) throw new Error('Допустимо до 1000 записей и 64 МБ после распаковки.');
    return dir?name+'/':name;
  }
  function take(n) {
    const start=pos;
    pos+=n;
    ensure(pos<=data.length);
    return data.subarray(start,pos);
  }
  const byte=()=>v.getUint8(pos++);
  const word=()=>{pos+=2;return v.getUint16(pos-2,true);};
  const long=()=>{pos+=4;return v.getUint32(pos-4,true);};
  function length(n) {
    if (n===1) return byte();
    if (n===2) return word();
    ensure(n===4 || n===8);
    const value=long();
    if (n===8) ensure(long()===0);
    return value;
  }
  if (source==='arc') {
    while(true) {
      ensure(byte()===26);
      const method=byte();
      if (!method) break;
      if (![1,2,3,8,9].includes(method)) throw new Error('Этот метод сжатия ARC не поддерживается.');
      const raw=new TextDecoder('windows-1252').decode(take(13)).split('\0')[0];
      const packed=long();
      long();
      const sum=word(),size=method===1?packed:long(),name=add(raw,size);
      let value=take(packed);
      if (method===8) {
        ensure(value[0]===12);
        value=lzw(value.subarray(1),12);
      } else if (method===9) value=lzw(value,13);
      if (method===3 || method===8) value=unpack(value,size);
      ensure(value.length===size && crc16(value)===sum);
      files[name]=value;
    }
  } else {
    ensure(long()===0x015a4c41);
    long();
    while(true) {
      const signature=long();
      if (signature===0x015a4c43 || signature===0x025a4c43) break;
      ensure(signature===0x015a4c42);
      const nameSize=word(),dir=!!(byte()&16);
      long();
      const descriptor=byte(),n=descriptor>>4;
      byte();
      if (descriptor&15) throw new Error('Нужен обычный однокомпонентный ALZ без пароля.');
      let method=0,sum=0,packed=0,size=0;
      if (n) {
        method=byte();
        byte();
        sum=long();
        packed=length(n);
        size=length(n);
      }
      if (![0,2].includes(method)) throw new Error('Для ALZ доступны Store и Deflate.');
      ensure(nameSize<=1024 && (!dir || !size));
      const name=add(new TextDecoder('euc-kr',{fatal:true}).decode(take(nameSize)),size,dir);
      const block=take(packed);
      const value=method===2?inflateSync(block,{out:new Uint8Array(size+1)}):block;
      ensure(value.length===size && crc32(value)===sum);
      files[name]=value;
    }
  }
  ensure(seen.size);
  return zipSync(files,{level:0});
}
