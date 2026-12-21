import metadata from './google-fonts.js';

// Variable wght faces, upright. The original OFL notices are in fonts/licenses.txt.
export const families = [
  ['Bitter',100,900], ['Caveat',400,700], ['Comfortaa',300,700], ['Commissioner',100,900],
  ['Cormorant Garamond',300,700], ['Exo 2',100,900], ['Golos Text',400,900], ['IBM Plex Sans',100,700],
  ['JetBrains Mono',100,800], ['Literata',200,900], ['Lora',400,700], ['Manrope',200,800],
  ['Montserrat',100,900], ['Onest',100,900], ['Oswald',200,700], ['Playfair Display',400,900],
  ['Raleway',100,900], ['Rubik',300,900], ['Shantell Sans',300,800], ['Unbounded',200,900]
];

// Original pairs. These work without an external font request.
export const pairs = [
  ['Журнал','Playfair Display','Golos Text',600],
  ['Афиша','Unbounded','Manrope',700],
  ['Книга','Cormorant Garamond','Lora',600],
  ['Интерфейс','Onest','IBM Plex Sans',700],
  ['Блокнот','Caveat','Montserrat',600],
  ['Каталог','Oswald','Commissioner',600],
  ['Медиа','Bitter','Rubik',700],
  ['Письмо','Shantell Sans','Onest',500],
  ['Технологии','Exo 2','JetBrains Mono',700],
  ['Путеводитель','Raleway','Literata',800],
  ['Мастерская','Comfortaa','Golos Text',700],
  ['Эссе','Lora','Manrope',600]
];
export const slug = name => name.toLowerCase().replaceAll(' ','-');
export const family = name => '"Specimen '+name+'"';
// The twenty local cuts take precedence, including their original weight limits.
const categories=['Гротеск','Антиква','Акцидентный','Рукописный','Моноширинный'];
const local=new Map(families.map(([name,low,high])=>[name,[low,high]]));
export const catalog=new Map(metadata.map(([name,category,cyrillic,latin,weights,variable])=>{
  const bundled=local.has(name);
  if(bundled){weights=local.get(name);variable=true}
  return [name,{name,category:categories[category],cyrillic,latin,weights,variable,bundled}];
}));

export function weightFor(name,value) {
  const {weights,variable}=catalog.get(name);
  if(variable)return Math.max(weights[0],Math.min(weights[1],value));
  return weights.reduce((best,n)=>Math.abs(n-value)<Math.abs(best-value)?n:best);
}

// Registration does not fetch files. Only glyphs used by a visible sample request a subset.
let registered=false;
export function registerFaces(){
  if(registered)return;
  for(const [name,low,high] of families){
    for(const [part,unicodeRange] of [['cyrillic','U+0400-04FF'],['latin','U+0000-024F, U+1E00-1EFF, U+2000-206F, U+20AC, U+2122, U+2190-21FF, U+2212, U+2215']]){
      const url=new URL('./fonts/'+slug(name)+'-'+part+'.woff2',import.meta.url);
      const face=new FontFace('Specimen '+name,'url("'+url+'") format("woff2")',{
        weight:low+' '+high,unicodeRange,display:'swap'
      });
      document.fonts.add(face);
    }
  }
  registered=true;
}

// Use the CSS2 response only as a font manifest. Namespaced FontFaces keep
// Inter, Roboto, etc. from changing text elsewhere on the desktop.
const registrations=new Map();
async function requestFaces({name,variable,weights}) {
  const axis=name==='Molle'?'ital@1':'wght@'+weights.join(variable?'..':';');
  const url='https://fonts.googleapis.com/css2?family='+name.replaceAll(' ','+')+':'+axis+'&display=swap';
  const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('Google Fonts '+response.status);
  const css=new CSSStyleSheet();
  css.replaceSync(await response.text());
  const faces=[];
  for(const rule of css.cssRules){
    if(rule.type!==CSSRule.FONT_FACE_RULE)continue;
    const field=key=>rule.style.getPropertyValue(key);
    const src=field('src');
    if(!/^url\(["']?https:\/\/fonts\.gstatic\.com\/[^"'()\s]+["']?\)(?: format\(["']?\w+["']?\))?$/.test(src))continue;
    faces.push(new FontFace('Specimen '+name,src,{
      weight:field('font-weight')||'400',unicodeRange:field('unicode-range')||'U+0-10FFFF',display:'swap'
    }));
  }
  if(!faces.length)throw Error('No matching font data');
  for(const face of faces)document.fonts.add(face);
  return faces;
}
export async function loadFamily(name,weight,text) {
  const info=catalog.get(name);
  if(info.bundled)return;
  if(!registrations.has(name))registrations.set(name,requestFaces(info));
  const pending=registrations.get(name);
  let faces;
  try {
    faces=await pending;
    // The sample is used solely by the browser's local unicode-range matcher.
    await document.fonts.load(weight+' 16px '+family(name),text || 'Aa');
  }catch(error){
    if(pending===registrations.get(name)){
      registrations.delete(name);
      for(const face of faces||[])document.fonts.delete(face);
    }
    throw error;
  }
}
