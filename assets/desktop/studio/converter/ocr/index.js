import {scanBlocks} from './table.js';

// Keep the worker warm between pages, then release its entire WASM heap.
export function createScanner(options,signal) {
  let worker;
  function close() {
    worker?.terminate();
    worker=null;
  }
  async function read(canvas,progress,positions=false) {
    signal.throwIfAborted();
    const blob = await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if (!blob) throw new Error('Не удалось подготовить изображение для распознавания.');
    const bytes=await blob.arrayBuffer();
    signal.throwIfAborted();
    worker??=new Worker(new URL('./worker.js',import.meta.url));
    const result=await new Promise((resolve,reject)=>{
      let last=0;
      const abort=()=>{ close(); reject(signal.reason); };
      signal.addEventListener('abort',abort,{once:true});
      const finish=()=>{
        signal.removeEventListener('abort',abort);
        worker.onmessage=worker.onerror=null;
      };
      worker.onerror=()=>{
        finish();
        reject(new Error('Ошибка модуля распознавания. Попробуйте обновить браузер или уменьшить изображение.'));
      };
      worker.onmessage=({data})=>{
        if (data.progress!=null) {
          progress(last=Math.max(data.progress,last));
          return;
        }
        finish();
        if (data.error) reject(new Error(data.error));
        else resolve(data);
      };
      worker.postMessage({bytes,lang:options.lang,positions:positions || options.extractTables},[bytes]);
    });
    if (!positions) result.blocks=scanBlocks(result.text,result.words);
    return result;
  }
  return {read,close};
}

// Bound the working raster for large photographs while retaining a white background.
export async function scanPhoto(pixels,options,signal,progress,searchable) {
  const {width,height}=pixels;
  if (!(width>0 && height>0)) throw new Error('Не удалось прочитать изображение.');
  const scale=Math.min(1,4096/Math.max(width,height),Math.sqrt(10000000/(width*height)));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(width*scale));
  canvas.height=Math.max(1,Math.round(height*scale));
  const ctx=canvas.getContext('2d',{alpha:false});
  const scanner=createScanner(options,signal);
  try {
    const bitmap=await createImageBitmap(pixels);
    try {
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    } finally { bitmap.close(); }
    const {text,words,blocks}=await scanner.read(canvas,progress,searchable);
    if (!text) throw new Error('Текст не найден. Проверьте язык и чёткость изображения.');
    if (!searchable) return blocks;
    const {createDocument}=await import('./searchable.js');
    const pdf=await createDocument(null,signal);
    await pdf.addImage(canvas,words);
    return pdf.save();
  } finally {
    scanner.close();
    canvas.width=canvas.height=0;
  }
}
