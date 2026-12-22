import {button, escapeText} from './ui.js';
import {application, select} from './type-ui.js';
import {touchLayout} from './studio-windows.js';
import {openSymbols} from './symbols.js';
import {toolbarIcon} from '../toolbar-icons.js';

const sample = `"Белые ночи" - город между двумя берегами

"Почему у вас  так светло в полночь?" - спросила девочка. "Всё дело в широте... - ответил папа. - Видишь огни на той стороне Невы?"

С 12 по 18 июня в 23:45 у дома №7 на набережной Мойки начинается ночная прогулка. До моста - 2,5 км, весь маршрут займёт 45-60 минут. Возьмите куртку: у воды всего +8 °C.

В проект "Петербург. Серия "Белые ночи"" вошли 128 снимков из 32 семейных архивов. Для каталога отобрали 1/4 работ. На стр. 17-21 ищите серию "Река" и снимок "В 2:05 над Невой". Размер отпечатка - 30 x 45 см.

Билет на двоих - 2400 руб., для студентов - скидка 25%. Дети до 7 лет идут бесплатно. Экскурсия для группы из 15 человек стоит 12500 руб.

Адрес для писем: 190000, г. Санкт-Петербург, наб. реки Мойки, д. 7, оф. 12. На конверте укажите "Для А. С. Петровой".

"See you at midnight!" - написано на обороте билета. Пишите на hello@example.org или загляните на https://example.org/night?day=12&lang=ru`;
const profiles = [
  ['basic','Базовый','Пробелы, кавычки, тире и многоточия. Для коротких сообщений.'],
  ['standard','Стандартный','Добавляет неразрывные пробелы, оформляет числа и единицы измерения.'],
  ['publishing','Для публикации','Больше неразрывных пробелов и специальные знаки для дробей, например 1/4 → ¼.'],
  ['custom','Свой','Выберите правила, формат чисел и слова-исключения.']
];
const languages = [['auto','Авто'],['ru','Русский'],['en','Английский']];
const caseGroups = [
  ['Для текста',[
    ['upper','Прописные','M4 20 12 4l8 16M7 14h10'],
    ['lower','Строчные','M18 9v11M18 14.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 1 1 11 0'],
    ['sentence','Как в предложении','M3 15 7.5 4 12 15M5 11h5M15 14h6M3 20h15'],
    ['title','Каждое слово с прописной','M2 18 7 6l5 12M4 14h6M13 18l4.5-12L22 18m-7-4h5'],
    ['invert','Обратить регистр','M7 20V4m-4 4 4-4 4 4M17 4v16m-4-4 4 4 4-4']
  ]],
  ['Для кода',[
    ['camel','camelCase','M2 18v-5a4 4 0 0 1 8 0v5m3 0L17 5l5 13m-7-4h5'],
    ['pascal','PascalCase','M3 19V5h4a4 4 0 0 1 0 8H3M22 6c-12-5-12 17 0 12'],
    ['snake','snake_case','M2 9l5 7m0-7-5 7M17 9l5 7m0-7-5 7M9 19h6'],
    ['kebab','kebab-case','M2 9l5 7m0-7-5 7M17 9l5 7m0-7-5 7M10 12.5h4'],
    ['constant','Для констант','M2 16 6 5l4 11M4 12h4M14 5h8m-4 0v11M9 20h6']
  ]]
];
const caseChoices=caseGroups.map(([heading,modes])=>
  '<section class="ty-case-group"><h4>'+heading+'</h4><div class="ty-case-list">'+
  modes.map(([id,text,path])=>'<button type="button" class="st-btn" data-mode="'+id+'">'+
    '<svg class="toolbar-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>'+
    '<span>'+text+'</span></button>').join('')+'</div></section>').join('');
const formats = {
  ruble:['Рубль','keep Исходный','symbol ₽','rub руб.','r р.'],
  yo:['Буква «ё»','dictionary По словарю','keep Исходная','e Заменить на е'],
  ru_email:['Электронная почта','short Кратко','full Полностью'],
  english_style:['Стиль английского','american Американский','british Британский'],
  quotes:['Кавычки в английском','auto По стилю','double Двойные','single Одинарные'],
  dash:['Тире в английском','auto По стилю','em Длинное','en Короткое','em_spaced Длинное с пробелами'],
  thousands:['Тысячи в английском','comma Запятая','space Пробел','thin Тонкий пробел','none Слитно'],
  decimal:['Дроби в английском','dot Точка','comma Запятая'],
  abbreviation_dots:['Точки в сокращениях','auto По стилю','american США','british Британия'],
  email:['Email','email email','e-mail e-mail']
};
const lengthOf = value => Array.from(value).length.toLocaleString('ru');
const spaces = {'\u00a0':'°','\u2009':'·','\u202f':'∘'};

// Keep one set of commands and the full accessible names at every width.
function compactTools(bar,cmd) {
  const short={standard:'Стандарт',publishing:'Публикация',ru:'Рус',en:'Eng'};
  function label(select) {
    const trigger=select.nextElementSibling;
    const text=select.selectedOptions[0].textContent;
    trigger.dataset.short=short[select.value] || text;
    trigger.title=select.title+' · '+text;
  }
  bar.querySelectorAll('select').forEach(label);
  for(const name of ['change','input'])bar.addEventListener(name,e=>label(e.target));

  const icons={clear:'broom',example:'notes',retry:'reload'};
  for(const [name,key] of Object.entries(icons)){
    const svg=toolbarIcon(key);
    svg.classList.add('ty-compact');
    cmd(name).prepend(svg);
  }
  const paste='M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM8 12h8m-8 4h6';
  const changes='m3 7 2 2 3-4m4 2h9M3 16l2 2 3-4m4 2h9';
  const spaces='M19 4H9.5a5 5 0 0 0 0 10H12m0-10v16m5-16v16';
  for(const [name,path] of Object.entries({paste,changes,spaces})){
    cmd(name).insertAdjacentHTML('afterbegin','<svg class="toolbar-icon ty-compact" aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>');
  }
}

// Keep the requested proportion when a smaller window temporarily limits it.
function connectSplit(pages) {
  const grip=pages.querySelector('.ty-split');
  let preferred=50, share=50, min, max, length, stacked, drag;
  function paint(value) {
    share=Math.min(max,Math.max(min,value));
    pages.style.setProperty('--ty-share',share+'%');
    grip.setAttribute('aria-valuenow',Math.round(share));
    grip.setAttribute('aria-valuetext','Исходный текст '+Math.round(share)+'%, результат '+(100-Math.round(share))+'%');
  }
  function fit() {
    stacked=getComputedStyle(pages).flexDirection==='column';
    length=stacked?pages.clientHeight:pages.clientWidth;
    if(!length)return;
    const compact=touchLayout.matches;
    // Leave room for both toolbars and at least two lines in a stacked pane.
    const first=stacked?154:compact?240:320;
    const second=stacked?154:compact?240:length<=735?300:358;
    min=Math.min(50,Math.ceil(first*100/length));
    max=Math.max(50,100-Math.ceil(second*100/length));
    grip.setAttribute('aria-orientation',stacked?'horizontal':'vertical');
    grip.setAttribute('aria-valuemin',min);
    grip.setAttribute('aria-valuemax',max);
    paint(preferred);
  }
  function change(value) {
    paint(value);
    preferred=share;
  }
  grip.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0 || drag)return;
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    grip.dataset.drag='';
    drag={id:e.pointerId,start:stacked?e.clientY:e.clientX,share};
  };
  grip.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const shift=(stacked?e.clientY:e.clientX)-drag.start;
    change(drag.share+shift*100/length);
  };
  grip.onlostpointercapture=grip.onpointercancel=grip.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return;
    drag=null;
    delete grip.dataset.drag;
  };
  grip.ondblclick=()=>change(50);
  grip.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    const step=e.shiftKey?1:5;
    const value={Home:min,End:max,Enter:50,
      [stacked?'ArrowUp':'ArrowLeft']:share-step,
      [stacked?'ArrowDown':'ArrowRight']:share+step}[e.key];
    if(value===undefined)return;
    e.preventDefault();
    change(value);
  };
  const observer=new ResizeObserver(fit);
  observer.observe(pages);
  fit();
  return ()=>observer.disconnect();
}

export function mount(stage) {
  const ui = application(stage,'ty-writer',
    '<div class="ty-bar ty-writer-bar">'+
      select('profile','Профиль оформления',profiles,'standard')+
      select('language','Язык текста',languages,'auto')+
      button('rules','Настроить правила','tune','Правила')+'<span class="st-gap"></span>'+
      button('case','Изменить регистр',null,'Регистр')+button('symbols','Вставить символ',null,'Символы')+
      button('tools','Инструменты','tools')+
    '</div><div class="ty-pages">'+
      '<section class="ty-page" id="ty-source"><div class="ty-row"><label for="ty-original">Исходный текст</label><span class="st-gap"></span>'+
        button('undo','Отменить последнее действие','undo')+button('clear','Очистить',null,'Очистить')+
        button('example','Вставить пример',null,'Пример')+'</div>'+
        '<textarea id="ty-original" aria-label="Исходный текст" placeholder="Напишите или вставьте текст" spellcheck="false" autocorrect="off" autocomplete="off"></textarea>'+
        '<div class="ty-row ty-stat"><span title="С учётом пробелов" class="ty-chars"></span><span class="st-gap"></span>'+button('paste','Вставить из буфера обмена',null,'Вставить')+'</div></section>'+
      '<div class="ty-split" role="separator" aria-controls="ty-source" aria-label="Размер исходного текста" '+
        'tabindex="0" title="Перетащите границу. Двойной щелчок или Enter — поровну"></div>'+
      '<section class="ty-page ty-right"><div class="ty-row"><strong>Результат</strong><span class="st-gap"></span>'+
        button('spaces','Показать неразрывные пробелы',null,'¶　Пробелы')+
        button('copy','Скопировать результат','copy','Скопировать','st-primary')+'</div>'+
        '<div class="ty-output" role="textbox" aria-label="Результат" aria-multiline="true" aria-readonly="true" tabindex="0"></div>'+
        '<div class="ty-row ty-stat"><span title="С учётом пробелов" class="ty-total" role="status"></span><span class="st-gap"></span>'+
        button('changes','Применённые правила',null,'Правки')+button('retry','Повторить загрузку',null,'Повторить')+'</div></section>'+
    '</div>');
  const {q,modal,toast} = ui;
  const cmd = name => q('[data-cmd="'+name+'"]');
  compactTools(q('.ty-writer-bar'),cmd);
  // Reuse the toolbar commands so selection and the worker's disabled state
  // stay in sync while a second sheet is open above the tools.
  let tools;
  const more=cmd('tools');
  more.setAttribute('aria-haspopup','dialog');
  more.setAttribute('aria-expanded','false');
  more.onclick=()=>{
    tools=modal('Инструменты','<div class="ty-tools"></div>');
    more.setAttribute('aria-expanded','true');
    const list=tools.querySelector('.ty-tools');
    const restore=['rules','case','symbols'].map(id=>{
      const control=cmd(id), slot=document.createComment(id);
      control.replaceWith(slot);
      control.setAttribute('aria-haspopup','dialog');
      control.classList.add('sheet-action');
      list.append(control);
      return ()=>{
        control.classList.remove('sheet-action');
        control.removeAttribute('aria-haspopup');
        slot.replaceWith(control);
      };
    });
    list.addEventListener('click',event=>event.target.closest('button')?.focus({preventScroll:true}),true);
    tools.addEventListener('st-dismiss',()=>{
      restore.forEach(putBack=>putBack());
      more.setAttribute('aria-expanded','false');
      tools=null;
    },{once:true});
  };
  const disconnectSplit=connectSplit(q('.ty-pages'));
  const input = q('#ty-original'), output = q('.ty-output'), total = q('.ty-total');
  const profile = q('[name=profile]'), language = q('[name=language]');
  let revision=0, catalog, worker, delay, busy=false, pending=false, previous=null, result=null, visible=false;
  let custom = null, settings = {profile:'standard',language:'auto'};
  input.value = sample;
  let demo = true;
  input.addEventListener('focus',()=>{
    if(demo) {
      demo=false;
      requestAnimationFrame(()=>{if(input.value===sample && input===document.activeElement)input.select()});
    }
  });
  cmd('undo').hidden = cmd('retry').hidden = true;
  cmd('spaces').setAttribute('aria-pressed','false');
  function paint() {
    output.replaceChildren();
    if(input.scrollTop===0)output.scrollTop=0;
    if(!result)return;
    const value = result.text;
    if(!visible){output.textContent=value;return;}
    // Generated markers are presentation only. Selection and clipboard keep real spaces.
    const frag = document.createDocumentFragment();
    let start=0;
    for(const match of value.matchAll(/[\u00a0\u2009\u202f]/gu)){
      const mark=document.createElement('span');
      mark.dataset.mark=spaces[match[0]];
      mark.textContent=match[0];
      frag.append(value.slice(start,match.index),mark);
      start=match.index+1;
    }
    frag.append(value.slice(start));
    output.append(frag);
  }
  function status(message, error=false) {
    total.textContent=message;
    total.classList.toggle('ty-error',error);
    cmd('changes').hidden=!result?.changes.length;
    cmd('copy').disabled=!result?.text;
    output.setAttribute('aria-busy',String(!result && !error && !!input.value));
    if(!result)output.textContent='';
  }
  function queue(wait=0) {
    clearTimeout(delay);
    revision++;
    result=null;
    pending=false;
    cmd('example').hidden=!!input.value;
    cmd('clear').hidden=!input.value;
    cmd('case').disabled=!input.value || !catalog;
    q('.ty-chars').textContent='Знаков · '+lengthOf(input.value);
    status('');
    if(!input.value)return;
    if(!worker){status('Движок недоступен',true);return;}
    if(new TextEncoder().encode(input.value).length>200000){
      status('Разделите текст на части до 200 000 байт.',true);
      return;
    }
    status('Оформляем…');
    delay=setTimeout(()=>{pending=true;processNext()},wait);
  }
  function processNext() {
    if(!catalog || busy || !pending)return;
    busy=true;
    pending=false;
    worker.postMessage({op:'format',revision,text:input.value,settings});
  }
  function failed(){
    worker?.terminate();
    worker=null;
    catalog=null;
    busy=false;
    cmd('retry').hidden=false;
    for(const id of ['rules','case','symbols'])cmd(id).disabled=true;
    status('Не удалось запустить «Текстом»',true);
  }
  function start(){
    cmd('retry').hidden=true;
    for(const id of ['rules','case','symbols'])cmd(id).disabled=true;
    try{
      worker=new Worker(new URL('./typograph-worker.js',import.meta.url),{type:'module'});
      worker.onerror=failed;
      worker.onmessage=({data})=>{
        if(data.failure){failed();return;}
        if(data.op==='case')return;
        if(data.rules){
          catalog=data;
          cmd('rules').disabled=cmd('symbols').disabled=false;
          cmd('case').disabled=!input.value;
        }else{
          busy=false;
          if(data.revision!==revision){processNext();return;}
          if(data.text!==undefined){
            result=data;
            paint();
            status(data.text===input.value?'Без изменений':'Знаков · '+lengthOf(data.text));
            const log=cmd('changes'),count=data.changes.length;
            log.querySelector('span').textContent='Правила · '+count;
            log.dataset.count=count;
            log.title='Применённые правила · '+count;
            log.setAttribute('aria-label',log.title);
          }else if(!pending && data.error)status(data.error,true);
        }
        processNext();
      };
      worker.postMessage({op:'catalog'});
      queue();
    }catch{failed()}
  }
  // An explicit edit has one undo step. Browser undo still handles ordinary typing.
  function replace(value,from=0,to=input.value.length) {
    previous=input.value;
    demo=false;
    cmd('undo').hidden=false;
    input.setRangeText(value,from,to,'end');
    input.focus({preventScroll:true});
    queue();
  }
  function insertion(text) {
    if(input.value===sample && demo)replace(text);
    else replace(text,input.selectionStart,input.selectionEnd);
  }
  input.oninput=()=>{demo=false;previous=null;cmd('undo').hidden=true;queue(180)};
  input.onkeydown=e=>{
    if((e.ctrlKey || e.metaKey) && e.key==='Enter'){e.preventDefault();queue()}
  };
  cmd('clear').onclick=()=>replace('');
  cmd('undo').onclick=()=>{
    if(previous!==null){input.value=previous;previous=null;cmd('undo').hidden=true;queue()}
  };
  cmd('example').onclick=()=>{replace(sample);input.select();input.scrollTop=0};
  cmd('paste').onclick=async()=>{
    try{
      const pasted=await navigator.clipboard.readText();
      if(pasted)insertion(pasted);else toast('В буфере нет текста');
    }catch{input.focus();toast('Вставьте текст через меню поля или Ctrl / ⌘ + V')}
  };
  cmd('spaces').onclick=()=>{
    visible=!visible;
    cmd('spaces').setAttribute('aria-pressed',String(visible));
    paint();
    if(visible)toast('° — неразрывный пробел');
  };
  output.onkeydown=e=>{
    if((e.metaKey || e.ctrlKey) && e.code==='KeyA'){
      e.preventDefault();
      const range=document.createRange();
      range.selectNodeContents(output);
      const selection=getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
  };
  output.oncontextmenu=e=>e.stopPropagation();
  cmd('changes').onclick=()=>{
    if(!result)return;
    const groups=new Map();
    for(const change of result.changes){
      const name=catalog.rules.find(rule=>rule.id===change.id)?.group || 'Другие правила';
      if(!groups.has(name))groups.set(name,[]);
      groups.get(name).push(change);
    }
    const check=toolbarIcon('check').outerHTML;
    modal('Применённые правила','<div class="ty-log">'+Array.from(groups,([title,items])=>
      '<section><h4>'+escapeText(title)+'</h4><ul>'+items.map(c=>
        '<li>'+check+escapeText(c.title)+'</li>').join('')+'</ul></section>').join('')+'</div>',true);
  };
  cmd('copy').onclick=()=>{if(result)ui.copy(result.text)};
  cmd('retry').onclick=start;
  cmd('case').onclick=()=>{
    const original=input.value;
    const selected=input.selectionEnd>input.selectionStart;
    const from=selected?input.selectionStart:0, to=selected?input.selectionEnd:input.value.length;
    const sheet=modal(selected?'Регистр выделения':'Регистр всего текста',caseChoices,true);
    sheet.addEventListener('click',e=>{
      const mode=e.target.closest('[data-mode]')?.dataset.mode;
      if(!mode || !worker)return;
      if(input.value!==original){
        sheet.dismiss();
        toast('Текст изменился. Выберите регистр ещё раз.');
        return;
      }
      clearTimeout(delay);
      pending=false;
      revision++;
      result=null;
      status('Меняем регистр…');
      cmd('case').disabled=true;
      const apply=({data})=>{
        if(data.op!=='case')return;
        worker?.removeEventListener('message',apply);
        cmd('case').disabled=!input.value;
        if(data.revision!==revision)return;
        if(data.error){toast(data.error);queue()}
        else if(data.text!==undefined)replace(data.text,from,to);
      };
      worker.addEventListener('message',apply);
      worker.postMessage({op:'case',revision,text:input.value.slice(from,to),mode});
      sheet.dismiss();
      tools?.dismiss();
    });
  };
  cmd('symbols').onclick=()=>openSymbols(ui,catalog,text=>{tools?.dismiss();insertion(text)});
  profile.onchange=()=>{
    if(profile.value==='custom') {
      if(!catalog){profile.value=settings.profile;return;}
      // A cancelled or minimized dialog must not commit the custom preset.
      profile.value=settings.profile;
      editRules(custom?{...custom,language:language.value}:settings);
      return;
    }else settings={language:language.value,profile:profile.value};
    queue();
  };
  language.onchange=()=>{settings.language=language.value;queue()};
  function editRules(initial=settings) {
    if(!catalog)return;
    rulesDialog(ui,catalog,initial,draft=>{
      tools?.dismiss();
      custom=draft;
      settings=custom;
      profile.value='custom';
      profile.dispatchEvent(new Event('input',{bubbles:true}));
      queue();
    });
  }
  cmd('rules').onclick=()=>editRules();
  start();
  return {destroy(){disconnectSplit();clearTimeout(delay);worker?.terminate();ui.destroy()}};
}

function makeCustom(catalog, settings){
  const level={basic:0,standard:1,publishing:2,custom:-1}[settings.profile];
  const draft=structuredClone({...catalog.defaults,...settings,profile:'custom'});
  for(const rule of catalog.rules)draft.rules[rule.id]??=level<0?rule.op.startsWith('preserve'):rule.level<=level;
  return draft;
}

function ruleExample(value){
  const names={'°':'Неразрывный пробел','·':'Тонкий пробел','∘':'Узкий неразрывный пробел'};
  return escapeText(value).replace(/[\u00a0\u2009\u202f]/gu,c=>
    '<i title="'+names[spaces[c]]+'">'+spaces[c]+'</i>');
}

function rulesDialog({modal}, catalog, settings, apply){
  const draft=makeCustom(catalog,settings);
  const fields=Object.entries(formats).map(([key,[title,...choices]])=>
    '<label>'+title+select(key,title,choices.map(v=>[v.split(' ')[0],v.slice(v.indexOf(' ')+1)]),
      key==='english_style'?draft.english_style:draft.options[key])+'</label>').join('');
  const sheet=modal('Правила оформления',
    '<div class="ty-row ty-filter">'+select('locale','Набор правил',[['ru','Русские · '+catalog.counts.ru],['en','Английские · '+catalog.counts.en]],settings.language==='en'?'en':'ru')+
    '<div class="search-field">'+toolbarIcon('search').outerHTML+
    '<input type="search" placeholder="Поиск правил" aria-label="Поиск правил" data-start>'+
    '<button type="button" class="clear-search" aria-label="Очистить поиск" hidden>'+toolbarIcon('close').outerHTML+'</button></div></div>'+
    '<div class="ty-rule-scroll">'+
    '<div class="ty-groups"></div><details class="ty-more"><summary>'+toolbarIcon('next').outerHTML+'Параметры и исключения</summary>'+
    '<div class="ty-options">'+fields+'</div><label>Исключения, по одному слову на строку<textarea rows="3" name="exceptions"></textarea></label></details>'+
    '<p role="alert" class="ty-error"></p></div>',true);
  sheet.classList.add('ty-rules');
  const q=s=>sheet.querySelector(s), field=q('input'), locale=q('[name=locale]'), notes=q('textarea');
  notes.value=draft.exceptions.join('\n');
  const bar=document.createElement('div');
  bar.className='ty-row ty-actions';
  sheet.append(bar);
  const close=sheet.querySelector('.sheet-close');
  bar.innerHTML='<span class="ty-enabled"></span>'+
    (close?'':'<span class="st-gap"></span>'+button('cancel','Отмена',null,'Отмена'))+
    button('apply','Применить',null,'Применить','st-primary');
  if(close)close.before(bar.querySelector('.ty-enabled'));
  else q('[data-cmd=cancel]').onclick=sheet.dismiss;
  function tally(){q('.ty-enabled').textContent='Включено · '+Object.values(draft.rules).filter(Boolean).length}
  const normalize=s=>s.toLowerCase().replaceAll('ё','е').replace(/\s+/gu,' ').trim();
  function filter(){
    const groups=new Map();
    const search=normalize(field.value);
    q('.clear-search').hidden=!field.value;
    q('.ty-rule-scroll').scrollTop=0;
    for(const r of catalog.rules){
      if(r.language!==locale.value || !normalize(r.title+' '+r.group+' '+r.subgroup+' '+r.example).includes(search))continue;
      if(!groups.has(r.group))groups.set(r.group,[]);
      groups.get(r.group).push(r);
    }
    q('.ty-groups').innerHTML=Array.from(groups,([title,rules],i)=>
      '<details'+(search || !i?' open':'')+'><summary>'+toolbarIcon('next').outerHTML+escapeText(title)+' <span>'+rules.length+'</span></summary>'+
      rules.map(r=>'<label class="ty-rule"><input type="checkbox" value="'+r.id+'"'+(draft.rules[r.id]?' checked':'')+'>'+
        '<span>'+escapeText(r.title)+'<small>'+ruleExample(r.example)+'</small></span></label>').join('')+'</details>').join('')||
      '<div class="ty-no-rules" role="status"><img src="/assets/desktop/icons/glass-search.svg" alt="">'+
        '<span>Правил не найдено</span><small>Проверьте язык или попробуйте другое слово</small></div>';
    q('.ty-more').hidden=!!search;
    tally();
  }
  filter();
  field.oninput=locale.onchange=filter;
  q('.clear-search').onclick=()=>{field.value='';filter();field.focus()};
  field.onkeydown=e=>{
    if(e.key==='Escape' && field.value){
      e.preventDefault();e.stopPropagation();q('.clear-search').click();
    }else if(e.key==='ArrowDown' || e.key==='Enter'){
      e.preventDefault();
      q('.ty-groups details[open] input')?.focus();
    }
  };
  q('.ty-groups').onchange=e=>{draft.rules[e.target.value]=e.target.checked;tally()};
  q('[data-cmd=apply]').onclick=()=>{
    draft.exceptions=notes.value.split('\n').map(s=>s.trim()).filter(Boolean);
    if(draft.exceptions.length>200 || draft.exceptions.some(s=>/\s/.test(s)||[...s].length>60)){
      q('.ty-more').open=true;
      q('[role=alert]').textContent='До 200 слов, каждое до 60 символов и с новой строки.';
      field.value='';filter();
      notes.focus();
      return;
    }
    for(const key of Object.keys(formats)){
      const prop=key==='english_style'?draft:draft.options;
      prop[key]=q('[name='+key+']').value;
    }
    sheet.dismiss();
    apply(draft);
  };
}
