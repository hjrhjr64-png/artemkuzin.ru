import {initializeImageMagick,ImageMagick,MagickReadSettings,ResourceLimits} from './magick.js';
import {legacyImages,legacyOutputs,rawPixels} from '../../formats.js';

// Explicit formats only. No path, URL, command, metadata or option comes from a filename.
// Fax streams have no TIFF directory. Supply the geometry and compression
// separately so a fax with a custom line width is not decoded at 1728 pixels.
function fax(data,width,height,compression) {
  const size=8+2+9*12+4;
  const bytes=new Uint8Array(size+data.length);
  const v=new DataView(bytes.buffer);
  bytes.set([77,77,0,42,0,0,0,8,0,9]);
  let p=10;
  for (const [tag,value,type] of [[256,width],[257,height],[258,1,3],[259,compression,3],
    [262,0,3],[273,size],[277,1,3],[278,height],[279,data.length]]) {
    v.setUint16(p,tag);v.setUint16(p+2,type||4);v.setUint32(p+4,1);
    if (type===3) v.setUint16(p+8,value);else v.setUint32(p+8,value);
    p+=12;
  }
  bytes.set(data,size);
  return bytes;
}

// Seattle FilmWorks and PhotoWorks wrap a JPEG with different segment
// identifiers. Extract only the first frame and leave the album data alone.
function film(data,album) {
  const magic=new TextDecoder().decode(data.subarray(0,5));
  if (magic!==(album?'SFW95':'SFW94')) throw new Error();
  let i=5;
  while (i+4<data.length && !(data[i]===255&&data[i+1]===200&&data[i+2]===255&&data[i+3]===208)) i++;
  if (i+20>data.length) throw new Error();
  const start=i;
  data[i+1]=216;
  i+=2;
  const markers={208:224,203:219,160:192,164:196,202:218};
  while (i+4<data.length) {
    const marker=markers[data[i+1]];
    if (data[i]!==255||!marker) throw new Error();
    data[i+1]=marker;
    const length=data[i+2]*256+data[i+3];
    if (length<2) throw new Error();
    i+=2+length;
    if (marker===218) break;
  }
  while (i+1<data.length && !(data[i]===255&&data[i+1]===201)) i++;
  if (i+1>=data.length) throw new Error();
  data[i+1]=217;
  return data.subarray(start,i+2);
}

self.onmessage=async({data:{file,source,target,inputWidth:w,inputHeight:h}})=>{
  try {
    if (!(source==='png'&&legacyOutputs.includes(target) || legacyImages.includes(source)&&target==='png')) throw new Error();
    await initializeImageMagick(new URL('./magick.wasm',import.meta.url));
    ResourceLimits.width=16384n;
    ResourceLimits.height=16384n;
    ResourceLimits.memory=268435456n;
    ResourceLimits.maxMemoryRequest=134217728n;
    ResourceLimits.maxProfileSize=16777216n;
    ResourceLimits.disk=0n;
    ResourceLimits.listLength=16n;
    const settings=new MagickReadSettings();
    settings.format=source.toUpperCase();
    settings.frameCount=1;
    let data=new Uint8Array(await file.arrayBuffer());
    // XC and PLASMA describe generated images, not binary formats. Only
    // reconstruct a known generator with validated numeric geometry and colors.
    if (source==='xc'||source==='plasma') {
      if (data.length>160) throw new Error();
      const text=new TextDecoder('utf-8',{fatal:true}).decode(data).trim().toLowerCase();
      const recipe=/^(?:(?:-size\s+)?(\d{1,5})x(\d{1,5})\s+)?(xc|plasma):([a-z0-9#-]+)$/.exec(text);
      if (!recipe || recipe[3]!==source) throw new Error();
      const width=Number(recipe[1]||1024),height=Number(recipe[2]||1024);
      if (!width || !height || width>16384 || height>16384 || width*height>16000000) throw new Error();
      const colors=recipe[4].split('-');
      if (colors.length>(source==='xc'?1:2) ||
          colors.some(name=>!/^(?:[a-z]{1,28}|#[a-f\d]{3,4}|#[a-f\d]{6}|#[a-f\d]{8})$/.test(name))) throw new Error();
      settings.width=width;
      settings.height=height;
      data=source+':'+colors.join('-');
    }
    const isFilm=source==='pwp'||source==='sfw';
    if (isFilm) {data=film(data,source==='pwp');settings.format='JPEG';}
    if (rawPixels.includes(source)) {
      if (![w,h].every(n=>Number.isInteger(n)&&n>0&&n<=16384) || w*h>16000000) throw new Error();
      const n=w*h;
      const expected={rgb:n*3,rgba:n*4,rgbo:n*4,pal:n*2,uyvy:n*2,yuv:n*1.5,map:n+768}[source];
      if (source!=='map' && expected && data.length!==expected) throw new Error();
      if (['g3','g4','fax'].includes(source)) {
        data=fax(data,w,h,source==='g4'?4:3);
        settings.format='TIFF';
      } else {
        settings.width=w;settings.height=h;settings.depth=8;
        if (source==='map') {
          const palette=data.length-n;
          if (palette<3 || palette>768 || palette%3!==0) throw new Error();
          const rgb=new Uint8Array(n*3);
          for (let i=0;i<n;i++) {
            const j=data[palette+i]*3;
            if (j>=palette) throw new Error();
            rgb[i*3]=data[j];rgb[i*3+1]=data[j+1];rgb[i*3+2]=data[j+2];
          }
          data=rgb;settings.format='RGB';
        }
      }
    }
    const blob=ImageMagick.read(data,settings,image=>{
      if (image.width*image.height>16000000) throw new Error();
      if (rawPixels.includes(source) && (image.width!==w||image.height!==h)) throw new Error();
      if (isFilm) image.flip();
      image.strip();
      if (rawPixels.includes(target)) image.depth=8;
      return image.write(target.toUpperCase(),out=>{
        if (!out.length||out.length>96*1024**2) throw new Error();
        if (target==='map') {
          const n=image.width*image.height,colors=out.length-n;
          if (colors<=0||colors>768||colors%3) throw new Error();
          return new Blob([out.subarray(0,colors),new Uint8Array(768-colors),out.subarray(colors)],{type:'application/octet-stream'});
        }
        return new Blob([out],{type:target==='png'?'image/png':'application/octet-stream'});
      });
    });
    self.postMessage({blob});
  } catch { self.postMessage({error:true}); }
};
