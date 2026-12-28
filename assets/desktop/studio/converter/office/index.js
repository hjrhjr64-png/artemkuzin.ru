import { convert as convertDocument } from '../docs/index.js';

async function readFile(file, source, signal, settings, progress) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();
  const worker = new Worker(new URL('./read.js',import.meta.url),{type:'module'});
  let abort, timer;
  try {
    return await new Promise((resolve,reject)=>{
      abort = () => reject(signal.reason);
      signal.addEventListener('abort',abort,{once:true});
      timer = setTimeout(()=>reject(new Error('Чтение заняло слишком много времени. Разделите документ.')),source==='djvu'?120000:25000);
      worker.onerror=()=>reject(new Error('Не удалось запустить обработчик документов. Обновите страницу.'));
      worker.onmessage=({data})=>{
        if (typeof data.progress==='number') progress(.02+data.progress);
        else if (data.error) reject(new Error(data.error));
        else resolve(data.output || data.text);
      };
      worker.postMessage({bytes,source,settings},[bytes.buffer]);
    });
  } finally {
    worker.terminate();
    clearTimeout(timer);
    signal.removeEventListener('abort',abort);
  }
}

// Reuse the portfolio's readers, OCR, fonts, editable Word export and PDF page renderer.
export async function convert(file,target,options,signal=new AbortController().signal,progress=()=>{}) {
  signal.throwIfAborted();
  if (!file.size || file.size>32*1024*1024) throw new Error('Выберите непустой документ до 32 МБ.');
  const {source}=options;
  progress(0.02);
  let text;
  if (source==='pdf' || source==='docx') {
    const data=await convertDocument(file,'txt',options,signal,n=>progress(.02+n*.55));
    text=await data.text();
  } else {
    text=await readFile(file,source,signal,{target,pages:options.pages,quality:options.quality},progress);
    if (source==='djvu' && typeof text!=='string') {
      signal.throwIfAborted();
      progress(1);
      return text;
    }
  }
  signal.throwIfAborted();
  text=text.replace(/\r\n?/g,'\n').replace(/[\x00-\x08\x0b\x0e-\x1f\ufffe\uffff]/g,'').trim();
  if (!text) throw new Error('В документе нет доступного текста. Для сканов используйте PDF или изображение.');
  if (text.length>300000 || text.split('\f').length>200 || text.split('\n').length>15000) {
    throw new Error('Предел — 300 000 знаков, 15 000 строк и 200 страниц. Разделите документ.');
  }
  progress(.58);
  const input=new Blob([text],{type:'text/plain;charset=utf-8'});
  const render=target==='jpg' || target==='png';
  let output;
  if (target==='txt') output=input;
  else if (target==='pdf' || target==='docx' || render) {
    output=await convertDocument(input,render?'pdf':target,{source:'txt'},signal,n=>progress(.58+n*(render ? .17 : .4)));
    signal.throwIfAborted();
    if (render) output=await convertDocument(output,target,{source:'pdf',quality:options.quality,ocr:'off'},signal,n=>progress(.75+n*.24));
  } else {
    const {exportText}=await import('./write.js');
    signal.throwIfAborted();
    output=await exportText(text,target,file.name || 'Документ',signal,n=>progress(.58+n*.4));
  }
  signal.throwIfAborted();
  progress(1);
  return output;
}
