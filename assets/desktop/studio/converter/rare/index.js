import {legacyOutputs,rawPixels} from '../formats.js';
import {checkSize} from '../../compressor/limits.js';
import {loadImage} from '../../compressor/files.js';

export function postscript(file,source,signal) {
  signal.throwIfAborted();
  const worker=new Worker(new URL('./ps/render.js',import.meta.url));
  return new Promise((resolve,reject)=>{
    const cancel=()=>close(null,signal.reason);
    const timer=setTimeout(()=>close(),60000);
    function close(blob,error) {
      worker.terminate();clearTimeout(timer);
      signal.removeEventListener('abort',cancel);
      if (blob?.size) resolve(blob);
      else reject(error||new Error('Не удалось прочитать PostScript. Проверьте версию файла и шрифты.'));
    }
    signal.addEventListener('abort',cancel,{once:true});
    worker.onmessage=({data})=>close(data.pdf);
    worker.onerror=()=>close();
    worker.postMessage({file,source});
  });
}
export async function readVector(file,source,signal) {
  const blob=await postscript(file,source,signal);
  const {convert}=await import('../docs/index.js');
  const png=await convert(blob,'png',{source:'pdf',pages:'1'},signal);
  return loadImage(png,signal);
}

export async function camera(file,signal,half=false) {
  const {default:LibRaw}=await import('./raw/index.js');
  signal.throwIfAborted();
  const raw=new LibRaw();
  const stop=()=>raw.dispose();
  const timer=setTimeout(stop,90000);
  signal.addEventListener('abort',stop,{once:true});
  raw.worker.onerror=stop;
  try {
    await raw.open(new Uint8Array(await file.arrayBuffer()),{outputBps:8,outputColor:1,useCameraWb:true,halfSize:half});
    const meta=await raw.metadata(false);
    if (meta.width*meta.height>32000000 && !half) {
      stop();
      return camera(file,signal,true);
    }
    const {width,height,colors,data}=await raw.imageData();
    checkSize(width,height);
    if (colors!==3 || data.length!==width*height*colors) throw new Error();
    const pixels=new ImageData(width,height);
    for(let i=0,j=0;i<data.length;i+=3,j+=4) {
      pixels.data[j]=data[i];pixels.data[j+1]=data[i+1];pixels.data[j+2]=data[i+2];pixels.data[j+3]=255;
    }
    return pixels;
  } catch {
    signal.throwIfAborted();
    throw new Error('Не удалось проявить RAW. Проверьте модель камеры, сжатие и размер снимка.');
  } finally {clearTimeout(timer);signal.removeEventListener('abort',stop);stop();}
}

export async function encode(pixels,target,width,signal,progress) {
  const {transform}=await import('../../compressor/transform.js');
  const {convert}=await import('../media/index.js');
  const scale=width?Math.min(1,width/pixels.width):1;
  const w=Math.round(pixels.width*scale),h=Math.max(1,Math.round(pixels.height*scale));
  if (['pal','uyvy','yuv'].includes(target)&&(w%2||target==='yuv'&&h%2)) throw new Error('Для этого потока выберите чётную ширину и высоту.');
  if (target==='rgf'&&Math.max(w,h)>255) throw new Error('Для RGF уменьшите обе стороны до 255 пикселей.');
  if (w*h>16000000) throw new Error('Уменьшите ширину. Для этого формата доступно до 16 Мп.');
  const image=await transform(pixels,{resize:scale<1,width:w,height:h});
  if (target==='jbg'||target==='jbig') return (await import('../jbig/index.js')).encode(image,signal);
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  canvas.getContext('2d').putImageData(image,0,0);
  const png=await new Promise(resolve=>canvas.toBlob(resolve));
  canvas.width=canvas.height=0;
  signal.throwIfAborted();
  if (legacyOutputs.includes(target)) return raster(png,'png',target,signal);
  return convert(png,target,{source:'png'},signal,progress);
}

export function raster(file,source,target,signal,{inputWidth,inputHeight}={}) {
  signal.throwIfAborted();
  if (rawPixels.includes(source)) {
    const w=inputWidth,h=inputHeight;
    if (!w||!h||w*h>16000000) throw new Error('Укажите размеры исходника до 16 Мп в настройках.');
    const length={rgb:3,rgba:4,rgbo:4,yuv:1.5,pal:2,uyvy:2}[source];
    if (length&&file.size!==w*h*length) throw new Error('Размер файла не совпадает с заданными шириной и высотой.');
    if (['pal','uyvy','yuv'].includes(source)&&(w%2||source==='yuv'&&h%2)) throw new Error('Для этого потока нужны чётные размеры.');
  }
  const worker=new Worker(new URL('./raster/worker.js',import.meta.url),{type:'module'});
  return new Promise((resolve,reject)=>{
    const cancel=()=>close(null,signal.reason);
    const timer=setTimeout(()=>close(),60000);
    function close(blob,error) {
      worker.terminate();clearTimeout(timer);
      signal.removeEventListener('abort',cancel);
      if (blob?.size) resolve(blob);
      else reject(error||new Error('Не удалось преобразовать изображение. Проверьте вариант формата и размер до 16 Мп.'));
    }
    signal.addEventListener('abort',cancel,{once:true});
    worker.onmessage=({data})=>close(data.blob);
    worker.onerror=()=>close();
    worker.postMessage({file,source,target,inputWidth,inputHeight});
  });
}
