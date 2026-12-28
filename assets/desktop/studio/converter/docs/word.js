import {unzipSync, zipSync, strToU8} from '../fflate.js';

const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const documentPath = 'word/document.xml';
const contentType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const children = (node,name) => Array.from(node.children).filter(el => el.localName===name);

function paragraphText(p) {
  return Array.from(p.getElementsByTagNameNS(p.namespaceURI,'*')).map(el=>{
    if (el.localName==='t') return el.textContent;
    if (el.localName==='tab') return '\t';
    if (el.localName==='br') return el.getAttributeNS(p.namespaceURI,'type')==='page' ? '\f' : '\n';
    if (el.localName==='cr') return '\n';
    return '';
  }).join('');
}

export function readWord(bytes) {
  // Extract only the main document. Never follow relationships or embedded objects.
  let xml;
  try {
    let count = 0, selected = false;
    const entries = unzipSync(bytes, {filter(entry) {
      if (++count>10000) throw new Error();
      if (entry.name!==documentPath) return false;
      if (selected || Math.max(entry.originalSize,entry.size)>10*1024*1024) throw new Error();
      selected=true;
      return true;
    }});
    xml = new TextDecoder('utf-8',{fatal:true}).decode(entries[documentPath]);
  } catch {
    throw new Error('Не удалось распаковать DOCX. Проверьте размер документа, формат и защиту паролем.');
  }
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('В DOCX есть неподдерживаемые XML-данные.');
  const doc = new DOMParser().parseFromString(xml,'application/xml');
  const body = children(doc.documentElement, 'body')[0];
  if (!body || doc.documentElement.localName!=='document') throw new Error('В DOCX не найден основной текст документа.');
  const pages = [[]];
  for (const element of body.children) {
    if (element.localName==='p') {
      const pieces=paragraphText(element).split('\f');
      pieces.forEach((text,i)=>{
        if (i) pages.push([]);
        if (text || pieces.length===1) pages.at(-1).push({text});
      });
    } else if (element.localName==='tbl') {
      const rows = children(element,'tr').map(tr => children(tr,'tc').map(tc =>
        children(tc,'p').map(paragraphText).join('\n')
      )).filter(row=>row.length);
      if (rows.length) pages.at(-1).push({rows});
    }
  }
  return pages;
}

const escape = text => text.replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu,'')
  .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

function paragraph(text) {
  const inner = escape(text).replaceAll('\t','</w:t><w:tab/><w:t xml:space="preserve">')
    .replaceAll('\n','</w:t><w:br/><w:t xml:space="preserve">');
  return '<w:p><w:pPr><w:spacing w:after="40"/></w:pPr><w:r><w:t xml:space="preserve">' +
    inner + '</w:t></w:r></w:p>';
}

function table({rows,spans,widths}) {
  const borders = ['top','left','bottom','right','insideH','insideV'].map(name =>
    '<w:' + name + ' w:val="single" w:sz="4" w:color="99A3B1"/>').join('');
  const sizes=widths || rows[0].map(()=>Math.floor(9638/rows[0].length));
  const grid=sizes.map(w=>'<w:gridCol w:w="'+w+'"/>').join('');
  const body=rows.map((row,i)=>'<w:tr>'+row.map((text,j)=>{
    const span=spans?.[i][j];
    if (spans && !span) return '';
    const n=span?.width || 1;
    const w=spans?sizes.slice(j,j+n).reduce((a,b)=>a+b,0):sizes[0];
    const across=n>1?'<w:gridSpan w:val="'+n+'"/>':'';
    const down=span?.merge?'<w:vMerge w:val="'+span.merge+'"/>':'';
    return '<w:tc><w:tcPr><w:tcW w:w="'+w+'" w:type="dxa"/>'+across+down+'</w:tcPr>'+paragraph(text)+'</w:tc>';
  }).join('')+'</w:tr>').join('');
  return '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>'+borders+
    '</w:tblBorders></w:tblPr><w:tblGrid>'+grid+'</w:tblGrid>'+body+'</w:tbl>';
}

export function writeWord(pages) {
  const body = pages.map(blocks => blocks.map(block => block.rows ? table(block) : paragraph(block.text)).join(''))
    .join('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
  const archive = zipSync({
    '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="'+contentType+'.main+xml"/></Types>'),
    '_rels/.rels': strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="'+documentPath+'"/></Relationships>'),
    [documentPath]: strToU8('<w:document xmlns:w="'+ns+'"><w:body>'+body+
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>')
  });
  return new Blob([archive], {type:contentType});
}
