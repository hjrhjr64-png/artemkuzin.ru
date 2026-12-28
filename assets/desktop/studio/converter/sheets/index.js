import { zipSync, unzipSync } from '../fflate.js';

const MiB = 1024 * 1024;
const MAX_ROWS = 10000, MAX_COLUMNS = 128, MAX_CELLS = 100000;
const utf8 = new TextEncoder();
const xmlPrefix = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const mainNS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const formats = ['csv', 'tsv', 'xlsx', 'json', 'xls', 'ods', 'xlsb', 'fods'];
const readers = [...formats, 'xlsm', 'slk', 'dif', 'dbf'];
const limits={rows:MAX_ROWS,columns:MAX_COLUMNS,cells:MAX_CELLS,chars:6*MiB,
  error:'Лимит таблицы — 10 000 строк, 128 столбцов и 100 000 ячеек.'};

function check(valid, message = 'Не удалось прочитать таблицу. Проверьте формат файла.') {
  if (!valid) throw new Error(message);
}

function decode(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('Сохраните таблицу в кодировке UTF-8.');
  }
}

// Include gaps in the budget, even in a sparse worksheet.
function table() {
  const rows = [];
  let width = 0, chars = 0;
  function add(row, index = rows.length) {
    width = Math.max(width, row.length);
    check(Number.isInteger(index) && index >= rows.length && index < MAX_ROWS && width <= MAX_COLUMNS &&
      (index + 1) * width <= MAX_CELLS, limits.error);
    for (const cell of row) {
      if (cell == null) continue;
      chars += cell.length;
      check(cell.length <= 32767 && chars <= 6 * MiB, 'Слишком много текста в таблице или отдельной ячейке.');
    }
    while (rows.length < index) rows.push([]);
    rows.push(row);
  }
  function finish() {
    check(width && chars, 'В таблице нет данных.');
    return rows.map(row => Array.from({ length: width }, (_, i) => row[i] ?? ''));
  }
  return { add, finish };
}

function csvDelimiter(text) {
  let quoted = false, commas = 0, semicolons = 0;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    if (quoted) continue;
    if (ch === '\n' || ch === '\r') break;
    if (ch === ',') commas++;
    if (ch === ';') semicolons++;
  }
  return semicolons > commas ? ';' : ',';
}

function readDelimited(text, delimiter) {
  const result = table();
  let row = [], value = '', quoted = false, closed = false;
  const malformed = 'Неверные кавычки в таблице. Проверьте разделители и экранирование.';
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i];
    if (quoted) {
      check(ch !== undefined, malformed);
      if (ch !== '"') value += ch;
      else if (text[i + 1] === '"') { value += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (ch === delimiter || ch === '\r' || ch === '\n' || ch === undefined) {
      if (ch === undefined && !value && !row.length && !closed) break;
      check(row.length < MAX_COLUMNS, 'В таблице больше 128 столбцов.');
      row.push(value);
      value = '';
      closed = false;
      if (ch !== delimiter) {
        result.add(row);
        row = [];
        if (ch === '\r' && text[i + 1] === '\n') i++;
      }
    } else if (ch === '"') {
      check(!value && !closed, malformed);
      quoted = true;
    } else {
      check(!closed, malformed);
      value += ch;
    }
    check(value.length <= 32767, 'В ячейке больше 32 767 символов.');
  }
  return result.finish();
}

function writeDelimited(rows, delimiter) {
  function escape(value) {
    // Quoting alone does not stop spreadsheets from interpreting a formula.
    if (/^(?:[\t\r\n]|\s*[=+@＝＋＠－-])/.test(value) && !/^-\d+(?:[.,]\d+)?$/.test(value)) {
      value = "'" + value;
    }
    return /[",;\t\r\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value;
  }
  const type = delimiter === ',' ? 'text/csv' : 'text/tab-separated-values';
  const lines = rows.map(row => row.map(escape).join(delimiter));
  return new Blob(['\uFEFF', lines.join('\r\n'), '\r\n'], { type: type + ';charset=utf-8' });
}

function readJSON(text) {
  let data;
  try { data = JSON.parse(text); }
  catch { throw new Error('Неверный синтаксис JSON.'); }
  const message = 'Нужен массив объектов JSON без вложенных объектов и массивов.';
  check(Array.isArray(data), message);
  check(data.length < MAX_ROWS, 'Вместе с заголовками допустимо до 10 000 строк.');
  const fields = new Set();
  for (const item of data) {
    check(item && typeof item === 'object' && !Array.isArray(item), message);
    for (const key of Object.keys(item)) {
      const value = item[key];
      check(value == null || ['string', 'number', 'boolean'].includes(typeof value), message);
      check(typeof value !== 'number' || (Number.isFinite(value) && (!Number.isInteger(value) || Number.isSafeInteger(value))),
        'Сохраните длинные числа JSON в кавычках.');
      fields.add(key);
      check(fields.size <= MAX_COLUMNS, 'Допустимо до 128 полей JSON.');
    }
  }
  const result = table(), keys = [...fields];
  result.add(keys);
  for (const item of data) {
    result.add(keys.map(key => Object.hasOwn(item, key) ? String(item[key] ?? '') : ''));
  }
  return result.finish();
}

function writeJSON([header, ...rows]) {
  const used = new Set();
  const keys = header.map((cell, index) => {
    const name = cell || 'Столбец ' + (index + 1);
    let key = name;
    for (let i = 2; used.has(key); i++) key = name + '_' + i;
    used.add(key);
    return key;
  });
  check(rows.length, 'Для JSON нужны заголовки и хотя бы одна строка данных.');
  check(JSON.stringify(keys).length * rows.length <= 6 * MiB, 'Сократите заголовки перед экспортом JSON.');
  const objects = rows.map(row => Object.fromEntries(keys.map((key, i) => [key, row[i]])));
  return new Blob([JSON.stringify(objects, null, 2)], { type: 'application/json' });
}

function xml(bytes, root) {
  check(bytes);
  const text = decode(bytes);
  check(!/<!DOCTYPE|<!ENTITY/i.test(text));
  // A tiny compressed sheet can contain millions of empty tags.
  let tags = 0;
  for (let i = text.indexOf('<'); i >= 0; i = text.indexOf('<', i + 1)) {
    if (++tags > 700000) throw new Error('В таблице слишком много элементов. Разделите лист на части.');
  }
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  check(doc.documentElement.localName === root && !doc.getElementsByTagName('parsererror').length);
  return doc.documentElement;
}

function elements(node, name) {
  return node.getElementsByTagNameNS('*', name);
}

function richText(node) {
  let value = '';
  for (const part of elements(node, 't')) {
    if (part.parentElement.localName !== 'rPh') value += part.textContent;
  }
  return value.replace(/_x([0-9a-f]{4})_/gi, (_, code) => String.fromCharCode(parseInt(code, 16)));
}

function columnIndex(ref) {
  const match = /^([A-Z]{1,3})[1-9]\d*$/.exec(ref);
  check(match);
  let num = 0;
  for (const letter of match[1]) num = num * 26 + letter.charCodeAt(0) - 64;
  return num - 1;
}

// Validate every ZIP entry before opening a workbook, even the sheets we skip.
function checkArchive(bytes,source) {
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let end=bytes.length-22;
  while (end>0 && end>bytes.length-65558 && view.getUint32(end,true)!==0x06054b50) end--;
  check(end>0 && view.getUint32(end,true)===0x06054b50 && view.getUint16(end+8,true)<=2048 &&
    view.getUint16(end+8,true)===view.getUint16(end+10,true) && view.getUint32(end+16,true)<end,
    'Нужна обычная книга без шифрования и ZIP64.');
  let budget=16*MiB, found=false, count=0;
  const key=source==='ods'?'content.xml':source==='xlsb'?'xl/workbook.bin':'xl/workbook.xml';
  try {
    unzipSync(bytes,{filter({name,size,originalSize}) {
      budget-=Math.max(size,originalSize);
      check(++count<=2048 && budget>=0);
      if (name===key) found=true;
      return false;
    }});
  } catch {
    throw new Error(budget<0?'Данные книги после распаковки превышают 16 МБ.':'Не удалось прочитать архив книги.');
  }
  check(found,'Содержимое книги не соответствует выбранному формату.');
}

function odsText(cell) {
  // ODS stores repeated spaces, tabs and line breaks as XML elements.
  // Read only cell paragraphs, never comments or embedded objects.
  let value='', first=true;
  const max=32767, error='В ячейке больше 32 767 символов.';
  for (const p of cell.children) {
    if (p.localName!=='p') continue;
    if (!first) value+='\n';
    first=false;
    const walker=p.ownerDocument.createTreeWalker(p,NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT | NodeFilter.SHOW_CDATA_SECTION);
    for (let node=walker.nextNode();node;node=walker.nextNode()) {
      if (node.nodeType!==Node.ELEMENT_NODE) value+=node.nodeValue;
      else if (node.localName==='tab') value+='\t';
      else if (node.localName==='line-break') value+='\n';
      else if (node.localName==='s') {
        const spaces=Number(node.getAttribute('text:c') || 1);
        check(Number.isInteger(spaces) && spaces>0 && spaces<=max-value.length,error);
        value+=' '.repeat(spaces);
      }
      check(value.length<=max,error);
    }
  }
  return value;
}

function readODS(bytes,number,flat=false) {
  const data=flat?bytes:unzipSync(bytes,{filter:item=>item.name==='content.xml'})['content.xml'];
  const root=xml(data,flat?'document':'document-content');
  const sheets=elements(root,'table');
  check(number<=sheets.length,'Такого листа нет. Листов в книге — '+sheets.length+'.');
  const selected=sheets[number-1];
  const result=table();
  const attr=(cell,name)=>cell.getAttribute('office:'+name);
  let index=0;
  for (const line of elements(selected,'table-row')) {
    const row=[];
    const repeat=Number(line.getAttribute('table:number-rows-repeated') || 1);
    check(Number.isSafeInteger(repeat) && repeat>0,limits.error);
    let col=0;
    for (const cell of line.children) {
      if (!['table-cell','covered-table-cell'].includes(cell.localName)) continue;
      const count=Number(cell.getAttribute('table:number-columns-repeated') || 1);
      check(Number.isSafeInteger(count) && count>0,limits.error);
      const value=attr(cell,'value') ?? attr(cell,'boolean-value') ?? attr(cell,'date-value') ??
        attr(cell,'time-value') ?? attr(cell,'string-value') ?? odsText(cell);
      check(value || !cell.hasAttribute('table:formula'),'Нет сохранённого результата формулы. Сохраните книгу после пересчёта.');
      // Ignore trailing repeated blank cells without allocating their entire grid.
      if (value) {
        check(col+count<=MAX_COLUMNS && index+repeat<=MAX_ROWS && (index+repeat)*(col+count)<=MAX_CELLS,limits.error);
        for (let i=0;i<count;i++) row[col+i]=value;
      }
      col+=count;
    }
    if (row.length) for (let i=0;i<repeat;i++) result.add(row,index+i);
    index+=repeat;
  }
  return result.finish();
}

function office(data,signal) {
  signal.throwIfAborted();
  const worker=new Worker(new URL('./office-worker.js',import.meta.url),{type:'module'});
  let timer,abort;
  return new Promise((resolve,reject)=>{
    abort=()=>reject(signal.reason);
    signal.addEventListener('abort',abort,{once:true});
    timer=setTimeout(()=>reject(new Error('Слишком долгая обработка. Разделите таблицу на части.')),30000);
    worker.onerror=()=>reject(new Error('Не удалось загрузить обработчик таблиц.'));
    worker.onmessage=({data})=>data.error ? reject(new Error(data.error)) : resolve(data.output);
    worker.postMessage({...data,limits},data.bytes ? [data.bytes.buffer] : []);
  }).finally(()=>{
    signal.removeEventListener('abort',abort);
    clearTimeout(timer);
    worker.terminate();
  });
}

// Resolve the workbook relationship instead of assuming sheet N is named sheetN.xml.
function readWorkbook(bytes, number) {
  let budget = 16 * MiB;
  function extract(...names) {
    const wanted = new Set(names);
    try {
      return unzipSync(bytes, { filter({ name, size, originalSize }) {
        if (!wanted.delete(name)) return false;
        budget -= Math.max(size, originalSize);
        check(budget >= 0);
        return true;
      } });
    } catch {
      throw new Error(budget < 0 ? 'Данные листа после распаковки превышают 16 МБ.' : 'Не удалось распаковать XLSX.');
    }
  }
  const meta = extract('xl/workbook.xml', 'xl/_rels/workbook.xml.rels');
  const sheets = elements(xml(meta['xl/workbook.xml'], 'workbook'), 'sheet');
  check(number <= sheets.length, 'Такого листа нет. Листов в книге — ' + sheets.length + '.');
  const sheet = sheets[number - 1];
  const id = sheet.getAttributeNS(relNS, 'id') || sheet.getAttribute('r:id');
  const links = xml(meta['xl/_rels/workbook.xml.rels'], 'Relationships');
  const link = [...elements(links, 'Relationship')].find(item => id && item.getAttribute('Id') === id);
  const target = link?.getAttribute('Target');
  check(target && (!link.hasAttribute('TargetMode') || link.getAttribute('TargetMode') === 'Internal'));
  const path = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
  check(/^xl\/worksheets\/[^/]+\.xml$/.test(path), 'Выберите обычный лист с таблицей.');
  const strings = 'xl/sharedStrings.xml', files = extract(strings, path);
  const pool = files[strings] ? Array.from(elements(xml(files[strings], 'sst'), 'si'), richText) : [];
  const grid = elements(xml(files[path], 'worksheet'), 'sheetData')[0];
  check(grid);
  const result = table();
  for (const line of elements(grid, 'row')) {
    const row = [];
    for (const cell of elements(line, 'c')) {
      const col = cell.hasAttribute('r') ? columnIndex(cell.getAttribute('r')) : row.length;
      check(col < MAX_COLUMNS, 'В таблице больше 128 столбцов.');
      check(row[col] === undefined);
      const type = cell.getAttribute('t');
      const value = elements(cell, 'v')[0]?.textContent ?? '';
      check(value || !elements(cell, 'f').length,
        'Нет сохранённого результата формулы. Пересчитайте и сохраните книгу в Excel.');
      if (type === 'inlineStr') row[col] = richText(cell);
      else if (type === 's') {
        check(/^\d+$/.test(value) && pool[Number(value)] !== undefined);
        row[col] = pool[Number(value)];
      } else if (type === 'b') row[col] = value === '1' ? 'TRUE' : 'FALSE';
      else row[col] = value;
    }
    result.add(row, line.hasAttribute('r') ? Number(line.getAttribute('r')) - 1 : undefined);
  }
  return result.finish();
}

function columnName(col) {
  return (col >= 26 ? String.fromCharCode(64 + Math.floor(col / 26)) : '') + String.fromCharCode(65 + col % 26);
}

function xmlText(value) {
  return value.replace(/_x[\da-f]{4}_/gi, token => '_x005F_' + token.slice(1))
    .replace(/[\x00-\x08\x0b-\x0d\x0e-\x1f\ufffe\uffff]/g, ch => '_x' + ch.charCodeAt(0).toString(16).padStart(4, '0') + '_')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function writeWorkbook(rows) {
  let length = 0;
  const body = rows.map((row, i) => {
    const cells = row.map((value, j) =>
      '<c r="' + columnName(j) + (i + 1) + '" t="inlineStr"><is><t xml:space="preserve">' +
      xmlText(value) + '</t></is></c>').join('');
    length += cells.length;
    check(length < 15 * MiB, 'Слишком большой лист XLSX. Разделите таблицу на части.');
    return '<row r="' + (i + 1) + '">' + cells + '</row>';
  }).join('');
  const sheet = utf8.encode(xmlPrefix + '<worksheet xmlns="' + mainNS + '"><sheetData>' + body + '</sheetData></worksheet>');
  check(sheet.length <= 15 * MiB, 'Слишком большой лист XLSX. Разделите таблицу на части.');
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const part = content => utf8.encode(xmlPrefix + content);
  const rels = (kind, path) => part('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="' + relNS + '/' + kind + '" Target="' + path + '"/></Relationships>');
  const data = zipSync({
    '[Content_Types].xml': part('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="' + type + '.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + type + '.worksheet+xml"/></Types>'),
    '_rels/.rels': rels('officeDocument', 'xl/workbook.xml'),
    'xl/workbook.xml': part('<workbook xmlns="' + mainNS + '" xmlns:r="' + relNS +
      '"><sheets><sheet name="Лист 1" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': rels('worksheet', 'worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml': sheet
  }, { level: 4 });
  return new Blob([data], { type: type + '.sheet' });
}

export function fromDocument(pages,target) {
  const result=table();
  pages.forEach((blocks,index)=>{
    if (index) result.add([]);
    for (const block of blocks) {
      if (block.rows) for (const row of block.rows) result.add(row);
      else result.add(block.text.split('\t'));
    }
  });
  const rows=result.finish();
  return target==='xlsx' ? writeWorkbook(rows) : writeDelimited(rows,',');
}

export async function convert(file,target,options,signal=new AbortController().signal,progress=()=>{}) {
  const {source,sheet=1}=options;
  check(readers.includes(source) && (formats.includes(target) || target==='pdf') && source!==target,
    'Выберите другой формат таблицы.');
  check(file.size>0 && file.size<=5*MiB,'Выберите непустую таблицу до 5 МБ.');
  signal.throwIfAborted();
  const bytes=new Uint8Array(await file.arrayBuffer());
  progress(.15);
  signal.throwIfAborted();
  let rows;
  if (['slk','dif','dbf'].includes(source)) {
    const header=new TextDecoder().decode(bytes.subarray(0,128));
    if (source==='dbf') {
      const view=new DataView(bytes.buffer);
      check(bytes.length>=33 && [3,4,0x30,0x31,0x83,0x8b,0xf5].includes(bytes[0]) &&
        view.getUint16(8,true)<=bytes.length && view.getUint32(4,true)<MAX_ROWS && view.getUint16(10,true)>0);
    } else check(source==='slk'?/^ID;/.test(header):/^TABLE\s*$/im.test(header));
    rows=await office({bytes,number:1},signal);
    check(rows.some(row=>row.some(Boolean)),'В таблице нет значений.');
  } else if (['xlsx','xlsm','xls','xlsb','ods','fods'].includes(source)) {
    const number=Number(sheet);
    check(Number.isInteger(number) && number>=1,'Номер листа должен быть целым числом от 1.');
    if (source==='xls') check([208,207,17,224,161,177,26,225].every((v,i)=>bytes[i]===v),'Нужна книга XLS в формате Excel 97–2003.');
    else if (source!=='fods') checkArchive(bytes,source);
    if (source==='xlsx' || source==='xlsm') rows=readWorkbook(bytes,number);
    else if (source==='ods'||source==='fods') rows=readODS(bytes,number,source==='fods');
    else {
      rows=await office({bytes,number},signal);
      check(rows.some(row=>row.some(Boolean)),'В таблице нет значений.');
    }
  } else {
    const text=decode(bytes);
    rows=source==='json' ? readJSON(text) : readDelimited(text,source==='csv' ? csvDelimiter(text) : '\t');
  }
  progress(.6);
  await new Promise(resolve=>setTimeout(resolve,0));
  signal.throwIfAborted();
  let output;
  if (target==='xlsx') output=writeWorkbook(rows);
  else if (target==='json') output=writeJSON(rows);
  else if (['xls','ods','fods','xlsb'].includes(target)) output=await office({rows,target},signal);
  else if (target==='pdf') {
    check(rows[0].length<=16,'Для PDF допустимо до 16 столбцов. Выберите более узкую таблицу.');
    check(rows.reduce((n,row)=>n+row.reduce((m,value)=>m+value.length,0),0)<=300000,
      'Для PDF допустимо до 300 000 знаков. Разделите таблицу.');
    const {writePDF}=await import('../docs/write-pdf.js');
    output=await writePDF([[{rows}]],signal,n=>progress(.6+.4*n));
  } else output=writeDelimited(rows,target==='csv' ? ',' : '\t');
  signal.throwIfAborted();
  progress(1);
  return output;
}
