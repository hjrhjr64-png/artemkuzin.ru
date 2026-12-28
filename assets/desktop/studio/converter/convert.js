import {job, loadImage, rasterize} from '../compressor/files.js';
import {checkSize} from '../compressor/limits.js';
import {settings,drawings,graphs,directSVG,legacyImages,legacyOutputs,pictureInputs,pictureOutputs,postscript,rareImages,cameras,layoutEngine,officeExtra,isLayerJob} from './formats.js';

async function drawing(file,source,signal) {
  if (drawings.includes(source)) return (await import('./vectors/index.js')).svg(file,source,signal);
  if (graphs.includes(source)) return (await import('./graph/index.js')).svg(file,signal);
  return (await import('./cad/index.js')).svg(file,signal);
}
async function readImage(file,source,signal,options={}) {
  if (source==='jbg'||source==='jbig') return (await import('./jbig/index.js')).decode(file,signal);
  if (legacyImages.includes(source)) return loadImage(await (await import('./rare/index.js')).raster(file,source,'png',signal,options),signal);
  if (directSVG(source)) return loadImage(await drawing(file,source,signal),signal);
  if (cameras.includes(source)) return (await import('./rare/index.js')).camera(file,signal);
  if (postscript.includes(source)||source==='ai'&&(await file.slice(0,128).text()).includes('%!PS')) {
    return (await import('./rare/index.js')).readVector(file,source,signal);
  }
  if (rareImages.includes(source)) {
    const {convert}=await import('./media/index.js');
    const blob=await convert(file,'png',{source},signal,()=>{});
    return loadImage(blob,signal);
  }
  if (pictureInputs.includes(source)) return (await import('./picture/index.js')).read(file,source,signal,options.width);
  if (source!=='heic' && source!=='heif') return loadImage(file, signal);
  const {heicTo} = await import('./heic-to.js');
  signal.throwIfAborted();
  let bitmap;
  try {
    bitmap = await heicTo({blob:file,type:'bitmap'});
    checkSize(bitmap.width,bitmap.height);
    return rasterize(bitmap,bitmap.width,bitmap.height);
  } catch {
    throw new Error('Не удалось декодировать HEIC. Проверьте формат и размер фото.');
  } finally { bitmap?.close(); }
}

async function encodeImage(row, signal, progress) {
  const {file,source,target,quality,width,level} = row;
  const pixels = await readImage(file,source,signal,row);
  signal.throwIfAborted();
  const step=n=>progress(.12+.88*n);
  progress(.12);
  if (settings(row).lang) {
    const {convertImage}=await import('./docs/index.js');
    return convertImage(pixels,target,row,signal,step);
  }
  if (rareImages.includes(target)||legacyOutputs.includes(target)) {
    return (await import('./rare/index.js')).encode(pixels,target,width,signal,step);
  }
  if (pictureOutputs.includes(target)) {
    const {encode}=await import('./picture/index.js');
    return encode(pixels,target,row,signal,step);
  }
  const type = target==='pdf' ? 'jpg' : target;
  const format = type==='jpg' ? 'jpeg' : type==='png' ? 'oxipng' : type;
  const options = {format, mime:'image/'+(type==='jpg'?'jpeg':type), quality, level,
    resize:width>0 && width<pixels.width, width, background:'#ffffff',
    height:Math.max(1,Math.round(pixels.height*width/pixels.width))};
  const task = job({source:pixels,options});
  signal.addEventListener('abort',task.cancel,{once:true});
  try { return (await task.result).blob; }
  finally { signal.removeEventListener('abort',task.cancel); }
}

// Copy individual pages, keeping text selectable. Never flatten a source PDF to JPEG.
export async function makePDF(rows, signal, progress) {
  const {PDFDocument} = await import('./docs/vendor/pdf-lib.js');
  const {selectPages} = await import('./docs/index.js');
  const pdf = await PDFDocument.create();
  for (const [i,row] of rows.entries()) {
    signal.throwIfAborted();
    if (['tif','tiff'].includes(row.source)) {
      const tiff=await import('./picture/multipage.js');
      const data=await tiff.convert(row.file,'pdf',row,signal,n=>progress((i+n)/rows.length));
      const input=await PDFDocument.load(await data.arrayBuffer());
      if (input.getPageCount()+pdf.getPageCount()>200) throw new Error('В одном PDF может быть до 200 страниц.');
      for (const page of await pdf.copyPages(input,input.getPageIndices())) pdf.addPage(page);
    } else if (row.source==='pdf') {
      let input;
      try { input=await PDFDocument.load(await row.file.arrayBuffer()); }
      catch { throw new Error('Не удалось открыть PDF. Проверьте файл и защиту паролем.'); }
      const pages=selectPages(row.pages,input.getPageCount());
      if (pages.length+pdf.getPageCount()>200) throw new Error('За один раз можно объединить до 200 страниц.');
      for (const page of await pdf.copyPages(input,pages.map(n=>n-1))) pdf.addPage(page);
    } else {
      const blob = await encodeImage({...row,target:'pdf'},signal,part=>progress((i+part)/rows.length));
      const image = await pdf.embedJpg(await blob.arrayBuffer());
      const size=image.scale(Math.min(.75,14400/Math.max(image.width,image.height)));
      pdf.addPage([size.width,size.height]).drawImage(image,size);
    }
    progress((i+1)/rows.length*.95);
  }
  signal.throwIfAborted();
  return new Blob([await pdf.save()],{type:'application/pdf'});
}

export async function makeLayers(rows,signal,progress,embed=false) {
  const {combine}=await import('./layers/index.js');
  const inputs=new Map(rows.map(row=>[row.file,row]));
  return combine(rows.map(r=>r.file),'psd',{embed,readImage:(file,source,signal)=>readImage(file,source,signal,inputs.get(file))},signal,progress);
}

export async function run(row, signal, progress) {
  const {group,file,source,target,quality,pages,sheet,bitrate,ocr,lang,archiveLevel}=row;
  const options={group,source,layout:row.layout,channels:row.channels,rate:row.rate,fps:row.fps,sound:row.sound,width:settings(row).width?row.width:0,quality,pages,sheet,bitrate,ocr,lang,archiveLevel};
  let result;
  const layout=layoutEngine(source,target);
  if (directSVG(source)&&target==='svg') {
    result=await drawing(file,source,signal);
  } else if (['tif','tiff'].includes(source)&&['pdf','pages'].includes(target)) {
    result=await (await import('./picture/multipage.js')).convert(file,target,options,signal,progress);
  } else if (isLayerJob(source,target)) {
    result=await (await import('./layers/index.js')).convert(file,target,options,signal,progress);
  } else if (postscript.includes(source)&&target==='pdf' || source==='ai'&&target==='pdf'&&(await file.slice(0,128).text()).includes('%!PS')) {
    result=await (await import('./rare/index.js')).postscript(file,source,signal);
  } else if (layout&&(row.layout!=='text'||group==='sheets'&&target!=='pdf')) {
    const engine=layout==='fidelity'?await import('./fidelity/index.js'):await import('./fixed/index.js');
    result=await engine.convert(file,target,options,signal,progress);
  } else if (officeExtra.includes(source)) {
    result=await (await import('./fixed/index.js')).convert(file,target,{...options,layout:'text'},signal,progress);
  } else if (target==='compress') {
    const {compress}=await import('./compress-pdf.js');
    result=await compress(file,row.compression,signal,progress);
  } else if (target==='pdf' && (source==='pdf'||group==='image')) result=await makePDF([row],signal,progress);
  else if (group==='image') result=await encodeImage(row,signal,progress);
  else {
    if (['xltx','xltm'].includes(source)) options.source='xlsm';
    if (source==='ots') options.source='ods';
    if (source==='xlt') options.source='xls';
    const native=source==='pdf' && ['docx','jpg','png','txt','searchable','xlsx','csv'].includes(target) ||
      source==='docx' && ['txt','pdf','xlsx','csv'].includes(target) || source==='txt' && ['docx','pdf'].includes(target);
    const engine=native ? await import('./docs/index.js') :
      group==='sheets' ? await import('./sheets/index.js') :
      group==='fonts'||group==='archive' ? await import('./worker-task.js') :
      ['audio','video','subtitles'].includes(group) ? await import('./media/index.js') : await import('./office/index.js');
    result=await engine.convert(file,target,options,signal,progress);
  }
  signal.throwIfAborted();
  const {blob,ext}=result instanceof Blob ? {blob:result,ext:target} : result;
  if (!blob?.size) throw new Error('Файл не создан. Попробуйте выбрать другой формат.');
  const stem=file.name.slice(0,-(source==='ufo'&&/\.ufo\.zip$/i.test(file.name)?8:source.length+1)) || 'Файл';
  const suffix=target==='compress'?'-compressed':target==='searchable'?'-ocr':ext===source?'-converted':'';
  return {blob,name:stem+suffix+'.'+ext};
}
