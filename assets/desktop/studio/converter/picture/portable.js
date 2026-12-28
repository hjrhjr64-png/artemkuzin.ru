import {check} from './limits.js';

// Portable anymap, both plain ASCII and binary. PBM packs one bit per pixel,
// with black represented by 1. Never skip arbitrary whitespace in binary data.
export function readNetpbm(input,source) {
  const b = new Uint8Array(input);
  let i=2;
  const white = n=>n===32 || (n>=9 && n<=13);
  function number() {
    while (white(b[i]) || b[i]===35) {
      if (b[i]===35) while(i<b.length && b[i]!==10 && b[i]!==13) i++;
      else i++;
    }
    const start=i;
    let v=0;
    while(b[i]>=48 && b[i]<=57) {
      v=v*10+b[i++]-48;
      if (v>65535) throw new Error();
    }
    if (i===start) throw new Error();
    return v;
  }
  const kind=b[1]-48,mode=(kind-1)%3;
  if (b[0]!==80 || kind<1 || kind>6 || (source!=='pnm' && ['pbm','pgm','ppm'][mode]!==source)) throw new Error();
  const width=number(),height=number(),max=mode===0 ? 1 : number();
  check(width,height);
  if (!max || !white(b[i])) throw new Error();
  i+=b[i]===13 && b[i+1]===10 ? 2 : 1;
  const bitmap=kind===4, stride=Math.ceil(width/8);
  if (bitmap && i+stride*height>b.length) throw new Error();
  const image = new ImageData(width,height);
  function sample() {
    const n=kind<=3 ? number() : max<256 ? b[i++] : b[i++]*256+b[i++];
    if (n>max || i>b.length) throw new Error();
    return Math.round(255*n/max);
  }
  for(let y=0,d=0;y<height;y++) for(let x=0;x<width;x++){
    let first=bitmap ? (b[i+y*stride+(x>>3)]>>(7-(x&7))&1)*255 : sample();
    if (!mode) first=255-first;
    image.data[d++]=first;
    image.data[d++]=mode===2 ? sample() : first;
    image.data[d++]=mode===2 ? sample() : first;
    image.data[d++]=255;
  }
  return image;
}

export function readTGA(input) {
  const v=new DataView(input),b=new Uint8Array(input);
  const w=v.getUint16(12,true),h=v.getUint16(14,true),channels=b[16]/8;
  const gray=b[2]===3 || b[2]===11, compressed=b[2]>=10;
  if (b[1]!==0 || ![2,3,10,11].includes(b[2]) || (gray ? channels!==1 : ![3,4].includes(channels))) {
    throw new Error('Поддерживается TGA без палитры, 8, 24 или 32 бита.');
  }
  check(w,h);
  const image = new ImageData(w,h);
  let i=18+b[0], pixel=0;
  while(pixel<w*h) {
    const packet=compressed ? b[i++] : 0;
    const run=packet&128, length=1+(packet&127);
    if (pixel+length>w*h || i+channels*(run?1:length)>b.length) throw new Error();
    for(let n=0;n<length;n++,pixel++){
      const x=pixel%w,y=Math.floor(pixel/w);
      const d=((b[17]&32 ? y : h-y-1)*w+(b[17]&16 ? w-x-1 : x))*4;
      image.data[d]=b[i+(gray?0:2)];
      image.data[d+1]=b[i+(gray?0:1)];
      image.data[d+2]=b[i];
      image.data[d+3]=channels===4 ? b[i+3] : 255;
      if (!run) i+=channels;
    }
    if (run) i+=channels;
  }
  return image;
}

// White matte for formats with no alpha channel.
export function writePortable({width:w,height:h,data},target) {
  const pbm=target==='pbm',pgm=target==='pgm',bmp=target==='bmp',tga=target==='tga';
  const stride=pbm ? Math.ceil(w/8) : pgm ? w : bmp ? (w*3+3)&~3 : tga ? w*4 : w*3;
  const bytes=new Uint8Array(h*stride);
  const header=new DataView(new ArrayBuffer(bmp?54:18));
  if (bmp) {
    header.setUint16(0,0x424d);
    header.setUint32(2,54+bytes.length,true);
    header.setUint32(10,54,true);
    header.setUint32(14,40,true);
    header.setInt32(18,w,true);
    header.setInt32(22,h,true);
    header.setUint16(26,1,true);
    header.setUint16(28,24,true);
    header.setUint32(34,bytes.length,true);
  } else if (tga) {
    header.setUint8(2,2);
    header.setUint16(12,w,true);
    header.setUint16(14,h,true);
    header.setUint8(16,32);
    header.setUint8(17,40);
  }
  for(let y=0,i=0;y<h;y++) {
    let d=stride*(bmp ? h-y-1 : y);
    for(let x=0;x<w;x++,i+=4) {
      const a=tga ? 1 : data[i+3]/255;
      const r=Math.round(data[i]*a+255*(1-a)),g=Math.round(data[i+1]*a+255*(1-a)),b=Math.round(data[i+2]*a+255*(1-a));
      if (pbm || pgm) {
        const l=Math.round(.299*r+.587*g+.114*b);
        if (pgm) bytes[d++]=l;
        else if (l<128) bytes[d+(x>>3)]|=128>>(x&7);
      } else {
        bytes[d++]=bmp || tga ? b : r;
        bytes[d++]=g;
        bytes[d++]=bmp || tga ? r : b;
        if(tga) bytes[d++]=data[i+3];
      }
    }
  }
  if (bmp || tga) return new Blob([header,bytes],{type:bmp?'image/bmp':'image/x-tga'});
  const modes={pbm:[4,'bitmap'],pgm:[5,'graymap'],ppm:[6,'pixmap'],pnm:[6,'anymap']};
  const [kind,name]=modes[target];
  return new Blob(['P'+kind+'\n'+w+' '+h+'\n'+(pbm?'':'255\n'),bytes],{type:'image/x-portable-'+name});
}
