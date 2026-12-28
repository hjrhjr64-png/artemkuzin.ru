import { attr, child, children, first, num, check } from './package.js';
import { paintText, color } from './text.js';

const pt=(node,key)=>num(node,key)/12700;
const enabled=(node,key)=>['1','true'].includes(attr(node,key));
function fill(node,env,w,h,fallback=null) {
  if (child(node,'noFill')) return null;
  const gradient=child(node,'gradFill');
  const stops=children(child(gradient,'gsLst'),'gs');
  if (stops.length) {
    const angle=num(child(gradient,'lin'),'ang')*Math.PI/10800000;
    const dx=Math.cos(angle)*w/2, dy=Math.sin(angle)*h/2;
    const paint=env.ctx.createLinearGradient(w/2-dx,h/2-dy,w/2+dx,h/2+dy);
    stops.forEach(stop=>paint.addColorStop(Math.min(1,Math.max(0,num(stop,'pos')/100000)),color(stop,env.palette,'#fff')));
    return paint;
  }
  return color(child(node,'solidFill'),env.palette,fallback);
}

function lineStyle(line,env,fallback) {
  const stroke=fill(line,env,0,0,fallback);
  if (!stroke) return false;
  const ctx=env.ctx;
  ctx.lineWidth=Math.max(.15,pt(line,'w') || .8);
  ctx.strokeStyle=stroke;
  ctx.setLineDash(/dot/i.test(attr(child(line,'prstDash'),'val'))?[1,2]:/dash/i.test(attr(child(line,'prstDash'),'val'))?[4,3]:[]);
  return true;
}

function shapePath(ctx,props,w,h) {
  const preset=attr(child(props,'prstGeom'),'prst');
  ctx.beginPath();
  const custom=child(props,'custGeom','pathLst','path');
  if (custom) {
    const sx=w/Math.max(1,num(custom,'w')), sy=h/Math.max(1,num(custom,'h'));
    for (const seg of custom.children) {
      const points=children(seg,'pt').flatMap(p=>[num(p,'x')*sx,num(p,'y')*sy]);
      if (seg.localName==='moveTo') ctx.moveTo(...points);
      else if (seg.localName==='lnTo') ctx.lineTo(...points);
      else if (seg.localName==='cubicBezTo') ctx.bezierCurveTo(...points);
      else if (seg.localName==='quadBezTo') ctx.quadraticCurveTo(...points);
      else if (seg.localName==='close') ctx.closePath();
    }
  } else if (preset==='ellipse') ctx.ellipse(w/2,h/2,w/2,h/2,0,0,Math.PI*2);
  else if (preset==='line' || preset==='straightConnector1') { ctx.moveTo(0,0);ctx.lineTo(w,h); }
  else if (preset==='triangle') { ctx.moveTo(w/2,0);ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.closePath(); }
  else if (preset==='diamond') { ctx.moveTo(w/2,0);ctx.lineTo(w,h/2);ctx.lineTo(w/2,h);ctx.lineTo(0,h/2);ctx.closePath(); }
  else if (preset==='roundRect') ctx.roundRect(0,0,w,h,Math.min(w,h)/6);
  else ctx.rect(0,0,w,h);
}

function tableGrid(tbl,env,w,h) {
  const rows=children(tbl,'tr');
  const cols=children(child(tbl,'tblGrid'),'gridCol');
  check(rows.length*cols.length<=12000,'Слишком много ячеек в таблице слайда.');
  const widths=cols.map(c=>pt(c,'w')), heights=rows.map(r=>pt(r,'h'));
  const sum=values=>values.reduce((a,b)=>a+b,0);
  const sx=w/(sum(widths)||1),sy=h/(sum(heights)||1);
  const props=child(tbl,'tblPr'),ctx=env.ctx;
  let y=0;
  for (const [r,row] of rows.entries()) {
    let x=0;
    for (const [c,cell] of children(row,'tc').entries()) {
      check(c<cols.length);
      if (!enabled(cell,'hMerge') && !enabled(cell,'vMerge')) {
        const colSpan=num(cell,'gridSpan',1), rowSpan=num(cell,'rowSpan',1);
        check(colSpan>=1 && c+colSpan<=cols.length && rowSpan>=1 && r+rowSpan<=rows.length);
        const cw=sx*sum(widths.slice(c,c+colSpan)), ch=sy*sum(heights.slice(r,r+rowSpan));
        const style=child(cell,'tcPr');
        const header=enabled(props,'firstRow') && !r;
        const isBand=enabled(props,'bandRow') && r%2===1;
        const auto=header?'#'+env.palette.accent1:isBand?'#dce6f1':'#fff';
        const paint=fill(style,env,cw,ch,auto);
        ctx.save();
        ctx.translate(x,y);
        if (paint) { ctx.fillStyle=paint;ctx.fillRect(0,0,cw,ch); }
        for (const [key,x1,y1,x2,y2] of [['lnT',0,0,cw,0],['lnB',0,ch,cw,ch],['lnL',0,0,0,ch],['lnR',cw,0,cw,ch]]) {
          if (!lineStyle(child(style,key),env,'#fff')) continue;
          ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
        }
        paintText(child(cell,'txBody'),cw,ch,env,{cell:style,anchor:'ctr',color:header?'#fff':'#123'});
        ctx.restore();
      }
      x+=widths[c]*sx;
    }
    y+=heights[r]*sy;
  }
}

// Only raster formats are handed to the native decoder. Embedded HTML/SVG,
// external links and the source path never enter a browsing context.
function imageMime(bytes) {
  if (bytes[0]===137 && bytes[1]===80 && bytes[2]===78 && bytes[3]===71) return 'image/png';
  if (bytes[0]===255 && bytes[1]===216 && bytes[2]===255) return 'image/jpeg';
  if (bytes[0]===71 && bytes[1]===73 && bytes[2]===70) return 'image/gif';
  if (bytes[0]===66 && bytes[1]===77) return 'image/bmp';
  if (bytes[0]===82 && bytes[1]===73 && bytes[8]===87 && bytes[9]===69) return 'image/webp';
  throw new Error('В презентации есть неподдерживаемая картинка. Используйте PNG или JPG.');
}

function imageSize(bytes,type) {
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if (type==='image/png') return [view.getUint32(16),view.getUint32(20)];
  if (type==='image/gif') return [view.getUint16(6,true),view.getUint16(8,true)];
  if (type==='image/bmp') return [view.getUint32(18,true),Math.abs(view.getInt32(22,true))];
  if (type==='image/webp') {
    if (bytes[15]===88) return [1+(view.getUint32(24,true)&0xffffff),1+(view.getUint32(27,true)&0xffffff)];
    if (bytes[15]===76) return [1+(view.getUint32(21,true)&0x3fff),1+((view.getUint32(21,true)>>>14)&0x3fff)];
    return [view.getUint16(26,true)&0x3fff,view.getUint16(28,true)&0x3fff];
  }
  for (let i=2;i+8<bytes.length;) {
    check(bytes[i++]===255);
    while (bytes[i]===255) i++;
    const marker=bytes[i++];
    if (marker>=0xc0 && marker<=0xcf && ![0xc4,0xc8,0xcc].includes(marker)) {
      return [view.getUint16(i+5),view.getUint16(i+3)];
    }
    const length=view.getUint16(i);
    check(length>=2);
    i+=length;
  }
  throw new Error('В презентации есть повреждённое изображение.');
}

async function picture(node,part,env,w,h) {
  const key=attr(child(node,'blip'),'r:embed');
  const link=part.refs.get(key);
  check(link?.type==='image' && link.file.startsWith('ppt/media/') && env.data[link.file],
    'Картинка слайда не встроена. Сохраните её в презентации и повторите.');
  const bytes=env.data[link.file];
  const type=imageMime(bytes);
  const [width,height]=imageSize(bytes,type);
  check(width && height && width*height<=32000000,'Слишком большая картинка на слайде.');
  const image=await createImageBitmap(new Blob([bytes],{type}));
  try {
    env.signal.throwIfAborted();
    env.pixels+=image.width*image.height;
    check(image.width*image.height<=32000000 && env.pixels<=100000000,'Слишком большой объём картинок на слайде.');
    const clip=child(node,'srcRect');
    const left=num(clip,'l')/100000, top=num(clip,'t')/100000;
    const sw=1-left-num(clip,'r')/100000, sh=1-top-num(clip,'b')/100000;
    check(sw>0 && sh>0);
    env.ctx.drawImage(image,image.width*left,image.height*top,image.width*sw,image.height*sh,0,0,w,h);
  } finally { image.close(); }
}

function placeholder(part,ph) {
  if (!part?.tree || !ph) return null;
  const idx=attr(ph,'idx'), type=attr(ph,'type')||'body';
  const shapes=children(part.tree,'sp');
  return shapes.find(s=>idx && attr(first(s,'ph'),'idx')===idx) ||
    shapes.find(s=>attr(first(s,'ph'),'type')===type);
}

function matrix(ctx,xf) {
  const off=child(xf,'off'),ext=child(xf,'ext');
  const x=pt(off,'x'),y=pt(off,'y'),w=pt(ext,'cx'),h=pt(ext,'cy');
  check(w>=0 && h>=0 && w<100000 && h<100000);
  ctx.translate(x+w/2,y+h/2);
  ctx.rotate(num(xf,'rot')*Math.PI/10800000);
  ctx.scale(enabled(xf,'flipH')?-1:1,enabled(xf,'flipV')?-1:1);
  ctx.translate(-w/2,-h/2);
  return {w,h};
}

async function draw(node,part,env,depth) {
  const ctx=env.ctx, kind=node.localName;
  if (!['sp','pic','graphicFrame','grpSp','cxnSp'].includes(kind)) return;
  if (enabled(first(node,'cNvPr'),'hidden')) return;
  const ph=kind==='sp'?first(node,'ph'):null;
  if (ph && part!==env.slide) return;
  const layout=placeholder(env.layout,ph), master=placeholder(env.master,first(layout,'ph')||ph);
  const props=child(node,kind==='grpSp'?'grpSpPr':'spPr');
  const xf=child(props,'xfrm') || child(node,'xfrm') || child(layout,'spPr','xfrm') || child(master,'spPr','xfrm');
  if (!xf) return;
  const {w,h}=matrix(ctx,xf);
  if (kind==='grpSp') {
    const src=child(xf,'chExt'),offset=child(xf,'chOff');
    if (pt(src,'cx') && pt(src,'cy')) ctx.scale(w/pt(src,'cx'),h/pt(src,'cy'));
    ctx.translate(-pt(offset,'x'),-pt(offset,'y'));
    await group(node,part,env,depth+1);
    return;
  }
  if (kind==='graphicFrame') {
    const table=first(node,'tbl');
    check(table,'Слайд содержит диаграмму, SmartArt или вложенный объект. Используйте текстовый режим.');
    tableGrid(table,env,w,h);
    return;
  }
  if (kind==='pic') {
    ctx.save();shapePath(ctx,props,w,h);ctx.clip();
    await picture(child(node,'blipFill'),part,env,w,h);
    ctx.restore();
    return;
  }
  const style=child(node,'style');
  const font=color(child(style,'fontRef'),env.palette);
  const shapeFill=fill(props,env,w,h,color(child(style,'fillRef'),env.palette));
  const imageFill=child(props,'blipFill');
  shapePath(ctx,props,w,h);
  if (shapeFill) { ctx.fillStyle=shapeFill;ctx.fill(); }
  if (imageFill) {
    ctx.save();ctx.clip();
    await picture(imageFill,part,env,w,h);
    ctx.restore();
  }
  const line=child(props,'ln');
  const stroke=color(child(style,'lnRef'),env.palette,line||kind==='cxnSp'?'#222':null);
  if (lineStyle(line,env,stroke)) ctx.stroke();
  const title=['title','ctrTitle'].includes(attr(ph,'type'));
  const masterStyle=child(env.master?.root,'txStyles',title?'titleStyle':ph?'bodyStyle':'otherStyle');
  const defaultBody=child(layout,'txBody','bodyPr') || child(master,'txBody','bodyPr');
  paintText(child(node,'txBody'),w,h,env,{
    size:title?32:18,color:font||'#'+env.palette.tx1,anchor:attr(defaultBody,'anchor'),
    styles:[child(layout,'txBody','lstStyle'),child(master,'txBody','lstStyle'),masterStyle]
  });
}

async function group(tree,part,env,depth=0) {
  check(depth<20,'Слишком глубокая вложенность групп на слайде.');
  for (const shape of tree.children) {
    check(++env.count<=3500,'Слишком много объектов на слайде.');
    env.signal.throwIfAborted();
    env.ctx.save();
    try { await draw(shape,part,env,depth); }
    finally { env.ctx.restore(); }
  }
}

export async function paint(deck,n,canvas,signal) {
  const env={...deck.slide(n),ctx:canvas.getContext('2d'),data:deck.data,signal,characters:0,count:0,pixels:0,runs:[]};
  const {ctx,slide,layout,master,palette}=env;
  ctx.scale(canvas.width/deck.width,canvas.height/deck.height);
  ctx.fillStyle='white';ctx.fillRect(0,0,deck.width,deck.height);
  for (const part of [slide,layout,master]) {
    const bg=child(part?.root,'cSld','bg');
    if (!bg) continue;
    const props=child(bg,'bgPr');
    const paint=fill(props,env,deck.width,deck.height,color(child(bg,'bgRef'),palette));
    if (paint) { ctx.fillStyle=paint;ctx.fillRect(0,0,deck.width,deck.height); }
    if (child(props,'blipFill')) await picture(child(props,'blipFill'),part,env,deck.width,deck.height);
    break;
  }
  if (master?.tree && attr(slide.root,'showMasterSp')!=='0' && attr(layout?.root,'showMasterSp')!=='0') {
    await group(master.tree,master,env);
  }
  if (layout?.tree) await group(layout.tree,layout,env);
  await group(slide.tree,slide,env);
  return env.runs;
}
