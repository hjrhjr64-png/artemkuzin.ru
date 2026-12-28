import { unzipSync } from '../fflate.js';
import { Parser, marked } from './markup.js';
import { readDoc, readPpt, readWorks } from './legacy.js';
import { fbz, palmText } from './books.js';

const MiB = 1024 * 1024;
const invalid = 'Не удалось прочитать документ. Проверьте формат и защиту паролем.';
function check(ok, reason = invalid) {
  if (!ok) throw new Error(reason);
}

function decode(bytes, fallback = false) {
  const format = bytes[0]===255 && bytes[1]===254 ? 'utf-16le' :
    bytes[0]===254 && bytes[1]===255 ? 'utf-16be' : 'utf-8';
  try { return new TextDecoder(format,{fatal:true}).decode(bytes); }
  catch {
    check(fallback,'Проверьте кодировку документа. Подходит UTF-8.');
    return new TextDecoder('windows-1251').decode(bytes);
  }
}

// Only decompress named members in the reading order. Never materialize archive paths.
function archive(bytes) {
  const view = new DataView(bytes.buffer);
  let p = bytes.length-22;
  while (p>0 && view.getUint32(p,true)!==0x06054b50) p--;
  check(p>0);
  let entries=view.getUint16(p+8,true),dir=view.getUint32(p+16,true);
  // Windows can use ZIP64 descriptors even for small XPS documents.
  if (entries===65535 || dir===0xffffffff) {
    check(p>=20 && view.getUint32(p-20,true)===0x07064b50 && !view.getUint32(p-8,true));
    const at=view.getUint32(p-12,true);
    check(at+56<=p-20 && view.getUint32(at,true)===0x06064b50 &&
      !view.getUint32(at+36,true) && !view.getUint32(at+52,true));
    entries=view.getUint32(at+32,true);
    dir=view.getUint32(at+48,true);
  }
  check(entries>0 && entries<=6000 && dir<p);
  for (let i=0,offset=dir;i<entries;i++) {
    check(offset+46<=p && view.getUint32(offset,true)===0x02014b50);
    check(!(view.getUint16(offset+8,true)&1),'Защищённые документы не поддерживаются.');
    offset+=46+view.getUint16(offset+28,true)+view.getUint16(offset+30,true)+view.getUint16(offset+32,true);
  }
  let budget = 32 * MiB;
  return names => {
    const wanted = new Set(names);
    check(names.length<=500 && names.length===wanted.size, 'В книге слишком много разделов или повторяющиеся части.');
    const data = unzipSync(bytes,{filter({name,size,originalSize}) {
      if (!wanted.delete(name)) return false;
      budget -= Math.max(size,originalSize);
      check(budget>=0 && originalSize<=16*MiB, 'После распаковки слишком много данных. Разделите документ.');
      return true;
    }});
    check(!wanted.size);
    return names.map(name=>decode(data[name]));
  };
}

function resolveMember(base, ref) {
  check(ref && ref.length<2048 && !/^[a-z][\w+.-]*:|^\/\//i.test(ref));
  const path = new URL(ref, 'https://local.invalid/' + base);
  const name = decodeURIComponent(path.pathname.slice(1));
  check(path.origin==='https://local.invalid' && !name.includes('\\') && !name.split('/').includes('..') &&
    !['__proto__','constructor','prototype'].includes(name));
  return name;
}

// A token stream, not browser DOM. Images, scripts, stylesheets and frames never load.
function parse(text, open, close, content, html = false) {
  let depth = 0, nodes = 0;
  check(!/<!ENTITY/i.test(text));
  const local = name => name.split(':').at(-1).toLowerCase();
  const parser = new Parser({
    onopentag(name, attrs) {
      check(++depth<=128 && ++nodes<=250000, 'Документ слишком сложный. Разделите его на части.');
      open(local(name),attrs,depth);
    },
    onclosetag(name) { close?.(local(name),depth--); },
    ontext(str) { content?.(str); }
  },{xmlMode:!html, decodeEntities:true, recognizeSelfClosing:true});
  parser.end(text);
}

function readHTML(source) {
  let skip=0, pre=0;
  const lines=[];
  const block=/^(?:p|br|div|section|h[1-6]|li|pre|tr|hr|blockquote|article|header|footer)$/;
  parse(source,(tag,attrs,depth)=>{
    if (skip) return;
    if (/^(?:script|style|head|iframe|object|svg|canvas|template|noscript|audio|video)$/.test(tag) ||
      Object.hasOwn(attrs,'hidden') || attrs['aria-hidden']==='true') { skip=depth; return; }
    if (block.test(tag)) lines.push('\n');
    if (tag==='pre') pre++;
  },(tag,depth)=>{
    if (skip) { if (skip===depth) skip=0; return; }
    if (tag==='pre') pre--;
    if (block.test(tag)) lines.push('\n');
    if (tag==='td' || tag==='th') lines.push('\t');
  },text=>{
    if (!skip) lines.push(pre ? text : text.replace(/\s+/g,' '));
  },true);
  return lines.join('').replace(/[ \t]*\n[ \t]*/g,'\n').replace(/\n{2,}/g,'\n').trim();
}

function readEPUB(get) {
  let packagePath;
  parse(get(['META-INF/container.xml'])[0],(tag,attrs)=>{
    if (tag==='rootfile' && !packagePath) packagePath = resolveMember('',attrs['full-path']);
  });
  check(packagePath);
  const items = new Map(), order = [];
  parse(get([packagePath])[0],(tag,attrs)=>{
    if (tag==='item' && ['application/xhtml+xml','text/html'].includes(attrs['media-type'])) {
      items.set(attrs.id,attrs.href);
    }
    if (tag==='itemref') order.push(attrs.idref);
  });
  const chapters = order.filter(id=>items.has(id)).map(id=>resolveMember(packagePath,items.get(id)));
  check(chapters.length>0, 'В книге не найдены текстовые главы.');
  return get(chapters).map(readHTML).filter(Boolean).join('\n\n');
}

function readXML(text, kind) {
  const lines=[];
  let body=kind==='pptx', paragraph=0, skip=0, root, size=0;
  function add(value) {
    size+=value.length;
    check(size<=610000, 'В документе слишком много текста.');
    lines.push(value);
  }
  parse(text,(tag,attrs,depth)=>{
    root ||= tag;
    if (skip) return;
    if (['notes','annotation','tracked-changes','binary','script','style','deleted-text'].includes(tag)) {
      skip=depth;
      return;
    }
    if (tag==='body') body=true;
    if (!body) return;
    if (kind==='odp' && tag==='page' && lines.length) add('\f');
    if (['p','h','v','subtitle','text-author'].includes(tag)) paragraph++;
    if (tag==='br' || tag==='line-break' || tag==='empty-line') add('\n');
    if (paragraph && tag==='tab') add('\t');
    if (paragraph && kind!=='fb2' && tag==='s') {
      const count = Number(attrs['text:c'] || 1);
      check(Number.isInteger(count) && count>0 && count<=2048);
      add(' '.repeat(count));
    }
  },(tag,depth)=>{
    if (skip) { if (depth===skip) skip=0; return; }
    if (tag==='body') body=false;
    if (body && ['p','h','v','subtitle','text-author'].includes(tag)) { paragraph--; add('\n'); }
  },str=>{ if (body && !skip && paragraph) add(str); });
  check(root===(kind==='fb2' ? 'fictionbook' : kind==='pptx' ? 'sld' : 'document-content'));
  return lines.join('').trim();
}

function readPresentation(get) {
  const [meta,rels] = get(['ppt/presentation.xml','ppt/_rels/presentation.xml.rels']);
  const order = [], paths = new Map();
  parse(rels,(tag,attrs)=>{
    if (tag==='relationship' && attrs.Type?.endsWith('/slide') && attrs.TargetMode!=='External') {
      paths.set(attrs.Id,resolveMember('ppt/presentation.xml',attrs.Target));
    }
  });
  parse(meta,(tag,attrs)=>{ if (tag==='sldid') order.push(paths.get(attrs['r:id'])); });
  check(order.length>0 && order.length<=200 && order.every(Boolean), 'Выберите презентацию до 200 слайдов.');
  return get(order).map(xml=>readXML(xml,'pptx')).join('\f');
}

function readRTF(bytes) {
  const raw = new TextDecoder('windows-1252').decode(bytes);
  check(/^\{\\rtf\d/.test(raw));
  const codepage = raw.match(/\\ansicpg(\d+)/)?.[1];
  const decoder = new TextDecoder(/^125[0-8]$/.test(codepage) ? 'windows-'+codepage : 'windows-1252');
  const source = decoder.decode(bytes);
  const hex = Array.from({length:256},(_,i)=>decoder.decode(Uint8Array.of(i)));
  const ignore = new Set('fonttbl colortbl stylesheet info generator pict object fldinst filetbl listtable listoverridetable header footer headerl headerr footerl footerr xmlnstbl datastore themedata shp shppict nonshppict'.split(' '));
  const special = {par:'\n',line:'\n',row:'\n',cell:'\t',tab:'\t',page:'\f',emdash:'—',endash:'–',
    bullet:'•',lquote:'‘',rquote:'’',ldblquote:'“',rdblquote:'”'};
  const stack=[];
  const token=/\\(?:([a-z]+)(-?\d+)? ?|'([0-9a-f]{2})|(.))|([{}])|([^\\{}\r\n]+)/igy;
  let state={hide:false, uc:1}, skip=0, value='', i=0;
  while (i<source.length) {
    if (source[i]==='\r' || source[i]==='\n') { i++; continue; }
    if (source[i]==='\\' && /[\r\n]/.test(source[i+1])) {
      if (!state.hide) value+='\n';
      i+=2; continue;
    }
    token.lastIndex=i;
    const match=token.exec(source);
    check(match);
    i=token.lastIndex;
    const [,word,arg,byte,symbol,brace,plain]=match;
    if (brace==='{') { check(stack.length<256); stack.push(state); state={...state}; }
    else if (brace==='}') { check(stack.length); state=stack.pop(); }
    else if (word==='bin') { const n=Number(arg); check(n>=0 && n<=source.length-i); i+=n; }
    else if (symbol==='*' || ignore.has(word)) state.hide=true;
    else if (!state.hide) {
      if (word==='uc') { check(+arg>=0 && +arg<=16); state.uc=+arg; }
      else if (word==='u') { value+=String.fromCharCode(Number(arg)); skip=state.uc; }
      else {
        const part = plain ?? (byte ? hex[parseInt(byte,16)] : symbol==='~' ? ' ' :
          symbol ? symbol : Object.hasOwn(special,word) ? special[word] : '');
        value += part.slice(skip);
        skip=Math.max(0,skip-part.length);
      }
    }
    check(value.length<=320000, 'Слишком большой текст RTF.');
  }
  check(!stack.length);
  return value;
}

async function read(bytes, source) {
  if (source==='wps') return readWorks(bytes);
  if (source==='sxw') return readXML(archive(bytes)(['content.xml'])[0],source);
  if (['abw','dbk','kwd','aw'].includes(source)) return (await import('./documents.js')).readDocument(bytes,source,{parse,archive,decode});
  if (source==='xps' || source==='oxps') return (await import('./documents.js')).readXps(archive(bytes),parse,resolveMember);
  if (['snb','rb','tcr','lrf'].includes(source)) return (await import('./readers.js')).readBook(bytes,source,{parse,decode,readHTML});
  if (source==='doc') return readDoc(bytes);
  if (source==='ppt' || source==='pps') return readPpt(bytes);
  if (source==='epub') return readEPUB(archive(bytes));
  if (source==='pptx' || source==='ppsx') return readPresentation(archive(bytes));
  if (source==='odp' || source==='odt') return readXML(archive(bytes)(['content.xml'])[0],source);
  if (['mobi','azw','azw3','prc','pdb'].includes(source)) return palmText(bytes,source,readHTML);
  if (source==='fbz' || source==='fb2.zip') return readXML(decode(fbz(bytes),true),'fb2');
  if (source==='fb2') {
    check(bytes.length<=12*MiB,'Для FB2 допустимо до 12 МБ.');
    return readXML(decode(bytes,true),'fb2');
  }
  if (source==='rtf') { check(bytes.length<=12*MiB,'Для RTF допустимо до 12 МБ.'); return readRTF(bytes); }
  check(bytes.length<=2*MiB,'Для текста и разметки допустимо до 2 МБ.');
  const text=decode(bytes,true);
  if (['html','htm','xhtml'].includes(source)) return readHTML(text);
  if (source==='md' || source==='markdown') return readHTML(marked.parse(text));
  check(source==='txt');
  return text;
}

self.onmessage = async ({data:{bytes,source,settings}})=>{
  try {
    if (source==='djvu') {
      const {djvu}=await import('./djvu.js');
      self.postMessage(await djvu(bytes,settings));
      return;
    }
    const text=await read(bytes,source);
    check(text.length<=610000,'Слишком много текста. Разделите документ.');
    self.postMessage({text});
  } catch (error) {
    self.postMessage({error:/[а-яё]/i.test(error.message) ? error.message : invalid});
  }
};
