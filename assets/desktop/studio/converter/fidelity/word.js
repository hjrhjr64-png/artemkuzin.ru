import {one,list,attr,first,descendants,ensure,base,para,fontFamily,color,clamp} from './package.js';

const val=(node,key)=>attr(one(node,key));
const enabled=node=>!['false','0','off'].includes(attr(node));
const twips=(node,key,fallback=0)=>attr(node,key)!=null ? clamp(Number(attr(node,key))/20 || 0,0,1800) : fallback;
const alignment={center:'center',right:'right',end:'right',left:'left',start:'left',both:'justify'};
function font(pr,parent) {
  const f={...parent};
  if (!pr) return f;
  for (const [key,flag] of [['b','bold'],['i','italic'],['strike','strike'],['vanish','hidden']]) {
    const node=one(pr,key);
    if (node) f[flag]=enabled(node);
  }
  if (one(pr,'u')) f.underline=val(pr,'u')!=='none';
  if (+val(pr,'sz')) f.size=clamp(+val(pr,'sz')/2,4,144);
  const family=attr(one(pr,'rFonts'),'ascii');
  if (family) f.family=fontFamily(family);
  f.color=color(val(pr,'color'),f.color);
  const high=val(pr,'highlight');
  f.fill=color(attr(one(pr,'shd'),'fill'),high==='yellow'?'#FFFF00':f.fill);
  return f;
}

function paragraphStyle(pr,parent) {
  const style={...parent};
  if (!pr) return style;
  const spacing=one(pr,'spacing'),ind=one(pr,'ind');
  style.before=twips(spacing,'before',style.before);
  style.after=twips(spacing,'after',style.after);
  style.left=twips(ind,'left',style.left);
  style.right=twips(ind,'right',style.right);
  style.indent=twips(ind,'firstLine',style.indent);
  const line=Number(attr(spacing,'line'));
  if (line) style.line=clamp(line/240,1,3);
  style.align=alignment[val(pr,'jc')] || style.align || 'left';
  if (one(pr,'pageBreakBefore')) style.newPage=enabled(one(pr,'pageBreakBefore'));
  style.fill=color(attr(one(pr,'shd'),'fill'),style.fill);
  return style;
}

export function readWord(pkg) {
  const main='word/document.xml',body=one(pkg.xml(main),'body');
  ensure(body,'Не найдено содержимое Word.');
  const styles=pkg.xml('word/styles.xml');
  const defaults=one(styles,'docDefaults');
  const initial=font(first(defaults,'rPr'),base);
  const normal=paragraphStyle(first(defaults,'pPr'),{line:1.2,after:5});
  const styleNodes=new Map(list(styles,'style').map(e=>[attr(e,'styleId'),e]));
  const lists=new Map();
  let chars=0,blocks=0,refs=0;
  function inherited(name,f,style) {
    const chain=[];
    for (let node=styleNodes.get(name);node && !chain.includes(node) && chain.length<20;node=styleNodes.get(val(node,'basedOn'))) chain.unshift(node);
    for (const item of chain) {
      f=font(one(item,'rPr'),f);
      style=paragraphStyle(one(item,'pPr'),style);
    }
    return {f,style};
  }
  function paragraph(p,part) {
    const pr=one(p,'pPr'),name=val(pr,'pStyle') || 'Normal';
    const parent=inherited(name,initial,normal);
    const style=paragraphStyle(pr,parent.style);
    const runs=[];
    const num=one(pr,'numPr');
    if (num || /^List(Bullet|Number)/i.test(name)) {
      const key=val(num,'numId') || name;
      lists.set(key,(lists.get(key)||0)+1);
      const bullet=/Bullet/i.test(name) || !/Number/i.test(name) && num && +key<5;
      runs.push({...parent.f,text:bullet?'•  ':lists.get(key)+'.  '});
      style.left=(style.left||0)+12*(1+clamp(+val(num,'ilvl')||0,0,8));
    }
    for (const r of descendants(p,'r')) {
      if (r.prefix!=='w' && r.namespaceURI!==p.namespaceURI) continue;
      const rp=one(r,'rPr');
      const f=font(rp,inherited(val(rp,'rStyle'),parent.f,{}).f);
      if (f.hidden) continue;
      let text='';
      const flush=()=>{
        chars+=text.length;
        ensure(chars<=400000,'Слишком много текста. Разделите документ.');
        if (text) runs.push({...f,text});
        text='';
      };
      for (const el of r.children) {
        switch (el.localName) {
          case 't': text+=el.textContent;break;
          case 'tab': text+='    ';break;
          case 'cr': text+='\n';break;
          case 'noBreakHyphen': text+='‑';break;
          case 'br':
            if (attr(el,'type')==='page') {flush();runs.push({break:true});}
            else text+='\n';
            break;
          case 'drawing': {
            const image=pkg.image(part,el);
            if (image) {ensure(++refs<=300,'В документе больше 300 изображений.');flush();runs.push(image);}
            break;
          }
        }
      }
      flush();
    }
    return para(runs,{...style,font:parent.f,heading:/^Heading[1-6]$/i.test(name)?Number(name.at(-1)):0});
  }
  function table(t,part,depth) {
    ensure(depth<=4,'Слишком много вложенных таблиц.');
    const props=one(t,'tblPr');
    const widths=list(one(t,'tblGrid'),'gridCol').map(el=>twips(el,'w',72));
    const borders=one(props,'tblBorders');
    const outline=one(borders,'top') || one(borders,'insideH');
    const grid=val(props,'tblStyle');
    const line=outline ? !['nil','none'].includes(attr(outline)) : !!grid;
    const rows=[],active=new Map();
    let cols=0;
    for (const tr of list(t,'tr')) {
      const row={cells:[],height:twips(one(one(tr,'trPr'),'trHeight'),'val')};
      let col=0;
      for (const tc of list(tr,'tc')) {
        const prop=one(tc,'tcPr'),merge=one(prop,'vMerge');
        const span=Number(val(prop,'gridSpan') || 1);
        ensure(Number.isInteger(span) && span>0 && col+span<=64,'В таблице больше 64 столбцов.');
        const up=active.get(col);
        if (merge && attr(merge)!=='restart' && up) {
          up.down++;
        } else {
          const border=first(prop,'tcBorders');
          const cell={col,span,down:1,blocks:readBlocks(tc,part,depth),fill:color(attr(one(prop,'shd'),'fill')),
            align:val(prop,'vAlign') || 'top',
            border:border || line ? color(attr(border?.firstElementChild || outline,'color'),'#7C858D') : null};
          if (!widths[col] && span===1) widths[col]=twips(one(prop,'tcW'),'w',72);
          row.cells.push(cell);
          if (merge) active.set(col,cell);else active.delete(col);
        }
        col+=span;
      }
      cols=Math.max(cols,col);
      rows.push(row);
    }
    ensure(rows.length && cols && rows.length*cols<=30000,'Нужна таблица до 30 000 ячеек.');
    const columns=Array.from({length:cols},(_,i)=>widths[i]||72);
    return {rows,columns,align:alignment[val(props,'jc')]||'left'};
  }
  function readBlocks(container,part,depth=0,controls=0) {
    ensure(controls<=32,'Слишком много вложенных элементов Word.');
    const result=[];
    for (const el of container?.children || []) {
      ensure(++blocks<=30000,'Слишком сложная структура Word.');
      if (el.localName==='p') result.push(paragraph(el,part));
      else if (el.localName==='tbl') result.push(table(el,part,depth+1));
      else if (el.localName==='sdt') result.push(...readBlocks(one(el,'sdtContent'),part,depth,controls+1));
    }
    return result;
  }
  const section=one(body,'sectPr'), size=one(section,'pgSz'), margin=one(section,'pgMar');
  const width=twips(size,'w',595),height=twips(size,'h',842);
  const left=twips(margin,'left',54),right=twips(margin,'right',54),top=twips(margin,'top',54),bottom=twips(margin,'bottom',54);
  ensure(width-left-right>36 && height-top-bottom>36,'Проверьте поля и размер страницы Word.');
  function running(key) {
    const rel=list(section,key+'Reference').find(node=>attr(node,'type')==='default');
    const name=pkg.lookup(main,rel?.getAttribute('r:id'));
    return name ? readBlocks(pkg.xml(name),name) : [];
  }
  return {body:readBlocks(body,main),width,height,left,right,top,bottom,
    header:running('header'),footer:running('footer'),headerOffset:twips(margin,'header',20),footerOffset:twips(margin,'footer',20)};
}
