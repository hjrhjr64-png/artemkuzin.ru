import {check} from '../picture/limits.js';
import {unzlibSync} from '../fflate.js';
import {render} from './pixels.js';

// https://developer.gimp.org/core/standards/xcf/ — top-first layer paths,
// 64 × 64 tiles and planar RLE. Offsets become 64-bit in version 11.
const modes=new Map([
  [0,'normal'],[28,'normal'],[3,'multiply'],[30,'multiply'],[4,'screen'],[31,'screen'],
  [5,'overlay'],[23,'overlay'],[6,'difference'],[32,'difference'],[7,'linear dodge'],[33,'linear dodge'],
  [9,'darken'],[35,'darken'],[10,'lighten'],[36,'lighten'],[11,'hue'],[37,'hue'],
  [12,'saturation'],[38,'saturation'],[13,'color'],[39,'color'],[14,'luminosity'],[40,'luminosity'],
  [16,'color dodge'],[42,'color dodge'],[17,'color burn'],[43,'color burn'],[18,'hard light'],
  [44,'hard light'],[19,'soft light'],[45,'soft light'],[52,'exclusion'],[61,'pass through']
]);
const invalid=()=>{throw new Error('В XCF повреждена структура слоёв или пиксели.');};

function unpackRLE(data,channels,pixels) {
  const out=new Uint8Array(channels*pixels);
  let i=0;
  for(let c=0;c<channels;c++) {
    for(let n=0;n<pixels;) {
      const code=data[i++],copy=code>=128;
      const count=code===127 || code===128?data[i++]*256+data[i++]:copy?256-code:code+1;
      if (!count || count>pixels-n || i+(copy?count:1)>data.length) invalid();
      const value=copy?0:data[i++];
      for(let j=0;j<count;j++) out[(n++)*channels+c]=copy?data[i++]:value;
    }
  }
  return out;
}

export function readXCF(input,account) {
  const bytes=new Uint8Array(input),v=new DataView(input),utf8=new TextDecoder('utf-8',{fatal:true});
  if (!/^gimp xcf (file|v\d{3})\0$/.test(utf8.decode(bytes.subarray(0,14)))) invalid();
  const version=Number(utf8.decode(bytes.subarray(10,13)))||0;
  if (version>23) throw new Error('Эта версия XCF пока не поддерживается.');
  let pos=14,propsSeen=0;
  const u32=()=>{const n=v.getUint32(pos);pos+=4;return n;};
  function pointer() {
    if (version>=11 && u32()!==0) invalid();
    const n=u32();
    if (n && (n<14 || n>=bytes.length)) invalid();
    return n;
  }
  function name() {
    const n=u32();
    if (!n) return '';
    if (n>4096 || pos+n>bytes.length || bytes[pos+n-1]) invalid();
    pos+=n;
    return utf8.decode(bytes.subarray(pos-n,pos-1));
  }
  function props() {
    const map=new Map();
    for (;;) {
      const type=u32(),len=u32();
      if (++propsSeen>100000 || pos+len>bytes.length) invalid();
      if (!type) { if (len) invalid(); return map; }
      map.set(type,new DataView(input,pos,len));
      pos+=len;
    }
  }
  const doc={width:u32(),height:u32(),children:[]};
  check(doc.width,doc.height);
  const base=u32(),precision=version>=4?u32():150;
  if (base>1 || precision!==(version===4?0:150)) {
    throw new Error('Сохраните XCF в RGB или оттенках серого, 8 бит на канал, нелинейный цвет.');
  }
  const compression=props().get(17)?.getUint8(0)??0;
  if (compression>2) throw new Error('Этот способ сжатия XCF пока недоступен.');
  const offsets=new Set();
  for(let p=pointer();p;p=pointer()) {
    if (offsets.has(p) || offsets.size>=512) throw new Error('Проверьте XCF. Допустимо до 512 слоёв.');
    offsets.add(p);
  }
  if (!offsets.size) throw new Error('В файле XCF нет слоёв.');

  function image(hierarchy,w,h,channels) {
    pos=hierarchy;
    if (!pos || !w || !h || u32()!==w || u32()!==h || u32()!==channels) invalid();
    pos=pointer();
    if (!pos || u32()!==w || u32()!==h) invalid();
    const table=[];
    const total=Math.ceil(w/64)*Math.ceil(h/64);
    for(let i=0;i<total;i++) {
      const p=pointer();
      if (!p || (i>0 && p<=table[i-1])) invalid();
      table.push(p);
    }
    if (pointer() || table[0]<pos) invalid();
    const out=new ImageData(w,h);
    let tile=0;
    for(let y=0;y<h;y+=64) for(let x=0;x<w;x+=64) {
      const tw=Math.min(64,w-x),th=Math.min(64,h-y);
      const size=tw*th*channels;
      const start=table[tile++],end=Math.min(table[tile]??bytes.length,start+size*2+128);
      const source=bytes.subarray(start,end);
      let data;
      if (compression===1) data=unpackRLE(source,channels,tw*th);
      else if (compression===2) data=unzlibSync(source,{out:new Uint8Array(size+1)});
      else data=source.subarray(0,size);
      if (data.length!==size) invalid();
      let i=0;
      for(let row=0;row<th;row++) {
        let d=((y+row)*w+x)*4;
        for(let col=0;col<tw;col++,i+=channels) {
          out.data[d++]=data[i];
          out.data[d++]=channels>=3?data[i+1]:data[i];
          out.data[d++]=channels>=3?data[i+2]:data[i];
          out.data[d++]=channels%2===0?data[i+channels-1]:255;
        }
      }
    }
    return out;
  }

  for(const p of offsets) {
    pos=p;
    const w=u32(),h=u32(),type=u32();
    if (type>3 || (type>>1)!==base) invalid();
    const title=name(),meta=props(),hierarchy=pointer(),mask=pointer();
    const path=meta.get(30),group=meta.has(29);
    const depth=path?path.byteLength/4:0;
    if (depth>32 || !Number.isInteger(depth)) invalid();
    let children=doc.children;
    for(let i=0;i<depth-1;i++) {
      children=children[path.getUint32(i*4)]?.children;
      if (!children) invalid();
    }
    if (depth && path.getUint32((depth-1)*4)!==children.length) invalid();
    const mode=meta.get(7)?.getUint32(0)??0;
    if (!modes.has(mode)) throw new Error('В XCF есть неподдерживаемый режим наложения. Выберите «Нормальный» в GIMP.');
    const opacity=meta.get(33)?.getFloat32(0)??(meta.get(6)?.getUint32(0)??255)/255;
    if (!(opacity>=0 && opacity<=1)) invalid();
    const layer={name:title,hidden:meta.get(8)?.getUint32(0)===0,opacity,blendMode:modes.get(mode)};
    const left=meta.get(15)?.getInt32(0)??0,top=meta.get(15)?.getInt32(4)??0;
    if (group) {
      account(0,0,depth);
      layer.children=[];
      layer.opened=!!(meta.get(31)?.getUint32(0)&1);
    } else {
      account(w,h,depth);
      Object.assign(layer,{left,top,imageData:image(hierarchy,w,h,[3,4,1,2][type])});
    }
    if (mask) {
      pos=mask;
      const mw=u32(),mh=u32();
      account(mw,mh,depth);
      name();
      props();
      layer.mask={left,top,right:left+mw,bottom:top+mh,disabled:meta.get(11)?.getUint32(0)===0,
        imageData:image(pointer(),mw,mh,1)};
    }
    children.push(layer);
  }
  function reverse(children) {
    children.reverse();
    for(const item of children) if (item.children) reverse(item.children);
  }
  reverse(doc.children);
  doc.imageData=render(doc);
  return doc;
}
