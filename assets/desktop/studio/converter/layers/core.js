import {check} from '../picture/limits.js';
import {budget,pixels,readPNG,render} from './pixels.js';

const photoshop='image/vnd.adobe.photoshop';
const limits={useImageData:true,skipThumbnail:true,totalMemoryLimit:224*1024**2};
async function psdTools() {
  const codec=await import('../picture/vendor/psd.js');
  codec.initializeCanvas((w,h)=>new OffscreenCanvas(w,h),(w,h)=>new ImageData(w,h));
  return codec;
}

function visit(children,fn,depth=0) {
  for (const layer of children||[]) {
    fn(layer,depth);
    if (layer.children) visit(layer.children,fn,depth+1);
  }
}

function inspect(doc,account) {
  check(doc.width,doc.height);
  visit(doc.children,(layer,depth)=>{
    if (layer.imageData) account(layer.imageData.width,layer.imageData.height,depth);
    else account(0,0,depth);
    for (const mask of [layer.mask,layer.realMask]) {
      if (mask?.imageData) account(mask.imageData.width,mask.imageData.height,depth);
    }
  });
}

function flat(imageData,name='Изображение') {
  return {width:imageData.width,height:imageData.height,imageData,children:[{name,imageData}]};
}

function header(input,source) {
  const v=new DataView(input);
  if (!['psd','psb'].includes(source) || v.byteLength<26 || v.getUint32(0)!==0x38425053 ||
    v.getUint16(4)!==(source==='psd'?1:2)) throw new Error('Проверьте заголовок и расширение PSD или PSB.');
  check(v.getUint32(18),v.getUint32(14));
}

async function readAdobe(input,source,account,preview=false,skipLinks=false) {
  header(input,source);
  const {readPsd}=await psdTools();
  const options={...limits,skipLinkedFilesData:preview||skipLinks,skipLayerImageData:preview};
  let doc;
  try { doc=readPsd(input,options); }
  catch (error) {
    // Layer data can still be present when the merged preview is absent.
    doc=readPsd(input,{...options,skipLayerImageData:false,skipCompositeImageData:true});
    if (!doc.children?.length) throw error;
  }
  inspect(doc,account);
  if (!doc.imageData) doc.imageData=render(doc);
  if (!doc.children?.length) doc.children=flat(doc.imageData).children;
  return doc;
}

export async function flatten(input,source) {
  if (source==='xcf') return (await open(input,source,budget())).imageData;
  if (source==='ora' || source==='kra') {
    const {unpack,original,readORA}=await import('./archive.js');
    const files=unpack(input,source==='kra');
    if (source==='kra' || (files['mergedimage.png'] && await original(files))) {
      return readPNG(files['mergedimage.png'],budget());
    }
    return (await readORA(files)).imageData;
  }
  return pixels((await readAdobe(input,source,budget(),true)).imageData);
}

function structure(doc) {
  const signature=[];
  visit(doc.children,(layer,depth)=>{
    signature.push([depth,layer.name??'',!!layer.children,!!layer.hidden,Math.round((layer.opacity??1)*255),
      layer.text?.text??null,!!layer.mask]);
  });
  visit(doc.children,layer=>{
    const placed=layer.placedLayer;
    if (placed) signature.push(['smart',placed.id,placed.transform]);
    if (layer.effects) {
      const keys=['dropShadow','innerShadow','outerGlow','innerGlow','bevel','solidFill','satin','stroke','gradientOverlay','patternOverlay'];
      signature.push(keys.map(key=>Array.isArray(layer.effects[key])?layer.effects[key].length:Number(!!layer.effects[key])));
    }
  });
  signature.push((doc.linkedFiles||[]).map(link=>link.id).sort());
  return JSON.stringify(signature);
}

async function write(doc,target,backup,originals) {
  inspect(doc,budget());
  if (target==='ora') return (await import('./archive.js')).writeORA(doc,backup);
  if (!['psd','psb'].includes(target)) throw new Error('Выберите PSD, PSB или ORA.');
  visit(doc.children,layer=>{
    if (layer.text?.orientation==='vertical') {
      throw new Error('Для вертикального текста выберите ZIP слоёв или ORA с исходником.');
    }
  });
  const {writePsd,readPsd}=await psdTools();
  const signature=structure(doc);
  const content=writePsd(doc,{psb:target==='psb',noBackground:true});
  if (target==='psd'&&content.byteLength>0x7fffffff) throw new Error('Размер превышает возможности PSD. Используйте PSB.');
  const result=readPsd(content,{...limits,skipLayerImageData:true,skipCompositeImageData:true,skipLinkedFilesData:true});
  if (structure(result)!==signature) throw new Error('Структура слоёв изменилась. Выберите ZIP с исходным документом.');
  const blob=new Blob([content],{type:photoshop});
  if (!originals?.size) return blob;
  const {insertOriginals}=await import('./photoshop.js');
  return insertOriginals(blob,originals);
}

export function single(image,target) {
  return write(flat(image),target);
}

async function open(input,source,account) {
  if (source==='xcf') return (await import('./xcf.js')).readXCF(input,account);
  if (source==='ora') {
    const {unpack,readORA}=await import('./archive.js');
    return readORA(unpack(input),account);
  }
  return readAdobe(input,source,account);
}

export async function convertLayered(input,source,target,progress) {
  progress(.05);
  if (source==='ora' && (target==='psd' || target==='psb')) {
    const {unpack,original,readORA}=await import('./archive.js');
    const files=unpack(input);
    const embedded=await original(files);
    if (embedded) {
      const {Source,transplant}=await import('./photoshop.js');
      const original=new Blob([embedded.input]);
      new Source(original).header(embedded.source);
      if (target===embedded.source) return new Blob([embedded.input],{type:photoshop});
      return transplant(original,embedded.source,target,progress);
    }
    progress(.35);
    return write(await readORA(files),target);
  }
  const doc=['psd','psb'].includes(source)
    ? await readAdobe(input,source,budget(),false,true)
    : await open(input,source,budget());
  progress(.5);
  if (target==='layers') return (await import('./archive.js')).layerZip(doc,source,input);
  return write(doc,target,{source,input});
}

// The same embedded asset can be placed multiple times. Give every input
// document its own ID map, preserving shared instances within a document.
function uuid() {
  const b=crypto.getRandomValues(new Uint8Array(16));
  b[6]=(b[6]&15)|64;
  b[8]=(b[8]&63)|128;
  return Array.from(b,(n,i)=>([4,6,8,10].includes(i)?'-':'')+n.toString(16).padStart(2,'0')).join('');
}

function translate(layer,x,y,ids) {
  const {name,opacity,hidden,blendMode,clipping,fillOpacity,opened}=layer;
  const item={name,opacity,hidden,blendMode,clipping,fillOpacity,opened};
  if (layer.text && !layer.text.textOnPath && !layer.text.textPath && layer.text.orientation!=='vertical') {
    const transform=[...(layer.text.transform||[1,0,0,1,0,0])];
    transform[4]+=x;
    transform[5]+=y;
    item.text={...layer.text,transform};
    delete item.text.index;
  }
  if (layer.placedLayer) {
    const placed=layer.placedLayer,id=ids.get(placed.id);
    if (!id) throw new Error('Не найдена связь смарт-объекта. Выберите «PSD со смарт-объектами».');
    const move=points=>points.map((n,i)=>n+(i%2?y:x));
    item.placedLayer={...placed,id,placed:uuid(),transform:move(placed.transform)};
    if (placed.nonAffineTransform) item.placedLayer.nonAffineTransform=move(placed.nonAffineTransform);
  }
  if (layer.adjustment) item.adjustment=layer.adjustment;
  if (layer.effects) item.effects=layer.effects;
  if (layer.children) item.children=layer.children.map(child=>translate(child,x,y,ids));
  else {
    item.left=x+(layer.left||0);
    item.top=y+(layer.top||0);
    if (layer.imageData) item.imageData=pixels(layer.imageData);
  }
  for (const key of ['mask','realMask']) {
    const mask=layer[key];
    if (mask?.imageData) item[key]={...mask,left:x+(mask.left||0),top:y+(mask.top||0),
      right:x+(mask.right||0),bottom:y+(mask.bottom||0),imageData:pixels(mask.imageData)};
  }
  return item;
}

export async function assemble(images,target,progress) {
  const account=budget(),docs=[],linkedFiles=[],originals=new Map();
  // Retain a bounded set of source composites for preview-only readers.
  // Photoshop will still see the original, individually editable group layers.
  let previewBytes=0;
  for (const {file,source,name,imageData,embed} of images) {
    if (file) {
      const ids=new Map();
      if (embed && (source==='psd'||source==='psb')) {
        const {Source}=await import('./photoshop.js');
        const {preview}=await import('./composite.js');
        const {width,height}=new Source(file).header(source);
        // Only scale the placement. Its original dimensions and file contents
        // remain available when the object is opened in Photoshop.
        const factor=Math.min(1,16384/Math.max(width,height),width*height<=16000000?1:Math.sqrt(15990000/(width*height)));
        const fit=Math.max(1,Math.floor(width*factor));
        const image=preview(file,source,fit) || await flatten(await file.arrayBuffer(),source);
        const {width:w,height:h}=image,id=uuid();
        account(w,h);
        linkedFiles.push({id,name:file.name,type:'8BPS',data:new Uint8Array(4)});
        originals.set(id,file);
        ids.set(id,id);
        const placedLayer={id,type:'raster',width,height,transform:[0,0,w,0,w,h,0,h],
          resolution:{units:'Density',value:72}};
        docs.push({width:w,height:h,ids,layer:{name,imageData:image,placedLayer}});
      } else {
        const doc=await open(await file.arrayBuffer(),source,account);
        for (const link of doc.linkedFiles||[]) {
          if (ids.has(link.id)) throw new Error('Повторяющийся ресурс. Выберите «PSD со смарт-объектами».');
          const id=uuid();
          ids.set(link.id,id);
          linkedFiles.push({...link,id});
        }
        let composite;
        if ((source==='psd'||source==='psb') && doc.imageData &&
            previewBytes+doc.width*doc.height*4<=64*1024**2) {
          composite=pixels(doc.imageData);
          previewBytes+=composite.data.byteLength;
        }
        docs.push({width:doc.width,height:doc.height,ids,composite,layer:{name,children:doc.children}});
      }
    } else {
      account(imageData.width,imageData.height);
      docs.push({width:imageData.width,height:imageData.height,layer:{name,imageData}});
    }
    progress(.6*docs.length/images.length);
  }
  const width=Math.max(...docs.map(d=>d.width)),height=Math.max(...docs.map(d=>d.height));
  check(width,height);
  const children=docs.map(d=>translate(d.layer,Math.floor((width-d.width)/2),Math.floor((height-d.height)/2),d.ids));
  const doc={width,height,children,linkedFiles};
  const views=docs.map((d,i)=>d.composite?{
    imageData:d.composite,left:Math.floor((width-d.width)/2),top:Math.floor((height-d.height)/2)
  }:children[i]);
  doc.imageData=render({width,height,children:views});
  progress(.8);
  return write(doc,target,undefined,originals);
}
