import {populateIcons} from '../toolbar-icons.js';
import {escapeText} from './ui.js';
import {select} from './type-ui.js';

// The single signs and their descriptions come from the Textom worker.
// Composite entries are literal text, including the spacing around units.
const combinations = [
  ['«»','Кавычки-ёлочки','Внешние кавычки в русском тексте.'],
  ['„“','Кавычки-лапки','Вложенные кавычки в русском тексте.'],
  ['“”','Английские кавычки','Двойные кавычки в английском тексте.'],
  ['‘’','Одинарные кавычки','Для цитаты внутри английской цитаты.'],
  ['«…»','Пропуск в цитате','Многоточие в кавычках.'],
  ['—\u00a0','Начало реплики','Длинное тире с неразрывным пробелом.'],
  ['№\u00a0','Номер с пробелом','Перед порядковым числом, например № 12.'],
  ['\u00a0₽','Цена в рублях','После суммы, например 250 ₽.'],
  ['\u00a0°C','Градусы Цельсия','После температуры, например −5 °C.'],
  ['\u00a0м²','Квадратные метры','После площади, например 65 м².'],
  ['\u00a0м³','Кубические метры','После объёма, например 12 м³.'],
  ['⌘C','Копирование','Сочетание для копирования на Mac.'],
  ['⌘V','Вставка','Сочетание для вставки на Mac.'],
  ['⌘Z','Отмена','Отменить последнее действие на Mac.'],
  ['⇧⌘Z','Повтор','Повторить отменённое действие на Mac.'],
  ['⇧⌘4','Снимок области','Снимок части экрана на Mac.']
].map(([value,title,description])=>{
  const codes=Array.from(value,c=>c.codePointAt(0).toString(16).padStart(4,'0'));
  return {value,title,description,group:'Комбинации',id:'combo-'+codes.join('-'),
    code:codes.map(c=>'U+'+c.toUpperCase()).join(' ')};
});
const aliases={
  ' ':'nbsp &nbsp; nonbreaking space', ' ':'nnbsp narrow nbsp', ' ':'thinsp thin space',
  '​':'zwsp zero width space', '­':'shy &shy;', '—':'mdash em dash --', '–':'ndash en dash',
  '«':'елочки laquo', '»':'елочки raquo', '…':'многоточие ... hellip', '©':'копирайт copyright (c)',
  '®':'registered (r)', '™':'trademark (tm)', '₽':'руб rub rouble ruble', '$':'usd dollar', '€':'eur euro',
  '→':'-> right arrow', '←':'<- left arrow', '↔':'<->', '⇒':'=>', '≠':'!=', '≤':'<=', '≥':'>=',
  '±':'+/-', '½':'1/2', '⅓':'1/3', '¼':'1/4', '¾':'3/4', '✓':'check', '⌘':'cmd command', '⌥':'alt option'
};
const normalize=value=>value.toLowerCase().replaceAll('ё','е');
const storageKey='portfolio-typograph-recent-v1';
let recent=[];
try {
  // Read legacy recents once. Keep the original record untouched.
  const saved=JSON.parse(localStorage.getItem(storageKey)) ??
    JSON.parse(localStorage.getItem('portfolio-typograph-symbols-v1'))?.recent;
  if(Array.isArray(saved))recent=saved.slice(0,8);
} catch { /* The library also works with storage disabled. */ }

function matches(item,query){
  if(!query || item.value===query)return true;
  if(!query.trim())return false;
  const text=normalize([item.title,item.value,item.group,item.code,item.description,
    aliases[item.value]].join(' '));
  return query.split(/\s+/).every(word=>text.includes(word));
}

export function openSymbols(ui,catalog,insertion){
  const entries=[...catalog.symbols,...combinations];
  const groups=['Комбинации',...new Set(catalog.symbols.map(s=>s.group))];
  const options=[['all','Все символы'],['recent','Недавние'],
    ...groups.map((name,i)=>[String(i),name])];
  const sheet=ui.modal('Символы',
    '<div class="sym-tools">'+select('symbolGroup','Группа символов',options,'all')+
    '<div class="search-field"><i data-icon="search"></i>'+
    '<input type="search" aria-label="Поиск символа" placeholder="Символ, название или код" data-start autocomplete="off" spellcheck="false">'+
    '<button type="button" class="clear-search" aria-label="Очистить поиск" hidden><i data-icon="close"></i></button></div></div>'+
    '<div class="sym-list"></div><div class="sym-status" role="status"></div>',true);
  sheet.classList.add('ty-symbol-library');
  populateIcons(sheet);
  const field=sheet.querySelector('input[type=search]'), group=sheet.querySelector('select');
  const list=sheet.querySelector('.sym-list'), clear=sheet.querySelector('.clear-search');
  const status=sheet.querySelector('.sym-status');
  const byId=new Map(entries.map(s=>[s.id,s]));
  let currentRow;

  // Tab visits just the current row. The arrows move between entries.
  function activate(row){
    if(row===currentRow)return;
    currentRow?.querySelectorAll('button').forEach(button=>button.tabIndex=-1);
    currentRow=row;
    row?.querySelectorAll('button').forEach(button=>button.tabIndex=0);
  }

  function choose(item){
    remember(item);
    sheet.dismiss();
    insertion(item.value);
  }
  function remember(item){
    recent=[item.id,...recent.filter(id=>id!==item.id)].slice(0,8);
    try { localStorage.setItem(storageKey,JSON.stringify(recent)) }
    catch { ui.toast('Недавние доступны до перезагрузки страницы') }
  }
  function row(item){
    const glyph=/^[\s\u2060\u200b\u00ad]+$/.test(item.value)?'␣':item.value;
    const label=escapeText(item.title);
    return '<div class="sym-row" data-id="'+escapeText(item.id)+'">'+
      '<button class="sym-insert" tabindex="-1" type="button" aria-label="Вставить '+label+'" title="Вставить в исходный текст">'+
      '<span class="sym-glyph" aria-hidden="true">'+escapeText(glyph)+'</span>'+
      '<span class="sym-info">'+label+' <small>'+escapeText(item.code)+'</small>'+
      '<span>'+escapeText(item.description)+'</span></span></button>'+
      '<button class="sym-copy" tabindex="-1" type="button" title="Скопировать" aria-label="Скопировать '+label+'"><i data-icon="copy"></i></button></div>';
  }
  function render(){
    const query=normalize(field.value.replace(/^ +| +$/g,''));
    const mode=group.value;
    const recentItems=recent.map(id=>byId.get(id)).filter(Boolean);
    const pinRecent=mode==='all' && !query && recentItems.length;
    let items=entries;
    if(mode==='recent')items=recentItems;
    else if(mode!=='all')items=entries.filter(s=>s.group===groups[mode]);
    else if(pinRecent)items=[...recentItems,...entries.filter(s=>!recent.includes(s.id))];
    const results=items.filter(s=>matches(s,query));
    const exact=results.findIndex(item=>[item.value,item.title,item.code].some(value=>normalize(value)===query));
    if(exact>0)results.unshift(...results.splice(exact,1));
    const buckets=new Map();
    for(const item of results){
      const title=mode==='recent'||(pinRecent && recent.includes(item.id))?'Недавние':item.group;
      if(!buckets.has(title))buckets.set(title,[]);
      buckets.get(title).push(item);
    }
    const empty=!query && mode==='recent'?'Пока нет недавних символов':'Ничего не найдено';
    list.innerHTML=results.length ? [...buckets].map(([title,items])=>
      '<section><h3>'+escapeText(title)+' <span>'+items.length+'</span></h3>'+items.map(row).join('')+'</section>').join('') :
      '<div class="folder-empty"><img src="/assets/desktop/icons/glass-search.svg" alt=""><strong>'+empty+'</strong>'+
      '<button type="button" class="sym-reset">Показать все символы</button></div>';
    populateIcons(list);
    activate(list.querySelector('.sym-row'));
    clear.hidden=!field.value;
    list.scrollTop=0;
    status.textContent=results.length?(query?'Найдено ':'Всего ')+results.length+' · Выберите знак для вставки':
      query?'Проверьте запрос или смените группу':'Вставьте или скопируйте знак из списка';
  }

  group.addEventListener('change',render);
  field.oninput=render;
  clear.onclick=()=>{field.value='';render();field.focus()};
  list.onclick=e=>{
    if(e.target.closest('.sym-reset')){
      field.value='';
      group.value='all';
      group.dispatchEvent(new Event('change',{bubbles:true}));
      field.focus();
      return;
    }
    const item=byId.get(e.target.closest('.sym-row')?.dataset.id);
    if(!item)return;
    if(e.target.closest('.sym-insert'))choose(item);
    if(e.target.closest('.sym-copy')){remember(item);ui.copy(item.value)}
  };
  list.addEventListener('focusin',e=>activate(e.target.closest('.sym-row')));
  sheet.addEventListener('keydown',e=>{
    if(e.isComposing || e.key==='Tab')return;
    const input=e.target===field;
    if(input && e.key==='Enter'){e.preventDefault();list.querySelector('.sym-insert')?.click()}
    if(!['ArrowDown','ArrowUp'].includes(e.key) || !(input || e.target.closest('.sym-row')))return;
    const rows=[...list.querySelectorAll('.sym-row')];
    const current=rows.indexOf(e.target.closest('.sym-row'));
    const index=input?(e.key==='ArrowDown'?0:rows.length-1):current+(e.key==='ArrowDown'?1:-1);
    e.preventDefault();
    e.stopPropagation();
    if(index<0)field.focus();
    else {
      const column=input?0:[...rows[current].querySelectorAll('button')].indexOf(e.target);
      rows[index]?.querySelectorAll('button')[column]?.focus();
    }
  },true);
  render();
}
