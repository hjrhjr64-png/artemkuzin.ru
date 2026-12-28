import {zipSync,strToU8} from '../fflate.js';
import {ensure} from './package.js';

const xml=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pt=n=>Number((n||0).toFixed(2))+'pt';
const family={Sans:'Arial',Mono:'Courier New',Serif:'Times New Roman'};
const mime=im=>'image/'+im.kind;
const file=im=>'Pictures/image'+im.id+'.'+im.kind;
const sum=items=>items.reduce((a,b)=>a+b,0);

function dataURL(image) {
  let raw='';
  for (let i=0;i<image.data.length;i+=16000) raw+=String.fromCharCode(...image.data.subarray(i,i+16000));
  return 'data:'+mime(image)+';base64,'+btoa(raw);
}

// Render a new standalone document. Raw XML, source hyperlinks, embedded
// objects and external relationships are never inserted into this output.
function html(doc) {
  let bytes=0;
  function run(r) {
    if (r.break) return '<br style="break-after:page">';
    if (r.image) {
      ensure((bytes+=r.image.data.length)<32*1024*1024,'Слишком много встроенных изображений для HTML.');
      return '<img alt="" style="width:'+pt(r.width)+';height:auto;max-width:100%" src="'+dataURL(r.image)+'">';
    }
    const decoration=[r.underline?'underline':'',r.strike?'line-through':''].filter(Boolean).join(' ');
    return '<span style="font-family:'+family[r.family]+';font-size:'+pt(r.size)+';color:'+r.color+
      (r.bold?';font-weight:bold':'')+(r.italic?';font-style:italic':'')+(decoration?';text-decoration:'+decoration:'')+
      (r.fill?';background:'+r.fill:'')+'">'+xml(r.text)+'</span>';
  }
  function blocks(items) {
    return items.map(b=>{
      if (!b.rows) return '<p style="text-align:'+b.align+';margin:'+pt(b.before)+' '+pt(b.right)+' '+pt(b.after)+' '+pt(b.left)+
        ';line-height:'+b.line+';text-indent:'+pt(b.indent)+(b.fill?';background:'+b.fill:'')+(b.newPage?';break-before:page':'')+
        '">'+(b.runs.map(run).join('') || '<br>')+'</p>';
      const total=sum(b.columns);
      const columns=b.columns.map(w=>'<col style="width:'+100*w/total+'%">').join('');
      return '<table style="width:'+pt(total)+'"><colgroup>'+columns+'</colgroup><tbody>'+b.rows.map(row=>
        '<tr style="height:'+pt(row.height)+'">'+row.cells.map(c=>
          '<td colspan="'+c.span+'" rowspan="'+c.down+'" style="vertical-align:'+
          (c.align==='center'?'middle':c.align==='bottom'?'bottom':'top')+(c.fill?';background:'+c.fill:'')+
          (c.border?';border:.5pt solid '+c.border:'')+'">'+blocks(c.blocks)+'</td>').join('')+'</tr>'
      ).join('')+'</tbody></table>';
    }).join('');
  }
  const css='@page{size:'+pt(doc.width)+' '+pt(doc.height)+';margin:0}'+
    'body{margin:0 auto;width:'+pt(doc.width)+';max-width:100%;padding:'+pt(doc.top)+' '+pt(doc.right)+' '+pt(doc.bottom)+' '+pt(doc.left)+';box-sizing:border-box}'+
    'p{white-space:pre-wrap;overflow-wrap:anywhere}table{max-width:100%;margin-bottom:4pt;table-layout:fixed;border-collapse:collapse}'+
    'tr{break-inside:avoid}td{padding:4pt}header{margin-bottom:20pt}footer{margin-top:20pt}'+
    '@media(max-width:640px){body{padding:16px}}';
  return new Blob(['<!doctype html><html lang="ru"><head><meta charset="utf-8">',
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">',
    '<meta name="viewport" content="width=device-width, initial-scale=1"><title>Документ</title><style>',css,'</style></head><body>',
    '<header>',blocks(doc.header),'</header><main>',blocks(doc.body),'</main><footer>',blocks(doc.footer),'</footer></body></html>'],
    {type:'text/html;charset=utf-8'});
}

// ODF and RTF both require placeholders for the covered part of each merged cell.
function matrix(block) {
  const grid=block.rows.map(()=>Array(block.columns.length).fill(null));
  block.rows.forEach((row,i)=>row.cells.forEach(cell=>{
    for (let v=0;v<cell.down && i+v<grid.length;v++) for (let u=0;u<cell.span;u++) {
      grid[i+v][cell.col+u]={cell,u,v};
    }
  }));
  return grid;
}

function odt(doc) {
  const type='application/vnd.oasis.opendocument.text';
  const ns=['office','style','text','table','draw','fo','svg'].map(name=>'xmlns:'+name+'="urn:oasis:names:tc:opendocument:xmlns:'+
    ({fo:'xsl-fo-compatible',svg:'svg-compatible',draw:'drawing'}[name]||name)+':1.0"').join(' ')+
    ' xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.2"';
  const names=new Map(),styles=[];
  let tableIndex=0;
  function style(kind,attributes,extra='') {
    const key=kind+'|'+attributes+'|'+extra;
    if (names.has(key)) return names.get(key);
    const id='S'+(styles.length+1);
    styles.push('<style:style style:name="'+id+'" style:family="'+kind+'" '+extra+'><style:'+kind+'-properties '+attributes+'/></style:style>');
    names.set(key,id);
    return id;
  }
  function run(r) {
    if (r.break) return '<text:soft-page-break/>';
    if (r.image) return '<draw:frame text:anchor-type="as-char" svg:width="'+pt(r.width)+'" svg:height="'+pt(r.height)+'">'+
      '<draw:image xlink:href="'+file(r.image)+'" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>';
    const id=style('text','fo:font-size="'+pt(r.size)+'" fo:font-family="'+family[r.family]+'" fo:color="'+r.color+'"'+
      (r.bold?' fo:font-weight="bold"':'')+(r.italic?' fo:font-style="italic"':'')+
      (r.underline?' style:text-underline-style="solid"':'')+(r.strike?' style:text-line-through-style="solid"':'')+
      (r.fill?' fo:background-color="'+r.fill+'"':''));
    return '<text:span text:style-name="'+id+'">'+xml(r.text).replace(/ {2,}/g,s=>'<text:s text:c="'+s.length+'"/>').replaceAll('\n','<text:line-break/>')+'</text:span>';
  }
  let pendingBreak=false;
  function blocks(items) {
    return items.map(b=>{
      if (!b.rows) {
        const attrs='fo:text-align="'+b.align+'" fo:margin-top="'+pt(b.before)+'" fo:margin-bottom="'+pt(b.after)+
          '" fo:margin-left="'+pt(b.left)+'" fo:margin-right="'+pt(b.right)+'" fo:text-indent="'+pt(b.indent)+
          '" fo:line-height="'+Math.round(b.line*100)+'%"'+(b.fill?' fo:background-color="'+b.fill+'"':'');
        let out='',text='',newPage=b.newPage||pendingBreak;
        pendingBreak=false;
        function flush() {
          const id=style('paragraph',attrs+(newPage?' fo:break-before="page"':''));
          out+='<text:p text:style-name="'+id+'">'+text+'</text:p>';
          text='';newPage=false;
        }
        for (const r of b.runs) {
          if (r.break) {if (text) flush();newPage=true;}
          else text+=run(r);
        }
        if (text || !b.runs.length) flush();
        else pendingBreak=newPage;
        return out;
      }
      const table=style('table','style:width="'+pt(Math.min(sum(b.columns),doc.width-doc.left-doc.right))+'" table:align="'+b.align+'"');
      const cols=b.columns.map(w=>'<table:table-column table:style-name="'+style('table-column','style:column-width="'+pt(w)+'"')+'"/>').join('');
      return '<table:table table:name="Table'+(++tableIndex)+'" table:style-name="'+table+'">'+cols+matrix(b).map((cells,i)=>{
        const id=style('table-row','style:min-row-height="'+pt(b.rows[i].height)+'"');
        return '<table:table-row table:style-name="'+id+'">'+cells.map(item=>{
          if (!item) return '<table:table-cell/>';
          const {cell:c,u,v}=item;
          if (u || v) return '<table:covered-table-cell/>';
          const styleID=style('table-cell','fo:padding="4pt" style:vertical-align="'+(c.align==='center'?'middle':c.align==='bottom'?'bottom':'top')+
            '"'+(c.fill?' fo:background-color="'+c.fill+'"':'')+(c.border?' fo:border="0.5pt solid '+c.border+'"':''));
          return '<table:table-cell table:style-name="'+styleID+'" table:number-columns-spanned="'+c.span+
            '" table:number-rows-spanned="'+c.down+'">'+blocks(c.blocks)+'</table:table-cell>';
        }).join('')+'</table:table-row>';
      }).join('')+'</table:table>';
    }).join('');
  }
  const header=blocks(doc.header),footer=blocks(doc.footer),body=blocks(doc.body);
  const page='<style:page-layout style:name="Page"><style:page-layout-properties fo:page-width="'+pt(doc.width)+'" fo:page-height="'+pt(doc.height)+
    '" fo:margin-top="'+pt(doc.top)+'" fo:margin-left="'+pt(doc.left)+'" fo:margin-right="'+pt(doc.right)+'" fo:margin-bottom="'+pt(doc.bottom)+
    '" style:print-orientation="'+(doc.width>doc.height?'landscape':'portrait')+'"/></style:page-layout>';
  const content='<office:document-content '+ns+'><office:body><office:text>'+body+'</office:text></office:body></office:document-content>';
  const rules='<office:document-styles '+ns+'><office:styles>'+styles.join('')+'</office:styles><office:automatic-styles>'+page+
    '</office:automatic-styles><office:master-styles><style:master-page style:name="Standard" style:page-layout-name="Page">'+
    (header?'<style:header>'+header+'</style:header>':'')+(footer?'<style:footer>'+footer+'</style:footer>':'')+
    '</style:master-page></office:master-styles></office:document-styles>';
  const archive={mimetype:[strToU8(type),{level:0}],'content.xml':strToU8(content),'styles.xml':strToU8(rules)};
  const entry=(path,mimeType)=>'<manifest:file-entry manifest:full-path="'+path+'" manifest:media-type="'+mimeType+'"/>';
  let manifest=entry('/',type)+entry('content.xml','text/xml')+entry('styles.xml','text/xml');
  for (const image of doc.assets.values()) {
    archive[file(image)]=[image.data,{level:0}];
    manifest+=entry(file(image),mime(image));
  }
  archive['META-INF/manifest.xml']=strToU8('<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">'+manifest+'</manifest:manifest>');
  return new Blob([zipSync(archive,{level:4})],{type});
}

function rtf(doc) {
  const colors=[];
  let bytes=0;
  function ink(hex) {
    if (!colors.includes(hex)) colors.push(hex);
    return colors.indexOf(hex)+1;
  }
  const twips=pt=>Math.round((pt||0)*20);
  const escape=text=>text.replace(/[\\{}]|[^\x20-\x7e]/g,ch=>{
    if (ch==='\n') return '\\line ';
    if ('\\{}'.includes(ch)) return '\\'+ch;
    const c=ch.charCodeAt(0);
    return '\\u'+(c>=32768?c-65536:c)+'?';
  });
  const digits=Array.from({length:256},(_,i)=>i.toString(16).padStart(2,'0'));
  function run(r) {
    if (r.break) return '\\page ';
    if (r.image) {
      ensure((bytes+=r.image.data.length)<32*1024*1024,'Слишком много изображений для RTF.');
      let hex='';
      for (let i=0;i<r.image.data.length;i+=4096) hex+=Array.from(r.image.data.subarray(i,i+4096),v=>digits[v]).join('')+'\n';
      return '{\\pict\\'+r.image.kind+'blip\\picw'+r.image.w+'\\pich'+r.image.h+
        '\\picwgoal'+twips(r.width)+'\\pichgoal'+twips(r.height)+'\n'+hex+'}';
    }
    return '{\\f'+({Sans:0,Serif:1,Mono:2}[r.family]||0)+'\\fs'+Math.round(2*r.size)+'\\cf'+ink(r.color)+
      (r.bold?'\\b':'')+(r.italic?'\\i':'')+(r.underline?'\\ul':'')+(r.strike?'\\strike':'')+
      (r.fill?'\\highlight'+ink(r.fill):'')+' '+escape(r.text)+'}';
  }
  function blocks(items,inside=false) {
    return items.map((b,index)=>{
      if (!b.rows) return '\\pard'+(inside?'\\intbl':'')+(b.newPage?'\\pagebb':'')+
        '\\q'+({left:'l',right:'r',center:'c',justify:'j'}[b.align]||'l')+
        '\\sb'+twips(b.before)+'\\sa'+twips(b.after)+'\\li'+twips(b.left)+'\\ri'+twips(b.right)+
        '\\fi'+twips(b.indent)+' '+b.runs.map(run).join('')+(!inside || index<items.length-1?'\\par\n':'');
      if (inside) return b.rows.map(row=>row.cells.map(c=>blocks(c.blocks,true)).join('\\tab ')).join('\\line ');
      return matrix(b).map((cells,i)=>{
        let right=0;
        const boundaries=cells.map((item,k)=>{
          const c=item?.cell;
          right+=twips(b.columns[k]);
          if (!c) return '\\cellx'+right;
          return (c.span>1?(item.u?'\\clmrg':'\\clmgf'):'')+(c.down>1?(item.v?'\\clvmrg':'\\clvmgf'):'')+
            (c.fill?'\\clcbpat'+ink(c.fill):'')+(c.align==='center'?'\\clvertalc':'')+
            (c.border?['t','r','b','l'].map(side=>'\\clbrdr'+side+'\\brdrs\\brdrw10\\brdrcf'+ink(c.border)).join(''):'')+
            '\\cellx'+right;
        }).join('');
        const body=cells.map(item=>(item&&!item.u&&!item.v?blocks(item.cell.blocks,true):'\\pard\\intbl ')+'\\cell ').join('');
        return '\\trowd\\trgaph80\\trrh'+twips(b.rows[i].height)+boundaries+'\n'+body+'\\row\n';
      }).join('');
    }).join('');
  }
  const header=blocks(doc.header),footer=blocks(doc.footer),body=blocks(doc.body);
  const palette=colors.map(hex=>'\\red'+parseInt(hex.slice(1,3),16)+'\\green'+parseInt(hex.slice(3,5),16)+'\\blue'+parseInt(hex.slice(5,7),16)+';').join('');
  return new Blob(['{\\rtf1\\ansi\\deff0\\uc1{\\fonttbl{\\f0 Arial;}{\\f1 Times New Roman;}{\\f2 Courier New;}}',
    '{\\colortbl;',palette,'}\\paperw',twips(doc.width),'\\paperh',twips(doc.height),'\\margl',twips(doc.left),'\\margr',twips(doc.right),
    '\\margt',twips(doc.top),'\\margb',twips(doc.bottom),'{\\header ',header,'}{\\footer ',footer,'}',body,'}'],{type:'application/rtf'});
}

export function editable(doc,target) {
  return target==='html'?html(doc):target==='odt'?odt(doc):rtf(doc);
}
