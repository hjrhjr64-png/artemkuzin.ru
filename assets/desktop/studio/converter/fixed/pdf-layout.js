import { getDocument, GlobalWorkerOptions, OPS, Util } from '../docs/vendor/pdf.js';
import { selectPages } from '../docs/index.js';
import { writePages } from './placement.js';

GlobalWorkerOptions.workerSrc = new URL('../docs/vendor/pdf.worker.js',import.meta.url).href;
const skipText=new Set([OPS.showText,OPS.showSpacedText,OPS.nextLineShowText,OPS.nextLineSetSpacingShowText]);

async function editableRuns(page,viewport) {
  const {items,styles}=await page.getTextContent();
  if (items.length>4000) throw new Error('Для этой страницы слишком много текстовых полей. Выберите режим изображения.');
  const runs=[];
  for (const item of items) {
    if (!item.str?.trim()) continue;
    const m=Util.transform(viewport.transform,item.transform);
    if (m[0]<=0 || Math.abs(m[1])>.05 || Math.abs(m[2])>.05 || styles[item.fontName]?.vertical) {
      throw new Error('Есть повёрнутый текст. Для этой страницы выберите режим изображения.');
    }
    const size=Math.hypot(m[2],m[3]);
    if (size<1 || size>500) throw new Error('Размер текста не поддерживается. Выберите режим изображения.');
    runs.push({text:item.str,x:m[4],y:m[5],size,width:item.width*viewport.scale,font:item.fontName});
  }
  if (!runs.length) throw new Error('Нет текстового слоя. Для сканов выберите редактируемый текст с OCR или страницу целиком.');
  // Get the display list before rendering, so paths and photos can be drawn without glyphs.
  const list=await page.getOperatorList();
  const paints=[], stack=[];
  let color='000000';
  // Preserve ordinary RGB text fills. Hidden OCR text would duplicate the scan.
  for (const [i,fn] of list.fnArray.entries()) {
    const args=list.argsArray[i];
    if (fn===OPS.save) stack.push(color);
    else if (fn===OPS.restore) color=stack.pop()||'000000';
    else if (fn===OPS.setFillRGBColor && /^#[0-9a-f]{6}$/i.test(args?.[0])) color=args[0].slice(1);
    else if (fn===OPS.setTextRenderingMode && args[0]>=3) {
      throw new Error('В PDF есть скрытый текст или маски. Выберите страницу целиком или простой текст.');
    } else if (skipText.has(fn)) {
      const glyphs=args?.[0];
      if (!Array.isArray(glyphs) || glyphs.some(g=>g?.unicode?.trim())) paints.push(color);
    }
  }
  if (!paints.length) throw new Error('Нельзя отделить текст от фона. Выберите режим изображения.');
  // PDF.js can merge neighboring draw operations into one extracted line.
  const uniform=paints.every(fill=>fill===paints[0]);
  runs.forEach((run,i)=>{ run.color=uniform ? paints[0] : paints.length===runs.length ? paints[i] : '000000'; });
  return {runs,filter:index=>!skipText.has(list.fnArray[index])};
}

async function snapshot(page,target,positioned,signal) {
  const normal=page.getViewport({scale:1});
  let {width,height}=normal;
  if (![width,height].every(x=>Number.isFinite(x)&&x>=10&&x<=14400)) {
    throw new Error('Размер страницы не поддерживается.');
  }
  const {runs=[],filter=null}=positioned ? await editableRuns(page,normal) : {};
  signal.throwIfAborted();
  const scale=Math.min(2.5,4200/Math.max(width,height),Math.sqrt(10000000/(width*height)));
  const viewport=page.getViewport({scale});
  const canvas=document.createElement('canvas');
  canvas.width=Math.ceil(viewport.width);
  canvas.height=Math.ceil(viewport.height);
  const render=page.render({canvas,viewport,background:'#fff',operationsFilter:filter});
  const cancel=()=>render.cancel();
  signal.addEventListener('abort',cancel,{once:true});
  try {
    await render.promise;
    signal.throwIfAborted();
    const measure=canvas.getContext('2d');
    for (const run of runs) {
      const font=page.commonObjs.has(run.font) ? page.commonObjs.get(run.font) : null;
      run.bold=!!font?.bold;
      run.italic=!!font?.italic;
      run.face=font?.fallbackName==='serif'?'Times New Roman':'Arial';
      measure.font=(run.bold?'bold ':'')+(run.italic?'italic ':'')+run.size+'px "'+run.face+'"';
      const advance=measure.measureText(run.text).width;
      run.stretch=advance ? Math.round(Math.max(60,Math.min(140,run.width/advance*100))) : 100;
    }
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if (!blob?.size) throw new Error('Не удалось отрисовать страницу. Попробуйте выбрать меньше страниц.');
    // Word supports a maximum paper size of 22 inches. Larger sheets scale uniformly.
    const factor=Math.min(1,(target==='docx'?1584:4032)/Math.max(width,height));
    return {width:width*factor,height:height*factor,runs,factor,blob};
  } finally {
    signal.removeEventListener('abort',cancel);
    canvas.width=canvas.height=0;
  }
}

export async function placePages(file,target,options,signal,progress) {
  const bytes=new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();
  if (!new TextDecoder().decode(bytes.subarray(0,1024)).includes('%PDF-')) throw new Error('Проверьте формат исходного PDF.');
  const task=getDocument({
    data:bytes, isEvalSupported:false, enableXfa:false, disableAutoFetch:true,
    wasmUrl:new URL('../docs/vendor/',import.meta.url).href, useWorkerFetch:true,
    canvasMaxAreaInBytes:48000000, maxImageSize:32000000
  });
  let closing;
  const destroy=()=>closing??=task.destroy().catch(()=>{});
  signal.addEventListener('abort',destroy,{once:true});
  const rendered=[];
  try {
    const pdf=await task.promise;
    const selected=selectPages(options.pages,pdf.numPages);
    let bytes=0, fields=0, characters=0;
    for (const index of selected) {
      signal.throwIfAborted();
      const page=await pdf.getPage(index);
      try {
        const image=await snapshot(page,target,target==='docx'&&options.layout==='positioned',signal);
        bytes+=image.blob.size;
        fields+=image.runs.length;
        characters+=image.runs.reduce((n,r)=>n+r.text.length,0);
        if (bytes>64*1024*1024 || fields>10000 || characters>300000) {
          throw new Error('Результат слишком большой. Уменьшите диапазон страниц.');
        }
        rendered.push(image);
        progress(.02+.79*rendered.length/selected.length);
      } finally { page.cleanup(); }
    }
  } finally {
    signal.removeEventListener('abort',destroy);
    await destroy();
  }
  signal.throwIfAborted();
  return writePages(rendered,target,signal,progress);
}
