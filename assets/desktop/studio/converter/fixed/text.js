import { attr, child, children, num, check } from './package.js';

export function color(node,palette,fallback=null) {
  const part=node?.firstElementChild;
  if (!part) return fallback;
  const val=attr(part,'val');
  const hex=part.localName==='schemeClr'?palette[val]:attr(part,'lastClr')||val;
  if (!/^[\da-f]{6}$/i.test(hex)) return fallback;
  const channels=hex.match(/../g).map(s=>parseInt(s,16));
  const unit=(name,def)=>Math.min(1,Math.max(0,num(child(part,name),'val',def*100000)/100000));
  const brightness=unit('lumMod',1)*unit('shade',1), offset=unit('lumOff',0), tint=unit('tint',1);
  const rgb=channels.map(v=>Math.max(0,Math.min(255,Math.round((v*brightness+offset*255)*tint+255*(1-tint)))));
  return 'rgba('+rgb.join(',')+','+unit('alpha',1)+')';
}

function styleOf(parents,env,fallback) {
  const get=key=>parents.map(el=>attr(el,key)).find(value=>value!=null);
  const enabled=key=>['1','true'].includes(get(key));
  const font=parents.map(el=>attr(child(el,'latin'),'typeface')).find(Boolean) || '';
  const family=/times|cambria|georgia/i.test(font)?'"Times New Roman",serif':/courier|consolas/i.test(font)?'monospace':'Arial,sans-serif';
  const size=Math.max(1,Math.min(500,Number(get('sz'))/100 || fallback.size));
  return {
    font:(enabled('i')?'italic ':'')+(enabled('b')?'bold ':'')+size+'px '+family,
    size, color:color(parents.map(el=>child(el,'solidFill')).find(Boolean),env.palette,fallback.color),
    underline:get('u')&&get('u')!=='none'
  };
}

function space(node,key,em) {
  const part=child(node,key);
  const points=child(part,'spcPts');
  return points?num(points,'val')/100:num(child(part,'spcPct'),'val')*em/100000;
}

export function paintText(body,width,height,env,defaults={}) {
  if (!body) return;
  const {ctx}=env;
  const settings=child(body,'bodyPr');
  const props=defaults.cell;
  const x=num(props||settings,props?'marL':'lIns',91440)/12700;
  const top=num(props||settings,props?'marT':'tIns',45720)/12700;
  const innerW=width-x-num(props||settings,props?'marR':'rIns',91440)/12700;
  const innerH=height-top-num(props||settings,props?'marB':'bIns',45720)/12700;
  if (innerW<=0) return;
  const anchor=attr(props,'anchor')||attr(settings,'anchor')||defaults.anchor;
  const lines=[];
  let total=0;
  const fallback={size:defaults.size||18,color:defaults.color||'#111'};
  for (const paragraph of children(body,'p')) {
    const pp=child(paragraph,'pPr');
    const lvl='lvl'+(num(pp,'lvl')+1)+'pPr';
    const levels=[pp,child(body,'lstStyle',lvl),...(defaults.styles||[]).map(el=>child(el,lvl))].filter(Boolean);
    const inherited=levels.map(el=>child(el,'defRPr')).filter(Boolean);
    const base=styleOf(inherited,env,fallback);
    const align=levels.map(el=>attr(el,'algn')).find(Boolean)||defaults.align||'l';
    const indent=levels.map(el=>num(el,'marL')).find(Boolean)/12700 || 0;
    const available=Math.max(1,innerW-indent);
    let spans=[], length=0, size=1;
    total+=space(pp,'spcBef',base.size);
    function end() {
      if (!spans.length) size=base.size;
      const leading=space(pp,'lnSpc',size*1.17) || size*1.17;
      lines.push({spans,length,align,indent,available,base:total+size*.92});
      total+=leading;
      spans=[]; length=0; size=1;
    }
    function append(text,style,split=true) {
      if (!text) return;
      ctx.font=style.font;
      const w=ctx.measureText(text).width;
      const wrap=attr(settings,'wrap')!=='none';
      if (wrap && length && length+w>available+.1 && text.trim()) end();
      if (wrap && w>available && split && text.length>1) {
        for (const ch of text) append(ch,style,false);
        return;
      }
      if (!length && !text.trim()) return;
      const prev=spans.at(-1);
      if (prev?.style===style) { prev.text+=text; prev.width+=w; }
      else spans.push({text,width:w,style});
      size=Math.max(size,style.size);
      length+=w;
    }
    const bullet=child(pp,'buChar');
    if (bullet) append((attr(bullet,'char')||'•')+' ',base);
    for (const run of paragraph.children) {
      if (run.localName==='br') { end(); continue; }
      if (!['r','fld'].includes(run.localName)) continue;
      const text=child(run,'t')?.textContent || '';
      env.characters+=text.length;
      check(env.characters<=300000,'На слайде слишком много текста.');
      const style=styleOf([child(run,'rPr'),...inherited],env,fallback);
      for (const token of text.split(/(\s+)/)) append(token,style);
    }
    end();
    total+=space(pp,'spcAft',base.size);
  }
  let y=top;
  if (anchor==='ctr') y+=(innerH-total)*.5;
  if (anchor==='b') y+=innerH-total;
  if (defaults.cell) {
    ctx.save();ctx.beginPath();ctx.rect(0,0,width,height);ctx.clip();
  }
  for (const line of lines) {
    let pos=x+line.indent;
    if (line.align==='ctr') pos+=(line.available-line.length)*.5;
    else if (line.align==='r') pos+=line.available-line.length;
    for (const span of line.spans) {
      const {style,text}=span;
      ctx.font=style.font;
      ctx.fillStyle=style.color;
      const baseline=y+line.base;
      ctx.fillText(text,pos,baseline);
      if (style.underline) ctx.fillRect(pos,baseline+style.size*.1,span.width,Math.max(.5,style.size*.05));
      const m=ctx.getTransform();
      if (text.trim() && Math.abs(m.b)<.0001 && Math.abs(m.c)<.0001 && m.a>0 && m.d>0) {
        env.runs.push({text,x:m.a*pos+m.e,y:m.d*baseline+m.f,size:style.size*m.d,width:span.width*m.a});
      }
      pos+=span.width;
    }
  }
  if (defaults.cell) ctx.restore();
}
