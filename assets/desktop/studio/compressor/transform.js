import {checkSize} from './limits.js';

// Runs in the compression worker. Leave the source untouched for later previews.
const kernels = ['triangle', 'catrom', 'mitchell', 'lanczos3'];
const maxHqxPixels = 16_000_000;
const pixels = ({data}) => new Uint32Array(data.buffer, data.byteOffset, data.length / 4);

function rotate(image, angle) {
  if (!angle) return image;
  if (![90,180,270].includes(angle)) throw new RangeError('Допустим поворот на 90°, 180° или 270°');
  const {width:w, height:h} = image;
  const result = angle === 180 ? new ImageData(w,h) : new ImageData(h,w);
  const from = pixels(image), to = pixels(result);
  if (angle === 180) {
    for (let i=0; i<from.length; i++) to[to.length-1-i] = from[i];
  } else {
    const step = angle === 90 ? h : -h;
    for (let y=0; y<h; y++) {
      let dst = angle === 90 ? h-1-y : (w-1)*h+y;
      for (let x=0; x<w; x++,dst+=step) to[dst] = from[y*w+x];
    }
  }
  return result;
}

// Both a centered crop and a letterbox are a row copy into a new RGBA buffer.
function center(image, width, height) {
  if (image.width === width && image.height === height) return image;
  const result = new ImageData(width,height);
  const from = image.data, to = result.data;
  const w = Math.min(image.width,width), h = Math.min(image.height,height);
  let src = Math.floor((image.height-h)/2)*image.width + Math.floor((image.width-w)/2);
  let dst = Math.floor((height-h)/2)*width + Math.floor((width-w)/2);
  for (let y=0; y<h; y++,src+=image.width,dst+=width) {
    to.set(from.subarray(src*4,(src+w)*4),dst*4);
  }
  return result;
}

function nearest(image, width, height) {
  const result = new ImageData(width,height);
  const from = pixels(image), to = pixels(result);
  const sx = Array.from({length:width}, (_,x)=>Math.floor((x+.5)*image.width/width));
  for (let y=0; y<height; y++) {
    const row = Math.floor((y+.5)*image.height/height)*image.width;
    for (let x=0; x<width; x++) to[y*width+x] = from[row+sx[x]];
  }
  return result;
}

function nativeResize(image, width, height, quality) {
  const src = new OffscreenCanvas(image.width,image.height);
  const dst = new OffscreenCanvas(width,height);
  try {
    src.getContext('2d').putImageData(image,0,0);
    const ctx = dst.getContext('2d');
    ctx.imageSmoothingQuality = quality;
    ctx.drawImage(src,0,0,width,height);
    return ctx.getImageData(0,0,width,height);
  } finally {
    src.width = dst.width = 0;
  }
}

// HQX only scales up by integer factors. Finish fractional sizes with Catmull–Rom.
async function hqx(image, width, height) {
  const ratio = Math.max(width/image.width, height/image.height);
  let factor = Math.min(4,Math.ceil(ratio));
  while (factor>1 && image.width*image.height*factor*factor>maxHqxPixels) factor--;
  if (factor<=1) return image;
  const codec = await import('./transform/squooshhqx.js');
  await codec.default();
  const out = codec.resize(pixels(image),image.width,image.height,factor);
  return new ImageData(new Uint8ClampedArray(out.buffer),image.width*factor,image.height*factor);
}

async function scale(image, width, height, {method='lanczos3',premultiply=true,linearRGB=true}) {
  if (image.width === width && image.height === height) return image;
  if (method === 'pixelated') return nearest(image,width,height);
  if (method.startsWith('browser-')) return nativeResize(image,width,height,method.slice(8));
  if (method === 'hqx') {
    image = await hqx(image,width,height);
    if (image.width === width && image.height === height) return image;
    method = 'catrom';
  }
  const kernel = kernels.indexOf(method);
  if (kernel < 0) throw new RangeError('Неизвестный метод масштабирования');
  // Limit the temporary buffer of the separable filter for extreme aspect ratios.
  if (width*image.height > Math.max(image.width*image.height,width*height,16_000_000)) {
    image = await scale(image,image.width,height,{method,premultiply,linearRGB});
  }
  const codec = await import('./transform/squoosh_resize.js');
  await codec.default();
  const rgba = new Uint8Array(image.data.buffer,image.data.byteOffset,image.data.length);
  const out = codec.resize(rgba,image.width,image.height,width,height,kernel,premultiply,linearRGB);
  return new ImageData(out,width,height);
}

async function resize(image, options) {
  const {width,height,fit='stretch'} = options;
  const fitWidth = image.width*height > width*image.height;
  if (fit === 'cover') {
    const w = fitWidth ? Math.max(1,Math.round(image.height*width/height)) : image.width;
    const h = fitWidth ? image.height : Math.max(1,Math.round(image.width*height/width));
    image = center(image,w,h);
  }
  if (fit === 'contain') {
    const w = fitWidth ? width : Math.max(1,Math.round(image.width*height/image.height));
    const h = fitWidth ? Math.max(1,Math.round(image.height*width/image.width)) : height;
    return scale(image,w,h,options);
  }
  return scale(image,width,height,options);
}

// With two colors and a transparent border, only one visible color is available.
function silhouette({width,height,data}) {
  const result = new ImageData(width,height);
  let r=0, g=0, b=0, sum=0;
  for (let i=0; i<data.length; i+=4) {
    const a=data[i+3];
    r+=data[i]*a; g+=data[i+1]*a; b+=data[i+2]*a; sum+=a;
  }
  if (!sum) return result;
  const color = new Uint8ClampedArray([r/sum,g/sum,b/sum,255]);
  const packed = new Uint32Array(color.buffer)[0], to = pixels(result);
  for (let i=0; i<to.length; i++) if (data[i*4+3]>=128) to[i] = packed;
  return result;
}

async function quantize(image, {colors=256,dither=1}, pad) {
  const {width,height,data} = image;
  if (!Number.isInteger(colors) || colors<2 || colors>256 || !Number.isFinite(dither) || dither<0 || dither>1) {
    throw new RangeError('Проверьте число цветов и силу сглаживания');
  }
  if (pad && --colors===1) return silhouette(image);
  const codec = await import('./transform/quantize.js');
  await codec.default();
  // quantizr returns a count, error metric, packed RGBA palette and one index per pixel.
  const source = new Uint8Array(data.buffer,data.byteOffset,data.length);
  const bytes = codec.dusrel_quantize(source,width,height,colors,dither);
  const count = new DataView(bytes.buffer,bytes.byteOffset).getUint32(0,true);
  const indices = bytes.subarray(8+count*4);
  if (!count || count>colors || indices.length !== width*height) throw new Error('Не удалось построить палитру');
  const palette = new Uint32Array(bytes.buffer,bytes.byteOffset+8,count);
  const result = new ImageData(width,height), to = pixels(result);
  for (let i=0; i<indices.length; i++) to[i] = palette[indices[i]];
  return result;
}

export async function transform(imageData, options={}) {
  checkSize(imageData.width,imageData.height);
  if (options.resize) checkSize(options.width,options.height);
  let image = rotate(imageData, options.rotation);
  if (options.resize) image = await resize(image,options);
  // A thin transparent gutter can vanish in an adaptive palette. Add it last.
  const pad = options.resize && (image.width!==options.width || image.height!==options.height);
  if (options.quantize && options.zx) {
    const {spectrum} = await import('./zx.js');
    // Keep the 8×8 grid aligned with the final image, including transparent borders.
    return spectrum(pad ? center(image,options.width,options.height) : image,options.dither);
  }
  if (options.quantize) image = await quantize(image,options,pad);
  return pad ? center(image,options.width,options.height) : image;
}
