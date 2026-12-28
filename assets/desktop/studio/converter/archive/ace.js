/* ACE format reference and LZ77 decoding adapted from acefile 0.6.14
Copyright (c) 2017-2026, Daniel Roethlisberger and contributors.
All rights reserved.
Licensed under the 2-clause BSD license contained herein.


Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions
are met:

1. Redistributions of source code must retain the above copyright
   notice, this list of conditions, and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright
   notice, this list of conditions and the following disclaimer in the
   documentation and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE AUTHOR ``AS IS'' AND ANY EXPRESS OR
IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES
OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED.
IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY DIRECT, INDIRECT,
INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT
NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF
THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
*/
import {zipSync} from '../fflate.js';
import {crc32} from './wrappers.js';

const cp437='ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';
const ensure=ok=>{if(!ok) throw new Error('Проверьте целостность архива ACE и его контрольные суммы.');};
const checksum=bytes=>(~crc32(bytes))>>>0;

// ACE uses a specific unstable ordering of equal-length Huffman codes.
function decoder(lengths,width) {
  const order=Array.from(lengths,(_,i)=>i);
  function sort(lo,hi) {
    if (lo>=hi) return;
    if (hi===lo+1 && order.length!==2) {
      if (lengths[order[lo]]<lengths[order[hi]]) [order[lo],order[hi]]=[order[hi],order[lo]];
      return;
    }
    const pivot=lengths[order[hi]];
    let i=lo,j=hi;
    do {
      while (lengths[order[i]]>pivot) i++;
      while (lengths[order[j]]<pivot) j--;
      if (i<=j) {
        [order[i],order[j]]=[order[j],order[i]];
        i++;j--;
      }
    } while (i<j);
    sort(lo,j);sort(i,hi);
  }
  sort(0,order.length-1);
  while (order.length>1 && !lengths[order.at(-1)]) order.pop();
  const lookup=new Uint16Array(1<<width);
  let fill=0;
  for (const id of order.reverse()) {
    const n=lengths[id];
    ensure(n<=width);
    const end=fill+(1<<(width-n));
    ensure(end<=lookup.length);
    lookup.fill(id,fill,end);
    fill=end;
  }
  if (order.length===1) lengths[order[0]]=1;
  return stream=>{
    const code=stream(width,true);
    ensure(code<fill);
    const symbol=lookup[code];
    stream(lengths[symbol]);
    return symbol;
  };
}

function tree(bits,maxSymbols) {
  const count=bits(9)+1,min=bits(4),delta=bits(4);
  ensure(count<=maxSymbols);
  const next=decoder(Uint8Array.from({length:delta+1},()=>bits(3)),7);
  const lengths=new Uint8Array(count);
  for (let i=0;i<count;) {
    const symbol=next(bits);
    if (symbol===delta) i+=4+bits(4);
    else lengths[i++]=symbol;
  }
  let n=0;
  if (delta) for(let i=0;i<count;i++) {
    n=(n+lengths[i])%delta;
    lengths[i]=n?n+min:0;
  }
  return decoder(lengths,11);
}

// Bits run MSB first inside little-endian 32-bit words. Peek may read zero
// padding past the final word, but the actual symbol must always fit.
function expand(data,output,start,size,historyStart,method) {
  ensure(data.length%4===0);
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
  const history=[0,0,0,0];
  let at=0;
  function bits(n,peek=false) {
    const i=(at>>>5)*4,shift=at&31;
    const a=i<data.length?view.getUint32(i,true):0;
    const b=shift+n>32 && i+4<data.length?view.getUint32(i+4,true):0;
    const value=(a<<shift | (shift?b>>>(32-shift):0))>>>(32-n);
    if (!peek) {at+=n;ensure(at<=data.length*8);}
    return value;
  }
  // Keep the solid dictionary in its original form. Apply the inverse
  // transforms to a copy, and only if a block opts into a filter.
  let segment=0,mode=0,planes=0,span=0,delta=0,wide=false,copy;
  const raw=output.subarray(start,start+size);
  function finish(end) {
    if (mode && segment<end) {
      if (!copy) {
        copy=new Uint8Array(size);
        copy.set(raw.subarray(0,segment));
      }
      if (mode===1) {
        ensure(planes && span && span%planes===0 && (end-segment)%span===0);
        const rows=span/planes;
        for (let base=segment;base<end;base+=span) {
          for (let i=0;i<span;i++) {
            delta=(delta+raw[base+i])&255;
            copy[base+(i%rows)*planes+Math.floor(i/rows)]=delta;
          }
        }
      } else {
        const view=new DataView(copy.buffer);
        copy.set(raw.subarray(segment,end),segment);
        for (let i=segment;i+4<end;i++) {
          const byte=copy[i];
          if (byte===232 && wide) {
            view.setUint32(i+1,view.getUint32(i+1,true)-i,true);
            i+=4;
          } else if (byte===232 || byte===233) {
            view.setUint16(i+1,view.getUint16(i+1,true)-i,true);
            i+=2;
          }
        }
      }
    } else if (copy) copy.set(raw.subarray(segment,end),segment);
    segment=end;
  }
  let blocks=0,count=0,main,len;
  const end=start+size;
  for(let p=start;p<end;) {
    if (!count) {
      ensure(++blocks<=16384);
      main=tree(bits,285);len=tree(bits,256);
      count=bits(15);ensure(count);
    }
    count--;
    const code=main(bits);
    if (code<256) {output[p++]=code;continue;}
    if (code>=283) {
      ensure(code===283 && method===2);
      finish(p-start);
      mode=bits(8);
      if (mode===1) {planes=bits(8);span=bits(17);}
      else if (mode===2) wide=!!bits(8);
      else if (mode) throw new Error('Фильтры звука и изображений ACE 2.0 пока не поддерживаются.');
      continue;
    }
    let distance,base;
    if (code<260) {
      const index=code-256;
      distance=history[index];
      for(let j=index;j>0;j--) history[j]=history[j-1];
      base=index<2?2:3;
    } else {
      const width=code-260;
      distance=width<2?width:(1<<(width-1))+bits(width-1);
      base=distance<256?2:distance<8192?3:4;
      for(let j=3;j>0;j--) history[j]=history[j-1];
    }
    history[0]=distance;
    const n=base+len(bits);
    ensure(p-distance-1>=historyStart && p+n<=end);
    for(let i=0;i<n;i++,p++) output[p]=output[p-distance-1];
  }
  finish(size);
  return copy||raw;
}

export function normalize(data,source,safe) {
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
  const short=i=>view.getUint16(i,true);
  const long=i=>view.getUint32(i,true);
  const seen=new Set(),entries=[];
  let pos=0,total=0;
  function header() {
    ensure(pos+4<=data.length);
    const at=pos+4,n=short(pos+2);
    pos=at+n;
    ensure(n>=3 && pos<=data.length && (checksum(data.subarray(at,pos))&65535)===short(at-4));
    return {type:data[at],flags:short(at+1),at:at+3};
  }
  const main=header();
  ensure(source==='ace' && main.type===0 && pos>=30 && String.fromCharCode(...data.subarray(7,14))==='**ACE**');
  if (main.flags&0x0a01 || data[17]) throw new Error('Нужен однотомный ACE без самораспаковки.');
  while (pos<data.length) {
    const {type,flags,at}=header();
    if (flags&0x7000) throw new Error('Нужен однотомный ACE без пароля.');
    const wide=type===3,offset=at+(wide?16:8);
    ensure((type===1 || wide) && !!(flags&4)===wide && (flags&1) && offset+20<=pos);
    if (wide) ensure(!long(at+4) && !long(at+12));
    const packed=long(at),size=long(at+(wide?8:4));
    const attr=long(offset+4),dir=!!(attr&16),sum=long(offset+8),method=data[offset+12];
    const length=short(offset+18);
    ensure(!(attr&0x400) && (!dir || !size && !packed) && method<=2 && length<1024 && offset+20+length<=pos);
    const raw=data.subarray(offset+20,offset+20+length);
    const name=safe(Array.from(raw,b=>b<128?String.fromCharCode(b):cp437[b-128]).join(''));
    ensure(name && !seen.has(name) && !name.split('/').some(s=>!s || s==='.' || Object.hasOwn(Object.prototype,s)));
    seen.add(name);
    total+=size;
    if (total>64*1024**2 || seen.size>1000) throw new Error('Допустимо до 1000 записей и 64 МБ после распаковки.');
    ensure(pos+packed<=data.length && (method || packed===size));
    entries.push({name:dir?name+'/':name,block:data.subarray(pos,pos+packed),size,sum,method});
    pos+=packed;
  }
  ensure(entries.length);
  const output=new Uint8Array(total),files=Object.create(null);
  let start=0;
  for(const entry of entries) {
    const {name,block,size,sum,method}=entry;
    if (!method) output.set(block,start);
    const plain=method?expand(block,output,start,size,main.flags&0x8000?0:start,method):output.subarray(start,start+size);
    ensure(checksum(plain)===sum);
    files[name]=plain;
    start+=size;
  }
  return zipSync(files,{level:0});
}
