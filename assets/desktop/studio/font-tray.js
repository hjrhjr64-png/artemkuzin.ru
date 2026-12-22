import {button,escapeText,icon} from './ui.js';
import {select} from './type-ui.js';
import {toolbarIcon} from '../toolbar-icons.js';
import {family,loadFamily} from './font-library.js';
import {library,forFace} from './font-pairs.js';

const samples=[
  ['Белые ночи','Город засыпает, а набережные наполняются людьми.'],
  ['Новый сезон','Встречаем лето в парках и на крышах города.'],
  ['На берегу','Дорога к маяку идёт вдоль скал и тихих бухт.'],
  ['Архитектура','Как меняются улицы, дома и дворы вокруг нас.'],
  ['Точка зрения','Разговор с художником о форме, цвете и свете.'],
  ['Утро в горах','Первый луч солнца коснулся снежной вершины.']
];
const english=[
  ['White nights','The city falls asleep as the riverbanks come to life.'],
  ['A new season','Summer begins in the parks and on the rooftops.'],
  ['By the sea','The path to the lighthouse follows the cliffs.'],
  ['Urban life','How the streets and houses around us are changing.']
];
const searchKey=s=>s.toLowerCase().replace(/[\s-]/gu,'').replaceAll('ё','е');
const same=(pair,faces)=>pair.faces.every((name,i)=>name===faces[i]);
const origin=pair=>pair.url?'Из подборки':pair.local?'Стартовая пара':'Автоподбор';

export function pairRack(){
  return '<section class="ft-rack" aria-label="Готовые шрифтовые пары">'+
    '<div class="ty-row ft-rack-head"><strong>Готовые пары</strong><span class="ft-count"></span>'+
    select('collection','Отбор пар',[['all','Все пары'],['ru','С кириллицей'],['published','Из подборок'],['offline','Доступны офлайн']],'all')+
    button('allPairs','Показать все пары',null,'Все пары')+'<span class="st-gap"></span>'+
    '<div class="search-field">'+toolbarIcon('search').outerHTML+
    '<input type="search" aria-label="Поиск по шрифтам и назначению" placeholder="Шрифт или задача" autocomplete="off">'+
    '<button class="clear-search" type="button" aria-label="Очистить поиск" hidden>'+toolbarIcon('close').outerHTML+'</button></div>'+
    button('back','Прокрутить влево','left')+button('next','Прокрутить вправо','right')+'</div>'+
    '<div class="ft-tray" role="group" aria-label="Примеры сочетаний"></div></section>';
}

export function pairTray(ui,choose,showAll,favorites){
  const {q}=ui, tray=q('.ft-tray'), rack=q('.ft-rack');
  const field=rack.querySelector('input'), clear=rack.querySelector('.clear-search');
  const btn=id=>rack.querySelector('[data-cmd="'+id+'"]');
  const collection=rack.querySelector('[name=collection]');
  let sheet=null,scrollTop=0;
  let all=[],results=[],faces=[],compare=false,slot=null;
  let delay,active=0;
  const waiting=new Map();
  // Only cards that stay visible need network fonts. Remove queued previews
  // immediately when scrolling past them or entering a different query.
  const observer=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(isIntersecting && tray.contains(target) && !target.dataset.loaded)waiting.set(target,results[+target.dataset.pair]);
      else waiting.delete(target);
    }
    clearTimeout(delay);
    delay=setTimeout(loadNext,110);
  },{root:tray});
  function loadNext(){
    while(active<2 && waiting.size){
      const [node,pair]=waiting.entries().next().value;
      waiting.delete(node);
      if(!tray.contains(node))continue;
      active++;
      const lines=node.querySelectorAll('.ft-demo');
      Promise.all(pair.faces.map(async(name,i)=>{
        await loadFamily(name,pair.weights[i],lines[i].textContent);
        lines[i].style.fontFamily=family(name);
      })).then(()=>node.dataset.loaded='true',()=>{
        node.dataset.loaded='error';
        node.querySelector('.ft-tile-use').textContent='Нет связи со шрифтом';
      }).finally(()=>{active--;loadNext()});
    }
  }
  function syncPin(pin,pair){
    const active=favorites.has(pair.faces);
    const action=active?'Убрать из избранного':'Добавить в избранное';
    pin.setAttribute('aria-pressed',String(active));
    pin.setAttribute('aria-label',action+' · '+pair.faces.join(' + '));
    pin.title=action;
  }
  function syncFavorites(){
    for(const pin of tray.querySelectorAll('[data-pin]'))syncPin(pin,results[+pin.dataset.pin]);
  }
  function card(pair,i){
    const sample=pair.cyrillic?samples:english;
    const [title,copy]=sample[i%sample.length];
    const node=document.createElement('button');
    node.className='ft-tile';
    node.type='button';
    node.dataset.pair=i;
    node.tabIndex=i===0?0:-1;
    const names=pair.faces.join(' + ');
    node.setAttribute('aria-label',names+' · '+pair.use+' · '+origin(pair));
    node.title=pair.faces.map((name,n)=>name+' '+pair.weights[n]).join(' + ')+' · '+origin(pair);
    node.setAttribute('aria-pressed',String(same(pair,faces)));
    node.innerHTML='<span class="ft-demo" style="font-weight:'+pair.weights[0]+'">'+title+'</span>'+
      '<span class="ft-demo" style="font-weight:'+pair.weights[1]+'">'+copy+'</span>'+
      '<span class="ft-tile-name">'+escapeText(names)+'</span><span class="ft-tile-use">'+escapeText(pair.use)+'</span>';
    const card=document.createElement('div'),pin=document.createElement('button');
    card.className='ft-card';
    pin.className='ft-pin';
    pin.type='button';
    pin.dataset.pin=i;
    pin.tabIndex=node.tabIndex;
    pin.innerHTML=icon('heart');
    syncPin(pin,pair);
    card.append(node,pin);
    return card;
  }
  function append(end){
    const start=tray.children.length;
    const nodes=[];
    for(let i=start;i<Math.min(end,results.length);i++)nodes.push(card(results[i],i));
    tray.append(...nodes);
    for(const card of nodes)observer.observe(card.firstElementChild);
  }
  function updateArrows(){
    btn('back').disabled=tray.scrollLeft<2;
    btn('next').disabled=!results.length || tray.scrollLeft+tray.clientWidth>=tray.scrollWidth-2;
  }
  function filter(){
    const term=searchKey(field.value);
    results=term?all.filter(p=>searchKey([...p.faces,p.use,origin(p)].join(' ')).includes(term)):all;
    if(sheet){
      const mode=collection.value;
      if(mode!=='all')results=results.filter(p=>mode==='ru'?p.cyrillic:mode==='published'?p.url:p.local);
      sheet.querySelector('h3').textContent=(slot===null?'Каталог пар':'Пары с '+faces[slot])+' · '+results.length.toLocaleString('ru');
    }
    clear.hidden=!field.value;
    q('.ft-count').textContent=results.length.toLocaleString('ru');
    observer.disconnect();waiting.clear();tray.replaceChildren();
    tray.scrollLeft=tray.scrollTop=0;
    append(12);
    if(!results.length){
      tray.innerHTML='<div class="ft-no-pairs" role="status"><img alt="" src="/assets/desktop/icons/glass-search.svg">'+
        '<span>Таких пар нет</span><button type="button">Сбросить поиск</button></div>';
      tray.querySelector('button').onclick=()=>{
        if(sheet){
          field.value='';
          collection.value='all';
          collection.dispatchEvent(new Event('change',{bubbles:true}));
          rack.querySelector('.st-search-open .st-search-dismiss')?.click();
        }else clear.click();
      };
    }
    updateArrows();
  }
  function reset(nextFaces,mode,fixed=null,first=null){
    slot=fixed;faces=nextFaces.slice();compare=mode;
    all=slot===null?(compare?library.filter(pair=>pair.cyrillic):library):forFace(faces[slot],slot,compare);
    if(first)all=[first,...all.filter(pair=>!same(first,pair.faces))];
    q('.ft-rack-head strong').textContent=slot===null?'Готовые пары':'Пары с '+faces[slot];
    q('.ft-rack-head strong').title=slot===null?'Готовые пары':faces[slot];
    btn('allPairs').hidden=slot===null;
    field.value='';
    scrollTop=0;
    rack.querySelector('.st-search-open .st-search-dismiss')?.click();
    collection.options[0].textContent=slot===null?'Все пары':'С этим шрифтом';
    collection.value='all';
    collection.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function sync(nextFaces){
    if(faces.every((name,i)=>name===nextFaces[i]))return;
    faces=nextFaces.slice();
    for(const node of tray.querySelectorAll('[data-pair]')){
      node.setAttribute('aria-pressed',String(same(results[+node.dataset.pair],faces)));
    }
  }
  function reveal(i){
    const node=tray.children[i];
    if(!node)return;
    if(sheet){node.scrollIntoView({block:'nearest'});return}
    if(node.offsetLeft<tray.scrollLeft || node.offsetLeft+node.offsetWidth>tray.scrollLeft+tray.clientWidth){
      tray.scrollLeft=node.offsetLeft-(tray.clientWidth-node.offsetWidth)/2;
    }
  }
  function activate(i){
    const pair=results[i];
    if(pair){reveal(i);choose(pair,slot)}
  }
  function scroll(direction){
    const step=tray.firstElementChild?.offsetWidth+10;
    tray.scrollBy({left:direction*step*Math.max(1,Math.floor(tray.clientWidth/step)),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  tray.onscroll=()=>{
    const remaining=sheet?tray.scrollHeight-tray.scrollTop-tray.clientHeight:tray.scrollWidth-tray.scrollLeft-tray.clientWidth;
    if(remaining<420 && tray.children.length<results.length)append(tray.children.length+12);
    updateArrows();
  };
  tray.addEventListener('wheel',e=>{
    if(sheet||e.ctrlKey||e.shiftKey||e.deltaX || !e.deltaY || (e.deltaY<0?btn('back'):btn('next')).disabled)return;
    e.preventDefault();
    tray.scrollLeft+=e.deltaY*(e.deltaMode===1?20:1);
  },{passive:false});
  tray.onclick=e=>{
    const pin=e.target.closest('[data-pin]');
    if(pin){favorites.toggle(results[+pin.dataset.pin],slot);return}
    const item=e.target.closest('[data-pair]');
    if(item)activate(+item.dataset.pair);
  };
  // The selected card and its heart are one stop each in the tab order.
  tray.onfocusin=e=>{
    const card=e.target.closest('.ft-card');
    if(!card || e.target.tabIndex===0)return;
    const former=tray.querySelector('[data-pair][tabindex="0"]')?.parentElement;
    if(former)for(const button of former.children)button.tabIndex=-1;
    for(const button of card.children)button.tabIndex=0;
  };
  tray.onkeydown=e=>{
    const card=e.target.closest('.ft-card');
    if(!card)return;
    const index=+card.firstElementChild.dataset.pair;
    const keys={ArrowLeft:index-1,ArrowRight:index+1,Home:0};
    if(sheet){
      const columns=tray.children[1]?.offsetTop===tray.children[0]?.offsetTop?2:1;
      keys.ArrowUp=index-columns;
      keys.ArrowDown=index+columns;
    }
    const next=keys[e.key];
    if(next===undefined || next<0 || next>=results.length)return;
    e.preventDefault();
    if(next>=tray.children.length)append(next+12);
    const target=tray.children[next];
    (e.target.matches('[data-pin]')?target.lastElementChild:target.firstElementChild).focus({preventScroll:true});
    reveal(next);
  };
  function openCatalog(panel){
    sheet=panel;
    sheet.querySelector('h3').textContent=(slot===null?'Каталог пар':'Пары с '+faces[slot])+' · '+q('.ft-count').textContent;
    tray.scrollTop=scrollTop;
    // Read the scroll position before openPanel returns the rack to its hidden slot.
    sheet.addEventListener('st-dismiss',()=>{
      scrollTop=tray.scrollTop;
      sheet=null;
    },{once:true,capture:true});
  }
  collection.onchange=field.oninput=filter;
  field.onkeydown=e=>{
    if(e.key==='Escape' && field.value){e.preventDefault();e.stopPropagation();clear.click()}
    if(e.key==='Enter' && results.length){e.preventDefault();activate(0)}
    if(e.key==='ArrowDown' && results.length){e.preventDefault();tray.children[0].firstElementChild.focus()}
  };
  clear.onclick=()=>{field.value='';filter();field.focus()};
  btn('allPairs').onclick=()=>{showAll();reset(faces,compare);(sheet?collection.nextElementSibling:field).focus({preventScroll:true})};
  btn('back').onclick=()=>scroll(-1);
  btn('next').onclick=()=>scroll(1);
  const sizes=new ResizeObserver(updateArrows);
  sizes.observe(tray);
  function retry(){
    for(const node of tray.querySelectorAll('[data-loaded=error]')){
      observer.unobserve(node);
      delete node.dataset.loaded;
      node.querySelector('.ft-tile-use').textContent=results[+node.dataset.pair].use;
      observer.observe(node);
    }
  }
  return {reset,sync,syncFavorites,retry,openCatalog,destroy(){sizes.disconnect();observer.disconnect();waiting.clear();clearTimeout(delay)}};
}
