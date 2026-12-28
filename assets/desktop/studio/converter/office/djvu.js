import init,{WasmDocument} from './readers/djvu_rs.js';
import {selectPages} from '../docs/index.js';

const fail=message=>{throw new Error(message);};

// Decode from a supplied byte array in the disposable worker. Do not resolve
// indirect page names or annotations against any local or remote location.
export async function djvu(bytes,{target,pages,quality}) {
  if (String.fromCharCode(...bytes.subarray(0,8))!=='AT&TFORM') fail('Проверьте содержимое DjVu.');
  if (String.fromCharCode(...bytes.subarray(12,20))==='DJVMDIRM' && !(bytes[24]&128)) {
    fail('DjVu с внешними страницами не поддерживается. Нужен единый файл со всеми страницами.');
  }
  await init();
  const book=WasmDocument.from_bytes(bytes);
  const pictures=['jpg','png','pdf'].includes(target);
  const output=[],type=target==='png'?'image/png':'image/jpeg';
  const pdf=target==='pdf'?await (await import('../docs/vendor/pdf-lib.js')).PDFDocument.create():null;
  let total=0;
  try {
    const order=selectPages(pages,book.page_count());
    for (const [index,n] of order.entries()) {
      const page=book.page(n-1);
      try {
        if (!pictures) {
          const value=(page.text() || '').replace(/[\x0b\x0c\x1c-\x1f]/g,'\n').trim();
          if (!value) fail('На странице '+n+' нет текста DjVu. Выберите PDF или изображение для последующего распознавания.');
          if ((total+=value.length)>300000) fail('Выберите меньше страниц DjVu. В тексте больше 300 000 знаков.');
          output.push(value);
        } else {
          const native=page.dpi(),width=page.width_at(native),height=page.height_at(native);
          if (!native || !width || !height || width*height>40000000) fail('Слишком крупная страница DjVu.');
          const dpi=Math.floor(Math.min(native,160,4096*native/Math.max(width,height),native*Math.sqrt(8500000/(width*height))));
          if (dpi<10) fail('Проверьте разрешение страницы DjVu.');
          const w=page.width_at(dpi),h=page.height_at(dpi);
          const canvas=new OffscreenCanvas(w,h);
          const image=new ImageData(new Uint8ClampedArray(page.render(dpi)),w,h);
          canvas.getContext('2d').putImageData(image,0,0);
          const blob=await canvas.convertToBlob({type,quality:Math.max(.15,Math.min(1,(quality || 88)/100))});
          canvas.width=canvas.height=0;
          if ((total+=blob.size)>96*1024*1024) fail('Выберите меньше страниц. Результат больше 96 МБ.');
          if (pdf) {
            const img=await pdf.embedJpg(await blob.arrayBuffer());
            const scale=72/dpi,p=pdf.addPage([w*scale,h*scale]);
            p.drawImage(img,{width:p.getWidth(),height:p.getHeight()});
          } else output.push({name:'Страница '+String(n).padStart(3,'0')+'.'+target,blob});
        }
      } finally {page.free();}
      self.postMessage({progress:(pictures ? .93 : .55)*(index+1)/order.length});
    }
    if (!pictures) return {text:output.join('\f')};
    if (pdf) return {output:new Blob([await pdf.save()],{type:'application/pdf'})};
    if (output.length===1) return {output:output[0].blob};
    const {zip}=await import('../zip.js');
    return {output:{blob:await zip(output,new AbortController().signal),ext:'zip'}};
  } finally {book.free();}
}
