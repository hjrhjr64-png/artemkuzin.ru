import {transform} from '../../compressor/transform.js';
import {check} from './limits.js';
import {decodeRaster,encodeRaster} from './raster.js';

async function convert({pixels,target,width,colors}) {
  const vector = ['svg','svgz','eps','dxf'].includes(target);
  const limit = vector || target==='icns' ? 1024 : ['ico','cur'].includes(target) ? 256 : Infinity;
  const factor = Math.min(1,limit/Math.max(pixels.width,pixels.height),width>0 ? width/pixels.width : 1);
  const w = Math.max(1,Math.round(pixels.width*factor)), h = Math.max(1,Math.round(pixels.height*factor));
  check(w,h);
  const image = await transform(pixels,{resize:factor<1,width:w,height:h});
  self.postMessage({progress:0.48});
  if (vector) {
    const {trace} = await import('./trace.js');
    return trace(image,target,Math.max(2,Math.min(32,Math.round(colors)||8)));
  }
  if (target==='icns') return (await import('./design.js')).macIcon(image);
  return encodeRaster(image,target);
}

self.onmessage = async ({data}) => {
  try {
    if (data.file && ['psd','psb'].includes(data.source)) {
      const {preview}=await import('../layers/composite.js');
      const result=preview(data.file,data.source,data.width,n=>self.postMessage({progress:n}));
      if (result) { self.postMessage({result},[result.data.buffer]);return; }
    }
    if (data.tiffPages) {
      const {convertPages}=await import('./multipage.js');
      const result=await convertPages(data,n=>self.postMessage({progress:n}));
      self.postMessage({result});
      return;
    }
    const result = data.file ? await decodeRaster(await data.file.arrayBuffer(),data.source) : await convert(data);
    self.postMessage({result}, result.data ? [result.data.buffer] : []);
  } catch (e) {
    const fallback = data.file ? 'Не удалось прочитать изображение. Проверьте формат и содержимое файла.' :
      'Не удалось преобразовать изображение. Уменьшите размер или выберите другой формат.';
    self.postMessage({error:/[а-яё]/i.test(e.message) ? e.message : fallback});
  }
};
