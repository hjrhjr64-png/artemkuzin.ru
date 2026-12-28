import {check} from '../picture/limits.js';
import {encode,decode} from '../../compressor/codecs.js';

export const blends = new Map([
  ['normal','src-over'], ['multiply','multiply'], ['screen','screen'], ['overlay','overlay'],
  ['darken','darken'], ['lighten','lighten'], ['color dodge','color-dodge'], ['color burn','color-burn'],
  ['hard light','hard-light'],['soft light','soft-light'],['difference','difference'],['exclusion','exclusion'],
  ['hue','hue'],['saturation','saturation'],['color','color'],['luminosity','luminosity'],['linear dodge','plus']
]);

export function budget(initial=0) {
  let total=initial,nodes=0;
  return (width=0,height=0,depth=0)=>{
    if (width || height) check(width,height);
    total+=width*height*4;
    if (total>192*1024**2 || ++nodes>1024 || depth>32)
      throw new Error('Документ слишком сложный. Уменьшите размер или число слоёв.');
  };
}

export function pixels({width,height,data}) {
  check(width,height);
  if (data instanceof Uint8ClampedArray) return new ImageData(data,width,height);
  const image = new ImageData(width,height);
  for (let i=0;i<data.length;i++) {
    image.data[i]=data instanceof Float32Array ? 255*(i%4===3 ? data[i] : Math.pow(Math.max(0,data[i]),1/2.2)) :
      data instanceof Uint16Array ? data[i]/257 : data[i];
  }
  return image;
}

export async function png(input) {
  return new Uint8Array(await encode(pixels(input),'oxipng',{level:0}));
}

export async function readPNG(bytes,account) {
  if (bytes?.length<33 || !bytes) throw new Error('В архиве отсутствует изображение слоя.');
  const header = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if (header.getUint32(0)!==0x89504e47 || header.getUint32(4)!==0x0d0a1a0a || header.getUint32(12)!==0x49484452) {
    throw new Error('Поддерживаются только растровые слои PNG.');
  }
  account(header.getUint32(16),header.getUint32(20));
  return pixels(await decode(bytes,'oxipng'));
}

// The full PSD remains untouched. Portable layers receive a copy of the
// rendered transparency because ORA does not have portable Photoshop masks.
export function masked(layer) {
  if (!layer.imageData) return new ImageData(1,1);
  const image=pixels(layer.imageData);
  const mask=layer.realMask?.imageData ? layer.realMask : layer.mask;
  if (!mask?.imageData || mask.disabled) return image;
  const {width,height,data}=pixels(mask.imageData);
  const dx=(layer.left||0)-(mask.left||0),dy=(layer.top||0)-(mask.top||0);
  const out=new ImageData(image.data.slice(),image.width,image.height);
  for(let y=0;y<image.height;y++) for(let x=0;x<image.width;x++) {
    const a=x+dx,b=y+dy;
    const alpha=a>=0 && a<width && b>=0 && b<height ? data[(b*width+a)*4] : mask.defaultColor??255;
    out.data[(y*image.width+x)*4+3]*=alpha/255;
  }
  return out;
}

export function render(doc) {
  const {width,height}=doc;
  function paint(children,depth) {
    if ((depth+1)*width*height>48000000) throw new Error('Группы занимают слишком много памяти.');
    const canvas=new OffscreenCanvas(width,height);
    const ctx=canvas.getContext('2d');
    for (const layer of children) {
      if (layer.hidden) continue;
      const mode=blends.get(layer.blendMode);
      ctx.globalAlpha=(layer.opacity??1)*(layer.fillOpacity??1);
      ctx.globalCompositeOperation=mode==='plus' ? 'lighter' : !mode || mode==='src-over' ? 'source-over' : mode;
      if (layer.children) {
        const group=paint(layer.children,depth+1);
        ctx.drawImage(group,0,0);
        group.width=0;
      } else if (layer.imageData) {
        const image=masked(layer);
        const tile=new OffscreenCanvas(image.width,image.height);
        tile.getContext('2d').putImageData(image,0,0);
        ctx.drawImage(tile,layer.left||0,layer.top||0);
        tile.width=0;
      }
    }
    return canvas;
  }
  const canvas=paint(doc.children,0);
  const result=canvas.getContext('2d').getImageData(0,0,width,height);
  canvas.width=0;
  return result;
}
