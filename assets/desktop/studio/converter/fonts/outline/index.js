import {Font,Glyph,Path} from './opentype.js';
import {unzipSync} from '../../fflate.js';

function check(value) { if (!value) throw new Error('В шрифте нет доступных контуров или кодов символов.'); }
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const text=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
const hex=s=>Uint8Array.from(s.match(/[\da-f]{2}/ig)||[],v=>parseInt(v,16));

// Read one TrueType/OpenType resource, never the executable data fork.
function resource(bytes,macbinary) {
  if(macbinary){
    const header=view(bytes);
    check(bytes.length>=128 && !bytes[0] && bytes[1]>0 && bytes[1]<64);
    const start=128+128*Math.ceil(header.getUint32(83)/128),len=header.getUint32(87);
    check(start+len<=bytes.length && len>0);
    bytes=bytes.subarray(start,start+len);
  }
  const v=view(bytes),data=v.getUint32(0),map=v.getUint32(4);
  const end=data+v.getUint32(8);
  check(end<=bytes.length && map+v.getUint32(12)<=bytes.length);
  const list=map+v.getUint16(map+24),count=v.getUint16(list)+1;
  check(count<=512);
  for (let i=0;i<count;i++){
    const p=list+2+i*8;
    if(v.getUint32(p)!==0x73666e74)continue;
    const entry=list+v.getUint16(p+6);
    const offset=data+(v.getUint32(entry+4)&0xffffff),length=v.getUint32(offset);
    check(length>=12 && offset+4+length<=end);
    return bytes.slice(offset+4,offset+4+length);
  }
  throw new Error('В файле нет встроенного шрифта TrueType или OpenType.');
}

// Type 42 wraps a full sfnt in an array of hex strings. No PostScript runs.
function type42(bytes,cid) {
  const src=new TextDecoder('latin1').decode(bytes);
  const start=/\/sfnts\s*\[/.exec(src);
  check(start && (cid?/\/CIDFontType\s+2\b/:/\/FontType\s+42\b/).test(src));
  const end=src.indexOf(']',start.index);
  check(end>0);
  const output=new Uint8Array(bytes.length);
  let p=0;
  for (const [,chunk] of src.slice(start.index,end).matchAll(/<([\da-f\s]+)>/gi)) {
    const data=hex(chunk);
    const count=data.length-(data.length%2===1&&data.at(-1)===0?1:0);
    output.set(data.subarray(0,count),p);
    p+=count;
  }
  check(p>12);
  return output.slice(0,p);
}

function build(info,glyphs) {
  check(glyphs.length>1 && glyphs.length<=10000 && glyphs.some(g=>g.unicode>0) && glyphs.some(g=>g.path.commands.length));
  const units=info.unitsPerEM||1000;
  check(units>=16 && units<=16384);
  const family=(info.familyName||'Converted').slice(0,100);
  const font=new Font({familyName:family,styleName:(info.styleName||'Regular').slice(0,60),
    unitsPerEm:units,ascender:info.ascender||Math.round(units*.8),descender:Math.min(-1,info.descender||-Math.round(units*.2)),glyphs});
  return new Uint8Array(font.toArrayBuffer());
}

// FreeType decodes Type 1 and CFF without evaluating the PostScript file.
// Decompose actual unscaled outlines and reconstruct a single OpenType face.
export async function outline(bytes,cid=false) {
  const {default:init,FT}=await import('./ft.js');
  const response=await fetch(new URL('./freetype.wasm',import.meta.url));
  check(response.ok);
  const ft=await init({wasmBinary:new Uint8Array(await response.arrayBuffer())});
  const m=ft.module,face=ft.newFace(bytes),info=face.info();
  check(info.numGlyphs>(cid?0:1) && info.numGlyphs<=(cid?65536:10000));
  const ids=new Map(),index=m._malloc(4);
  const integer=(p)=>m.getValue(p,'i32');
  if (cid) {
    check(!m._FT_Get_CID_Is_Internally_CID_Keyed(face.ptr,index) && m.getValue(index,'i8'));
  } else {
    face.selectCharmap(FT.ENCODING_UNICODE);
    let code=m._FT_Get_First_Char(face.ptr,index);
    for(let n=0;integer(index);n++){
      check(n<=60000);
      const id=integer(index);
      if(code>0 && code<=0x10ffff && !(code>=0xd800&&code<=0xdfff)){
        if(!ids.has(id))ids.set(id,[]);
        ids.get(id).push(code);
      }
      code=m._FT_Get_Next_Char(face.ptr,code,index);
    }
  }
  let path,total=0;
  const funcs=m._malloc(24);
  // wasm32 FT_Outline_Funcs. Each callback receives FT_Vector pointers.
  const ops=[['moveTo',1],['lineTo',1],['quadraticCurveTo',2],['curveTo',3]];
  ops.forEach(([method,count],i)=>{
    const fn=m.addFunction((...ptrs)=>{
      if(++total>500000)return 1;
      const coords=[];
      for(let j=0;j<count;j++)coords.push(integer(ptrs[j]),integer(ptrs[j]+4));
      if(!coords.every(v=>Math.abs(v)<32768))return 1;
      if(!i && path.commands.length)path.close();
      path[method](...coords);
      return 0;
    },'i'.repeat(count+2));
    m.setValue(funcs+i*4,fn,'i32');
  });
  m.setValue(funcs+16,0,'i32');m.setValue(funcs+20,0,'i32');
  const glyphs=[];
  for(let i=0;i<info.numGlyphs;i++){
    if(!cid && i && !ids.has(i))continue;
    check(!m._FT_Load_Glyph(face.ptr,i,FT.LOAD_NO_BITMAP|FT.LOAD_NO_SCALE|FT.LOAD_NO_HINTING));
    const slot=integer(face.ptr+ft.offsets.FT_FaceRec.glyph);
    const advanceWidth=integer(slot+ft.offsets.FT_GlyphSlotRec.metrics+ft.offsets.FT_Glyph_Metrics.horiAdvance);
    path=new Path();
    check(!m._FT_Outline_Decompose(slot+108,funcs,0));
    if(path.commands.length)path.close();
    if(cid) {
      // A CID is not necessarily Unicode. Keep the actual CID and design metrics.
      check(!m._FT_Get_CID_From_Glyph_Index(face.ptr,i,index));
      const code=integer(index)>>>0;
      if (path.commands.length || advanceWidth) {
        const {x1,y1,x2,y2}=path.getBoundingBox();
        glyphs.push({name:'CID'+code,code,width:advanceWidth,left:x1,bottom:y1,right:x2,top:y2,
          drawing:path.commands.length?'<path d="'+path.toPathData({flipY:false,decimalPlaces:3})+'"/>':''});
      }
      continue;
    }
    const chars=ids.get(i)||[];
    const glyph=new Glyph({name:i?'glyph'+i:'.notdef',unicode:chars[0],advanceWidth:Math.max(0,advanceWidth),path});
    for(const c of chars.slice(1))glyph.addUnicode(c);
    glyphs.push(glyph);
  }
  face.destroy();ft.destroy();
  return cid?glyphs:build(info,glyphs);
}

function writer() {
  let total=0;
  const glyphs=[new Glyph({name:'.notdef',advanceWidth:500,path:new Path()})],used=new Set();
  return {glyphs,add(name,unicode,width,path){
    if(!unicode||used.has(unicode))return;
    total+=path.commands.length;
    check(Number.isInteger(unicode)&&unicode<=0x10ffff && unicode>0 && width>=0 && width<=65535 && total<=400000 && glyphs.length<10000);
    used.add(unicode);
    glyphs.push(new Glyph({name:'g'+unicode,unicode,advanceWidth:width,path}));
  }};
}

function sfd(bytes) {
  const src=text(bytes),out=writer();
  check(src.startsWith('SplineFontDB:'));
  const field=(s,k)=>s.match(new RegExp('^'+k+': *(.+)$','m'))?.[1].trim();
  const ascender=Number(field(src,'Ascent')),descent=Number(field(src,'Descent'));
  for(const g of src.split(/^StartChar:/m).slice(1)){
    const code=Number(field(g,'Encoding')?.split(/\s+/)[1]);
    if(!(code>0))continue;
    check(!/^Refer:/m.test(g));
    const path=new Path();
    for(const block of g.matchAll(/SplineSet\r?\n([\s\S]*?)EndSplineSet/g)){
      for(const row of block[1].split('\n')){
        const match=/^\s*([-+\.\d eE]+)\s+([mlc])\b/.exec(row);
        if(!match)continue;
        const p=match[1].trim().split(/\s+/).map(v=>Math.round(Number(v)));
        check(p.length===(match[2]==='c'?6:2)&&p.every(v=>Math.abs(v)<32768));
        if(match[2]==='m' && path.commands.length)path.close();
        path[{m:'moveTo',l:'lineTo',c:'curveTo'}[match[2]]](...p);
      }
    }
    if(path.commands.length)path.close();
    out.add('',code,Number(field(g,'Width')),path);
  }
  return build({familyName:field(src,'FamilyName'),unitsPerEM:ascender+descent,ascender,descender:-descent},out.glyphs);
}

async function ufo(bytes){
  const {SaxesParser}=await import('../../layers/vendor/saxes.js');
  let count=0,total=0;
  const files=unzipSync(bytes,{filter({name,originalSize,size}){
    if(!/(^|\/)(?:glyphs\/[^/]+\.glif|fontinfo\.plist)$/.test(name))return false;
    total+=Math.max(size,originalSize);
    check(++count<=10000 && total<=16*1048576 && originalSize<=1048576 && !name.includes('..'));
    return true;
  }});
  const out=writer(),info={};
  for(const [name,data] of Object.entries(files)){
    const xml=text(data);
    if(name.endsWith('fontinfo.plist')){
      for(const key of ['familyName','unitsPerEm','ascender','descender']){
        const v=xml.match(new RegExp('<key>'+key+'</key>\\s*<(?:integer|real|string)>([^<]+)<'))?.[1];
        if(v)info[key==='unitsPerEm'?'unitsPerEM':key]=key==='familyName'?v:Math.round(Number(v));
      }
      continue;
    }
    check(!/<!ENTITY|<!DOCTYPE/i.test(xml));
    const parser=new SaxesParser(),path=new Path();
    let unicode,width=0,points=[];
    parser.on('opentag',({name,attributes:a})=>{
      check(name!=='component');
      if(name==='advance')width=Math.round(Number(a.width||0));
      if(name==='unicode')unicode||=parseInt(a.hex,16);
      if(name==='point'){
        const x=Math.round(Number(a.x)),y=Math.round(Number(a.y));
        check(Math.abs(x)<32768 && Math.abs(y)<32768 && points.length<20000);
        points.push({x,y,type:a.type});
      }
    });
    parser.on('closetag',({name})=>{
      if(name!=='contour'||!points.length)return;
      const start=points.findIndex(p=>p.type&&p.type!=='offcurve');
      check(start>=0);
      path.moveTo(points[start].x,points[start].y);
      let ctrl=[];
      for(let i=1;i<=points.length;i++){
        const p=points[(start+i)%points.length];
        if(!p.type||p.type==='offcurve'){ctrl.push(p);continue;}
        if(p.type==='curve'&&ctrl.length===2)path.curveTo(ctrl[0].x,ctrl[0].y,ctrl[1].x,ctrl[1].y,p.x,p.y);
        else if(p.type==='qcurve'&&ctrl.length===1)path.quadraticCurveTo(ctrl[0].x,ctrl[0].y,p.x,p.y);
        else {check(!ctrl.length);path.lineTo(p.x,p.y);}
        ctrl=[];
      }
      path.close();
      points=[];
    });
    parser.write(xml).close();
    out.add(name,unicode,width,path);
  }
  return build(info,out.glyphs);
}

export async function convert(bytes,source) {
  check(bytes.length>0&&bytes.length<=8*1048576);
  if(source==='dfont'||source==='bin')return resource(bytes,source==='bin');
  if(source==='t42'||source==='t11')return type42(bytes,source==='t11');
  if(source==='sfd')return sfd(bytes);
  if(source==='ufo')return ufo(bytes);
  if(source==='pfa')check(bytes[0]===37&&bytes[1]===33);
  else if(source==='pfb')check(bytes[0]===128&&bytes[1]===1);
  else check(source==='cff'&&bytes[0]===1);
  return outline(bytes);
}
