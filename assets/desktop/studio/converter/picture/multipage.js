import {selectPages} from '../docs/index.js';
import {readTiff} from './raster.js';
import {check} from './limits.js';
import {encode} from '../../compressor/codecs.js';
import {transform} from '../../compressor/transform.js';

export async function convert(file,target,options={},signal,progress) {
  if (!file?.size || file.size>64*1024**2) throw new Error('Для TIFF выберите файл до 64 МБ.');
  if (target!=='pdf' && target!=='pages') throw new Error('Выберите PDF или страницы в ZIP.');
  const {processPicture}=await import('./index.js');
  const {pages,width,quality}=options;
  return processPicture({file,tiffPages:true,target,pages,width,quality},signal,progress);
}

// Inspect the linked IFDs before readTiff isolates and decodes each one.
// Thumbnails, transparency masks and EXIF subdirectories are not pages.
function directories(input) {
  const view=new DataView(input),le=view.getUint16(0)===0x4949;
  const invalid=()=>{ throw new Error('Повреждена таблица страниц TIFF.'); };
  if ((!le && view.getUint16(0)!==0x4d4d) || view.getUint16(2,le)!==42) invalid();
  const result=[],seen=new Set();
  let total=0;
  for (let offset=view.getUint32(4,le);offset;) {
    if (offset<8 || offset+2>view.byteLength || seen.has(offset)) invalid();
    seen.add(offset);
    const entries=view.getUint16(offset,le),end=offset+2+entries*12;
    if (!entries || entries>4096 || end+4>view.byteLength) invalid();
    total+=entries;
    if (seen.size>2048 || total>100000) throw new Error('Слишком много каталогов TIFF.');
    const tags=new Map();
    for(let i=offset+2;i<end;i+=12) {
      const tag=view.getUint16(i,le),type=view.getUint16(i+2,le);
      if (view.getUint32(i+4,le)!==1) continue;
      if (type===3) tags.set(tag,view.getUint16(i+8,le));
      if (type===4) tags.set(tag,view.getUint32(i+8,le));
      if (type===5 && (tag===282 || tag===283)) {
        const pos=view.getUint32(i+8,le);
        if (pos+8<=view.byteLength) tags.set(tag,view.getUint32(pos,le)/view.getUint32(pos+4,le));
      }
    }
    if (!(tags.get(254)&5) && tags.get(255)!==2 && tags.get(262)!==4) {
      const unit=tags.get(296)??2;
      const dpi=(tags.get(282)||tags.get(283))*(unit===3?2.54:unit===2?1:0);
      result.push({offset,width:tags.get(256),height:tags.get(257),orientation:tags.get(274)??1,
        dpi:dpi>=12 && dpi<=9600?dpi:96});
    }
    offset=view.getUint32(end,le);
  }
  if (!result.length) invalid();
  return result;
}

function oriented(image,orientation) {
  if (orientation<=1 || orientation>8) return image;
  const {width:w,height:h}=image,swap=orientation>=5;
  const out=new ImageData(swap?h:w,swap?w:h);
  const from=new Uint32Array(image.data.buffer),to=new Uint32Array(out.data.buffer);
  const flipX=[2,3,7,8].includes(orientation),flipY=[3,4,6,7].includes(orientation);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const u=flipX?w-1-x:x,v=flipY?h-1-y:y;
    to[swap?u*h+v:v*w+u]=from[y*w+x];
  }
  return out;
}

function whiteBackground({data}) {
  for (let i=3;i<data.length;i+=4) if (data[i]!==255) {
    for(let j=i-3;j<i;j++) data[j]=255-(255-data[j])*data[i]/255;
    data[i]=255;
  }
}

// Worker only. Keep at most one decoded TIFF page between encoder calls.
export async function convertPages({file,target,pages,width,quality},progress) {
  const input=await file.arrayBuffer();
  const all=directories(input);
  let selected;
  try { selected=selectPages(pages,all.length); }
  catch(e) { throw new Error(e.message.replace('PDF','TIFF')); }
  let area=0,bytes=0;
  for (const n of selected) {
    const {width:w,height:h}=all[n-1];
    check(w,h);
    area+=w*h;
    if (area>120000000) throw new Error('Выберите меньше страниц TIFF. Общий предел — 120 Мп.');
  }
  const doc=target==='pdf'?await (await import('../docs/vendor/pdf-lib.js')).PDFDocument.create():null;
  const files={};
  for (const [i,n] of selected.entries()) {
    const info=all[n-1];
    let image=oriented(await readTiff(input,info.offset),info.orientation);
    const w=image.width,h=image.height;
    if (width>0 && width<w) {
      image=await transform(image,{resize:true,width,height:Math.max(1,Math.round(h*width/w))});
    }
    if (doc) whiteBackground(image);
    const encoded=await encode(image,doc?'jpeg':'oxipng',{quality:Math.min(100,Math.max(1,quality||85)),level:0});
    bytes+=encoded.byteLength;
    if (bytes>96*1024**2) throw new Error('Результат больше 96 МБ. Уменьшите ширину или выберите меньше страниц.');
    if (doc) {
      const img=await doc.embedJpg(encoded);
      const scale=Math.min(72/info.dpi,14400/Math.max(w,h));
      const size={width:w*scale,height:h*scale};
      doc.addPage([size.width,size.height]).drawImage(img,size);
    } else files['page-'+String(n).padStart(4,'0')+'.png']=new Uint8Array(encoded);
    progress(.93*(i+1)/selected.length);
  }
  if (doc) return new Blob([await doc.save()],{type:'application/pdf'});
  const {zipSync}=await import('../fflate.js');
  return {blob:new Blob([zipSync(files,{level:0})],{type:'application/zip'}),ext:'zip'};
}
