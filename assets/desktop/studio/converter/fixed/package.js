import { unzipSync } from '../fflate.js';

export function check(value,message='Не удалось прочитать презентацию. Проверьте формат и защиту паролем.') {
  if (!value) throw new Error(message);
}
export const children = (node,key) => node ? Array.from(node.children).filter(el=>el.localName===key) : [];
export const first = (node,key) => node?.getElementsByTagNameNS('*',key)[0];
export const attr = (node,key) => node?.getAttribute(key);
export const num = (node,key,def=0) => {
  const value=attr(node,key);
  const number=value===null || value===undefined ? def : Number(value);
  check(Number.isFinite(number) && Math.abs(number)<1e10);
  return number;
};
export function child(node,...names) {
  for (const name of names) node=children(node,name)[0];
  return node;
}

function unpack(bytes) {
  const view=new DataView(bytes.buffer);
  let p=bytes.length-22;
  while (p>0 && view.getUint32(p,true)!==0x06054b50) p--;
  check(p>0 && view.getUint16(p+8,true)<=6000 && view.getUint32(p+16,true)<p);
  const seen=new Set();
  let total=0;
  return unzipSync(bytes,{filter({name,originalSize,size}) {
    if (!/^ppt\/(?:_rels|slides|slideLayouts|slideMasters|theme|media)\/(?:_rels\/)?[^/]+\.(?:xml|rels|png|jpe?g|gif|webp|bmp)$/i.test(name)
      && name!=='ppt/presentation.xml') return false;
    check(!seen.has(name));
    seen.add(name);
    total+=Math.max(originalSize,size);
    check(total<=64*1024*1024 && originalSize<=16*1024*1024,'Содержимое презентации превышает 64 МБ или 16 МБ на один объект.');
    return true;
  }});
}

function xml(bytes) {
  check(bytes && bytes.length<=8*1024*1024);
  const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  check(!/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text));
  let tags=0;
  for (let i=text.indexOf('<'); i>=0; i=text.indexOf('<',i+1)) {
    check(++tags<=200000,'В слайде слишком много элементов.');
  }
  const doc=new DOMParser().parseFromString(text,'application/xml');
  check(doc.documentElement && !doc.getElementsByTagName('parsererror').length);
  return doc.documentElement;
}

// Relationships are file names inside the package, never URLs to request.
function links(bytes,path) {
  const result=new Map();
  if (!bytes) return result;
  for (const r of children(xml(bytes),'Relationship')) {
    const target=attr(r,'Target'), type=attr(r,'Type')?.split('/').at(-1);
    if (!target || target.length>1024 || !['image','slide','slideLayout','slideMaster','theme'].includes(type)) continue;
    if (attr(r,'TargetMode')==='External' || /^([a-z][\w+.-]*:|[/\\]{2})/i.test(target)) continue;
    const url=new URL(target,'https://archive.invalid/'+path);
    const file=decodeURIComponent(url.pathname.slice(1));
    if (url.origin!=='https://archive.invalid' || !file.startsWith('ppt/') || /\\|\.\./.test(file)) continue;
    result.set(attr(r,'Id'),{type,file});
  }
  return result;
}

const palette={
  dk1:'000000',dk2:'1F497D',lt1:'FFFFFF',lt2:'EEECE1',accent1:'4F81BD',accent2:'C0504D',
  accent3:'9BBB59',accent4:'8064A2',accent5:'4BACC6',accent6:'F79646',hlink:'0000FF'
};
function themeColors(theme,master) {
  const scheme={...palette};
  for (const item of first(theme,'clrScheme')?.children || []) {
    const color=item.firstElementChild;
    const value=attr(color,'lastClr') || attr(color,'val');
    if (/^[A-Fa-f0-9]{6}$/.test(value)) scheme[item.localName]=value;
  }
  const mapping=child(master,'clrMap');
  for (const [k,v] of Object.entries({tx1:'dk1',tx2:'dk2',bg1:'lt1',bg2:'lt2'})) {
    scheme[k]=scheme[attr(mapping,k)] || scheme[v];
  }
  return scheme;
}

export function presentation(bytes) {
  const data=unpack(bytes), shared=new Map();
  function part(path) {
    if (!path) return null;
    if (shared.has(path)) return shared.get(path);
    const root=xml(data[path]);
    const relPath=path.replace(/([^/]+)$/,'_rels/$1.rels');
    const refs=links(data[relPath],path);
    const result={root,refs,tree:child(root,'cSld','spTree'),
      related:type=>[...refs.values()].find(item=>item.type===type)?.file};
    if (/^ppt\/(?:slideLayouts|slideMasters|theme)\//.test(path) && shared.size<20) shared.set(path,result);
    return result;
  }
  const main=part('ppt/presentation.xml');
  const size=child(main.root,'sldSz');
  const width=num(size,'cx')/12700, height=num(size,'cy')/12700;
  check(width>=10 && width<=4032 && height>=10 && height<=4032, 'Проверьте размер слайдов.');
  const order=children(child(main.root,'sldIdLst'),'sldId').map(el=>main.refs.get(attr(el,'r:id'))?.file);
  check(order.length>0 && order.length<=2000 && order.every(Boolean));
  return {width,height,count:order.length,data,slide(number) {
    const slide=part(order[number-1]);
    check(slide.tree);
    const layout=part(slide.related('slideLayout'));
    const master=part(layout?.related('slideMaster'));
    const theme=part(master?.related('theme') || main.related('theme'));
    return {slide,layout,master,palette:themeColors(theme?.root,master?.root)};
  }};
}
