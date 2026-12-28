const maxCharacters = 300000;
const maxPages = 200;
const scanOptions = (options,target)=>({...options,extractTables:['docx','xlsx','csv'].includes(target)});

export function selectPages(range, count) {
  if (range?.length>2000) throw new Error('Сократите список страниц. Можно использовать диапазоны, например 1–8.');
  const pages = new Set();
  const invalid = () => { throw new Error('Проверьте диапазон. В PDF страниц: ' + count + '.'); };
  for (const part of (range?.trim() || '1-' + count).split(',')) {
    const match = part.trim().match(/^(\d+)(?:\s*[-–—]\s*(\d+))?$/);
    if (!match) invalid();
    const start = Number(match[1]), end = Number(match[2] || match[1]);
    if (start < 1 || start > end || end > count) invalid();
    for (let i=start; i<=end; i++) {
      pages.add(i);
      if (pages.size > maxPages) throw new Error('Выберите до 200 страниц за один раз.');
    }
  }
  return [...pages];
}

function fromText(file) {
  let text;
  const utf16 = file[0]===255 && file[1]===254 ? 'utf-16le' : file[0]===254 && file[1]===255 ? 'utf-16be' : '';
  try {
    text = new TextDecoder(utf16 || 'utf-8', {fatal:true}).decode(file);
  } catch {
    text = new TextDecoder('windows-1251').decode(file);
  }
  if (/[\u0000-\u0008\u000b\u000e-\u001f]/u.test(text)) throw new Error('Проверьте кодировку файла. Подходит обычный текст в UTF-8.');
  if (text.length > maxCharacters) throw new Error('В тексте больше 300 000 знаков. Разделите его на части.');
  const pages = text.replace(/\r\n?/g, '\n').split('\f');
  if (pages.length>maxPages) throw new Error('Слишком много страниц. Разделите документ на части.');
  let lines=0;
  return pages.map(page=>{
    const parts=page.split('\n');
    lines+=parts.length;
    if (lines>15000) throw new Error('В тексте больше 15 000 строк. Разделите документ на части.');
    return parts.map(text=>({text}));
  });
}

function plainText(pages) {
  return pages.map(blocks => blocks.map(block => block.rows ?
    block.rows.map(row => row.join('\t')).join('\n') : block.text
  ).join('\n')).join('\n\f\n');
}

// Pages contain paragraphs {text} or editable tables {rows: string[][]}.
export async function convert(file, target, options, signal = new AbortController().signal, progress = ()=>{}) {
  const source = options.source;
  signal.throwIfAborted();
  if (!file.size) throw new Error('Файл пуст. Выберите другой документ.');
  if (source==='txt' && file.size > 1200004) throw new Error('В тексте больше 300 000 знаков. Разделите его на части.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();
  let pages;
  if (source==='pdf') {
    const {readPDF} = await import('./read-pdf.js');
    const images = target==='jpg' || target==='png' || target==='searchable';
    const result = await readPDF(bytes, images ? target : null, scanOptions(options,target), signal, progress, target==='docx');
    if (images) return result;
    pages = result;
  } else if (source==='docx') {
    const {readWord} = await import('./word.js');
    pages = readWord(bytes);
  } else if (source==='txt') pages = fromText(bytes);
  else throw new Error('Неизвестный формат документа.');
  return exportText(pages,target,signal,progress,options);
}

export async function convertImage(pixels,target,options,signal = new AbortController().signal,progress = ()=>{}) {
  signal.throwIfAborted();
  const {scanPhoto}=await import('../ocr/index.js');
  const result=await scanPhoto(pixels,scanOptions(options,target),signal,progress,target==='searchable');
  if (target==='searchable') return result;
  return exportText([result],target,signal,progress,options);
}

async function exportText(pages,target,signal,progress,options) {
  signal.throwIfAborted();
  const text = plainText(pages);
  if (!text.trim()) throw new Error(options.ocr==='off' ? 'Текст не найден. Включите распознавание сканов.' :
    'Текст не найден. Проверьте язык и чёткость документа.');
  if (pages.length > maxPages || text.length > maxCharacters || pages.reduce((n,page)=>n+page.length,0)>15000) {
    throw new Error('Слишком большой документ. Выберите до 200 страниц и 300 000 знаков.');
  }
  if (target==='xlsx' || target==='csv') {
    const {fromDocument}=await import('../sheets/index.js');
    signal.throwIfAborted();
    return fromDocument(pages,target);
  }
  if (target==='txt') return new Blob([text], {type:'text/plain;charset=utf-8'});
  if (target==='docx') {
    const {writeWord} = await import('./word.js');
    signal.throwIfAborted();
    return writeWord(pages);
  }
  if (target==='pdf') {
    const {writePDF} = await import('./write-pdf.js');
    return writePDF(pages,signal,progress);
  }
  throw new Error('Этот формат недоступен для документа.');
}
