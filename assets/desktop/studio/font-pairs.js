import {catalog,pairs as originals,weightFor} from './font-library.js';
import {published,sources} from './font-pair-data.js';

// Keep the original offline collection first. Published matches preserve the
// heading/body direction in which they were recommended.
const font=name=>catalog.get(name);
const key=names=>names.join('|');
const byName=new Map();
const byRole=[new Map(),new Map()];
export const supportsRussian=names=>names.every(name=>font(name).cyrillic);
const serif=name=>font(name).category==='Антиква';
const expressive=name=>['Рукописный','Акцидентный'].includes(font(name).category);
const mono=name=>font(name).category==='Моноширинный';
const narrow=name=>/Condensed|Narrow|Oswald|Compact|Tight/.test(name);
const titleWeight=name=>expressive(name)?500:serif(name)||narrow(name)?600:700;

function purpose(a,b){
  if(mono(a)||mono(b))return 'Технологии';
  if(font(a).category==='Рукописный')return 'Приглашение';
  if(narrow(a)||expressive(a))return 'Афиша';
  if(serif(b))return 'Лонгрид';
  if(serif(a))return 'Журнал';
  return 'Интерфейс';
}
function recipe(a,b,h,t,use,url=''){
  return {
    faces:[a,b], weights:[weightFor(a,h||titleWeight(a)),weightFor(b,t||400)],
    use:use||purpose(a,b), url, cyrillic:supportsRussian([a,b])
  };
}
function add(pair){
  const id=key(pair.faces);
  if(byName.has(id)){
    if(pair.url)byName.get(id).url=pair.url;
    return;
  }
  byName.set(id,pair);
  pair.faces.forEach((name,slot)=>{
    if(!byRole[slot].has(name))byRole[slot].set(name,[]);
    byRole[slot].get(name).push(pair);
  });
}
for(const [use,a,b,h] of originals)add({...recipe(a,b,h,400,use),local:true});
for(const [a,b,h,t,use,source] of published)add(recipe(a,b,h,t,use,sources[source]));

// Companions for families outside the published selection. Prefer a related
// cut when available, otherwise contrast a distinctive title with quiet copy.
const bodySans=['Golos Text','Source Sans 3','Inter','PT Sans','Onest','Open Sans','Noto Sans','Roboto','IBM Plex Sans','Manrope'];
const bodySerif=['Lora','Literata','PT Serif','Merriweather','Noto Serif','Source Serif 4','Vollkorn','Bitter'];
const titleSans=['Montserrat','Manrope','Oswald','Golos Text','Unbounded','Roboto Condensed','Onest','Rubik'];
const titleSerif=['Playfair Display','Cormorant Garamond','Lora','PT Serif','Bitter','Roboto Slab','Literata','Noto Serif'];
const families=[...catalog.keys()];
const latinSample=name=>font(name).latin || name.startsWith('Playwrite ');
const familyStub=name=>name.replace(/\b(Sans|Serif|Mono|Slab|Display|Text|Condensed|Narrow|Grotesk|Script|Handwriting)\b/g,'').replace(/\s+/g,' ').trim();
const siblings=new Map();
for(const name of families){
  const stub=familyStub(name);
  if(!siblings.has(stub))siblings.set(stub,[]);
  siblings.get(stub).push(name);
}
function companions(name,slot){
  const related=siblings.get(familyStub(name)).filter(other=>other!==name &&
    font(name).category!==font(other).category && (slot===1 || (!expressive(other) && !mono(other))));
  let first,second;
  if(slot===0){
    const calm=expressive(name)||mono(name)||narrow(name)||serif(name);
    [first,second]=calm?[bodySans,bodySerif]:[bodySerif,bodySans];
  }else{
    const contrast=serif(name)||mono(name)||expressive(name);
    [first,second]=contrast?[titleSans,titleSerif]:[titleSerif,titleSans];
  }
  return [...new Set([...related,...first,...second])].filter(other=>catalog.has(other) && other!==name &&
    (!font(name).cyrillic || font(other).cyrillic) && latinSample(other));
}
function automatic(name,slot,partner){
  return slot===0?recipe(name,partner):recipe(partner,name);
}

// A browsable pair for every family with a common text specimen. Math,
// symbol and script-specific faces stay available in the manual picker.
let nextSans=0,nextSerif=0;
for(const name of families){
  if(!latinSample(name)||byRole[0].has(name))continue;
  const options=companions(name,0);
  const related=familyStub(options[0])===familyStub(name);
  const offset=related?0:(serif(options[0])?nextSerif++:nextSans++)%5;
  add(automatic(name,0,options[offset]));
}
export const library=[...byName.values()];
export function forFace(name,slot,compare=false){
  const results=new Map();
  const append=pair=>{
    if((!compare || pair.cyrillic) && !results.has(key(pair.faces)))results.set(key(pair.faces),pair);
  };
  const existing=byRole[slot].get(name)||[];
  // A frequently used text face may have hundreds of generated pairings.
  // Show the published matches and a varied set of alternatives first.
  for(const p of existing)if(p.url || p.local)append(p);
  for(const partner of companions(name,slot))append(automatic(name,slot,partner));
  for(const p of existing)append(p);
  const choices=[...results.values()];
  if(font(name).cyrillic)choices.sort((a,b)=>Number(b.cyrillic)-Number(a.cyrillic));
  return choices;
}
