import { selectPages } from '../docs/index.js';
import { presentation, check } from './package.js';
import { paint } from './paint.js';

// Preserve the visual result as a single canvas per page. Add selection/search
// only for horizontal runs painted onto this slide, never hidden notes.
async function pdfWriter(signal) {
  const pdf=await import('../docs/vendor/pdf-lib.js');
  const doc=await pdf.PDFDocument.create();
  let font,count=0;
  async function add(bytes,runs,canvas,width,height) {
    const image=await doc.embedPng(bytes);
    const page=doc.addPage([width,height]);
    page.drawImage(image,{width,height});
    await image.embed(); // Release the decoded RGBA buffer before opening the next slide.
    if (!runs.length) return;
    if (!font) {
      const {default:fontkit}=await import('../docs/vendor/fontkit.js');
      const response=await fetch(new URL('../docs/vendor/DejaVuSans.ttf',import.meta.url),{signal});
      check(response.ok,'Не удалось загрузить шрифт для текстового слоя.');
      doc.registerFontkit(fontkit);
      font=await doc.embedFont(await response.arrayBuffer(),{subset:true,features:{liga:false,clig:false}});
    }
    const ref=page.node.newFontDictionary(font.name,font.ref);
    page.pushOperators(pdf.pushGraphicsState(),pdf.beginText(),
      pdf.setTextRenderingMode(pdf.TextRenderingMode.Invisible),pdf.setFontAndSize(ref,1));
    for (const run of runs) {
      count+=run.text.length;
      check(count<=300000,'Слишком много текста. Выберите меньше слайдов.');
      const advance=font.widthOfTextAtSize(run.text,1);
      if (!advance) continue;
      const sx=width/canvas.width, sy=height/canvas.height;
      page.pushOperators(pdf.setTextMatrix(sx*run.width/advance,0,0,sy*run.size,sx*run.x,height-sy*run.y),
        pdf.showText(font.encodeText(run.text)));
    }
    page.pushOperators(pdf.endText(),pdf.popGraphicsState());
  }
  return {add,save:async()=>new Blob([await doc.save()],{type:'application/pdf'})};
}

export async function renderSlides(file,target,options,signal,progress) {
  const deck=presentation(new Uint8Array(await file.arrayBuffer()));
  const selected=selectPages(options.pages,deck.count);
  signal.throwIfAborted();
  const pdf=target==='pdf'?await pdfWriter(signal):null;
  const images=[];
  const scale=Math.min(2,4096/Math.max(deck.width,deck.height),Math.sqrt(10000000/(deck.width*deck.height)));
  let total=0;
  for (const [i,n] of selected.entries()) {
    signal.throwIfAborted();
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(deck.width*scale));
    canvas.height=Math.max(1,Math.round(deck.height*scale));
    try {
      const runs=await paint(deck,n,canvas,signal);
      signal.throwIfAborted();
      const mime=target==='jpg'?'image/jpeg':'image/png';
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,mime,(options.quality??90)/100));
      check(blob?.size && blob.type===mime,'Не удалось сохранить слайд.');
      total+=blob.size;
      check(total<=96*1024*1024,'Размер слайдов превысил 96 МБ. Уменьшите диапазон.');
      if (pdf) await pdf.add(await blob.arrayBuffer(),runs,canvas,deck.width,deck.height);
      else images.push({name:'Слайд '+String(n).padStart(String(deck.count).length,'0')+'.'+target,blob});
      progress(.04+.88*(i+1)/selected.length);
    } finally { canvas.width=canvas.height=0; }
  }
  signal.throwIfAborted();
  if (pdf) return pdf.save();
  if (images.length===1) return images[0].blob;
  const {zip}=await import('../zip.js');
  return {blob:await zip(images,signal),ext:'zip'};
}
