import {Source} from './photoshop.js';
import {checkSize} from '../../compressor/limits.js';

function unpack(input,out) {
  let i=0,x=0;
  while (i<input.length && x<out.length) {
    const code=input[i++];
    if (code===128) continue;
    const run=code>128?257-code:code+1;
    if (x+run>out.length || i+(code>128?1:run)>input.length) break;
    if (code>128) out.fill(input[i++],x,x+run);
    else {out.set(input.subarray(i,i+run),x);i+=run;}
    x+=run;
  }
  if (x!==out.length) throw new Error('В PSD повреждена строка сводного изображения.');
  return out;
}

// Large ordinary RGB files do not need a full layer decode or a contiguous
// input buffer. Read the merged preview, sampling at the requested width.
export function preview(file,source,requested,progress) {
  const src=new Source(file);
  const {width:w,height:h,depth,channels,mode,composite,psb,data}=src.header(source);
  const code=src.num(composite,2),large=w*h>16000000 || Math.max(w,h)>16384;
  if (!large && file.size<=w*h*8+8388608) return;
  if (depth!==8 || mode!==3 || channels<3 || code>1) {
    if (!large) return;
    throw new Error('Для этого большого макета выберите PSD или PSB. Быстрый просмотр доступен для RGB, 8 бит, без сжатия или RLE.');
  }
  const scale=requested>0?Math.min(requested/w,1):1;
  const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
  try { checkSize(width,height); }
  catch {
    const max=Math.floor(w*Math.min(16384/Math.max(w,h),Math.sqrt(31900000/(w*h))));
    throw new Error('Для картинки задайте ширину до '+max+' px в настройках. Форматы PSD и PSB сохраняют весь холст.');
  }
  const lengthSize=psb?8:4;
  const alpha=channels>=4 && data+lengthSize+2<=composite && src.num(data,lengthSize)>0 && src.num(data+lengthSize,2)>32767;
  // Leave spot channels, named alpha channels and uncommon layouts to ag-psd.
  if (!large && channels>3 && !alpha) return;
  const stride=code?(psb?4:2):0;
  let table=composite+2,pos=table+stride*channels*h;
  if (pos>file.size || (!code && pos+w*h*channels>file.size)) throw new Error('В PSD нет полного сводного изображения.');
  const result=new ImageData(width,height),pixels=result.data,row=new Uint8Array(w);
  let page,base=0;
  // Reuse a small page for contiguous rows, including compressed input.
  function read(at,n) {
    if (n>2*w+32 || at+n>file.size) throw new Error('Повреждены данные сводного изображения.');
    if (!page || at<base || at+n>base+page.length) {
      base=at;
      page=new Uint8Array(src.bytes(at,Math.min(file.size-at,1048576)));
    }
    return page.subarray(at-base,at-base+n);
  }
  for (let c=0;c<(alpha?4:3);c++) {
    let y=0;
    for (let j=0;j<h;j++) {
      const n=stride?src.num(table,stride):w;
      table+=stride;
      if (j===Math.floor((y+.5)*h/height)) {
        const bytes=read(pos,n);
        const line=code?unpack(bytes,row):bytes;
        for (let x=0,k=(y*width)*4+c;x<width;x++,k+=4) {
          pixels[k]=line[Math.floor((x+.5)*w/width)];
          if (c===0) pixels[k+3]=255;
        }
        y++;
      }
      pos+=n;
    }
    if (y!==height || pos>file.size) throw new Error('Отсутствуют строки сводного изображения.');
    progress?.((c+1)/4);
  }
  if (alpha) {
    // Photoshop stores merged RGB with a white matte.
    for (let k=0;k<pixels.length;k+=4) {
      const a=pixels[k+3];
      if (a && a<255) for (let i=k;i<k+3;i++) pixels[i]=255-(255-pixels[i])*255/a;
    }
  }
  return result;
}
