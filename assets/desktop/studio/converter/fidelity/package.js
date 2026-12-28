import {unzipSync} from '../fflate.js';

export const list=(e,key)=>Array.from(e?.children || []).filter(el=>el.localName===key);
export const one=(e,key)=>list(e,key)[0];
export const descendants=(e,key)=>Array.from(e?.getElementsByTagNameNS('*',key) || []);
export const first=(e,key)=>e?.getElementsByTagNameNS('*',key)[0];
export const attr=(e,key='val')=>e?.getAttribute('w:'+key) ?? e?.getAttribute(key);
export const color=(s,backup)=>/^(?:[\da-f]{2})?[\da-f]{6}$/i.test(s || '') ? '#'+s.slice(-6) : backup;
export const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
export function ensure(ok,message='Не удалось разобрать структуру документа.') {
  if (!ok) throw new Error(message);
}

// This is a package identifier, never fetched. Resolve only internal relationships.
function resolve(part,target) {
  if (!target || /^(?:[a-z][a-z\d.+-]*:|\/\/)|[\\?#]/i.test(target)) return null;
  try {
    const url=new URL(target,'https://package.invalid/'+part);
    return url.host==='package.invalid' ? decodeURIComponent(url.pathname.slice(1)) : null;
  } catch { return null; }
}

const media=/^(?:word|xl)\/media\/[^/]+\.(?:png|jpe?g)$/i;
const parts=/^(?:word\/(?:document|styles|numbering|header\d*|footer\d*)|xl\/(?:workbook|styles|sharedStrings|worksheets\/[^/]+|drawings\/[^/]+))\.xml$/;
const rels=/^(?:word|xl(?:\/worksheets|\/drawings)?)\/_rels\/[^/]+\.xml\.rels$/;

export async function readPackage(file,signal) {
  const bytes=new Uint8Array(await file.arrayBuffer());
  let budget=64*1024*1024, count=0;
  let files;
  signal.throwIfAborted();
  try {
    files=unzipSync(bytes,{filter({name,originalSize,size}) {
      budget-=Math.max(originalSize,size);
      ensure(++count<=3000 && budget>=0 && originalSize<=16*1024*1024);
      return media.test(name) || parts.test(name) || rels.test(name);
    }});
  } catch {
    throw new Error('Проверьте документ. Нужен файл без пароля, до 64 МБ после распаковки и до 16 МБ на один вложенный объект.');
  }
  const parsed=new Map(),assets=new Map(),links=new Map();
  let totalPixels=0,nodes=0;
  function xml(name) {
    if (!name || !files[name]) return null;
    if (parsed.has(name)) return parsed.get(name);
    const source=new TextDecoder().decode(files[name]);
    ensure(!/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(source),'Неподдерживаемые инструкции XML.');
    for (let i=source.indexOf('<');i>=0;i=source.indexOf('<',i+1)) {
      ensure(++nodes<=650000,'В файле слишком много элементов. Разделите документ.');
    }
    const root=new DOMParser().parseFromString(source,'application/xml').documentElement;
    ensure(root.localName!=='parsererror' && !first(root,'parsererror'));
    parsed.set(name,root);
    return root;
  }
  function lookup(part,id) {
    if (!id) return;
    if (!links.has(part)) {
      const map=new Map();
      const path=part.replace(/([^/]+)$/,'_rels/$1.rels');
      for (const link of list(xml(path),'Relationship')) {
        if (link.getAttribute('TargetMode')==='External') continue;
        const name=resolve(part,link.getAttribute('Target'));
        if (name && files[name]) map.set(link.getAttribute('Id'),name);
      }
      links.set(part,map);
    }
    return links.get(part).get(id);
  }

  function image(part,element) {
    const name=lookup(part,first(element,'blip')?.getAttribute('r:embed'));
    if (!name || !media.test(name)) return;
    if (!assets.has(name)) {
      const data=files[name], view=new DataView(data.buffer,data.byteOffset,data.byteLength);
      const png=data.length>24 && view.getUint32(0)===0x89504e47 && view.getUint32(4)===0x0d0a1a0a;
      const jpeg=data.length>4 && view.getUint16(0)===0xffd8;
      if (!png && !jpeg) return;
      let w=0,h=0;
      if (png) {
        w=view.getUint32(16);
        h=view.getUint32(20);
      } else {
        for (let i=2;i+9<data.length && data[i]===255;) {
          const type=data[i+1],len=view.getUint16(i+2);
          if ([192,193,194].includes(type)) {
            h=view.getUint16(i+5);
            w=view.getUint16(i+7);
            break;
          }
          if (len<2) break;
          i+=len+2;
        }
      }
      ensure(w && h && w<=16384 && h<=16384 && w*h<=24000000 && (totalPixels+=w*h)<=60000000,
        'Слишком большое изображение. Уменьшите разрешение рисунков в документе.');
      assets.set(name,{id:assets.size+1,data,kind:png?'png':'jpeg',w,h});
    }
    const asset=assets.get(name);
    const extent=first(element,'extent') || one(element,'ext') || first(element,'ext');
    const width=Number(attr(extent,'cx'))/12700 || asset.w*.75;
    const height=Number(attr(extent,'cy'))/12700 || asset.h*.75;
    return {image:asset,width:clamp(width,.5,3000),height:clamp(height,.5,3000)};
  }
  return {xml,lookup,image,assets};
}

export const fontFamily=name=>/mono|courier|consolas/i.test(name)?'Mono':
  /times|cambria|georgia|garamond|serif|book antiqua/i.test(name)?'Serif':'Sans';
export const base={size:11,bold:false,italic:false,underline:false,family:'Sans',color:'#151515'};
export const para=(runs,style={})=>({runs,align:'left',before:0,after:0,line:1.2,...style});
