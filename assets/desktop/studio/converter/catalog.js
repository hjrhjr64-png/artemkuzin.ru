import {groups,targets,label} from './formats.js';
import {art} from './layout.js';
import {icon,escapeText} from '../ui.js';

const popular=[
  ['pdf','docx'],['docx','pdf'],['webp','png'],['mp4','mp3'],['psd','psb'],['psd','ora'],
  ['heic','jpg'],['png','svg'],['xlsx','pdf'],['pptx','pdf'],['pdf','xlsx'],['cdr','svg'],['djvu','pdf'],
  ['tiff','pages'],['xcf','psd'],['dxf','svg'],['epub','pdf'],['ttf','woff2'],['rar','zip'],['dng','jpg'],['srt','vtt']
];
const aliases={docx:'word ворд',xlsx:'excel эксель',pdf:'пдф',pptx:'powerpoint презентация',
  jpg:'jpeg фото',png:'картинка',mp3:'музыка звук аудио',ora:'слои openraster',layers:'слои по слоям zip',psd:'фотошоп photoshop',psb:'фотошоп photoshop смарт объекты эффекты',xcf:'gimp гимп слои',mobi:'kindle киндл',azw:'kindle киндл',searchable:'распознавание текст скан поиск ocr'};
const searchText=key=>(label(key)+' '+key+' '+(aliases[key]||'')).toLowerCase();
const catalog=Object.entries(groups).flatMap(([group,g])=>g.inputs.map(source=>({
  group,source,outputs:targets(source),title:g.title
})));
const lookup=new Map(catalog.map(row=>[row.source,row]));
const featured=popular.map(([source,target])=>({...lookup.get(source),target}));
const functions=[
  {cmd:'scan',group:'documents',title:'Распознать текст',caption:'PDF или фото в Word · OCR'},
  {cmd:'compress',group:'documents',title:'Сжать PDF',caption:'Три уровня сжатия'}
];

// The batch picker and the catalog share spellings and aliases.
export function formatGroup(formats,current) {
  return '<optgroup label="Формат для выбранных" data-search="Поиск формата">'+
    formats.map(t=>'<option value="'+t+'" data-keywords="'+escapeText(searchText(t))+'"'+
      (t===current?' data-current':'')+'>'+escapeText(label(t))+'</option>').join('')+'</optgroup>';
}

function results(category,query) {
  const tokens=query.toLowerCase().replace(/->|→|[,/]/g,' ').replace(/(^|\s)\./g,' ').split(/\s+/).filter(t=>t&&!['в','из','to'].includes(t));
  const directed=/\s+(в|to)\s+|→|->/i.test(query)&&tokens.length>1;
  let items=[];
  if (!tokens.length && category==='popular') items=featured;
  else for (const row of catalog) {
    if (!['all','popular',row.group].includes(category)) continue;
    const source=searchText(row.source)+' '+row.title.toLowerCase();
    if (directed&&!source.includes(tokens[0])) continue;
    const rest=directed?tokens.slice(1):tokens.filter(t=>!source.includes(t));
    const matched=row.outputs.filter(t=>rest.every(q=>searchText(t).includes(q)));
    if (!matched.length) continue;
    const target=matched.find(t=>rest.length===1&&t===rest[0])||matched[0];
    const score=!tokens.length?0:row.source===tokens[0]?0:source.includes(tokens[0])?1:target===tokens[0]?2:3;
    items.push({...row,target,score});
  }
  if (tokens.length) items.sort((a,b)=>a.score-b.score);
  const tools=directed?[]:functions.filter(f=>['popular','all',f.group].includes(category)&&
    tokens.every(t=>(f.title+' '+f.caption+' '+f.cmd).toLowerCase().includes(t)));
  return [...tools,...items];
}

export function mountCatalog(root,on,menus) {
  const search=root.querySelector('[name=search]'),filter=root.querySelector('[name=category]');
  const list=root.querySelector('.cv-results');
  function refresh() {
    if (search.value && filter.value==='popular') {
      filter.value='all';menus.sync(filter);
    }
    const matches=results(filter.value,search.value);
    root.querySelector('.cv-match').textContent=String(matches.length);
    list.innerHTML=matches.map(row=>{
      const {group,source,target,cmd}=row;
      const title=cmd?row.title:label(source)+' '+art('arrow')+' '+label(target);
      const caption=cmd?row.caption:row.title+' · '+row.outputs.length+' '+plural(row.outputs.length);
      const attrs=cmd?'data-cmd="'+cmd+'"':'data-cmd="preset" data-source="'+source+'" data-target="'+target+'"';
      return '<button type="button" class="cv-group" data-group="'+group+'" '+attrs+' aria-pressed="false">'+
        '<i>'+art(cmd||group)+'</i><span><b>'+title+'</b><small>'+caption+'</small></span>'+icon('right')+'</button>';
    }).join('')||'<div class="cv-none">Нет подходящих форматов.<button type="button" data-cmd="reset-search">Сбросить фильтры</button></div>';
    list.scrollTop=0;
  }
  const plural=n=>n%100>=11&&n%100<=14?'вариантов':n%10===1?'вариант':n%10>=2&&n%10<=4?'варианта':'вариантов';
  on(search,'input',refresh);
  on(filter,'change',refresh);
  on(search,'keydown',e=>{
    if (e.key==='Enter') {e.preventDefault();list.querySelector('button')?.click();}
    if (e.key==='Escape'&&search.value) {
      e.preventDefault();e.stopPropagation();search.value='';refresh();
    }
  });
  refresh();
  return ()=>{search.value='';filter.value='popular';refresh();search.focus();};
}
