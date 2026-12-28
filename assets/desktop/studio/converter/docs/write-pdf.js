import {PDFDocument, rgb} from './vendor/pdf-lib.js';
import fontkit from './vendor/fontkit.js';

const margin=42, width=595, height=842, usable=width-2*margin;
const size=11, leading=16, gray=rgb(.65,.7,.76);

function lineBreaker(font) {
  const widths = new Map();
  function measure(ch) {
    if (!widths.has(ch)) widths.set(ch,font.widthOfTextAtSize(ch,size));
    return widths.get(ch);
  }
  return (text, max) => {
    const lines=[];
    for (const paragraph of text.replaceAll('\t','    ').split(/[\n\f]/)) {
      let line='', used=0;
      for (const token of paragraph.match(/\s+|\S+/gu) || []) {
        const word = Array.from(token);
        const length = word.reduce((sum,ch)=>sum+measure(ch),0);
        if (length + used > max && line) {
          lines.push(line.trimEnd());
          line='';
          used=0;
          if (!token.trim()) continue;
        }
        for (const ch of word) {
          if (used+measure(ch)>max && line) {
            lines.push(line);
            used=0;
            line='';
          }
          line+=ch;
          used+=measure(ch);
        }
      }
      lines.push(line);
    }
    return lines;
  };
}

export async function writePDF(pages,signal,progress) {
  signal.throwIfAborted();
  const response = await fetch(new URL('./vendor/DejaVuSans.ttf',import.meta.url), {signal});
  if (!response.ok) throw new Error('Не удалось загрузить шрифт PDF. Повторите попытку.');
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(await response.arrayBuffer(),{subset:true,features:{liga:false,clig:false}});
  const wrap = lineBreaker(font);
  let page, y;
  function addPage() {
    if (doc.getPageCount()>=200) throw new Error('Больше 200 страниц на выходе. Разделите документ на части.');
    page=doc.addPage([width,height]);
    y=height-margin;
  }
  function draw(text,x,top) {
    if (text) page.drawText(text,{x,y:top-size,font,size});
  }
  function drawRow(row, columns) {
    const cell=usable/columns;
    const lines=row.map(text=>wrap(text,cell-10));
    const total=Math.max(...lines.map(part=>part.length));
    for (let first=0; first<total;) {
      if (y<margin+leading+8) addPage();
      const count=Math.min(total-first,Math.floor((y-margin-8)/leading));
      const h=count*leading+8;
      for (let i=0; i<columns; i++) {
        const x=margin+i*cell;
        page.drawRectangle({x,y:y-h,width:cell,height:h,borderWidth:.5,borderColor:gray});
        lines[i]?.slice(first,first+count).forEach((line,j)=>draw(line,x+5,y-4-j*leading));
      }
      first+=count;
      y-=h;
    }
  }

  let checkpoint=performance.now();
  const tick = async i => {
    if (performance.now()-checkpoint>40) {
      progress(.1+.8*i/pages.length);
      await new Promise(resolve=>setTimeout(resolve,0));
      checkpoint=performance.now();
    }
    signal.throwIfAborted();
  };
  for (const [i,blocks] of pages.entries()) {
    addPage();
    for (const block of blocks) {
      if (block.rows) {
        const columns=block.rows.reduce((max,row)=>Math.max(max,row.length),0);
        if (columns>16) throw new Error('Для PDF нужна таблица не шире 16 столбцов. Можно извлечь текст в TXT.');
        for (const row of block.rows) {
          drawRow(row,columns);
          await tick(i);
        }
      } else {
        for (const line of wrap(block.text,usable)) {
          if (y<margin+leading) addPage();
          draw(line,margin,y);
          y-=leading;
          await tick(i);
        }
      }
      y-=4;
    }
  }
  progress(.94);
  const data = await doc.save();
  signal.throwIfAborted();
  return new Blob([data],{type:'application/pdf'});
}
