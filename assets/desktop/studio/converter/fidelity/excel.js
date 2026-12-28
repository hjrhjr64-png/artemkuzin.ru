import {one,list,attr,first,descendants,ensure,base,para,fontFamily,color,clamp} from './package.js';

const letters=address=>address.match(/^[A-Z]+/)?.[0] || '';
function point(ref) {
  const name=letters(ref);
  const x=[...name].reduce((n,k)=>26*n+k.charCodeAt(0)-64,0)-1;
  const y=Number(ref.slice(name.length))-1;
  ensure(x>=0 && y>=0 && Number.isInteger(y) && x<64 && y<2000,'Для макета выберите лист до 64 столбцов и 2000 строк.');
  return [x,y];
}
const value=e=>descendants(e,'t').map(t=>t.textContent).join('');
const themed=['#FFFFFF','#000000','#E7E6E6','#44546A','#4472C4','#ED7D31','#A5A5A5','#FFC000','#5B9BD5','#70AD47'];
const ink=node=>color(attr(node,'rgb'),themed[attr(node,'theme')]);

// Preserve common displayed values without evaluating formulas or format expressions.
function display(raw,id,pattern,from1904) {
  const number=Number(raw);
  if (!raw || !Number.isFinite(number)) return raw;
  const code=(pattern||'').split(';')[0];
  const date=id>=14 && id<=17 || /^(?:yyyy|yy|d{1,2}|m{1,2})[./-](?:m{1,2}|d{1,2})[./-](?:d{1,2}|yyyy|yy)$/i.test(code);
  if (date && number>=0 && number<2958466) {
    const start=Date.UTC(from1904?1904:1899,from1904?0:11,from1904?1:number<60?31:30);
    const value=new Date(start+Math.floor(number)*86400000);
    const year=String(value.getUTCFullYear());
    const month=String(value.getUTCMonth()+1),day=String(value.getUTCDate());
    const parts={yyyy:year,yy:year.slice(-2),mm:month.padStart(2,'0'),m:month,dd:day.padStart(2,'0'),d:day};
    return (code || 'dd.mm.yyyy').toLowerCase().replace(/yyyy|yy|mm?|dd?/g,token=>parts[token]);
  }
  if ([9,10].includes(id) || /^0(?:\.0{1,8})?%$/.test(code)) {
    const decimals=code?code.split('.')[1]?.length-1:id===10?2:0;
    return (number*100).toFixed(decimals || 0).replace('.',',')+'%';
  }
  if (id===2 || id===4 || /^([#,]*0)(\.0{1,8})?(?:\s*"[₽€$£]")?$/.test(code)) {
    const digits=[2,4].includes(id)?2:code.match(/\.(0+)/)?.[1].length || 0;
    const currency=code.match(/"([₽€$£])"/)?.[1];
    return number.toLocaleString('ru-RU',{useGrouping:id===4 || code.includes(','),minimumFractionDigits:digits,maximumFractionDigits:digits})+
      (currency?' '+currency:'');
  }
  return raw;
}

export function readSheet(pkg,number) {
  const main='xl/workbook.xml';
  const tabs=descendants(pkg.xml(main),'sheet');
  ensure(Number.isInteger(number) && number>0 && number<=tabs.length,'Проверьте номер листа. Листов в книге — '+tabs.length+'.');
  const path=pkg.lookup(main,tabs[number-1].getAttribute('r:id')),sheet=pkg.xml(path);
  ensure(sheet?.localName==='worksheet','Не удалось найти выбранный лист.');
  const styles=pkg.xml('xl/styles.xml');
  const strings=descendants(pkg.xml('xl/sharedStrings.xml'),'si').map(value);
  const from1904=['1','true'].includes(attr(one(pkg.xml(main),'workbookPr'),'date1904'));
  const formats=new Map(list(one(styles,'numFmts'),'numFmt').map(fmt=>[+attr(fmt,'numFmtId'),attr(fmt,'formatCode')]));
  const fonts=list(one(styles,'fonts'),'font').map(el=>({
    ...base,bold:!!one(el,'b'),italic:!!one(el,'i'),underline:!!one(el,'u'),
    size:clamp(+attr(one(el,'sz')) || 11,4,120),family:fontFamily(attr(one(el,'name'))),
    color:ink(one(el,'color')) || base.color
  }));
  const fills=list(one(styles,'fills'),'fill').map(el=>ink(first(el,'fgColor')));
  const borders=list(one(styles,'borders'),'border').map(el=>{
    const side=Array.from(el.children).find(child=>attr(child,'style'));
    return side ? ink(one(side,'color')) || '#262626' : null;
  });
  const style=list(one(styles,'cellXfs'),'xf').map(el=>{
    const align=one(el,'alignment');
    return {format:+attr(el,'numFmtId'),f:fonts[+attr(el,'fontId')] || base,fill:fills[+attr(el,'fillId')],
      border:borders[+attr(el,'borderId')],align:attr(align,'horizontal'),vertical:attr(align,'vertical')};
  });
  const hiddenRows=new Set(),hiddenColumns=new Set();
  const hidden=node=>['1','true'].includes(attr(node,'hidden'));
  const widths=[],heights=[],cells=new Map(),covered=new Set(),merged=new Map();
  let cols=0,count=0,chars=0;
  function account(x,y) {
    cols=Math.max(cols,x+1);
    count=Math.max(count,y+1);
    ensure(cols*count<=30000,'Макет листа ограничен 30 000 ячейками.');
  }
  for (const column of descendants(sheet,'col')) {
    const start=Math.max(0,+attr(column,'min')-1), end=Math.min(+attr(column,'max'),64);
    for (let x=start;x<end;x++) {
      if (hidden(column)) hiddenColumns.add(x);
      widths[x]=clamp((+attr(column,'width')||9)*5.25+3,8,650);
    }
  }
  for (const row of list(one(sheet,'sheetData'),'row')) {
    const y=+attr(row,'r')-1;
    if (hidden(row)) { hiddenRows.add(y); continue; }
    if (y>=0 && y<2000) heights[y]=clamp(+attr(row,'ht') || 15,8,600);
    for (const cell of list(row,'c')) {
      const [x,y]=point(attr(cell,'r') || '');
      if (hiddenColumns.has(x)) continue;
      account(x,y);
      const type=attr(cell,'t');
      const raw=one(cell,'v')?.textContent || '';
      ensure(raw || !one(cell,'f'),'Сохраните книгу с рассчитанными формулами.');
      let text=type==='inlineStr' ? value(cell) : type==='s' ? strings[+raw] || '' : raw;
      if (type==='b') text=raw==='1'?'TRUE':'FALSE';
      ensure((chars+=text.length)<=300000,'На листе больше 300 000 знаков.');
      const fmt=style[+attr(cell,'s') || 0] || {};
      if (!type || type==='n') text=display(raw,fmt.format,formats.get(fmt.format),from1904);
      const align=fmt.align || (!type || type==='n'?'right':'left');
      cells.set(y*64+x,{...fmt,content:para([{...(fmt.f||base),text}],{align})});
    }
  }
  for (const merge of descendants(sheet,'mergeCell')) {
    const [a,b]=attr(merge,'ref').split(':'),[x,y]=point(a),[last,bottom]=point(b);
    ensure(last>=x && bottom>=y);
    account(last,bottom);
    merged.set(y*64+x,{span:last-x+1,down:bottom-y+1});
    for (let i=y;i<=bottom;i++) for (let j=x;j<=last;j++) {
      if (i===y && j===x) continue;
      ensure(!covered.has(i*64+j));
      covered.add(i*64+j);
    }
  }

  const assets=[];
  for (const drawing of descendants(sheet,'drawing')) {
    const file=pkg.lookup(path,drawing.getAttribute('r:id'));
    for (const anchor of pkg.xml(file)?.children || []) {
      const image=pkg.image(file,anchor);
      if (!image) continue;
      const from=one(anchor,'from');
      const row=Number(one(from,'row')?.textContent || 0),col=Number(one(from,'col')?.textContent || 0);
      if (!Number.isInteger(row) || row<0 || row>=2000 || !Number.isInteger(col) || col<0 || col>=64) continue;
      if (hiddenRows.has(row) || hiddenColumns.has(col)) continue;
      account(col,row);
      ensure(assets.length<100,'Слишком много изображений на листе.');
      assets.push({...image,row,col,x:(+one(from,'colOff')?.textContent||0)/12700,y:(+one(from,'rowOff')?.textContent||0)/12700});
    }
  }
  ensure(cols && count,'В листе нет данных.');
  const visible=(n,hidden)=>Array.from({length:n},(_,i)=>i).filter(i=>!hidden.has(i));
  const indices=visible(cols,hiddenColumns),lines=visible(count,hiddenRows);
  // Keep explicit widths. For plain sheets without a layout, fit short labels before wrapping.
  const preferred=[];
  for (const [key,cell] of cells) {
    const x=key%64,run=cell.content.runs[0];
    if (widths[x] || merged.has(key) || covered.has(key)) continue;
    preferred[x]=Math.max(preferred[x] || 49,Math.min(220,run.text.length*run.size*.65+10));
  }
  const columns=indices.map(i=>widths[i] || preferred[i] || 49);
  ensure(columns.length && lines.length,'На листе нет видимых ячеек.');
  const natural=columns.reduce((sum,n)=>sum+n,0);
  const landscape=attr(one(sheet,'pageSetup'),'orientation')==='landscape' || natural>560;
  const width=landscape?842:595,height=landscape?595:842;
  const rows=lines.map(i=>{
    const line={cells:[],height:heights[i] || 15,images:assets.filter(a=>a.row===i).map(a=>({...a,col:indices.indexOf(a.col)}))};
    for (const [col,j] of indices.entries()) {
      const key=i*64+j;
      if (covered.has(key)) continue;
      const cell=cells.get(key);
      const merge=merged.get(key);
      const span=merge?indices.filter(k=>k>=j && k<j+merge.span).length:1;
      const down=merge?lines.filter(k=>k>=i && k<i+merge.down).length:1;
      line.cells.push({col,span,down,fill:cell?.fill,border:cell?.border,
        align:cell?.vertical || 'center',blocks:cell?.content?[cell.content]:[]});
    }
    return line;
  });
  return {body:[{rows,columns,sheet:true}],header:[],footer:[],width,height,top:32,left:30,right:30,bottom:32};
}
