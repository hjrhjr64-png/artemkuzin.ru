import {gunzipSync} from '../fflate.js';

const requirePart=ok=>{if (!ok) throw new Error('В документе нет читаемой структуры. Проверьте формат и защиту файла.');};

// Classic KWord used a tar.gz containing maindoc.xml. Read the root member
// without writing media, nested objects, links or paths to the filesystem.
function oldKWord(bytes,decode) {
  const size=new DataView(bytes.buffer).getUint32(bytes.length-4,true);
  requirePart(size>512 && size<=24*1024*1024);
  const tar=gunzipSync(bytes,{out:new Uint8Array(size)});
  requirePart(tar.length===size);
  for (let i=0,entries=0;i+512<=size && tar[i];) {
    requirePart(++entries<=3000);
    const field=(offset,n)=>decode(tar.subarray(i+offset,i+offset+n)).split('\0')[0].trim();
    const length=parseInt(field(124,12),8);
    requirePart(length>=0 && i+512+length<=size);
    if (field(0,100)==='maindoc.xml' && (!tar[i+156] || tar[i+156]===48)) {
      requirePart(length<=12*1024*1024);
      return decode(tar.subarray(i+512,i+512+length));
    }
    i+=512+Math.ceil(length/512)*512;
  }
  requirePart(false);
}

function applix(source) {
  requirePart(/^\*BEGIN WORDS VERSION=/i.test(source) && /<Applix Words>/i.test(source));
  const parts=[];
  let flow=false;
  for (const line of source.replace(/\\\r?\n[ \t]?/g,'').split(/\r?\n/)) {
    if (/^<start_flow\b/i.test(line)) flow=true;
    if (/^<end_flow\b/i.test(line)) flow=false;
    if (!flow) continue;
    if (/^<P\b/i.test(line)) parts.push('\n');
    else if (/^<T\s+"/i.test(line)) {
      let i=line.indexOf('"')+1,text='';
      while (i<line.length && line[i]!=='"') {
        const c=line[i++];
        if (c==='\\') text+=line[i++] || '';
        else if (c!=='^') text+=c;
        else if (line[i]==='^') {text+='^';i++;}
        else if (/^[a-p]{2}/.test(line.slice(i,i+2))) {
          text+=String.fromCharCode((line.charCodeAt(i)-97)*16+line.charCodeAt(i+1)-97);
          i+=2;
        } else {
          const digits=Array.from(line.slice(i,i+3),d=>d.charCodeAt(0)===96?2:d.charCodeAt(0)-32);
          requirePart(digits.length===3 && digits.every(x=>x>=0 && x<64));
          text+=String.fromCharCode(digits[0]*1024+digits[1]*32+digits[2]);
          i+=3;
        }
      }
      requirePart(line[i]==='"');
      parts.push(text);
    }
  }
  return parts.join('');
}

export function readDocument(bytes,source,{parse,archive,decode}) {
  if (source!=='kwd') requirePart(bytes.length<=12*1024*1024);
  if (source==='aw') return applix(decode(bytes,true));
  const xml=source!=='kwd'?decode(bytes):bytes[0]===31?oldKWord(bytes,decode):
    bytes[0]===80?archive(bytes)(['maindoc.xml'])[0]:decode(bytes);
  const tags=source==='abw'?['p']:source==='kwd'?['text']:
    ['title','subtitle','para','simpara','programlisting','literallayout','entry','term','screen','bridgehead','address','synopsis'];
  const parts=[];
  let active=0,skip=0,root;
  parse(xml,(tag,attrs,depth)=>{
    if (skip) return;
    if (!root) {
      root=tag;
      requirePart(source==='abw' ? tag==='abiword' : source==='kwd' ? tag==='doc' && attrs.mime==='application/x-kword' :
        ['book','article','chapter','section','refentry','reference','set','appendix','part','preface'].includes(tag));
    }
    if (['styles','metadata','data','script','style','binary','revisions','history','deleted-text','annotation'].includes(tag) ||
      tag==='frameset' && attrs.visible==='0') {skip=depth;return;}
    if (tags.includes(tag)) active++;
    if (active && ['br','break','linebreak'].includes(tag)) parts.push('\n');
    if (active && tag==='tab') parts.push('\t');
  },(tag,depth)=>{
    if (skip) {if (skip===depth) skip=0;return;}
    if (tags.includes(tag) && !--active) parts.push('\n');
  },text=>{if (!skip && active) parts.push(text);});
  return parts.join('');
}

// Only the Unicode strings of visible Glyphs. No URI from a package is fetched.
export function readXps(get,parse,resolve) {
  let seq;
  parse(get(['_rels/.rels'])[0],(tag,a)=>{
    if (tag==='relationship' && a.Type?.endsWith('/fixedrepresentation') && a.TargetMode!=='External') seq=resolve('',a.Target);
  });
  requirePart(seq);
  function refs(paths,root,child) {
    const next=[];
    get(paths).forEach((xml,i)=>parse(xml,(tag,a,depth)=>{
      if (depth===1) requirePart(tag===root);
      if (tag===child) next.push(resolve(paths[i],a.Source));
      requirePart(next.length<=200);
    }));
    requirePart(next.length);
    return next;
  }
  const docs=refs([seq],'fixeddocumentsequence','documentreference');
  const pages=refs(docs,'fixeddocument','pagecontent');
  return get(pages).map(xml=>{
    let lastY,lastRight,skip=0;
    const runs=[];
    parse(xml,(tag,a,depth)=>{
      if (depth===1) requirePart(tag==='fixedpage');
      if (skip) return;
      if (tag.endsWith('.resources') || a.Opacity==='0') {skip=depth;return;}
      if (tag!=='glyphs' || !a.UnicodeString) return;
      const y=Number(a.OriginY), em=Number(a.FontRenderingEmSize)||12;
      const x=Number(a.OriginX);
      if (runs.length) {
        if (Math.abs(y-lastY)>=em*.25 || x<lastRight-em) runs.push('\n');
        else if (x-lastRight>em*.24) runs.push(' ');
      }
      const advances=(a.Indices || '').split(';');
      let length=0;
      for (let i=0;i<a.UnicodeString.length;i++) {
        const advance=Number(advances[i]?.split(',')[1]);
        length+=Number.isFinite(advance)?advance/100:.53;
      }
      lastRight=x+length*em;
      lastY=y;
      runs.push(a.UnicodeString.replace(/^\{\}/,''));
    },(_,depth)=>{if (depth===skip) skip=0;});
    if (!runs.length) throw new Error('В XPS нет текста Unicode на одной из страниц. Нужен файл с текстовым слоем.');
    return runs.join('').replace(/[ \t]+/g,' ');
  }).join('\f');
}
