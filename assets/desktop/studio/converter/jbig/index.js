// Exchange complete monochrome image files with an isolated converter process.
const limit='Допустимо до 16 Мп и 16 384 пикселей по каждой стороне.';
const invalid='Поддерживается однобитное изображение JBIG1 (T.82) без дополнительных цветовых плоскостей.';
function dimensions(width,height) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width<1 || height<1 ||
    width>16384 || height>16384 || width*height>16000000) throw new Error(limit);
}

async function convertFile(input,signal) {
  signal.throwIfAborted();
  const worker=new Worker(new URL('./tool/worker.js',import.meta.url),{type:'module'});
  let timer,abort;
  try {
    return await new Promise((resolve,reject)=>{
      abort=()=>reject(signal.reason);
      signal.addEventListener('abort',abort,{once:true});
      timer=setTimeout(()=>reject(new Error('Превышено время обработки JBIG.')),20000);
      worker.onerror=()=>reject(new Error('Не удалось запустить обработчик JBIG.'));
      worker.onmessage=({data})=>data?resolve(data):reject(new Error(invalid));
      worker.postMessage(input);
    });
  } finally {
    worker.terminate();
    signal.removeEventListener('abort',abort);
    clearTimeout(timer);
  }
}

export async function decode(file,signal=new AbortController().signal) {
  signal.throwIfAborted();
  if (file.size<22 || file.size>16777216) throw new Error('Проверьте размер JBIG. Максимум 16 МБ.');
  const header=new DataView(await file.slice(0,20).arrayBuffer());
  if (header.getUint8(0)!==0 || header.getUint8(2)!==1) throw new Error(invalid);
  const w=header.getUint32(4),h=header.getUint32(8),stride=Math.ceil(w/8);
  dimensions(w,h);
  const filePBM=await convertFile(file,signal);
  const bytes=new Uint8Array(await filePBM.arrayBuffer());
  signal.throwIfAborted();
  const prefix='P4\n'+w+' '+h+'\n';
  if (bytes.length!==prefix.length+stride*h || new TextDecoder().decode(bytes.subarray(0,prefix.length))!==prefix) {
    throw new Error(invalid);
  }
  const pixels=new ImageData(w,h);
  for (let y=0,d=0;y<h;y++) {
    const row=prefix.length+y*stride;
    for (let x=0;x<w;x++,d+=4) {
      const value=bytes[row+(x>>3)]&(128>>(x&7)) ? 0 : 255;
      pixels.data[d]=pixels.data[d+1]=pixels.data[d+2]=value;
      pixels.data[d+3]=255;
    }
  }
  return pixels;
}

export async function encode(pixels,signal=new AbortController().signal) {
  signal.throwIfAborted();
  const {width:w,height:h,data}=pixels;
  dimensions(w,h);
  if (data.length!==w*h*4) throw new Error('Проверьте пиксели изображения.');
  const stride=Math.ceil(w/8),bytes=new Uint8Array(stride*h);
  // Composite alpha over white and threshold luminance. PBM uses 1 for ink.
  for (let y=0,i=0;y<h;y++) {
    for (let x=0;x<w;x++,i+=4) {
      const shade=(54*data[i]+183*data[i+1]+19*data[i+2])/256;
      if ((255-shade)*data[i+3]>127*255) bytes[y*stride+(x>>3)]|=128>>(x&7);
    }
  }
  const pbm=new Blob(['P4\n'+w+' '+h+'\n',bytes],{type:'image/x-portable-bitmap'});
  return convertFile(pbm,signal);
}
