import {checkSize} from './limits.js';

// Worker-only, single-thread builds. No remote module resolution or cross-origin
// isolation required. See codecs/licenses.txt for upstream versions and notices.
const codecs = new Map([
  ['jpeg', ['mozjpeg_enc', 'mozjpeg_dec', {
    quality:75, baseline:false, arithmetic:false, progressive:true, optimize_coding:true, smoothing:0,
    color_space:3, quant_table:3, trellis_multipass:false, trellis_opt_zero:false, trellis_opt_table:false,
    trellis_loops:1, auto_subsample:true, chroma_subsample:2, separate_chroma_quality:false, chroma_quality:75
  }]],
  ['webp', ['webp_enc', 'webp_dec', {
    quality:75, target_size:0, target_PSNR:0, method:4, sns_strength:50, filter_strength:60,
    filter_sharpness:0, filter_type:1, partitions:0, segments:4, pass:1, show_compressed:0,
    preprocessing:0, autofilter:0, partition_limit:0, alpha_compression:1, alpha_filtering:1,
    alpha_quality:100, lossless:0, exact:0, image_hint:0, emulate_jpeg_size:0, thread_level:0,
    low_memory:0, near_lossless:100, use_delta_palette:0, use_sharp_yuv:0
  }]],
  ['avif', ['avif_enc', 'avif_dec', {
    quality:50, qualityAlpha:-1, denoiseLevel:0, tileColsLog2:0, tileRowsLog2:0, speed:6,
    subsample:1, chromaDeltaQ:false, sharpness:0, tune:0, enableSharpYUV:false, bitDepth:8, lossless:false
  }]],
  ['jxl', ['jxl_enc', 'jxl_dec', {
    effort:7, quality:75, progressive:false, epf:-1, lossyPalette:false, decodingSpeedTier:0,
    photonNoiseIso:0, lossyModular:false, lossless:false
  }]],
  ['wp2', ['wp2_enc', 'wp2_dec', {
    quality:75, alpha_quality:75, effort:5, pass:1, sns:50, uv_mode:3, csp_type:0,
    error_diffusion:0, use_random_matrix:false, lossless:false
  }]],
  ['oxipng', ['squoosh_oxipng', 'squoosh_png', {level:2, interlace:false, optimiseAlpha:false}]],
  ['qoi', ['qoi_enc', 'qoi_dec', {}]]
]);

// One worker handles one side and format at a time. Reuse its two modules
// until the app releases the worker on cancellation, format change or close.
const loaded = new Map();
async function load(format, index) {
  const name = codecs.get(format)?.[index];
  if (!name) throw new Error('Этот формат не поддерживается.');
  if (loaded.has(name)) return loaded.get(name);
  try {
    const module = await import('./codecs/' + name + '.js');
    let api;
    if (format === 'oxipng') { await module.default(); api=module; }
    else api=await module.default({noInitialRun:true});
    loaded.set(name,api);
    return api;
  } catch (error) {
    throw new Error('Не удалось загрузить кодек. Проверьте подключение и повторите попытку.', {cause:error});
  }
}

function settings(format, options) {
  const defaults = codecs.get(format)[2];
  const values = {...defaults};
  for (const key of Object.keys(defaults)) {
    if (options[key] == null) continue;
    values[key] = typeof defaults[key] === 'boolean' ? Boolean(options[key]) : Number(options[key]);
  }
  // The MozJPEG build does not provide arithmetic coding.
  if (format === 'jpeg') values.arithmetic = false;
  if (format === 'avif') {
    // All pixels reaching this module use 8-bit RGBA.
    values.bitDepth = 8;
    if (values.lossless) Object.assign(values, {quality:100, qualityAlpha:-1, subsample:3, denoiseLevel:0});
    // libaom rejects delta quantisation at its maximum quality.
    if (values.quality === 100) values.chromaDeltaQ = false;
    if (values.subsample !== 1) values.enableSharpYUV = false;
  }
  if (format === 'jxl' && values.lossless) {
    Object.assign(values, {quality:100, lossyPalette:false, lossyModular:false, photonNoiseIso:0});
  }
  if (format === 'wp2' && values.lossless) Object.assign(values, {quality:100, alpha_quality:100});
  return values;
}

export async function encode(imageData, format, options = {}) {
  const {data, width, height} = imageData;
  if (!(data instanceof Uint8ClampedArray) || width * height * 4 !== data.length || !data.length) {
    throw new Error('Некорректные данные изображения.');
  }
  if (format === 'webp' && Math.max(width, height) > 16383) {
    throw new Error('Для WebP уменьшите длинную сторону до 16 383 пикселей.');
  }
  const codec = await load(format, 0);
  const values = settings(format, options);
  let bytes;
  if (format === 'oxipng') {
    bytes = codec.optimise_raw(data, width, height, values.level, values.interlace, values.optimiseAlpha);
  } else {
    const pixels = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    bytes = format === 'qoi' ? codec.encode(pixels, width, height) : codec.encode(pixels, width, height, values);
  }
  if (!bytes?.byteLength) throw new Error('Кодек не смог обработать изображение. Попробуйте уменьшить размер.');
  return bytes.byteLength === bytes.buffer.byteLength ? bytes.buffer : bytes.slice().buffer;
}

export async function decode(buffer, format) {
  const bytes = new Uint8Array(buffer);
  // Reject oversized fixed-header images before asking WASM to allocate pixels.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (format === 'qoi') checkSize(view.getUint32(4), view.getUint32(8));
  if (format === 'oxipng') checkSize(view.getUint32(16), view.getUint32(20));
  if (format === 'wp2') {
    // WebP 2 stores two 14-bit dimensions minus one after its 3-byte magic.
    const dims = view.getUint32(3, true);
    checkSize(1 + (dims & 0x3fff), 1 + ((dims >>> 14) & 0x3fff));
  }
  const codec = await load(format, 1);
  let result;
  if (format === 'jpeg') result = codec.decode(bytes, false);
  else if (format === 'avif') result = codec.decode(bytes, 8);
  else result = codec.decode(bytes);
  if (!result?.data?.byteLength) throw new Error('Не удалось прочитать изображение.');
  return result;
}
