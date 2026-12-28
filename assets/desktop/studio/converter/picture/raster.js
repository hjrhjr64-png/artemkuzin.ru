import {check} from './limits.js';
import {readNetpbm,readTGA,writePortable} from './portable.js';

export async function readTiff(input,directory) {
  const {default:tiff} = await import('./vendor/tiff.js');
  const v=new DataView(input), le=v.getUint16(0)===0x4949;
  if ((!le && v.getUint16(0)!==0x4d4d) || v.getUint16(2,le)!==42) throw new Error();
  // Decode one validated directory at a time. Bound lengths before
  // handing off to the codec, and skip thumbnails and ancillary metadata.
  const offset=directory??v.getUint32(4,le), entries=v.getUint16(offset,le);
  v.setUint32(4,offset,le);
  if (offset<8 || !entries || entries>4096) throw new Error();
  const tags = new Set([256,257,258,259,262,266,273,274,277,278,279,284,317,320,322,323,324,325,338,339,347]);
  for(let i=0;i<entries;i++){
    const pos=offset+2+12*i,tag=v.getUint16(pos,le);
    const count=v.getUint32(pos+4,le);
    if (!tags.has(tag)) {
      v.setUint16(pos,0,le);
      v.setUint16(pos+2,3,le);
      v.setUint32(pos+4,1,le);
    } else if (count>65536) throw new Error();
  }
  v.setUint32(offset+2+12*entries,0,le);
  const pages=tiff.decode(input), page=pages[0];
  const w=page.t256[0],h=page.t257[0];
  check(w,h);
  if (page.t322) check(page.t322[0],page.t323[0]);
  const bits=page.t258 || [1], photo=page.t262?.[0]??2;
  const depths={0:[1,4,8],1:[1,2,8,16],2:[8,16],3:[8],5:[8]};
  if (bits.length>5 || !depths[photo]?.includes(bits[0]) || page.t284?.[0]===2 ||
      ![1,3,4,5,7,8,32773,32946].includes(page.t259?.[0]??1)) {
    throw new Error('Вариант TIFF не поддерживается. Попробуйте обычный RGB TIFF.');
  }
  const starts=page.t273 || page.t324, sizes=page.t279 || page.t325;
  if (!starts?.length || !sizes || starts.length!==sizes.length ||
    starts.some((start,i)=>!sizes[i] || start+sizes[i]>input.byteLength)) throw new Error();
  tiff.decodeImage(input,page,pages);
  const data = new Uint8ClampedArray(tiff.toRGBA8(page).buffer);
  if (page.t338?.[0]===1) {
    for(let i=0;i<data.length;i+=4) if (data[i+3] && data[i+3]<255) {
      for(let j=0;j<3;j++) data[i+j]=Math.round(data[i+j]*255/data[i+3]);
    }
  }
  return new ImageData(data,w,h);
}

export async function decodeRaster(input,source) {
  if (source==='ff') return (await import('./extra.js')).farbfeld(input);
  if (source==='tga') return readTGA(input);
  if (['psd','psb','ora','kra','xcf'].includes(source)) return (await import('../layers/core.js')).flatten(input,source);
  if (source==='tif' || source==='tiff') return readTiff(input);
  return readNetpbm(input,source);
}

async function icon(image) {
  const size=Math.max(image.width,image.height);
  const canvas=new OffscreenCanvas(size,size);
  canvas.getContext('2d').putImageData(image,Math.floor((size-image.width)/2),Math.floor((size-image.height)/2));
  const png=await canvas.convertToBlob({type:'image/png'});
  const header=new DataView(new ArrayBuffer(22));
  header.setUint16(2,1,true);
  header.setUint16(4,1,true);
  header.setUint8(6,size%256);
  header.setUint8(7,size%256);
  header.setUint16(10,1,true);
  header.setUint16(12,32,true);
  header.setUint32(14,png.size,true);
  header.setUint32(18,22,true);
  return new Blob([header,png],{type:'image/x-icon'});
}

export async function encodeRaster(image,target) {
  const {width,height,data}=image;
  if (target==='cur') return (await import('./extra.js')).cursor(image);
  if (target==='ff') return (await import('./extra.js')).writeFarbfeld(image);
  if (target==='ico') return icon(image);
  if (target==='gif') {
    const {GIFEncoder,quantize,applyPalette}=await import('./vendor/gif.js');
    const format='rgba4444';
    const palette=quantize(data,256,{format,oneBitAlpha:true});
    const transparentIndex=palette.findIndex(color=>color[3]===0);
    const pixels=applyPalette(data,palette,format);
    const gif=GIFEncoder();
    gif.writeFrame(pixels,width,height,{palette,transparent:transparentIndex>=0,transparentIndex});
    gif.finish();
    return new Blob([gif.bytes()],{type:'image/gif'});
  }
  if (['psd','psb','ora'].includes(target)) return (await import('../layers/core.js')).single(image,target);
  if (target==='tiff') {
    const {default:tiff}=await import('./vendor/tiff.js');
    const bytes=tiff.encodeImage(data.buffer,width,height,{t338:[2]});
    return new Blob([bytes],{type:'image/tiff'});
  }
  return writePortable(image,target);
}
