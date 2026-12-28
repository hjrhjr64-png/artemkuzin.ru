import {loadImage} from '../../compressor/files.js';

// Open Illustrator's standard PDF representation only. No PostScript execution.
export async function designImage(file,source,signal) {
  signal.throwIfAborted();
  let blob;
  if (source==='ai') {
    if (!(await file.slice(0,1024).text()).includes('%PDF-')) {
      throw new Error('Включите совместимость с PDF при сохранении AI в Illustrator.');
    }
    const {convert}=await import('../docs/index.js');
    blob=await convert(file,'png',{source:'pdf',pages:'1'},signal);
  } else if (source==='svgz') {
    try {
      const reader=file.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
      const parts=[];
      let size=0;
      try {
        while(true){
          const {value,done}=await reader.read();
          if (done) break;
          signal.throwIfAborted();
          size+=value.length;
          if (size>16*1024**2) throw new Error();
          parts.push(value);
        }
      } finally { await reader.cancel(); }
      blob=new Blob(parts,{type:'image/svg+xml'});
    } catch {
      signal.throwIfAborted();
      throw new Error('Проверьте SVGZ. Распакованный рисунок должен быть до 16 МБ.');
    }
  } else {
    const view=new DataView(await file.arrayBuffer());
    if (view.byteLength<16 || view.getUint32(0)!==0x69636e73 || view.getUint32(4)!==view.byteLength) {
      throw new Error('Ошибка в заголовке ICNS.');
    }
    let best=0;
    for(let i=8;i+8<=view.byteLength;){
      const size=view.getUint32(i+4);
      if (size<8 || i+size>view.byteLength) throw new Error('Повреждён ICNS.');
      if (size>=32 && view.getUint32(i+8)===0x89504e47){
        const w=view.getUint32(i+24),h=view.getUint32(i+28);
        if (w===h && w>best && w<=1024) {
          best=w;
          blob=file.slice(i+8,i+size,'image/png');
        }
      }
      i+=size;
    }
    if (!blob) throw new Error('Нужен ICNS со встроенным изображением PNG.');
  }
  signal.throwIfAborted();
  return loadImage(new File([blob],source==='svgz'?'input.svg':'input.png',{type:blob.type}),signal);
}

export async function macIcon(image) {
  const entries=[[16,'icp4'],[32,'icp5'],[64,'icp6'],[128,'ic07'],[256,'ic08'],[512,'ic09'],[1024,'ic10']];
  const side=Math.max(image.width,image.height);
  const input=new OffscreenCanvas(side,side),parts=[];
  input.getContext('2d').putImageData(image,Math.floor((side-image.width)/2),Math.floor((side-image.height)/2));
  function header(key,size) {
    const view=new DataView(new ArrayBuffer(8));
    for(let i=0;i<4;i++) view.setUint8(i,key.charCodeAt(i));
    view.setUint32(4,size+8);
    return view;
  }
  let total=0;
  for(const [size,key] of entries) {
    if (size>side && size!==16) break;
    const frame=new OffscreenCanvas(size,size);
    const ctx=frame.getContext('2d');
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(input,0,0,size,size);
    const png=await frame.convertToBlob({type:'image/png'});
    parts.push(header(key,png.size),png);
    total+=png.size+8;
  }
  return new Blob([header('icns',total),...parts],{type:'image/icns'});
}
