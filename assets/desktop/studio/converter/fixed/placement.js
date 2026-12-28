import { zipSync, strToU8 } from '../fflate.js';

const XML = '<?xml version="1.0" encoding="UTF-8"?>';
const officeRel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const drawing = 'http://schemas.openxmlformats.org/drawingml/2006';
const xml = value=>strToU8(XML+value);
const escape = text=>text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'')
  .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const emu = x=>Math.round(x*12700);
const pt = x=>Number(x.toFixed(3))+'pt';

function wordImage({width,height},id) {
  const size=' cx="'+emu(width)+'" cy="'+emu(height)+'"';
  return '<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="0" '+
    'behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/>'+
    '<wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH>'+
    '<wp:positionV relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionV>'+
    '<wp:extent'+size+'/><wp:wrapNone/><wp:docPr id="'+id+'" name="Page '+id+'"/>'+
    '<a:graphic><a:graphicData uri="'+drawing+'/picture"><pic:pic><pic:nvPicPr>'+
    '<pic:cNvPr id="'+id+'" name="Page '+id+'"/><pic:cNvPicPr/></pic:nvPicPr>'+
    '<pic:blipFill><a:blip r:embed="rId'+id+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'+
    '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext'+size+'/></a:xfrm><a:prstGeom prst="rect"><a:avLst/>'+
    '</a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>';
}

// Use actual text boxes in Word. The background bitmap was rendered with text painting disabled.
function wordField(run,page,id) {
  const size=run.size*page.factor, x=run.x*page.factor;
  const y=run.y*page.factor-size*.98;
  const w=Math.min(page.width-x,Math.max(size,run.width*page.factor*1.14+size*.7));
  const style='position:absolute;margin-left:'+pt(x)+';margin-top:'+pt(y)+';width:'+pt(w)+';height:'+pt(size*1.55)+
    ';z-index:'+id+';mso-position-horizontal-relative:page;mso-position-vertical-relative:page;mso-wrap-style:none';
  const face=run.face;
  return '<w:r><w:pict><v:rect id="Line'+id+'" style="'+style+'" stroked="f" filled="f">'+
    '<v:textbox inset="0,0,0,0"><w:txbxContent><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="'+
    Math.round(size*24)+'" w:lineRule="exact"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="'+face+'" w:hAnsi="'+face+
    '"/>'+(run.bold?'<w:b/>':'')+(run.italic?'<w:i/>':'')+'<w:color w:val="'+run.color+'"/>'+
    '<w:w w:val="'+run.stretch+'"/><w:sz w:val="'+Math.round(size*2)+
    '"/></w:rPr><w:t xml:space="preserve">'+escape(run.text)+'</w:t></w:r></w:p></w:txbxContent></v:textbox>'+
    '<w10:wrap type="none"/></v:rect></w:pict></w:r>';
}

function docx(pages,media) {
  const type='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const rels=links=>xml('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    links.map(([kind,path],n)=>'<Relationship Id="rId'+(n+1)+'" Type="'+officeRel+'/'+kind+'" Target="'+path+'"/>').join('')+
    '</Relationships>');
  let field=1000;
  const body=pages.map((page,i)=>{
    const {width,height,runs}=page;
    const section='<w:sectPr><w:type w:val="nextPage"/><w:pgSz w:w="'+Math.round(width*20)+'" w:h="'+Math.round(height*20)+
      '" w:orient="'+(width>height?'landscape':'portrait')+'"/><w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" '+
      'w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>';
    const last=i===pages.length-1;
    return '<w:p><w:pPr><w:spacing w:after="0" w:before="0" w:line="20" w:lineRule="exact"/>'+
      (last?'':section)+'</w:pPr>'+wordImage(page,i+1)+runs.map(run=>wordField(run,page,++field)).join('')+
      '</w:p>'+(last?section:'');
  }).join('');
  const entries={
    '[Content_Types].xml':xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
      '<Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="'+type+'.main+xml"/></Types>'),
    '_rels/.rels':rels([['officeDocument','word/document.xml']]),
    'word/_rels/document.xml.rels':rels(media.map((_,i)=>['image','media/page'+i+'.png'])),
    'word/document.xml':xml('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '+
      'xmlns:wp="'+drawing+'/wordprocessingDrawing" xmlns:r="'+officeRel+'" xmlns:a="'+drawing+'/main" xmlns:pic="'+drawing+
      '/picture" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w10="urn:schemas-microsoft-com:office:word"><w:body>'+body+'</w:body></w:document>')
  };
  media.forEach((bytes,i)=>entries['word/media/page'+i+'.png']=[bytes,{level:0}]);
  return new Blob([zipSync(entries,{level:4})],{type});
}

// PowerPoint has a single page size for the entire presentation. Keep each page
// at its own physical size centered on the smallest common canvas.
function commonSize(pages) {
  return {width:Math.max(...pages.map(p=>p.width)),height:Math.max(...pages.map(p=>p.height))};
}

async function pptx(pages,signal,progress) {
  const {default: Presentation}=await import('../office/powerpoint.js');
  const deck=new Presentation();
  const {width,height}=commonSize(pages);
  deck.author='Конвертер';
  deck.title='Страницы PDF';
  deck.subject='';
  deck.company='';
  deck.defineLayout({name:'Pages',width:width/72,height:height/72});
  deck.layout='Pages';
  for (const [i,page] of pages.entries()) {
    signal.throwIfAborted();
    const data=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(reader.error);
      reader.readAsDataURL(page.blob);
    });
    deck.addSlide().addImage({data,x:(width-page.width)/144,y:(height-page.height)/144,w:page.width/72,h:page.height/72});
    progress(.81+.1*(i+1)/pages.length);
  }
  signal.throwIfAborted();
  const bytes=await deck.write({outputType:'arraybuffer',compression:false});
  return new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
}

function odf(pages,media,isDeck) {
  const kind=isDeck?'presentation':'text';
  const type='application/vnd.oasis.opendocument.'+kind;
  const ns='urn:oasis:names:tc:opendocument:xmlns:';
  const namespaces=['office','text','style','draw','svg','fo'].map(prefix=>{
    const name=({draw:'drawing',svg:'svg-compatible',fo:'xsl-fo-compatible'})[prefix] || prefix;
    return ' xmlns:'+prefix+'="'+ns+name+':1.0"';
  }).join('')+' xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.2"';
  const dims=commonSize(pages);
  const defs=isDeck?[dims]:pages;
  const layouts=defs.map(({width,height},i)=>'<style:page-layout style:name="Layout'+i+'">'+
    '<style:page-layout-properties fo:page-width="'+pt(width)+'" fo:page-height="'+pt(height)+
    '" fo:margin="0pt" style:print-orientation="'+(width>height?'landscape':'portrait')+'"/></style:page-layout>').join('');
  const masters=defs.map((_,i)=>'<style:master-page style:name="Page'+i+'" style:page-layout-name="Layout'+i+'"/>').join('');
  const paragraphs=isDeck?'':pages.map((_,i)=>'<style:style style:name="P'+i+'" style:family="paragraph" style:master-page-name="Page'+i+
    '"><style:paragraph-properties fo:margin="0pt" fo:line-height="1pt"'+(i?' fo:break-before="page"':'')+'/></style:style>').join('');
  const frameStyle='<style:style style:name="Graphic" style:family="graphic"><style:graphic-properties draw:stroke="none" draw:fill="none" '+
    'style:wrap="run-through" style:vertical-pos="from-top" style:vertical-rel="page" style:horizontal-pos="from-left" '+
    'style:horizontal-rel="page"/></style:style>';
  const content=pages.map(({width,height},i)=>{
    const x=isDeck?(dims.width-width)/2:0, y=isDeck?(dims.height-height)/2:0;
    const image='<draw:frame draw:style-name="Graphic" draw:name="Page '+(i+1)+'" '+(isDeck?'':'text:anchor-type="paragraph" ')+
      'svg:x="'+pt(x)+'" svg:y="'+pt(y)+'" svg:width="'+pt(width)+'" svg:height="'+pt(height)+'">'+
      '<draw:image xlink:href="Pictures/page'+i+'.png" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>';
    return isDeck?'<draw:page draw:name="Slide '+(i+1)+'" draw:master-page-name="Page0">'+image+'</draw:page>':
      '<text:p text:style-name="P'+i+'">'+image+'</text:p>';
  }).join('');
  const entries={
    mimetype:[strToU8(type),{level:0}],
    'META-INF/manifest.xml':xml('<manifest:manifest xmlns:manifest="'+ns+'manifest:1.0" manifest:version="1.2">'+
      '<manifest:file-entry manifest:full-path="/" manifest:media-type="'+type+'"/>'+
      '<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>'+
      '<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>'+
      pages.map((_,i)=>'<manifest:file-entry manifest:full-path="Pictures/page'+i+'.png" manifest:media-type="image/png"/>').join('')+
      '</manifest:manifest>'),
    'styles.xml':xml('<office:document-styles'+namespaces+'><office:styles/><office:automatic-styles>'+layouts+
      '</office:automatic-styles><office:master-styles>'+masters+'</office:master-styles></office:document-styles>'),
    'content.xml':xml('<office:document-content'+namespaces+'><office:automatic-styles>'+frameStyle+paragraphs+
      '</office:automatic-styles><office:body><office:'+kind+'>'+content+'</office:'+kind+'></office:body></office:document-content>')
  };
  media.forEach((bytes,i)=>entries['Pictures/page'+i+'.png']=[bytes,{level:0}]);
  return new Blob([zipSync(entries,{level:4})],{type});
}

export async function writePages(pages,target,signal,progress) {
  if (target==='pptx') return pptx(pages,signal,progress);
  const media=[];
  for (const page of pages) {
    signal.throwIfAborted();
    media.push(new Uint8Array(await page.blob.arrayBuffer()));
  }
  signal.throwIfAborted();
  progress(.92);
  return target==='docx'?docx(pages,media):odf(pages,media,target==='odp');
}
