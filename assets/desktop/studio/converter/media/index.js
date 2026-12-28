export const stills={
  png:'png',jp2:'jpeg2000',j2k:'jpeg2000',jls:'jpegls',pcx:'pcx',sgi:'sgi',ras:'sunrast',pam:'pam',
  xbm:'xbm',xwd:'xwd',exr:'exr',hdr:'hdr',dpx:'dpx',pfm:'pfm'
};
const legacy=new Set('aaf sd2 avr cdda cvs cvsd cvu dvms fssd gsm gsrt hcom htk ima maud paf pvf sln smp sndr sndt sou txw vms vox wve'.split(' '));
const types = {
  swf:'application/x-shockwave-flash','mpeg-2':'video/mpeg',
  ...Object.fromEntries(Object.keys(stills).map(k=>[k,'image/'+k])),
  srt:'application/x-subrip',ass:'text/x-ssa',vtt:'text/vtt',
  nut:'video/x-nut',ogv:'video/ogg',asf:'video/x-ms-asf',eac3:'audio/eac3',
  tta:'audio/x-tta',w64:'audio/x-wav',voc:'audio/x-voc',sbc:'audio/sbc',sox:'audio/x-sox',
  mp3: 'audio/mpeg', wav: 'audio/wav', flac: 'audio/flac', m4a: 'audio/mp4',
  ogg: 'audio/ogg', opus: 'audio/ogg; codecs=opus',
  aac:'audio/aac', wma:'audio/x-ms-wma', aiff:'audio/aiff', ac3:'audio/ac3',
  mp2:'audio/mpeg', caf:'audio/x-caf', au:'audio/basic', wv:'audio/x-wavpack', mka:'audio/x-matroska',
  mkv:'video/x-matroska', mov:'video/quicktime', avi:'video/x-msvideo', wmv:'video/x-ms-wmv',
  flv:'video/x-flv', mpg:'video/mpeg', '3gp':'video/3gpp', ts:'video/mp2t',
  mp4: 'video/mp4', webm: 'video/webm', gif: 'image/gif'
};

// The static server may not cache WASM. Keep just the immutable engine blob
// between jobs in a batch, never the source files or the decoder's heap.
let cached, release;
async function engine(signal) {
  if (cached) return cached;
  try {
    const response = await fetch(new URL('./ffmpeg-core.wasm?v=0.13.0', import.meta.url), {signal});
    if (!response.ok) throw new Error();
    const blob = await response.blob();
    if (blob.size !== 34716119) throw new Error();
    cached = blob.slice(0, blob.size, 'application/wasm');
    return cached;
  } catch {
    signal?.throwIfAborted();
    throw new Error('Не удалось загрузить медиакодеки. Проверьте подключение и повторите попытку.');
  }
}

// Each run owns its worker, including all decoder state, mounted files and
// temporary output. Discarding it also interrupts synchronous WASM work.
export async function convert(file, target, options, signal, progress) {
  signal?.throwIfAborted();
  if (!file?.size) throw new Error('В файле нет данных.');
  if (legacy.has(options.source) || legacy.has(target)) {
    const sound=await import('../legacySound/index.js');
    return sound.convert(file,target,options,signal,progress,legacy.has(options.source),legacy.has(target),convert);
  }
  if (!Object.hasOwn(types, target)) throw new Error('Выберите другой формат.');
  const wasm = await engine(signal);
  signal?.throwIfAborted();
  clearTimeout(release);
  let worker, cancel;
  try {
    worker = new Worker(new URL('./worker.js', import.meta.url), {type:'module'});
    return await new Promise((resolve, reject) => {
      cancel = () => reject(new DOMException('Отменено', 'AbortError'));
      signal?.addEventListener('abort', cancel, {once:true});
      worker.onerror = worker.onmessageerror = () => reject(new Error('Не удалось запустить обработку медиа. Попробуйте ещё раз.'));
      worker.onmessage = ({data}) => {
        if (data.error) reject(new Error(data.error));
        else if (data.blob) resolve(data.blob);
        else progress?.(data.progress);
      };
      const {quality,bitrate,width,source,channels,rate,fps,sound} = options;
      worker.postMessage({wasm,file,target,quality,bitrate,width,channels,rate,fps,sound,
        compact:options.compact,type:types[target],source,readCodec:stills[source],writeCodec:stills[target]});
    });
  } finally {
    signal?.removeEventListener('abort', cancel);
    worker?.terminate();
    release = setTimeout(() => { cached = null; }, 30000);
  }
}
