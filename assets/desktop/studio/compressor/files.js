import {checkSize} from './limits.js';

// Idle encoders stay warm for repeated adjustments. Cancel a busy encoder
// immediately instead of queuing stale previews behind an expensive job.
export function release(slot) {
  slot.worker?.terminate();
  slot.worker=null;
}
export function job(data,slot) {
  const worker = slot?.worker || new Worker(new URL('./worker.js', import.meta.url), {type:'module'});
  if (slot) slot.worker=worker;
  let rejectJob;
  const result = new Promise((resolve, reject) => {
    rejectJob = reject;
    worker.onmessage = ({data}) => data.error ? reject(new Error(data.error)) : resolve(data);
    worker.onerror = () => reject(new Error('Не удалось запустить обработку. Откройте файл заново.'));
    worker.postMessage(data);
  }).catch(error => {
    if (slot?.worker===worker) release(slot);
    throw error;
  }).finally(() => {
    worker.onmessage=worker.onerror=null;
    if (!slot) worker.terminate();
  });
  return {result, cancel() {
    if (slot) release(slot); else worker.terminate();
    rejectJob(new DOMException('Отменено', 'AbortError'));
  }};
}

function sniff(bytes, name) {
  const ascii = String.fromCharCode(...bytes);
  const is = (...header) => header.every((b,i) => bytes[i] === b);
  if (ascii.startsWith('qoif')) return 'qoi';
  if (is(0xff,0x0a) || ascii.slice(4,8) === 'JXL ') return 'jxl';
  if (is(0xf4,0xff,0x6f) || /\.wp2$/i.test(name)) return 'wp2';
  if (ascii.slice(4,8) === 'ftyp' && /avi[fs]/.test(ascii)) return 'avif';
  if (ascii.slice(8,12) === 'WEBP') return 'webp';
  if (is(0xff,0xd8)) return 'jpeg';
  if (is(137,80,78,71)) return 'oxipng';
}

export async function loadImage(file, signal, onVector) {
  if (!file?.size) throw new Error('Файл пуст. Выберите другое изображение.');
  if (file.size > 64*1024*1024) throw new Error('Выберите файл до 64 МБ.');
  const bytes = new Uint8Array(await file.slice(0, 80).arrayBuffer());
  const format = sniff(bytes, file.name);
  // SVG is always rendered as an isolated image, never inserted into the page.
  const svg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
  const src = URL.createObjectURL(svg ? new Blob([file], {type:'image/svg+xml'}) : file);
  const img = new Image();
  try {
    img.src = src;
    try {
      await img.decode();
    } catch {
      if (!format || signal.aborted) throw new Error('Не удалось открыть файл. Выберите изображение в поддерживаемом формате.');
      const task = job({input:file, format});
      signal.addEventListener('abort', task.cancel, {once:true});
      try { return (await task.result).image; }
      finally { signal.removeEventListener('abort', task.cancel); }
    }
    const w = img.naturalWidth, h = img.naturalHeight;
    checkSize(w,h);
    if (svg) onVector?.(img);
    return rasterize(img,w,h);
  } finally { URL.revokeObjectURL(src); }
}

// Draw from the vector source at the requested resolution.
export function rasterize(img,w,h,fit='stretch') {
    checkSize(w,h);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext('2d');
    let dx=w,dy=h;
    if (fit!=='stretch') {
      const ratio=(fit==='cover'?Math.max:Math.min)(w/img.naturalWidth,h/img.naturalHeight);
      dx=Math.round(img.naturalWidth*ratio);
      dy=Math.round(img.naturalHeight*ratio);
    }
    context.drawImage(img, Math.round((w-dx)/2), Math.round((h-dy)/2), dx, dy);
    const image = context.getImageData(0, 0, w, h);
    canvas.width = 0;
    return image;
}

export function save(blob, name) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function fileSize(bytes) {
  const power = bytes >= 1048576 ? 2 : bytes >= 1024 ? 1 : 0;
  return (bytes / (1024 ** power)).toLocaleString('ru-RU', {maximumFractionDigits:power===2?2:1}) +
    ' ' + ['Б', 'КБ', 'МБ'][power];
}
