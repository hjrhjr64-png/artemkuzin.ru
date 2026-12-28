import {check} from './limits.js';
import {loadImage} from '../../compressor/files.js';

// CUR and ICO share the image directory. Only the interpretation of the pair
// of 16-bit fields in an entry differs (cursor hotspot vs planes / bit depth).
export async function readCursor(file,signal) {
  const view=new DataView(await file.arrayBuffer());
  const count=view.getUint16(4,true);
  if (view.getUint32(0,true)!==0x20000 || !count || count>512 || view.byteLength<6+16*count)
    throw new Error('Проверьте заголовок файла CUR.');
  view.setUint16(2,1,true);
  for (let i=0;i<count;i++) {
    const pos=6+i*16,size=view.getUint32(pos+8,true),offset=view.getUint32(pos+12,true);
    if (!size || offset<6+count*16 || offset+size>view.byteLength) throw new Error('Повреждён файл CUR.');
    view.setUint16(pos+4,1,true);
    view.setUint16(pos+6,view.getUint32(offset)===0x89504e47?32:view.getUint16(offset+14,true),true);
  }
  return loadImage(new File([view],'cursor.ico',{type:'image/x-icon'}),signal);
}

export function cursor({width,height,data}) {
  // DIB pixels and a one-bit AND mask, each row padded to 32 bits.
  const size=Math.max(width,height),stride=4*Math.ceil(size/32);
  if (size>256) throw new Error('Размер курсора не должен превышать 256 пикселей.');
  const mask=62+4*size*size;
  const bytes=new Uint8Array(mask+stride*size);
  const v=new DataView(bytes.buffer);
  v.setUint16(2,2,true);
  v.setUint16(4,1,true);
  bytes[6]=bytes[7]=size%256;
  v.setUint32(14,bytes.length-22,true);
  v.setUint32(18,22,true);
  v.setUint32(22,40,true);
  v.setUint32(26,size,true);
  v.setUint32(30,size*2,true);
  v.setUint16(34,1,true);
  v.setUint16(36,32,true);
  v.setUint32(42,size*size*4,true);
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const source=(y*width+x)*4;
    const dest=62+((size-y-1)*size+x)*4;
    if (x<width && y<height) {
      bytes[dest]=data[source+2];
      bytes[dest+1]=data[source+1];
      bytes[dest+2]=data[source];
      bytes[dest+3]=data[source+3];
    }
    if (!bytes[dest+3]) bytes[mask+(size-y-1)*stride+(x>>3)]|=128>>(x%8);
  }
  return new Blob([bytes],{type:'image/x-icon'});
}

export function farbfeld(input) {
  const view=new DataView(input);
  const w=view.getUint32(8),h=view.getUint32(12);
  if (new TextDecoder().decode(new Uint8Array(input,0,8))!=='farbfeld' || 16+8*w*h!==view.byteLength)
    throw new Error('Проверьте содержимое файла Farbfeld.');
  check(w,h);
  const result=new ImageData(w,h);
  for (let i=0;i<result.data.length;i++) result.data[i]=view.getUint16(16+2*i)/257;
  return result;
}

export function writeFarbfeld({width,height,data}) {
  if (16+data.length*2>64*1024**2) throw new Error('Для Farbfeld уменьшите размер до 8 Мп.');
  const view=new DataView(new ArrayBuffer(16+data.length*2));
  new Uint8Array(view.buffer).set(new TextEncoder().encode('farbfeld'));
  view.setUint32(8,width);
  view.setUint32(12,height);
  for (let i=0;i<data.length;i++) view.setUint16(16+2*i,data[i]*257);
  return new Blob([view],{type:'image/farbfeld'});
}
