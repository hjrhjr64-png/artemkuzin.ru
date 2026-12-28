import {PDFDocument,PDFRawStream,PDFName,PDFDict,PDFArray,decodePDFRawStream} from './docs/vendor/pdf-lib.js';
import {unzlibSync,zlibSync} from './fflate.js';

const key=PDFName.of;
const value=(dict,name)=>dict.lookup(key(name));
const profiles={1:[2500,.86],2:[1700,.7],3:[1100,.46]};

// Keep page drawing commands, text, bookmarks and links. Only replace individual opaque
// image objects whose dictionary, channel layout and compression we can interpret.
function paeth(a,b,c) {
  const p=a+b-c, left=Math.abs(p-a),up=Math.abs(p-b),diag=Math.abs(p-c);
  return left<=up && left<=diag ? a : up<=diag ? b : c;
}

function raster(bytes,w,h,channels,filter,parms) {
  const stride=w*channels,size=stride*h;
  let predictor=1;
  if (parms) {
    if (filter!=='/FlateDecode' || !(parms instanceof PDFDict)) return;
    const param=(name,fallback)=>value(parms,name)?.asNumber()??fallback;
    predictor=param('Predictor',1);
    if (predictor!==1 && (param('BitsPerComponent',8)!==8 || param('Colors',1)!==channels ||
        param('Columns',1)!==w || ![2,10,11,12,13,14,15].includes(predictor))) return;
  }
  const length=size+(predictor>=10?h:0);
  if (filter==='/FlateDecode') bytes=unzlibSync(bytes,{out:new Uint8Array(length+1)});
  if (bytes.length!==length) return;
  // Reverse 8-bit TIFF/PNG row filters in place. Values wrap to the low byte.
  if (predictor>1) {
    let src=0,dst=0;
    for (let row=0;row<h;row++) {
      const mode=predictor===2?1:bytes[src++];
      if (mode>4) return;
      for (let i=0;i<stride;i++,dst++) {
        const a=i>=channels?bytes[dst-channels]:0, b=row?bytes[dst-stride]:0;
        const c=row&&i>=channels?bytes[dst-stride-channels]:0;
        bytes[dst]=bytes[src++]+(mode===0?0:mode===1?a:mode===2?b:mode===3?(a+b)>>1:paeth(a,b,c));
      }
    }
  }
  const data=new ImageData(w,h);
  for (let i=0,j=0;i<size;i+=channels,j+=4) {
    data.data[j]=bytes[i];
    data.data[j+1]=bytes[i+(channels===1?0:1)];
    data.data[j+2]=bytes[i+channels-1];
    data.data[j+3]=255;
  }
  return data;
}

async function shrink(context,stream,[limit,quality]) {
  const d=stream.dict;
  if (String(value(d,'Subtype'))!=='/Image' || stream.contents.length<4096 ||
      ['Decode','ImageMask','SMask','Mask','Alternates','F','OPI'].some(k=>d.has(key(k)))) return;
  const parms=value(d,'DecodeParms');
  const space=String(value(d,'ColorSpace')), spec=value(d,'Filter');
  const filters=spec instanceof PDFArray?spec.asArray().map(String):spec?[String(spec)]:[];
  if (parms && (spec instanceof PDFArray || String(spec)!=='/FlateDecode')) return;
  let bytes=stream.contents;
  if (filters[0]==='/ASCII85Decode') {
    filters.shift();
    const decoded=decodePDFRawStream(context.stream(bytes,{Filter:'ASCII85Decode'})).decode();
    bytes=decoded;
  }
  if (filters.length>1) return;
  const filter=filters[0];
  if (!['/DeviceRGB','/DeviceGray'].includes(space) || String(value(d,'BitsPerComponent'))!=='8' ||
      ![undefined,'/DCTDecode','/FlateDecode'].includes(filter)) return;
  const w=value(d,'Width')?.asNumber(), h=value(d,'Height')?.asNumber();
  if (![w,h].every(n=>Number.isSafeInteger(n)&&n>0&&n<=16384) || w*h>16000000) return;
  const scale=Math.min(1,limit/Math.max(w,h)), width=Math.max(1,Math.round(w*scale)), height=Math.max(1,Math.round(h*scale));
  const image=filter==='/DCTDecode' ?
    new Blob([bytes],{type:'image/jpeg'}) : raster(bytes,w,h,space==='/DeviceGray'?1:3,filter,parms);
  if (!image) return;
  const bitmap=await createImageBitmap(image,{imageOrientation:'none'});
  const canvas=document.createElement('canvas');
  try {
    if (bitmap.width!==w || bitmap.height!==h) return;
    canvas.width=width;
    canvas.height=height;
    const ctx=canvas.getContext('2d',{alpha:false});
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(bitmap,0,0,width,height);
    const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
    if (jpeg?.type!=='image/jpeg' || jpeg.size+128>=bytes.length) {
      // Removing an ASCII wrapper alone is lossless and often saves 20% on line art.
      if (bytes===stream.contents || bytes.length>=stream.contents.length) return;
      const dict=d.clone(context);
      if (filter) dict.set(key('Filter'),key(filter.slice(1)));
      else dict.delete(key('Filter'));
      return PDFRawStream.of(dict,bytes);
    }
    const dict=d.clone(context);
    dict.delete(key('DecodeParms'));
    for (const [k,v] of Object.entries({Filter:'DCTDecode',ColorSpace:'DeviceRGB',Width:width,Height:height})) {
      dict.set(key(k),context.obj(v));
    }
    return PDFRawStream.of(dict,new Uint8Array(await jpeg.arrayBuffer()));
  } finally { bitmap.close(); canvas.width=canvas.height=0; }
}

export async function compress(file,level,signal,progress) {
  let pdf;
  try { pdf=await PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false}); }
  catch { throw new Error('Не удалось открыть PDF. Проверьте файл и защиту паролем.'); }
  signal.throwIfAborted();
  const entries=pdf.context.enumerateIndirectObjects();
  if (pdf.getPageCount()>200) throw new Error('Для сжатия выберите PDF до 200 страниц.');
  if (entries.some(([,obj])=>obj instanceof PDFDict && obj.has(key('ByteRange')))) {
    throw new Error('Изменение нарушит электронную подпись. Выберите неподписанный PDF.');
  }
  const streams=entries.filter(([,obj])=>obj instanceof PDFRawStream);
  const masks=new Set(),commands=new Set();
  for (const page of pdf.getPages()) {
    const content=page.node.Contents();
    for (const part of content instanceof PDFArray?content.asArray():[content]) {
      if (part) commands.add(pdf.context.lookup(part));
    }
  }
  for (const [,obj] of streams) {
    for (const name of ['SMask','Mask']) if (obj.dict.has(key(name))) masks.add(obj.dict.get(key(name)));
  }
  for (const [i,[ref,obj]] of streams.entries()) {
    signal.throwIfAborted();
    progress(.1+.8*i/streams.length);
    if (masks.has(ref)) continue;
    let next;
    // Leave unrecognised or damaged objects as they were.
    try {
      if (commands.has(obj) && obj.contents.length>200 && obj.dict.keys().every(k=>String(k)==='/Length')) {
        const bytes=zlibSync(obj.contents);
        if (bytes.length+24<obj.contents.length) next=pdf.context.stream(bytes,{Filter:'FlateDecode'});
      } else next=await shrink(pdf.context,obj,profiles[level]||profiles[2]);
    } catch { continue; }
    if (next) pdf.context.assign(ref,next);
    if (i%30===0) await new Promise(resolve=>setTimeout(resolve,0));
  }
  signal.throwIfAborted();
  const data=await pdf.save({useObjectStreams:true,updateFieldAppearances:false});
  if (data.length>=file.size) throw new Error(level===3?
    'Уменьшить этот PDF без потери содержимого не удалось. Сохраните исходный файл.':
    'Этот PDF не стал меньше. Попробуйте более сильное сжатие.');
  progress(1);
  return {blob:new Blob([data],{type:'application/pdf'}),ext:'pdf'};
}
