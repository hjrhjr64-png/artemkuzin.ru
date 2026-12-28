import { gunzipSync } from '../fflate.js';
import { SaxesParser } from '../layers/vendor/saxes.js';
import { draw,stitches } from './drawing.js';

const check=x=>{if (!x) throw new Error();};
const safeTags=new Set('svg g path defs rect circle ellipse line polyline polygon text tspan clipPath linearGradient radialGradient stop pattern image'.split(' '));
const geometry=new Set('path rect circle ellipse line polyline polygon text image'.split(' '));
const presentation=new Set('fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-opacity stroke-dasharray stroke-dashoffset stroke-miterlimit opacity font-family font-weight font-style font-size text-anchor dominant-baseline clip-path clip-rule stop-color stop-opacity text-decoration display visibility'.split(' '));
const attributes=new Set('id d transform x y x1 y1 x2 y2 cx cy rx ry dx dy r width height points offset gradientUnits gradientTransform patternUnits patternTransform fx fy textLength lengthAdjust'.split(' '));
const escape=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');

// Rebuild the decoder output from drawing primitives. Preserve local paint
// references only. Never return user-supplied markup, CSS or active elements.
function clean(xml) {
  check(xml.length<=24*1048576 && !/<!DOCTYPE|<!ENTITY/i.test(xml));
  const parser=new SaxesParser();
  let depth=0,skip=0,count=0,content=false,out='';
  parser.on('opentag',({name,attributes:a})=>{
    check(++depth<=128 && ++count<=150000);
    if (skip) return;
    if (depth===1) {
      check(name==='svg');
      let box=(a.viewBox||'').trim().split(/[ ,]+/).map(Number);
      if (box.length!==4) box=[0,0,parseFloat(a.width),parseFloat(a.height)];
      check(box.every(Number.isFinite) && box[2]>0 && box[3]>0);
      const k=2048/Math.max(box[2],box[3]);
      out='<svg xmlns="http://www.w3.org/2000/svg" width="'+Math.max(1,Math.round(box[2]*k))+
        '" height="'+Math.max(1,Math.round(box[3]*k))+'" viewBox="'+box.join(' ')+'">';
      return;
    }
    if (!safeTags.has(name)||name==='svg'||a['data-corel-hidden']==='true') {skip=depth;return;}
    const source=a.href||a['xlink:href'];
    if (name==='image' && !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=\r\n]+$/.test(source)) {skip=depth;return;}
    if (geometry.has(name)) content=true;
    out+='<'+name;
    if (name==='image') out+=' href="'+source+'"';
    for (const part of (a.style||'').split(';')) {
      const i=part.indexOf(':'),k=part.slice(0,i).trim();
      if (i>0 && presentation.has(k)) a[k]=part.slice(i+1).trim();
    }
    for (const [k,v] of Object.entries(a)) {
      if (!attributes.has(k) && !presentation.has(k)) continue;
      if (/[\\<>@;{}]/.test(v) || (/url|:\/\/|javascript:|data:|expression/i.test(v) && !/^url\(#[\w.-]+\)$/.test(v))) continue;
      out+=' '+k+'="'+escape(v)+'"';
    }
    out+='>';
  });
  parser.on('text',s=>{ if (!skip && depth) out+=escape(s); });
  parser.on('closetag',({name})=>{
    if (!skip) out+='</'+name+'>';
    if (skip===depth) skip=0;
    depth--;
  });
  parser.write(xml).close();
  check(content && out.length<=24*1048576);
  return out;
}

async function corel(bytes) {
  const {convertWithCorelEngine}=await import('./vendor/corel.js');
  const [wasm,data]=await Promise.all(['corel.wasm','icu.txt'].map(async name=>{
    const response=await fetch(new URL('./vendor/'+name,import.meta.url));
    check(response.ok);
    return name.endsWith('.txt')?response.text():new Uint8Array(await response.arrayBuffer());
  }));
  const bin=atob(data),compressed=new Uint8Array(bin.length);
  for (let i=0;i<bin.length;i++) compressed[i]=bin.charCodeAt(i);
  const icu=gunzipSync(compressed,{out:new Uint8Array(28566176)});
  const result=await convertWithCorelEngine(bytes,wasm,icu);
  if (result.error || !result.pages.length) throw new Error('Не удалось прочитать CorelDRAW. Версия или эффекты могут не поддерживаться.');
  return clean(result.pages[0]);
}

async function metafile(bytes,source) {
  const {detectFileType,renderToSvg}=await import('./vendor/metafile.js');
  if (source==='wmz') {
    check(bytes.length>=18 && bytes[0]===31 && bytes[1]===139);
    const length=new DataView(bytes.buffer).getUint32(bytes.length-4,true);
    check(length>=18 && length<=32*1048576);
    bytes=gunzipSync(bytes,{out:new Uint8Array(length+1)});
    check(bytes.length===length);
  }
  const type=detectFileType(bytes);
  check(source==='emf'?['emf','emf+'].includes(type):['wmf','placeable-wmf'].includes(type));
  return clean(renderToSvg(bytes,{viewWidth:2048,viewHeight:2048}));
}

self.onmessage=async({data:{file,source,kind}})=>{
  try {
    const bytes=new Uint8Array(await file.arrayBuffer());
    let xml;
    if (kind==='stitch') {
      const {getReader}=await import('./vendor/stitches.js');
      xml=stitches(bytes,source,getReader);
    } else if (kind==='drawing') xml=draw(bytes,source);
    else if (['emf','wmf','wmz'].includes(source)) xml=await metafile(bytes,source);
    else xml=await corel(bytes);
    check(xml && xml.length<=24*1048576);
    self.postMessage({blob:new Blob([xml],{type:'image/svg+xml'})});
  } catch (e) {
    self.postMessage({error:/^Не удалось прочитать CorelDRAW/.test(e.message)?e.message:'Не удалось прочитать рисунок. Проверьте формат, версию и сложность файла.'});
  }
};
