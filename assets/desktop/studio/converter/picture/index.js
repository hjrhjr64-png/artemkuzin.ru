import {loadImage} from '../../compressor/files.js';

// No dedicated pool: closing a window or cancelling a row immediately stops
// synchronous tracing, decompression or a long-running third-party decoder.
export async function processPicture(payload, signal, progress) {
  signal?.throwIfAborted();
  const worker = new Worker(new URL('./worker.js', import.meta.url), {type:'module'});
  let abort, timer;
  try {
    return await new Promise((resolve,reject) => {
      abort = () => reject(new DOMException('Отменено','AbortError'));
      signal?.addEventListener('abort',abort,{once:true});
      if (!['psd','psb','ora'].includes(payload.source)) timer = setTimeout(()=>reject(new Error('Слишком сложное изображение. Уменьшите размер.')),payload.tiffPages?120000:60000);
      worker.onerror = worker.onmessageerror = () => reject(new Error('Не удалось запустить обработку изображения.'));
      worker.onmessage = ({data}) => {
        if (data.error) reject(new Error(data.error));
        else if (data.progress) progress?.(data.progress);
        else resolve(data.result);
      };
      worker.postMessage(payload);
    });
  } finally {
    signal?.removeEventListener('abort',abort);
    clearTimeout(timer);
    worker.terminate();
  }
}

export async function read(file,source,signal=new AbortController().signal,width=0) {
  if (!file?.size || (!['psd','psb','ora'].includes(source) && file.size>64*1024**2)) throw new Error('Выберите непустой файл до 64 МБ.');
  if (['ai','icns','svgz'].includes(source)) {
    const {designImage}=await import('./design.js');
    return designImage(file,source,signal);
  }
  if (source==='cur') return (await import('./extra.js')).readCursor(file,signal);
  if (source==='ico') {
    const header = new DataView(await file.slice(0,6).arrayBuffer());
    if (header.byteLength<6 || header.getUint32(0,true)!==65536 || !header.getUint16(4,true)) {
      throw new Error('Ошибка в заголовке ICO.');
    }
    return loadImage(file,signal);
  }
  return processPicture({file,source,width},signal);
}

export async function encode(pixels,target,options,signal,progress) {
  return processPicture({pixels,target,width:options.width,colors:options.colors},signal,progress);
}
