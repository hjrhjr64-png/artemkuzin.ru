import {compactSearch} from './compact-search.js';
import {studioSheet,dismissPopover} from './studio-windows.js';
import {toolbarIcon} from '../toolbar-icons.js';
import {catalog,family,loadFamily,weightFor} from './font-library.js';

const fonts=[...catalog.values()];
const normalize=s=>s.toLowerCase().replace(/[\s_-]+/g,'');
let nextId=0;

// Symbol faces and scripts without Latin letters need a separate specimen.
// Both the names and these samples are fixed catalog values.
export function specimen(name){
  if(name.endsWith(' Emoji'))return '☀️🌙';
  if(name.endsWith(' Math'))return '∑∫√∞';
  if(name.startsWith('Karla Tamil'))return 'தமிழ்';
  if(['Chenla','Khmer','Content','Siemreap'].includes(name))return 'ខ្មែរ';
  if(name==='Noto Serif Myanmar')return 'မြန်မာ';
  if(name==='Phetsarath')return 'ລາວ';
  if(name==='Noto Sans Lycian')return '𐊀𐊁𐊂';
  if(name==='Allkin')return '\ue000\ue001\ue002';
  if(name==='Linefont'||name==='Wavefont')return 'AhfRxAtJUiSX';
  return '';
}

export function fontChooser(root,choose) {
  let active,onlyCyrillic=false;
  // Limit concurrent loads even when the user jumps between both menus.
  const waiting=new Set();
  let running=0,delay;
  async function paint(row){
    const sample=row.querySelector('[data-specimen]'), name=row.dataset.name;
    const weight=weightFor(name,400);
    row.dataset.preview='loading';
    try {
      await loadFamily(name,weight,sample.textContent);
      if(!row.isConnected)return;
      sample.style.fontFamily=family(name);
      sample.style.fontWeight=weight;
      row.dataset.preview='ready';
    }catch{
      row.dataset.preview='missing';
      if(row.getAttribute('aria-disabled')!=='true')row.querySelector('small').textContent='Без образца';
    }
  }
  function pump(){
    if(delay)return;
    for(const row of waiting){
      if(running>=3)break;
      waiting.delete(row);
      if(!row.isConnected)continue;
      running++;
      paint(row).finally(()=>{running--;pump()});
    }
  }
  function close(focus=false){
    if(!active)return;
    const {trigger,menu,events}=active;
    events.abort();
    if(active.sheet){active.sheet.close();active.sheet.remove()}
    dismissPopover(menu);
    trigger.setAttribute('aria-expanded','false');
    active=null;
    if(focus)trigger.focus({preventScroll:true});
  }
  function open(trigger,index){
    const same=active?.trigger===trigger;
    close();
    if(same)return;
    const menu=document.createElement('div'), events=new AbortController();
    const id='ft-fonts-'+(++nextId);
    menu.className='ft-face-menu';
    menu.innerHTML='<div class="ft-face-find"><input type="search" autocomplete="off" spellcheck="false" '+
      'aria-label="Поиск шрифта" placeholder="Поиск шрифта" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="'+id+'">'+
      '<button type="button" aria-label="Очистить поиск" hidden></button></div>'+
      '<div class="ft-face-tools"><span role="status"></span><label class="ty-rule"><input type="checkbox" role="switch">Кириллица</label></div>'+
      '<div class="ft-face-list" role="listbox" id="'+id+'" aria-label="Google Fonts"></div>';
    const input=menu.querySelector('input'), clear=menu.querySelector('button');
    const filter=menu.querySelector('[type=checkbox]'),count=menu.querySelector('[role=status]'),list=menu.lastElementChild;
    input.before(toolbarIcon('search'));
    clear.append(toolbarIcon('close'));
    const locked=root.classList.contains('ft-compare');
    filter.checked=locked||onlyCyrillic;
    filter.disabled=locked;
    active={trigger,menu,events};
    trigger.setAttribute('aria-expanded','true');
    const sheet=studioSheet(root,'Выбор шрифта',menu,()=>close(true));
    active.sheet=sheet;
    if(sheet){
      const tools=menu.querySelector('.ft-face-tools');
      tools.append(menu.querySelector('.ft-face-find'));
      compactSearch(tools,input);
    }else root.append(menu);
    function position(){
      const box=root.getBoundingClientRect(),anchor=trigger.getBoundingClientRect();
      const offset=window.visualViewport?.offsetTop||0;
      const top=Math.max(0,offset-box.top);
      const height=Math.min(box.height,offset+(window.visualViewport?.height||innerHeight)-box.top);
      const below=height-(anchor.bottom-box.top)-14,above=anchor.top-box.top-top-14;
      const limit=Math.max(below,above);
      menu.style.maxHeight=Math.max(0,Math.min(height-top-16,limit>=228?limit:Infinity))+'px';
      const y=below>=above?anchor.bottom-box.top+6:anchor.top-box.top-menu.offsetHeight-6;
      menu.style.top=Math.max(top+8,Math.min(y,height-menu.offsetHeight-8))+'px';
      menu.style.left=Math.max(8,Math.min(anchor.right-box.left,box.width-8)-menu.offsetWidth)+'px';
    }
    const selected=trigger.value;
    let matches,cursor,available;
    const visible=new IntersectionObserver(entries=>{
      if(events.signal.aborted)return;
      for(const {target,intersectionRatio} of entries){
        if(intersectionRatio>0 && list.contains(target) && !target.dataset.preview)waiting.add(target);
        else waiting.delete(target);
      }
      clearTimeout(delay);
      delay=setTimeout(()=>{delay=null;pump()},110);
    },{root:list,threshold:[0,0.01]});
    function resetPreviews(){
      visible.disconnect();
      waiting.clear();
      clearTimeout(delay);
      delay=null;
    }
    events.signal.addEventListener('abort',resetPreviews);
    function append(until){
      const fragment=document.createDocumentFragment();
      for(let i=list.childElementCount;i<Math.min(until,matches.length);i++){
        const font=matches[i],row=document.createElement('div');
        row.dataset.index=i;
        row.dataset.name=font.name;
        const disabled=locked&&!font.cyrillic;
        if(disabled)row.setAttribute('aria-disabled','true');
        row.id=id+'-'+i;
        row.role='option';
        row.setAttribute('aria-selected',String(font.name===selected));
        row.setAttribute('aria-setsize',matches.length);
        row.setAttribute('aria-posinset',i+1);
        const label=document.createElement('span'),note=document.createElement('small');
        label.textContent=font.name;
        const extra=specimen(font.name);
        if(extra){
          const sample=document.createElement('span');
          sample.setAttribute('aria-hidden','true');
          sample.dataset.specimen='';
          sample.textContent=extra;
          label.append(sample);
        }else label.dataset.specimen='';
        note.textContent=font.cyrillic?'Кириллица':'Без кириллицы';
        row.append(label,note);
        if(font.name===selected)row.append(toolbarIcon('check'));
        fragment.append(row);
        visible.observe(row);
      }
      list.append(fragment);
    }
    function highlight(i){
      if(!available)return;
      list.querySelector('[data-current]')?.removeAttribute('data-current');
      cursor=Math.min(Math.max(0,i),available-1);
      if(cursor>=list.childElementCount)append(cursor+50);
      const item=list.children[cursor];
      item.dataset.current='';
      input.setAttribute('aria-activedescendant',item.id);
      if(item.offsetTop-list.offsetTop<list.scrollTop)list.scrollTop=item.offsetTop-list.offsetTop;
      else if(item.offsetTop-list.offsetTop+item.offsetHeight>list.scrollTop+list.clientHeight){
        list.scrollTop=item.offsetTop-list.offsetTop+item.offsetHeight-list.clientHeight;
      }
    }
    function search(){
      const term=normalize(input.value);
      clear.hidden=!input.value;
      matches=fonts.filter(f=>(locked||!onlyCyrillic||f.cyrillic)&&normalize(f.name).includes(term));
      const preferred=matches.findIndex(f=>term?normalize(f.name)===term:f.name===selected);
      if(preferred>0)matches.unshift(...matches.splice(preferred,1));
      // A stable partition keeps every disabled match visible but out of the
      // keyboard route. The manual filter belongs only to the Pairs tab.
      if(locked)matches.sort((a,b)=>b.cyrillic-a.cyrillic);
      available=locked?matches.filter(f=>f.cyrillic).length:matches.length;
      count.textContent=(locked?'Доступно '+available+' из ':'Google Fonts · ')+matches.length.toLocaleString('ru');
      cursor=-1;
      resetPreviews();
      list.replaceChildren();
      list.scrollTop=0;
      input.removeAttribute('aria-activedescendant');
      if(!matches.length){
        list.innerHTML='<div class="ft-face-empty" role="status"><img src="/assets/desktop/icons/glass-search.svg" alt=""><span>Шрифт не найден</span><small>'+
          (!locked&&onlyCyrillic?'Снимите фильтр или измените запрос':'Проверьте название шрифта')+'</small></div>';
        return;
      }
      append(60);
      highlight(0);
    }
    function commit(i){
      if(!matches[i] || i>=available){if(!sheet)input.focus({preventScroll:true});return}
      close(true);
      choose(index,matches[i].name);
    }
    list.onscroll=()=>{
      if(matches.length && list.scrollTop+list.clientHeight>=list.scrollHeight-300)append(list.childElementCount+60);
    };
    list.onclick=e=>{
      const row=e.target.closest('[role=option]');
      if(row)commit(+row.dataset.index);
    };
    input.oninput=search;
    filter.onchange=()=>{onlyCyrillic=filter.checked;search();filter.focus({preventScroll:true})};
    clear.onclick=()=>{input.value='';search();input.focus()};
    menu.onkeydown=e=>{
      if(e.isComposing)return;
      const last=locked?(clear.hidden?input:clear):filter;
      if(!sheet && e.key==='Tab' && ((e.shiftKey && e.target===input)||(!e.shiftKey && e.target===last))){
        e.preventDefault();close(true);return;
      }
      if(!sheet && e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);return}
      if(e.target!==input)return;
      if(e.key==='Enter'){e.preventDefault();commit(cursor);return}
      if(['ArrowDown','ArrowUp','PageDown','PageUp'].includes(e.key)){
        e.preventDefault();
        highlight(cursor+({ArrowDown:1,ArrowUp:-1,PageDown:7,PageUp:-7}[e.key]));
      }
    };
    search();
    if(sheet)return;
    const external=e=>{if(!menu.contains(e.target)&&!trigger.contains(e.target))close()};
    // On WebKit a checkbox click first focuses the containing OS window.
    document.addEventListener('pointerdown',external,{capture:true,signal:events.signal});
    // When a web font finishes loading the specimen can reflow and shift
    // the inspector on a phone. Keep its menu attached while it is visible.
    root.addEventListener('scroll',e=>{
      if(menu.contains(e.target))return;
      const anchor=trigger.getBoundingClientRect(),box=root.getBoundingClientRect();
      if(anchor.bottom<box.top || anchor.top>box.bottom)close();
      else position();
    },{capture:true,signal:events.signal});
    window.visualViewport?.addEventListener('resize',position,{signal:events.signal});
    const observer=new ResizeObserver(position);
    observer.observe(root);
    events.signal.addEventListener('abort',()=>observer.disconnect());
    position();
    input.focus({preventScroll:true});
  }
  root.querySelectorAll('.ft-face-picker,.ft-quick').forEach(trigger=>{
    const i=Number(trigger.dataset.choose ?? trigger.closest('[data-slot]').dataset.slot);
    trigger.append(toolbarIcon('down'));
    trigger.onclick=()=>open(trigger,i);
    trigger.onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();open(trigger,i)}};
  });
  return close;
}
