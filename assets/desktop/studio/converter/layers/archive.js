import {unzipSync,zipSync,strToU8} from '../fflate.js';
import {check} from '../picture/limits.js';
import {blends,budget,pixels,png,masked,readPNG,render} from './pixels.js';

const type='image/openraster';
const manifest='original/checksums.json';
const invalid='Некорректная структура документа OpenRaster.';
const text=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
const escape=value=>String(value??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'')
  .replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
  .replace(/\n/g,'&#10;').replace(/\r/g,'&#13;').replace(/\t/g,'&#9;');
const json=value=>strToU8(JSON.stringify(value,null,2));

export function unpack(input,krita=false) {
  let total=0;
  const seen=new Set();
  const files=unzipSync(new Uint8Array(input),{filter({name,size,originalSize,compression}) {
    if (krita && name!=='mergedimage.png') return false;
    if (name.endsWith('/')) return false;
    // A stored (uncompressed) original cannot expand. Keep the inflated-data
    // budget for portable PNG layers and for all compressed inputs.
    const stored=/^original\/source\.ps[db]$/.test(name) && compression===0 && size===originalSize;
    if (!stored) total+=Math.max(size,originalSize);
    if (stored && size>input.byteLength) throw new Error(invalid);
    if (!name || name.includes('\\') || name.startsWith('/') || name.split('/').includes('..') ||
      Object.hasOwn(Object.prototype,name) || seen.has(name) || name.length>1024 ||
      seen.size>2048 || total>128*1024**2 || !Number.isSafeInteger(total)) throw new Error(invalid);
    seen.add(name);
    return true;
  }});
  if (!krita && (!files['stack.xml'] || files['stack.xml'].length>2*1024**2 ||
    (files.mimetype && text(files.mimetype).trim()!==type))) throw new Error(invalid);
  return files;
}

// Integrity check for an unmodified round trip. Recompression and archive
// timestamps do not affect it. Any file edit, removal or addition invalidates it.
async function checksum(bytes) {
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}

async function hashes(files) {
  const result={};
  for (const name of Object.keys(files).sort()) {
    if (name!==manifest) result[name]=await checksum(files[name]);
  }
  return result;
}

export async function original(files) {
  const original=files['original/source.psd'] || files['original/source.psb'];
  if (!crypto.subtle || !original || !files[manifest] || files[manifest].length>256*1024) return;
  if (new TextDecoder().decode(files[manifest])!==JSON.stringify(await hashes(files),null,2)) return;
  return {input:original.slice().buffer,source:files['original/source.psd']?'psd':'psb'};
}

function number(value,fallback=0) {
  const n=Number(value??fallback);
  if (!Number.isFinite(n) || Math.abs(n)>1000000) throw new Error(invalid);
  return n;
}

export async function readORA(files,account=budget()) {
  const {SaxesParser}=await import('./vendor/saxes.js');
  const parser=new SaxesParser();
  const parents=[],layers=[],doc={children:[]};
  const modes=new Map([...blends].map(([key,value])=>['svg:'+value,key]));
  let nodes=0,stacks=0;
  parser.on('doctype',()=>{throw new Error(invalid);});
  parser.on('opentag',({name,attributes:a})=>{
    if (++nodes>2048 || parents.length>32) throw new Error('В файле слишком много слоёв.');
    const parent=parents.at(-1);
    if (!parent) {
      if (name!=='image') throw new Error(invalid);
      doc.width=number(a.w);
      doc.height=number(a.h);
      if (!doc.width || !doc.height) throw new Error(invalid);
      check(doc.width,doc.height);
      parents.push({tag:name,layer:doc,x:0,y:0});
      return;
    }
    const x=parent.x+Math.round(number(a.x)),y=parent.y+Math.round(number(a.y));
    if (parent.tag==='image' && name==='stack') {
      if (++stacks!==1) throw new Error(invalid);
      parents.push({tag:name,layer:doc,x,y});
    } else if (name==='stack' || name==='layer') {
      if (parent.tag!=='stack') throw new Error(invalid);
      const layer={name:a.name??'Слой',opacity:Math.max(0,Math.min(1,number(a.opacity,1))),
        hidden:a.visibility==='hidden',blendMode:modes.get(a['composite-op'])||'normal'};
      // OpenRaster stores the top item first. ag-psd expects bottom-first.
      parent.layer.children.unshift(layer);
      if (name==='stack') {
        layer.children=[];
        if (a.isolation==='auto' && layer.blendMode==='normal') layer.blendMode='pass through';
      } else {
        layer.left=x;
        layer.top=y;
        if (!a.src || !Object.hasOwn(files,a.src)) throw new Error('В архиве отсутствует изображение слоя.');
        layers.push([layer,files[a.src]]);
      }
      parents.push({tag:name,layer,x,y});
    } else parents.push({tag:name,x,y});
  });
  parser.on('closetag',()=>parents.pop());
  parser.write(text(files['stack.xml'])).close();
  if (!stacks || !layers.length) throw new Error(invalid);
  for (const [layer,bytes] of layers) layer.imageData=await readPNG(bytes,account);
  doc.imageData=render(doc);
  return doc;
}

export async function writeORA(doc,backup) {
  const files={mimetype:strToU8(type)};
  let index=0;
  async function stack(children,attrs='') {
    let xml='<stack'+attrs+'>';
    for (const layer of [...children].reverse()) {
      const mode=blends.get(layer.blendMode)||'src-over';
      const opacity=(layer.opacity??1)*(layer.fillOpacity??1);
      const attrs=' name="'+escape(layer.name)+'" opacity="'+opacity+'" visibility="'+
        (layer.hidden?'hidden':'visible')+'" composite-op="svg:'+mode+'"';
      if (layer.children) {
        xml+=await stack(layer.children,attrs+' isolation="'+(layer.blendMode==='pass through'?'auto':'isolate')+'"');
      } else {
        const path='data/layer'+(++index)+'.png';
        files[path]=await png(masked(layer));
        xml+='<layer'+attrs+' src="'+path+'" x="'+(layer.left||0)+'" y="'+(layer.top||0)+'"/>';
      }
    }
    return xml+'</stack>';
  }
  const header='<?xml version="1.0" encoding="UTF-8"?><image version="0.0.3" w="'+doc.width+'" h="'+doc.height+'">';
  files['stack.xml']=strToU8(header+await stack(doc.children)+'</image>');
  files['mergedimage.png']=await png(doc.imageData);
  const ratio=Math.min(1,256/Math.max(doc.width,doc.height));
  if (ratio===1) files['Thumbnails/thumbnail.png']=files['mergedimage.png'];
  else {
    const source=new OffscreenCanvas(doc.width,doc.height);
    source.getContext('2d').putImageData(pixels(doc.imageData),0,0);
    const canvas=new OffscreenCanvas(Math.max(1,Math.round(doc.width*ratio)),Math.max(1,Math.round(doc.height*ratio)));
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    source.width=0;
    files['Thumbnails/thumbnail.png']=await png(ctx.getImageData(0,0,canvas.width,canvas.height));
    canvas.width=0;
  }
  if (backup) {
    files['original/source.'+backup.source]=new Uint8Array(backup.input);
    if (crypto.subtle) files[manifest]=json(await hashes(files));
  }
  const portable=Object.entries(files).reduce((sum,[name,file])=>sum+(/^original\/source\.ps[db]$/.test(name)?0:file.length),0);
  if (portable>128*1024**2) throw new Error('Растровые слои ORA занимают больше 128 МБ. Выберите PSD или PSB.');
  const bytes=zipSync(files,{level:0});
  return new Blob([bytes],{type});
}

export async function layerZip(doc,source,input) {
  const files={};
  const original='original.'+source;
  files[original]=new Uint8Array(input);
  files['preview.png']=await png(doc.imageData);
  let index=0;
  async function tree(children,folder) {
    const result=[];
    for (const layer of children) {
      const name=layer.name??'Слой';
      const stem=String(++index).padStart(4,'0')+'-'+name.replace(/[^\p{L}\p{N} _()-]/gu,'_').trim().slice(0,42);
      const path=folder+stem;
      const item={name,id:layer.id,visible:!layer.hidden,opacity:layer.opacity??1,fillOpacity:layer.fillOpacity??1,
        blendMode:layer.blendMode||'normal',clipping:!!layer.clipping,left:layer.left||0,top:layer.top||0,
        width:layer.imageData?.width,height:layer.imageData?.height,text:layer.text?.text,
        smartObject:!!layer.placedLayer,adjustment:layer.adjustment?.type,effects:!!layer.effects,
        vectorMask:!!layer.vectorMask};
      if (layer.placedLayer) {
        const {id,external,transform}=layer.placedLayer;
        const obj=doc.linkedFiles?.find(file=>file.id===id);
        item.placement={id,external:!!(external||obj?.linkedFile),name:obj?.name,transform};
      }
      if (layer.effects) item.layerEffects=Object.keys(layer.effects).filter(key=>
        !['scale','disabled'].includes(key) && layer.effects[key] && typeof layer.effects[key]==='object');
      if (layer.children) item.children=await tree(layer.children,path+'/');
      else if (layer.imageData) {
        item.file=path+'.png';
        files[item.file]=await png(layer.imageData);
      } else item.file=null;
      for (const key of ['mask','realMask']) {
        const mask=layer[key];
        if (!mask?.imageData) continue;
        const file=path+'-'+key+'.png';
        files[file]=await png(mask.imageData);
        item[key]={file,left:mask.left||0,top:mask.top||0,disabled:!!mask.disabled,defaultColor:mask.defaultColor};
      }
      result.push(item);
    }
    return result;
  }
  files['layers.json']=json({width:doc.width,height:doc.height,order:'bottom-to-top',original,
    preview:'preview.png',layers:await tree(doc.children,'layers/')});
  const blob=new Blob([zipSync(files,{level:0})],{type:'application/zip'});
  return {blob,ext:'zip'};
}
