import {PDFDocument,rgb} from '../docs/vendor/pdf-lib.js';
import fontkit from '../docs/vendor/fontkit.js';
import {ensure} from './package.js';

function face(f) {
  const family=f.family || 'Sans';
  const suffix=(f.bold?'Bold':'')+(f.italic?(family==='Serif'?'Italic':'Oblique'):'');
  return 'DejaVu'+(family==='Mono'?'SansMono':family)+(suffix?'-'+suffix:'');
}
function ink(hex) {
  const n=Number.parseInt((hex || '#000000').slice(1),16);
  return rgb((n>>16)/255,((n>>8)&255)/255,(n&255)/255);
}

function place(dest,commands,x,y,scale=1) {
  for (const cmd of commands) dest.push({...cmd,x:cmd.x*scale+x,y:cmd.y*scale+y,
    size:(cmd.size||0)*scale,w:(cmd.w||0)*scale,h:(cmd.h||0)*scale});
}

function paragraph(block,width,measure) {
  const chunks=[];
  let line=[],used=0,limit=0,offset;
  function reset() {
    line=[];used=0;
    offset=Math.min(width*.5,(block.left||0)+(chunks.length?0:block.indent||0));
    limit=Math.max(2,width-offset-(block.right||0));
  }
  reset();
  function flush() {
    while (line.length && line.at(-1).text===' ') used-=line.pop().w;
    const ascent=line.reduce((n,a)=>Math.max(n,a.image?a.h:a.size),0) || block.font?.size || 11;
    const height=ascent*Math.max(1.16,block.line || 1.2);
    const y=chunks.length?0:block.before || 0;
    const commands=[];
    let x=offset+Math.max(0,limit-used)*(block.align==='center'?.5:block.align==='right'?1:0);
    if (block.fill) commands.push({x:0,y,w:width,h:height,fill:block.fill});
    for (const part of line) {
      if (part.text!==' ') commands.push({...part,x,y:y+ascent-(part.image?part.h:part.size)});
      x+=part.w;
    }
    chunks.push({commands,height:height+y});
    reset();
  }
  function word(text,f) {
    if (!text || (!line.length && text===' ')) return;
    let w=measure(text,f);
    if (used+w>limit && line.length) flush();
    if (!line.length && text===' ') return;
    if (w>limit && text.length>1) {
      let fragment='',sum=0;
      for (const char of text) {
        const part=measure(char,f);
        if (fragment && sum+part>limit) {
          line.push({...f,text:fragment,w:sum});used+=sum;
          flush();fragment='';sum=0;
        }
        fragment+=char;sum+=part;
      }
      text=fragment;w=sum;
    }
    line.push({...f,text,w});used+=w;
  }
  if (block.newPage) chunks.push({break:true});
  for (const run of block.runs) {
    if (run.break) {
      if (line.length) flush();
      chunks.push({break:true});
    } else if (run.image) {
      if (used+run.width>limit && line.length) flush();
      const scale=Math.min(1,limit/run.width);
      line.push({image:run.image,w:run.width*scale,h:run.height*scale});
      used+=run.width*scale;
    } else {
      for (const token of run.text.match(/\n|[^\s]+|[^\S\n]+/gu) || []) {
        if (token==='\n') flush();
        else if (token.trim()) word(token,run);
        else if (line.length) word(token,run);
      }
    }
  }
  if (line.length || !chunks.length) flush();
  if (chunks.length && !chunks.at(-1).break) chunks.at(-1).height+=block.after||0;
  return chunks;
}

function pack(chunks) {
  const commands=[];
  let height=0;
  for (const chunk of chunks) {
    if (chunk.break) continue;
    place(commands,chunk.commands,0,height);
    height+=chunk.height;
  }
  return {commands,height};
}

function table(block,available,measure) {
  const {columns,rows,sheet}=block;
  const natural=columns.reduce((s,n)=>s+n,0);
  const scale=Math.min(1,available/natural);
  const x=[0];
  for (const width of columns) x.push(x.at(-1)+width);
  const heights=rows.map(row=>Math.max(5,row.height || 0));
  const pad=sheet?2:4;
  const cells=rows.map((row,i)=>row.cells.map(cell=>{
    const w=x[cell.col+cell.span]-x[cell.col];
    const inside=pack(layout(cell.blocks,Math.max(1,w-2*pad),measure));
    const needed=inside.height+pad*2;
    if (cell.down===1) heights[i]=Math.max(heights[i],needed);
    return {...cell,inside,needed,w};
  }));
  for (const [i,row] of cells.entries()) for (const cell of row) {
    if (cell.down<=1) continue;
    const end=Math.min(rows.length,i+cell.down);
    const current=heights.slice(i,end).reduce((a,b)=>a+b,0);
    heights[end-1]+=Math.max(0,cell.needed-current);
  }
  const y=[0];
  for (const h of heights) y.push(y.at(-1)+h);
  const output=[];
  for (let start=0;start<rows.length;) {
    let end=start+1;
    const commands=[],images=[];
    for (let i=start;i<end;i++) {
      for (const cell of cells[i]) {
        const until=Math.min(rows.length,i+cell.down);
        end=Math.max(end,until);
        const left=x[cell.col],top=y[i]-y[start],h=y[until]-y[i];
        if (cell.fill || cell.border) commands.push({x:left,y:top,w:cell.w,h,fill:cell.fill,border:cell.border});
        const space=h-cell.inside.height-pad*2;
        const extra=cell.align==='center'?space/2:cell.align==='bottom'?space:0;
        place(commands,cell.inside.commands,left+pad,top+pad+extra);
      }
      for (const img of rows[i].images || []) {
        const left=x[img.col]+img.x,top=y[i]-y[start]+img.y;
        const factor=Math.min(1,(available/scale-left)/img.width);
        if (factor<=0) continue;
        const h=img.height*factor;
        while (end<rows.length && y[end]-y[start]<top+h) end++;
        images.push({image:img.image,x:left,y:top,w:img.width*factor,h});
      }
    }
    commands.push(...images);
    const height=images.reduce((h,img)=>Math.max(h,img.y+img.h),y[end]-y[start]);
    const moved=[];
    const gap=available-natural*scale;
    place(moved,commands,block.align==='center'?gap/2:block.align==='right'?gap:0,0,scale);
    output.push({commands:moved,height:height*scale});
    start=end;
  }
  if (!sheet) output.at(-1).height+=4;
  return output;
}

function layout(blocks,width,measure) {
  return blocks.flatMap(b=>b.rows?table(b,width,measure):paragraph(b,width,measure));
}

export async function render(model,signal,progress) {
  const doc=await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const fonts=new Map(),assets=new Map(),cache=new Map();
  function collect(blocks) {
    for (const block of blocks) {
      if (block.rows) for (const row of block.rows) for (const c of row.cells) collect(c.blocks);
      else for (const run of block.runs) if (run.text) fonts.set(face(run),null);
    }
  }
  collect([...model.header,...model.body,...model.footer]);
  for (const name of fonts.keys()) {
    const path=name==='DejaVuSans'?'../docs/vendor/DejaVuSans.ttf':'./fonts/'+name+'.ttf';
    const response=await fetch(new URL(path,import.meta.url),{signal});
    ensure(response.ok,'Не удалось загрузить шрифт документа.');
    fonts.set(name,await doc.embedFont(await response.arrayBuffer(),{subset:true,features:{liga:false,clig:false}}));
  }
  for (const image of model.assets.values()) {
    signal.throwIfAborted();
    const embedded=image.kind==='png'?await doc.embedPng(image.data):await doc.embedJpg(image.data);
    assets.set(image,embedded);
  }
  function measure(text,f) {
    const name=face(f),key=name+':'+text;
    if (!cache.has(key)) cache.set(key,fonts.get(name).widthOfTextAtSize(text,1));
    return cache.get(key)*f.size;
  }
  progress(.32);
  signal.throwIfAborted();
  const {width,height,left,right,top,bottom}=model,usable=width-left-right;
  const header=pack(layout(model.header,usable,measure)),footer=pack(layout(model.footer,usable,measure));
  const chunks=layout(model.body,usable,measure);
  const begin=Math.max(top,model.header.length?model.headerOffset+header.height:0);
  const end=height-Math.max(bottom,model.footer.length?model.footerOffset+footer.height:0);
  ensure(end-begin>32,'Для документа слишком велики колонтитулы.');
  const pages=[];
  let current,y=begin;
  function page() {
    ensure(pages.length<100,'Больше 100 страниц. Разделите документ.');
    current=[];pages.push(current);y=begin;
    if (model.header.length) place(current,header.commands,left,model.headerOffset);
    if (model.footer.length) place(current,footer.commands,left,height-model.footerOffset-footer.height);
  }
  page();
  for (const chunk of chunks) {
    if (chunk.break) { if (y>begin) page();continue; }
    if (y>begin && y+chunk.height>end+.1) page();
    const scale=Math.min(1,(end-begin)/chunk.height);
    place(current,chunk.commands,left,y,scale);
    y+=scale*chunk.height;
  }
  if (pages.length>1 && y===begin) pages.pop();
  let time=performance.now();
  for (const [i,commands] of pages.entries()) {
    const sheet=doc.addPage([width,height]);
    for (const c of commands) {
      if (c.image) sheet.drawImage(assets.get(c.image),{x:c.x,y:height-c.y-c.h,width:c.w,height:c.h});
      else if (c.text) {
        const y=height-c.y-c.size;
        if (c.fill) sheet.drawRectangle({x:c.x,y:y-c.size*.18,width:c.w,height:c.size*1.16,color:ink(c.fill)});
        sheet.drawText(c.text,{x:c.x,y,size:c.size,font:fonts.get(face(c)),color:ink(c.color)});
        if (c.underline || c.strike) {
          const line=y+c.size*(c.strike?.3:-.1);
          sheet.drawLine({start:{x:c.x,y:line},end:{x:c.x+c.w,y:line},thickness:Math.max(.4,c.size/20),color:ink(c.color)});
        }
      } else {
        const settings={x:c.x,y:height-c.y-c.h,width:c.w,height:c.h};
        if (c.fill) settings.color=ink(c.fill);
        if (c.border) Object.assign(settings,{borderColor:ink(c.border),borderWidth:.55});
        sheet.drawRectangle(settings);
      }
      if (performance.now()-time>36) {
        await new Promise(resolve=>setTimeout(resolve,0));time=performance.now();
        signal.throwIfAborted();
      }
    }
    progress(.38+.57*(i+1)/pages.length);
  }
  const result=await doc.save();
  signal.throwIfAborted();
  return result;
}
