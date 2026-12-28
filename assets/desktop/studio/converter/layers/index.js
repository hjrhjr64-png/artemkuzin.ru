import {check} from '../picture/limits.js';

const layered = ['psd','psb','ora','xcf'];
const extension = file => file.name.split('.').pop().toLowerCase();

async function task(payload,signal,progress,transfer=[]) {
  signal?.throwIfAborted();
  const worker = new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  let abort,timer;
  try {
    return await new Promise((resolve,reject)=>{
      abort = () => reject(new DOMException('Отменено','AbortError'));
      signal?.addEventListener('abort',abort,{once:true});
      // Large files can take longer. AbortSignal always stops this dedicated worker.
      if (!payload.images && !['psd','psb','ora'].includes(payload.source)) {
        timer=setTimeout(()=>reject(new Error('Слои слишком сложные для этого устройства.')),120000);
      }
      worker.onerror = worker.onmessageerror = () => reject(new Error('Не удалось запустить обработку слоёв.'));
      worker.onmessage = ({data})=>{
        if (data.error) reject(new Error(data.error));
        else if (data.progress) progress?.(data.progress);
        else resolve(data.result);
      };
      worker.postMessage(payload,transfer);
    });
  } finally {
    signal?.removeEventListener('abort',abort);
    clearTimeout(timer);
    worker.terminate();
  }
}

function validate(file) {
  if (!file?.size) throw new Error('В файле нет данных.');
  if (!['psd','psb','ora'].includes(extension(file)) && file.size>64*1024**2) throw new Error('Для работы со слоями выберите файлы до 64 МБ каждый.');
}

export async function convert(file,target,options,signal,progress) {
  validate(file);
  const source = options.source || extension(file);
  return task({file,source,target},signal,progress);
}

export async function combine(files,target,options,signal,progress) {
  if (!files.length || files.length>100) throw new Error('Выберите от 1 до 100 изображений.');
  const images=[],transfer=[];
  let area = 0;
  for (const file of files) {
    signal?.throwIfAborted();
    validate(file);
    const source = extension(file), name = file.name.replace(/\.[^.]+$/,'') || 'Слой';
    if (layered.includes(source)) images.push({file,source,name,embed:!!options.embed});
    else {
      const imageData = await options.readImage(file,source,signal);
      check(imageData.width,imageData.height);
      area += imageData.data.byteLength;
      if (area>192*1024**2) throw new Error('Слои слишком большие. Выберите меньше изображений.');
      transfer.push(imageData.data.buffer);
      images.push({imageData,name});
    }
    progress?.(.3*images.length/files.length);
  }
  return task({images,target},signal,n=>progress?.(.3+.7*n),transfer);
}
