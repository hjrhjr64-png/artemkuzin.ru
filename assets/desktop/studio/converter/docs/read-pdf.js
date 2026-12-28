import {getDocument,GlobalWorkerOptions} from './vendor/pdf.js';
import {selectPages} from './index.js';

GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.js',import.meta.url).href;

// PDF stores positions, not rows. Merge adjacent text runs before grouping
// consecutive rows whose cell boundaries align on the left or on the right.
function textRuns(items,viewport) {
  const runs=[];
  for (const item of items) {
    if (!item.str?.trim()) continue;
    const [x,y]=viewport.convertToViewportPoint(item.transform[4],item.transform[5]);
    runs.push({x,y,right:x+item.width*viewport.scale,h:Math.max(item.height*viewport.scale,1),text:item.str});
  }
  return runs;
}

function textBlocks(runs) {
  runs.sort((a,b)=>a.y-b.y || a.x-b.x);
  const rows=[];
  for (const run of runs) {
    const row=rows.at(-1);
    if (!row || run.y-row.y>Math.max(1.5,row.h*.32)) rows.push({y:run.y,h:run.h,runs:[run]});
    else row.runs.push(run);
  }
  for (const row of rows) {
    const cells=row.cells=[];
    row.runs.sort((a,b)=>a.x-b.x);
    for (const run of row.runs) {
      const prev=cells.at(-1);
      const gap=prev ? run.x-prev.right : Infinity;
      if (!prev || gap>Math.max(8,row.h*1.12)) cells.push({...run});
      else {
        const space=gap>.12*row.h && !prev.text.endsWith(' ') && !run.text.startsWith(' ');
        prev.text+=(space?' ':'')+run.text;
        prev.right=Math.max(prev.right,run.right);
      }
    }
  }
  const aligned = (a,b) => a.cells.length===b.cells.length && a.cells.every((cell,i)=>{
    const other=b.cells[i];
    return Math.min(Math.abs(cell.x-other.x),Math.abs(cell.right-other.right),
      Math.abs(cell.x+cell.right-other.x-other.right)/2) < Math.max(6,a.h*.65);
  });
  const blocks=[];
  for (let i=0;i<rows.length;) {
    const row=rows[i];
    let j=i+1;
    if (row.cells.length>1 && row.cells.length<=16) {
      while (j<rows.length && rows[j].y-rows[j-1].y<Math.max(54,row.h*4) && aligned(row,rows[j])) j++;
    }
    const values = r => r.cells.map(cell=>cell.text.trim());
    if (j-i>1) blocks.push({rows:rows.slice(i,j).map(values)});
    else blocks.push({text:values(row).join('\t')});
    i=j;
  }
  return blocks;
}

async function withCanvas(page,signal,consume,scan=false) {
  const normal=page.getViewport({scale:1});
  if (!(normal.width>0 && normal.height>0)) throw new Error('В PDF повреждены размеры страницы.');
  const scale=Math.min(scan?3:2, 4096/Math.max(normal.width,normal.height), Math.sqrt(10000000/(normal.width*normal.height)));
  const viewport=page.getViewport({scale});
  const canvas=document.createElement('canvas');
  canvas.width=Math.ceil(viewport.width);
  canvas.height=Math.ceil(viewport.height);
  const task=page.render({canvas,viewport,background:'#fff'});
  const cancel=()=>task.cancel();
  signal.addEventListener('abort',cancel,{once:true});
  try {
    await task.promise;
    signal.throwIfAborted();
    return await consume(canvas,viewport,normal);
  } finally {
    signal.removeEventListener('abort',cancel);
    canvas.width=canvas.height=0;
  }
}

function renderPage(page,format,quality,signal) {
  return withCanvas(page,signal,async canvas=>{
    const mime=format==='jpg'?'image/jpeg':'image/png';
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,mime,(quality??85)/100));
    if (!blob?.size || blob.type!==mime) throw new Error('Не удалось сохранить страницу PDF. Попробуйте другой формат.');
    return blob;
  });
}

export async function readPDF(bytes,format,options,signal,progress,detectGrid=false) {
  signal.throwIfAborted();
  if (!new TextDecoder().decode(bytes.subarray(0,1024)).includes('%PDF-')) {
    throw new Error('Не удалось прочитать PDF. Проверьте формат файла.');
  }
  // PDF.js transfers the input buffer. Preserve a second copy only when
  // the output must keep original pages and their native text or graphics.
  const searchable=format==='searchable';
  const task=getDocument({
    data:searchable ? bytes.slice() : bytes, isEvalSupported:false, enableXfa:false, disableAutoFetch:true,
    wasmUrl:new URL('./vendor/',import.meta.url).href,
    useWorkerFetch:true, canvasMaxAreaInBytes:48000000, maxImageSize:32000000
  });
  let closing,scanner;
  const destroy=()=>closing??=task.destroy().catch(()=>{});
  signal.addEventListener('abort',destroy,{once:true});
  try {
    const pdf=await task.promise;
    const pages=selectPages(options.pages,pdf.numPages);
    const output=searchable ? await (await import('../ocr/searchable.js')).createDocument(bytes,signal) : null;
    const result=[];
    let total=0;
    for (const [index,n] of pages.entries()) {
      signal.throwIfAborted();
      const page=await pdf.getPage(n);
      try {
        signal.throwIfAborted();
        if (format && !searchable) {
          const blob=await renderPage(page,format,options.quality,signal);
          total+=blob.size;
          if (total>128*1024*1024) throw new Error('Размер изображений больше 128 МБ. Выберите меньше страниц.');
          result.push({name:'Страница '+String(n).padStart(String(pdf.numPages).length,'0')+'.'+format,blob});
        } else {
          const content=await page.getTextContent();
          const hasText=content.items.some(item=>item.str?.trim());
          if (options.ocr==='always' || (!hasText && options.ocr!=='off')) {
            scanner??=(await import('../ocr/index.js')).createScanner(options,signal);
            await withCanvas(page,signal,async (canvas,viewport,normal)=>{
              const {text,words,blocks}=await scanner.read(canvas,f=>progress(.95*(index+f)/pages.length),searchable);
              total+=text.length;
              if (!output) result.push(blocks);
              // A forced rescan replaces a faulty text layer instead of stacking two copies.
              else if (hasText && words.length) await output.addImage(canvas,words,normal.width,normal.height);
              else await output.copy(n,hasText ? null : words,viewport);
            },true);
          } else if (output) {
            if (!hasText) throw new Error('На странице нет текста. Включите распознавание сканов.');
            await output.copy(n);
          } else {
            total+=content.items.reduce((sum,item)=>sum+(item.str?.length || 0),0);
            if (content.items.length>100000) throw new Error('Слишком много текста на странице.');
            let grid;
            if (detectGrid && hasText && content.items.length>=4 && content.items.length<=16000 && !page.rotate) {
              try {
                const {readGrid}=await import('./grid.js');
                grid=await withCanvas(page,signal,(canvas,viewport)=>{
                  const match=readGrid(canvas,textRuns(content.items,viewport));
                  // Keep all non-table text on the original point scale.
                  if (match) for (const run of [...match.before,...match.after]) {
                    run.x/=viewport.scale;
                    run.y/=viewport.scale;
                    run.h/=viewport.scale;
                    run.right/=viewport.scale;
                  }
                  return match;
                });
              } catch {
                // A failed preview must never block native text extraction.
                signal.throwIfAborted();
              }
            }
            result.push(grid ? [...textBlocks(grid.before),grid.block,...textBlocks(grid.after)] :
              textBlocks(textRuns(content.items,page.getViewport({scale:1}))));
          }
          if (total>300000) throw new Error('Слишком много текста. Выберите меньше страниц.');
        }
        progress(.95*(index+1)/pages.length);
      } finally { page.cleanup(); }
    }
    signal.throwIfAborted();
    if (output) return await output.save();
    if (!format) return result;
    if (result.length===1) return result[0].blob;
    const {zip}=await import('../zip.js');
    return {blob:await zip(result,signal),ext:'zip'};
  } catch (error) {
    signal.throwIfAborted();
    if (error.name==='PasswordException') throw new Error('PDF защищён паролем. Выберите документ без защиты.');
    if (/[а-яё]/i.test(error.message)) throw error;
    throw new Error('Не удалось прочитать PDF. Проверьте, открывается ли документ.');
  } finally {
    scanner?.close();
    signal.removeEventListener('abort',destroy);
    await destroy();
  }
}
