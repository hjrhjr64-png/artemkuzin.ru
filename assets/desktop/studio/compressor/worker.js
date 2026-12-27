import {checkSize} from './limits.js';
import {transform} from './transform.js';

async function read(blob) {
  const img = await createImageBitmap(blob);
  try {
    checkSize(img.width, img.height);
    const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d');
    ctx.drawImage(img, 0, 0);
    return ctx.getImageData(0, 0, img.width, img.height);
  } finally { img.close(); }
}

function matte(image, color) {
  const rgb = [1,3,5].map(i => parseInt(color.slice(i, i + 2), 16));
  const data = image.data;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] === 255) continue;
    const alpha = data[i] / 255;
    for (let c = 0; c < 3; c++) {
      data[i-3+c] = data[i-3+c] * alpha + rgb[c] * (1 - alpha);
    }
    data[i] = 255;
  }
}

async function convert(source, options) {
  const {format, mime, background, quality} = options;
  const image = await transform(source, {...options,method:options.kernel});
  if (mime === 'image/jpeg') matte(image, background);
  if (format.startsWith('browser-')) {
    const canvas = new OffscreenCanvas(image.width, image.height);
    canvas.getContext('2d').putImageData(image, 0, 0);
    const blob = await canvas.convertToBlob({type:mime, quality:quality/100});
    if (blob.type !== mime) throw new Error('Браузер не поддерживает этот формат. Выберите другой.');
    return {blob, image:await read(blob)};
  }
  const {encode, decode} = await import('./codecs.js');
  const bytes = await encode(image, format, options);
  if (!bytes?.byteLength) throw new Error('Кодировщик вернул пустой файл.');
  // Compare decoded output pixels, including compression artefacts.
  const blob = new Blob([bytes], {type:mime});
  const preview = await decode(bytes, format);
  if (preview.width !== image.width || preview.height !== image.height) {
    throw new Error('Не удалось проверить результат сжатия.');
  }
  return {blob, image:preview};
}

self.onmessage = async ({data}) => {
  try {
    let result;
    if (data.input) {
      const {decode} = await import('./codecs.js');
      result = {image:await decode(await data.input.arrayBuffer(), data.format)};
    } else {
      result = await convert(data.source, data.options);
    }
    checkSize(result.image.width, result.image.height);
    self.postMessage(result, [result.image.data.buffer]);
  } catch (error) {
    const detail = error?.message || '';
    self.postMessage({error:/[а-яё]/i.test(detail) ? detail :
      data.input ? 'Не удалось прочитать изображение.' : 'Сжатие не удалось. Попробуйте уменьшить размер или сменить формат.'});
  }
};
