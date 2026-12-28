import {readPackage,ensure} from './package.js';

export async function convert(file,target,options,signal=new AbortController().signal,progress=()=>{}) {
  signal.throwIfAborted();
  const excel=['xlsx','xlsm','xltx','xltm'].includes(options.source);
  ensure(file.size>0 && file.size<=(excel?5:32)*1024*1024,'Проверьте размер документа.');
  const pkg=await readPackage(file,signal);
  const model=excel ? (await import('./excel.js')).readSheet(pkg,Number(options.sheet || 1)) :
    (await import('./word.js')).readWord(pkg);
  model.assets=pkg.assets;
  ensure(model.body.length,'В документе нет доступного содержимого.');
  progress(.15);
  signal.throwIfAborted();
  if (!excel && ['html','odt','rtf'].includes(target)) {
    const {editable}=await import('./editable.js');
    const blob=editable(model,target);
    signal.throwIfAborted();
    return blob;
  }
  ensure(['pdf','jpg','png'].includes(target),'Формат недоступен в режиме сохранения оформления.');
  const {render}=await import('./render.js');
  const bytes=await render(model,signal,n=>progress(.15+(target==='pdf'?.83:.5)*n));
  if (target==='pdf') return new Blob([bytes],{type:'application/pdf'});
  const {readPDF}=await import('../docs/read-pdf.js');
  return readPDF(bytes,target,{quality:options.quality},signal,n=>progress(.65+.35*n));
}
