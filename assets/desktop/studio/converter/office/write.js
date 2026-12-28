import { zipSync } from '../fflate.js';

const xml = '<?xml version="1.0" encoding="UTF-8"?>';
const esc = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const encode = value => new TextEncoder().encode(value);
const language = text => /[а-яё]/i.test(text) ? 'ru' : 'en';
const blob = (value,type) => new Blob([value],{type});

function packageFile(type, parts) {
  // Both ODF and EPUB require an uncompressed first mimetype entry.
  const entries = {mimetype:[encode(type),{level:0}]};
  for (const [name,text] of Object.entries(parts)) entries[name]=encode(xml+text);
  return blob(zipSync(entries,{level:5}),type);
}

function htmlBody(text) {
  return text.split(/[\n\f]/).map(line=>'<p>'+esc(line)+'</p>').join('\n');
}

function epub(text,title) {
  const languageCode = language(text);
  const modified = new Date().toISOString().replace(/\.\d{3}Z$/,'Z');
  const id = 'urn:uuid:' + crypto.randomUUID();
  const start = '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="'+languageCode+'">'+
    '<head><title>'+title+'</title></head><body>';
  return packageFile('application/epub+zip',{
    'META-INF/container.xml':'<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">'+
      '<rootfiles><rootfile full-path="Book/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    'Book/package.opf':'<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">'+
      '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">'+id+'</dc:identifier>'+
      '<dc:title>'+title+'</dc:title><dc:language>'+languageCode+'</dc:language><meta property="dcterms:modified">'+modified+'</meta></metadata>'+
      '<manifest><item id="nav" properties="nav" href="toc.xhtml" media-type="application/xhtml+xml"/>'+
      '<item id="body" href="text.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="body"/></spine></package>',
    'Book/toc.xhtml':start+'<nav epub:type="toc"><h1>'+(languageCode==='ru'?'Оглавление':'Contents')+
      '</h1><ol><li><a href="text.xhtml">'+title+'</a></li></ol></nav></body></html>',
    'Book/text.xhtml':start+htmlBody(text)+'</body></html>'
  });
}

function fb2(text,title) {
  const date = new Date().toISOString().slice(0,10);
  return blob(xml+'<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0" xmlns:l="http://www.w3.org/1999/xlink">'+
    '<description><title-info><genre>other</genre><author><nickname>—</nickname></author><book-title>'+title+
    '</book-title><lang>'+language(text)+'</lang></title-info><document-info><author><nickname>Конвертер</nickname></author>'+
    '<date value="'+date+'">'+date+'</date><id>'+crypto.randomUUID()+'</id><version>1.0</version></document-info></description>'+
    '<body><section>'+htmlBody(text)+'</section></body></FictionBook>', 'application/x-fictionbook+xml');
}

function richText(text) {
  const body=text.replace(/[{}\\\n\f\t\u0080-\uffff]/g,ch=>{
    if (ch==='\n') return '\\par\n';
    if (ch==='\f') return '\\page\n';
    if (ch==='\t') return '\\tab ';
    const code=ch.charCodeAt(0);
    if (code<128) return '\\'+ch;
    return '\\u'+(code>32767 ? code-65536 : code)+'?';
  });
  return blob('{\\rtf1\\ansi\\ansicpg1252\\uc1\\deff0{\\fonttbl{\\f0 Arial;}}\\f0\\fs24 '+body+'}', 'application/rtf');
}

// Break long paragraphs at word boundaries, preserving page breaks and complete Unicode characters.
function slides(text) {
  const result=[];
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
  ctx.font='20px Arial, sans-serif';
  function add(lines) {
    if (lines.length) result.push(lines);
    if (result.length>200) throw new Error('В презентации получится больше 200 слайдов. Выберите меньше страниц.');
  }
  for (const page of text.split('\f')) {
    let lines=[];
    function append(value) {
      if (lines.length===13) { add(lines); lines=[]; }
      lines.push(value);
    }
    for (const paragraph of page.trim().split('\n')) {
      let line='';
      for (const word of paragraph.split(/\s+/)) {
        if (line && ctx.measureText(line+' '+word).width>810) { append(line); line=''; }
        if (ctx.measureText(word).width>810) {
          for (const ch of word) {
            if (ctx.measureText(line+ch).width>810) { append(line); line=''; }
            line+=ch;
          }
        } else line+=(line?' ':'')+word;
      }
      append(line);
    }
    add(lines);
  }
  return result;
}

async function pptx(text,signal,progress,name) {
  const {default: Presentation}=await import('./powerpoint.js');
  signal.throwIfAborted();
  const deck=new Presentation();
  deck.layout='LAYOUT_WIDE';
  deck.author='Конвертер';
  deck.company='';
  deck.subject='';
  deck.title=name;
  const parts=slides(text);
  for (const [i,lines] of parts.entries()) {
    signal.throwIfAborted();
    const slide=deck.addSlide();
    const style={x:0.72,w:11.9,margin:0,fontFace:'Arial',color:'162B42',fit:'shrink',valign:'top'};
    const title = lines[0].length<=44;
    if (title) slide.addText(lines[0],{...style,y:0.54,h:0.74,fontSize:30,bold:true});
    const body = lines.slice(title?1:0).join('\n');
    if (body) slide.addText(body,{...style,y:title?1.49:0.64,h:title?5.48:6.25,fontSize:20});
    if (i%10===0) {
      progress(i/parts.length*.7);
      await new Promise(resolve=>setTimeout(resolve,0));
    }
  }
  signal.throwIfAborted();
  const data=await deck.write({outputType:'arraybuffer',compression:true});
  return blob(data,'application/vnd.openxmlformats-officedocument.presentationml.presentation');
}

function openDocument(text, presentation) {
  const kind=presentation?'presentation':'text';
  const type='application/vnd.oasis.opendocument.'+kind;
  const ns='urn:oasis:names:tc:opendocument:xmlns:';
  const namespaces=['office','text','style','draw','svg','fo'].map(prefix=>{
    const name=({draw:'drawing',svg:'svg-compatible',fo:'xsl-fo-compatible'})[prefix] || prefix;
    return ' xmlns:'+prefix+'="'+ns+name+':1.0"';
  }).join('')+' office:version="1.2"';
  const p=(line,i)=>{
    const style=presentation && i===0 && line.length<=44 ? 'Title' : 'Body';
    return '<text:p text:style-name="'+style+'">'+esc(line).replaceAll('\t','<text:tab/>')+'</text:p>';
  };
  const content = presentation ? slides(text).map((part,i)=>
    '<draw:page draw:name="Slide '+(i+1)+'" draw:master-page-name="Default">'+
    '<draw:frame draw:style-name="TextFrame" svg:x="1.7cm" svg:y="1.5cm" svg:width="30cm" svg:height="16cm">'+
    '<draw:text-box>'+part.map(p).join('')+'</draw:text-box></draw:frame></draw:page>').join('') :
    text.split(/[\n\f]/).map(p).join('');
  const layout=presentation ? 'fo:page-width="33.867cm" fo:page-height="19.05cm" style:print-orientation="landscape"' :
    'fo:page-width="21cm" fo:page-height="29.7cm" fo:margin="2cm"';
  return packageFile(type,{
    'META-INF/manifest.xml':'<manifest:manifest xmlns:manifest="'+ns+'manifest:1.0" manifest:version="1.2">'+
      '<manifest:file-entry manifest:full-path="/" manifest:media-type="'+type+'"/>'+
      '<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>'+
      '<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/></manifest:manifest>',
    'styles.xml':'<office:document-styles'+namespaces+'><office:styles><style:style style:name="Body" style:family="paragraph">'+
      '<style:text-properties fo:font-size="'+(presentation?20:12)+'pt" fo:color="#162b42" fo:font-family="Arial"/></style:style>'+
      '<style:style style:name="Title" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.8cm"/>'+
      '<style:text-properties fo:font-size="30pt" fo:font-weight="bold" fo:color="#162b42" fo:font-family="Arial"/></style:style>'+
      '<style:style style:name="TextFrame" style:family="graphic"><style:graphic-properties draw:stroke="none" draw:fill="none" '+
      'draw:textarea-vertical-align="top" fo:padding="0cm"/></style:style></office:styles>'+
      '<office:automatic-styles><style:page-layout style:name="Layout"><style:page-layout-properties '+layout+'/>'+
      '</style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="Default" '+
      'style:page-layout-name="Layout"/></office:master-styles></office:document-styles>',
    'content.xml':'<office:document-content'+namespaces+'><office:body><office:'+kind+'>'+content+
      '</office:'+kind+'></office:body></office:document-content>'
  });
}

export function exportText(text,target,name,signal,progress) {
  const stem=name.replace(/\.[^.]+$/,'').replace(/[\x00-\x1f]/g,'').slice(0,200) || 'Документ';
  const title=esc(stem);
  switch (target) {
    case 'epub': return epub(text,title);
    case 'fb2': return fb2(text,title);
    case 'rtf': return richText(text);
    case 'odt': return openDocument(text,false);
    case 'odp': return openDocument(text,true);
    case 'pptx': return pptx(text,signal,progress,stem);
    case 'html': return blob('<!doctype html><html lang="'+language(text)+'"><head><meta charset="utf-8">'+
      '<meta name="viewport" content="width=device-width, initial-scale=1"><title>'+title+
      '</title></head><body>'+htmlBody(text)+'</body></html>', 'text/html;charset=utf-8');
    case 'md': return blob(text.replace(/([\\!"#$%&'()*+,\-./:;<=>?@[\]^_{|}~\x60])/g,'\\$1').replace(/[\n\f]/g,'\n\n'),
      'text/markdown;charset=utf-8');
    default: throw new Error('Этот формат недоступен для документа.');
  }
}
