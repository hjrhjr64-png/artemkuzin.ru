import {PDFDocument, beginText, endText, pushGraphicsState, popGraphicsState,
  setFontAndSize, setTextMatrix, setTextRenderingMode, showText, TextRenderingMode} from '../docs/vendor/pdf-lib.js';

async function embedFont(doc,signal) {
  const {default:fontkit}=await import('../docs/vendor/fontkit.js');
  const response=await fetch(new URL('../docs/vendor/DejaVuSans.ttf',import.meta.url),{signal});
  if (!response.ok) throw new Error('Не удалось загрузить шрифт для текстового слоя.');
  doc.registerFontkit(fontkit);
  return doc.embedFont(await response.arrayBuffer(),{subset:true,features:{liga:false,clig:false}});
}

export async function createDocument(bytes,signal) {
  signal.throwIfAborted();
  const doc=await PDFDocument.create();
  const original=bytes ? await PDFDocument.load(bytes) : null;
  let font, wordCount=0, imageSize=0, searchable=false;

  // PDF rendering mode 3 keeps the original scan visible. Map each word
  // through the actual PDF viewport, including page rotation and crop origin.
  async function layer(page,words,toPDF) {
    if (!words.length) return;
    if ((wordCount+=words.length)>60000) throw new Error('Слишком много слов. Выберите меньше страниц.');
    font??=await embedFont(doc,signal);
    signal.throwIfAborted();
    const ref=page.node.newFontDictionary(font.name,font.ref);
    page.pushOperators(pushGraphicsState(),beginText(),setTextRenderingMode(TextRenderingMode.Invisible),setFontAndSize(ref,1));
    for (const {text,x,y,width,height} of words) {
      const advance=font.widthOfTextAtSize(text,1);
      if (!advance) continue;
      const base=y+height*.92;
      const [a,b]=toPDF(x,base);
      const [c,d]=toPDF(x+width/advance,base);
      const [e,f]=toPDF(x,base-height*1.14);
      page.pushOperators(setTextMatrix(c-a,d-b,e-a,f-b,a,b),showText(font.encodeText(text)));
      searchable=true;
    }
    page.pushOperators(endText(),popGraphicsState());
  }

  return {
    async copy(n,words,viewport) {
      signal.throwIfAborted();
      const [page]=await doc.copyPages(original,[n-1]);
      doc.addPage(page);
      if (!words) searchable=true;
      else await layer(page,words,(x,y)=>viewport.convertToPdfPoint(x,y));
    },
    async addImage(canvas,words,width=canvas.width*.75,height=canvas.height*.75) {
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.93));
      if (!blob || (imageSize+=blob.size)>128*1024*1024) throw new Error('Не удалось собрать PDF. Выберите меньше страниц.');
      signal.throwIfAborted();
      const image=await doc.embedJpg(await blob.arrayBuffer());
      const page=doc.addPage([width,height]);
      page.drawImage(image,{width,height});
      await layer(page,words,(x,y)=>[x*width/canvas.width,height-y*height/canvas.height]);
    },
    async save() {
      signal.throwIfAborted();
      if (!searchable) throw new Error('Текст не найден. Проверьте язык и чёткость скана.');
      const data=await doc.save();
      signal.throwIfAborted();
      return {blob:new Blob([data],{type:'application/pdf'}),ext:'pdf'};
    }
  };
}
