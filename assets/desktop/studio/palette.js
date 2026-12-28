import {compactSearch} from './compact-search.js';
import {connectCaseTabs} from '../liquid-flow.js';
import {collage} from './collage.js';
import {sets} from './collections.js';
import {workshop} from './workshop.js';
import {fetchPalettes,describe,similar,filters,styles,sourceLink} from './catalog.js';
import {pickers} from './controls.js';
import {studioWindow,touchLayout} from './studio-windows.js';
import {namesFor} from './names.js';
import {lch,gamut,cie,fromCie,hsb,fromHSB,blend} from './spaces.js';
import {current,read,write,valid,normalize,clamp,format,rgb,hex,hsl,fromHSL,cmyk,contrast,fixContrast,ink,mix,methods,generate,extract} from './color.js';
import {rangeProgress,button as btn,action,dialogActions,strip,options,escapeText,icon} from './ui.js';
import {code,exportFile,png,download} from './exports.js';

const pack=colors=>colors.map(c=>({c,lock:false}));
const formats=['HEX','RGB','HSL','HSB','CMYK','LAB','OKLCH'];
const codes=[...formats,'CSS','SCSS','Tailwind','Градиент','JSON','HTML','Ссылка'];
const limits={RGB:[255,255,255],HSL:[360,100,100],CMYK:[100,100,100,100],HSB:[360,100,100],LAB:[100,127,127],OKLCH:[100,400,360]};
const columns=list=>list.map(x=>x.c);
// Parse plain swatches, CSS declarations and palette URLs without executing pasted markup.
function parse(text){
  const values=[];
  const tokens=text.match(/(?:rgb|hsl)\([^()]*\)|#[\w]+|\b[\da-f]{6}\b/gi)||[];
  for(const token of tokens){
    const c=normalize(token);
    if(c){values.push(c);continue;}
    if(token.startsWith('#'))continue;
    const hsl=/^hsl/i.test(token);
    const parts=token.slice(4,-1).trim().split(/[\s,]+/);
    if(parts.length!==3||!parts.every(v=>/^-?(?:\d+|\d*\.\d+)(?:%|deg)?$/i.test(v)))return [];
    const triplet=parts.map(parseFloat);
    if(hsl){
      if(parts[0].endsWith('%')||!parts.slice(1).every(v=>v.endsWith('%')))return [];
      values.push(fromHSL(...triplet));
    }else{
      if(parts.some(v=>/deg$/i.test(v)))return [];
      values.push(hex(triplet.map((v,i)=>parts[i].endsWith('%')?v*255/100:v)));
    }
  }
  return values;
}
const favoritesKey='favorites';

export function mount(stage){
  const panel=stage.closest('.os-window'),controller=new AbortController(),signal=controller.signal;
  let items=pack(current()),undo=[],redo=[],method=0,space='HEX',toastTimer,drag,returnTo;
  const locks=read('locks',[]);
  items.forEach((v,i)=>v.lock=locks?.[i]===true);
  const loadList=key=>{const a=read(key,[]);return Array.isArray(a)?a.filter(x=>valid(x?.colors)&&typeof x.name==='string'):[];};
  let saved=loadList('saved'),recent=loadList('recent'),favorites=read(favoritesKey,[]);
  if(!Array.isArray(favorites))favorites=[];
  favorites=favorites.filter(c=>typeof c==='string'&&/^#[\da-f]{6}$/i.test(c));
  const colors=()=>columns(items);
  method=methods.indexOf(read('method','Авто'));if(method<0)method=0;
  const preferred=read('format','HEX');
  if(formats.includes(preferred))space=preferred;
  stage.innerHTML='<div class="st-app pal"><div class="pal-body"><div class="st-bar pal-top">'+
    '<div class="pal-group pal-main">'+btn('generate','Сгенерировать палитру · Пробел','generate','Создать','st-primary')+
    '<select data-method aria-label="Метод генерации">'+options(methods)+'</select>'+
    '<select data-format aria-label="Формат кода">'+formats.map(f=>'<option>'+f+'</option>').join('')+'</select>'+
    btn('add','Добавить цвет','plus')+'</div><i class="st-gap"></i>'+
    '<div class="pal-group pal-commands">'+btn('undo','Отменить · ⌘ Z','undo')+btn('redo','Повторить · ⌘ ⇧ Z','redo')+
    '<i class="st-div"></i>'+btn('photo','Палитра из фото','photo')+btn('adjust','Настройка цветов','tune')+
    btn('contrast','Проверить контраст','contrast')+btn('view','Примерить палитру','view')+btn('tools','Все инструменты','tools')+
    '<i class="st-div"></i>'+btn('export','Экспортировать','export','Экспорт')+btn('save','Сохранить палитру','save','Сохранить')+
    btn('library','Библиотека','library','Библиотека')+'</div></div><div class="pal-board"></div></div>'+
    '<div class="st-shade" hidden></div><div role="status" class="st-toast" hidden></div></div>';
  const root=stage.firstElementChild,$=s=>root.querySelector(s),board=$('.pal-board'),body=$('.pal-body'),shade=$('.st-shade');
  // Keep the actual controls, their disabled states and keyboard order when
  // changing layout. Only the swatch board scrolls between the two bars.
  const main=$('.pal-main'),commands=$('.pal-commands');
  const create=$('[data-cmd=generate]'),back=$('[data-cmd=undo]'),forward=$('[data-cmd=redo]');
  const more=$('[data-cmd=tools]'),divider=more.nextElementSibling;
  const bottom=document.createElement('div');
  bottom.className='st-bar pal-bottom';
  function arrange(){
    if(touchLayout.matches){
      commands.append(more);
      bottom.append(back,forward,create);
      body.append(bottom);
    }else if(bottom.isConnected){
      main.prepend(create);
      commands.prepend(back,forward);
      divider.before(more);
      bottom.remove();
    }
  }
  arrange();
  touchLayout.addEventListener('change',arrange,{signal});
  const menu=pickers(root,signal);
  body.addEventListener('click',e=>e.target.closest('button')?.focus({preventScroll:true}),true);
  const [scheme,formatSelect]=root.querySelectorAll('select');
  scheme.value=method;formatSelect.value=space;menu.enhance(body);
  let onlineIndex,librarySets;
  async function loadLibrary(force=false){
    const result=await fetchPalettes(signal,force);
    if(!result||!result.colors.length)return result;
    if(!onlineIndex||force||librarySets!==result.colors){
      librarySets=result.colors;
      onlineIndex=librarySets.map(colors=>describe({colors}));
    }
    return result;
  }
  scheme.onchange=()=>{method=+scheme.value;write('method',methods[method]);panel.focus({preventScroll:true});};
  formatSelect.onchange=()=>{space=formatSelect.value;write('format',space);render();panel.focus({preventScroll:true});};
  function caption(c,name){
    if(space==='HEX')return name;
    if(space==='OKLCH'){const [l,C,h]=lch(c);return Math.round(l*100)+'% '+C.toFixed(2)+' '+Math.round(h)+'°';}
    if(space==='LAB')return cie(c).map(Math.round).join(' ');
    return format(c,space).replace(/^[a-z]+[(]|[)]$/g,'').replaceAll(', ', ' ');
  }
  function toast(message){
    const t=$('.st-toast');t.hidden=false;t.textContent=message;
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,1800);
  }
  async function copy(value){
    try{await navigator.clipboard.writeText(value);toast('Скопировано');}
    catch{
      const el=dialog('Скопируйте вручную','<textarea aria-label="Значение" readonly rows="5"></textarea>');
      el.firstChild.value=value;el.firstChild.select();
    }
  }
  function persist(){
    const a=colors();
    if(!write('colors',a))toast('Хранилище браузера недоступно');
    write('locks',items.map(v=>v.lock));
    if(String(recent[0]?.colors)!==String(a)){
      recent=[{name:'Палитра',colors:a},...recent.filter(v=>String(v.colors)!==String(a))].slice(0,60);
      write('recent',recent);
    }
    window.dispatchEvent(new CustomEvent('studio-palette',{detail:a}));
  }
  function change(next){
    if(!valid(columns(next))||JSON.stringify(items)===JSON.stringify(next))return;
    discardFolded();
    undo.push(items);if(undo.length>100)undo.shift();redo=[];items=next;
    render();persist();
  }
  function replace(i,c){change(items.map((v,k)=>k===i?{...v,c}:v));}
  function move(i,j){
    if(j<0||j>=items.length||i===j)return;
    const a=items.slice();a.splice(j,0,...a.splice(i,1));change(a);
  }
  function historyStep(from,to){
    if(!from.length)return;
    discardFolded();
    to.push(items);items=from.pop();render();persist();
  }
  function readAddress(){
    const params=new URLSearchParams(location.hash.slice(1)),s=params.get('colors');
    if(params.get('file')!=='palette')return;
    if(params.get('library')==='online'){
      history.replaceState(history.state,'','#file=palette');
      library(4);return;
    }
    if(!s)return;
    const a=s.split('-').map(normalize);
    if(valid(a))change(pack(a));else toast('Некорректная ссылка на палитру');
    history.replaceState(history.state,'','#file=palette');
  }
  function render(){
    const focus=document.activeElement,idx=focus.closest('.pal-col')?.dataset.index,cmd=focus.dataset.cmd;
    board.style.setProperty('--count',items.length);
    board.classList.toggle('pal-dense',items.length>7);
    const labels=namesFor(colors());
    board.innerHTML=items.map(({c,lock},i)=>{
      const fav=favorites.includes(c);
      return '<div class="pal-col" data-index="'+i+'" style="background:'+c+';color:'+ink(c)+'">'+
        '<div class="pal-actions">'+(items.length>2?btn('remove','Удалить цвет','close'):'')+
        btn('shades','Оттенки','shades')+btn('favorite',fav?'Убрать из избранного':'В избранное','heart','',fav?'is-fav':'')+
        btn('move','Перетащите или используйте стрелки','move')+btn('copy','Скопировать '+format(c,space),'copy')+
        btn('lock',lock?'Разблокировать':'Закрепить цвет',lock?'lock':'unlock','',lock?'is-locked':'')+'</div>'+
        '<button class="pal-value" data-cmd="edit" title="Изменить цвет" aria-label="Изменить '+c+'"><b>'+c.slice(1)+'</b><small>'+caption(c,labels[i])+'</small></button>'+
        btn('more','Действия с цветом','tools')+(i&&items.length<10?btn('insert','Вставить цвет · удерживайте для перехода','plus'):'')+'</div>';
    }).join('');
    for(const [cmd,disabled] of [['undo',!undo.length],['redo',!redo.length],['add',items.length===10]])$('[data-cmd="'+cmd+'"]').disabled=disabled;
    if(idx!=null&&cmd){
      const col=board.children[Math.min(+idx,items.length-1)];
      (col.querySelector('[data-cmd="'+cmd+'"]')||col.querySelector('.pal-value')).focus({preventScroll:true});
    }else if(focus.disabled&&root.contains(focus))panel.focus({preventScroll:true});
  }
  let disposeDialog,resumePhoto;
  const parents=[];
  const topSheet=()=>shade.lastElementChild?.matches('.st-sheet[open]')?shade.lastElementChild:null;
  function cleanDialog(){
    disposeDialog?.();disposeDialog=null;
  }
  signal.addEventListener('abort',()=>{
    cleanDialog();
    for(const entry of parents)entry.dispose?.();
  });
  // Channel controls, column indices and the photo sampler refer to the
  // palette with which the editor was opened.
  function discardFolded(){
    if(!shade.hidden||!shade.firstChild)return;
    cleanDialog();resumePhoto=null;
    shade.replaceChildren();$('.st-return')?.remove();
  }
  function close(){
    menu.close();if(shade.hidden)return;
    cleanDialog();
    const sheet=topSheet();
    if(sheet){
      sheet.close();sheet.remove();
      if(parents.length){
        const previous=parents.pop();
        disposeDialog=previous.dispose;
        const parent=topSheet();
        (previous.focus?.isConnected && parent.contains(previous.focus)?previous.focus:parent.querySelector('.sheet-close')).focus({preventScroll:true});
        return;
      }
    }
    if(resumePhoto){
      const restore=resumePhoto;resumePhoto=null;restore();return;
    }
    shade.hidden=true;shade.replaceChildren();body.inert=false;
    (returnTo?.isConnected?returnTo:panel).focus({preventScroll:true});
  }
  function dialog(title,html,wide=false){
    discardFolded();
    menu.close();$('.st-toast').hidden=true;
    if(topSheet()){
      parents.push({dispose:disposeDialog,focus:document.activeElement});
      disposeDialog=null;
    }else{
      resumePhoto=null;
      cleanDialog();
    }
    if(shade.hidden)returnTo=document.activeElement;
    const current=studioWindow(shade,body,title,html,wide,close);
    menu.enhance(current);
    current.querySelectorAll('.pal-range input').forEach(rangeProgress);
    current.querySelector('button').focus({preventScroll:true});
    return current.querySelector('.st-content');
  }
  function choose(i){
    const c=items[i].c;
    const content=dialog('Действия с цветом','<div class="pal-list">'+
      [['edit','Изменить','droplet'],['shades','Оттенки','shades'],['favorite',favorites.includes(c)?'Убрать из избранного':'В избранное','heart'],['copy','Скопировать '+space,'copy'],
      ['lock',items[i].lock?'Разблокировать':'Закрепить','lock'],...(i?[['left','На позицию назад','left']]:[]),...(i<items.length-1?[['right','На позицию вперёд','right']]:[]),
      ...(items.length<10?[['insert','Добавить рядом','plus']]:[]),...(items.length>2?[['remove','Удалить','close']]:[])].map(([id,label,sym])=>btn(id,label,sym,label)).join('')+'</div>');
    content.dataset.index=i;
  }
  function editor(i){
    let c=items[i].c,mode=space==='HEX'?'HSL':space;
    const el=dialog('Цвет '+(i+1),'<div class="pal-edit"><span class="pal-field"><span class="pal-current"></span><span class="pal-chip"></span></span><label class="pal-field">Код HEX<input aria-label="Код HEX" maxlength="7"></label>'+(window.EyeDropper?btn('dropper','Взять цвет с экрана','droplet'):'')+'</div>'+
      '<div class="pal-field">Насыщенность и яркость<div class="pal-spectrum" role="application" aria-label="Насыщенность и яркость" tabindex="0"><i></i></div></div>'+
      '<label class="pal-field">Цветовой тон<input class="pal-hue" type="range" min="0" max="360" aria-label="Цветовой тон"></label>'+
      '<div class="pal-field">Модель цвета<select aria-label="Модель цвета">'+Object.keys(limits).map(v=>'<option>'+v+'</option>').join('')+'</select></div><div class="pal-channels"></div>'+
      '<div class="st-row pal-values"></div>'+dialogActions(action('apply','Готово')));
    const picker=$('.pal-chip'),field=el.querySelector('[aria-label="Код HEX"]'),channels=$('.pal-channels');
    const surface=$('.pal-spectrum'),hue=$('.pal-hue'),model=el.querySelector('select');
    let hueValue=hsb(c)[0],satValue,brightness;
    model.value=mode;menu.enhance(el);
    model.onchange=()=>{mode=model.value;setup();};
    // Native focus scrolling can leave the last channel under the sticky actions.
    channels.addEventListener('focusin',({target})=>{
      if(!target.matches('input:focus-visible'))return;
      requestAnimationFrame(()=>{
        if(document.activeElement===target)target.scrollIntoView({block:'nearest'});
      });
    });
    function spectrum(){
      const [h,s,b]=hsb(c);
      if(b>0)satValue=s;
      brightness=b;
      if(s>0)hueValue=h;
      surface.style.backgroundColor=fromHSL(hueValue,100,50);
      hue.value=Math.round(hueValue);
      // A marker centred on the edge used to scroll the inspector horizontally.
      const offset=n=>'clamp(6px,'+n+'%,100% - 6px)';
      surface.firstChild.style.cssText='left:'+offset(satValue||0)+';top:'+offset(100-b);
    }
    function preview(){
      const previewColors=colors();previewColors[i]=c;
      picker.style.background=c;field.value=c;$('.pal-current').textContent=namesFor(previewColors)[i];
      spectrum();
      $('.pal-values').innerHTML=formats.map(f=>btn('value',format(c,f),'copy',format(c,f))).join('');
      el.querySelector('[data-cmd=apply]').disabled=false;
    }
    function setup(){
      preview();
      const minimum=j=>mode==='LAB'&&j>0?-128:0;
      const label=j=>mode==='OKLCH'?['L, %','C × 1000','H°'][j]:mode[j];
      const values=({HSL:hsl,RGB:rgb,CMYK:cmyk,HSB:hsb,LAB:cie,OKLCH:v=>{const [l,C,h]=lch(v);return [l*100,C*1000,h];}})[mode](c).map(Math.round);
      channels.innerHTML=values.map((v,j)=>{
        const bounds=' min="'+minimum(j)+'" max="'+limits[mode][j]+'" value="'+v+'"';
        return '<div class="pal-channel"><label class="pal-field">'+label(j)+'<input type="range"'+bounds+'></label>'+
          '<input type="number" aria-label="'+label(j)+'"'+bounds+'></div>';
      }).join('');
      channels.querySelectorAll('.pal-channel').forEach((row,j)=>{
        const fields=[...row.querySelectorAll('input')];
        rangeProgress(fields[0]);
        row.oninput=e=>{
          values[j]=Math.max(minimum(j),Math.min(+e.target.value,limits[mode][j]));
          fields.find(input=>input!==e.target).value=values[j];
          rangeProgress(fields[0]);
          c=mode==='LAB'?fromCie(...values):mode==='HSB'?fromHSB(...values):
            mode==='OKLCH'?gamut(values[0]/100,values[1]/1000,values[2]):mode==='HSL'?fromHSL(...values):mode==='RGB'?hex(values):hex(values.slice(0,3).map(v=>255*(1-v/100)*(1-values[3]/100)));
          preview();
        };
        row.onchange=()=>fields[1].value=values[j];
      });
    }
    setup();
    function fromSurface(s,b){
      satValue=clamp(s,100);brightness=clamp(b,100);
      c=fromHSB(hueValue,satValue,brightness);setup();
    }
    function point(e){
      const r=surface.getBoundingClientRect();
      fromSurface((e.clientX-r.left)*100/r.width,100-(e.clientY-r.top)*100/r.height);
    }
    surface.onpointerdown=e=>{surface.setPointerCapture(e.pointerId);point(e);};
    surface.onpointermove=e=>{if(surface.hasPointerCapture(e.pointerId))point(e);};
    surface.onkeydown=e=>{
      if(!e.key.startsWith('Arrow'))return;
      e.preventDefault();fromSurface((satValue||0)+(e.key==='ArrowRight')-(e.key==='ArrowLeft'),brightness+(e.key==='ArrowUp')-(e.key==='ArrowDown'));
    };
    hue.oninput=()=>{hueValue=+hue.value;fromSurface(satValue||0,brightness);};
    field.oninput=()=>{
      const next=normalize(field.value);
      $('[data-cmd=apply]').disabled=!next;
      if(next){const raw=field.value;c=next;setup();field.value=raw;}
    };
    field.onkeydown=e=>{if(e.key==='Enter')$('[data-cmd=apply]').click();};
    field.onfocus=()=>field.select();
    el.onclick=async e=>{
      const b=e.target.closest('button'),cmd=b?.dataset.cmd;
      if(Object.hasOwn(limits,cmd)){mode=cmd;setup();}
      if(cmd==='value')copy(b.title);
      if(cmd==='apply'){close();replace(i,c);}
      if(cmd==='dropper'){
        try{const result=await new EyeDropper().open();if(el.isConnected){c=result.sRGBHex.toUpperCase();setup();}}catch{}
      }
    };
  }
  function shades(i){
    const c=items[i].c,[h,s,l]=hsl(c);
    const tones=dialog('Оттенки и сочетания',[['Светлота',Array.from({length:11},(_,k)=>fromHSL(h,s,5+k*9))],
      ['Насыщенность',Array.from({length:11},(_,k)=>fromHSL(h,k*10,l))],
      ['Цветовой круг',Array.from({length:12},(_,k)=>fromHSL(h+k*30,s||70,l||50))]].map(([label,a])=>
        '<p>'+label+'</p><div class="pal-tones">'+a.map(v=>'<button title="'+v+'" aria-label="'+v+'" style="background:'+v+'" data-tone="'+v+'"></button>').join('')+'</div>').join('')+
      '<output>'+c+'</output>');
    tones.onclick=e=>{if(e.target.dataset.tone){close();replace(i,e.target.dataset.tone);}};
    tones.onpointerover=e=>{if(e.target.dataset.tone)tones.querySelector('output').textContent=e.target.dataset.tone;};
  }
  function adjust(){
    const el=dialog('Настроить палитру',strip(colors())+'<div class="pal-channels">'+['Тон','Насыщенность','Светлота','Контраст','Температура'].map((name,i)=>
      '<label class="pal-range">'+name+'<input type="range" min="'+(i?-100:-180)+'" max="'+(i?100:180)+'" value="0"><output>0</output></label>').join('')+'</div>'+
      dialogActions(action('apply','Применить'),btn('reset','Сбросить','reset','Сбросить')));
    let next=items;
    function update(){
      const [hue,sat,light,gain,warm]=[...el.querySelectorAll('input')].map(e=>{rangeProgress(e);e.nextElementSibling.value=e.value;return +e.value;});
      next=items.map(v=>{
        if(v.lock)return v;
        const [h,s,l]=hsl(v.c);
        const base=fromHSL(h+hue,s+sat,(l-50)*(1+gain/100)+50+light);
        return {...v,c:blend(base,warm<0?'#84C8FF':'#FFB442',Math.abs(warm)/350)};
      });
      el.firstElementChild.outerHTML=strip(columns(next));
    }
    el.oninput=update;
    $('[data-cmd=reset]').onclick=()=>{el.querySelectorAll('input').forEach(e=>e.value=0);update();};
    $('[data-cmd=apply]').onclick=()=>{close();change(next);};
  }
  function check(first=0,last=items.length-1){
    const list=options(colors()),el=dialog('Контраст текста','<div class="st-row pal-setting pal-contrast"><div class="pal-field">Текст<select aria-label="Текст">'+list+'</select></div><div class="pal-field">Фон<select aria-label="Фон">'+list+'</select></div>'+btn('swap','Поменять местами','move')+'</div><div class="pal-test"></div><div class="pal-result"></div>'+
      dialogActions(btn('fix','Подобрать цвет текста для AA',null,'Подобрать для AA','st-primary'),btn('matrix','Контраст всех пар','grid','Все пары')));
    const [a,b]=el.querySelectorAll('select');
    a.value=String(first);b.value=String(last);
    function update(){
      menu.enhance(el);
      const fg=items[a.value].c,bg=items[b.value].c,ratio=contrast(fg,bg);
      $('.pal-test').style.cssText='color:'+fg+';background:'+bg;
      $('.pal-test').innerHTML='<b>Аа Бб</b>Съешь ещё этих мягких французских булок';
      $('.pal-result').innerHTML='<b>'+ratio.toFixed(2)+' : 1</b><p>Обычный текст · '+(ratio>=7?'AAA':ratio>=4.5?'AA':'ниже AA')+'</p><p>Крупный текст · '+(ratio>=4.5?'AAA':ratio>=3?'AA':'ниже AA')+'</p>';
      $('[data-cmd=fix]').hidden=ratio>=4.5||a.value===b.value;
    }
    el.onchange=update;update();
    $('[data-cmd=swap]').onclick=()=>{[a.value,b.value]=[b.value,a.value];update();};
    $('[data-cmd=fix]').onclick=()=>{replace(+a.value,fixContrast(items[a.value].c,items[b.value].c));a.selectedOptions[0].textContent=b.options[a.value].textContent=items[a.value].c;update();a.nextElementSibling.focus();};
  }
  function view(){
    const a=colors();
    const el=dialog('Примерить палитру','<div class="st-row pal-setting"><div class="pal-field">Пример<select aria-label="Пример">'+options(['Афиша','Приложение','Визитки'])+'</select></div>'+btn('rotate','Сменить роли цветов','generate','Сменить роли')+'</div><div class="pal-samples"></div>',true);
    function paint(){
      const [bg,accent]=a,fg=a.reduce((x,y)=>contrast(x,bg)>contrast(y,bg)?x:y);
      const example=el.querySelector('select').selectedIndex;
      const frame=$('.pal-samples');
      frame.dataset.example=example;
      frame.style.cssText='--paper:'+bg+';--accent:'+accent+';--type:'+fg+';--label:'+ink(accent)+';--detail:'+a.at(-1);
      if(example===1){
        frame.innerHTML='<section><strong>Студия ↗</strong><small>За последние 7 дней</small><b>3 428</b><div class="pal-graph">'+
          [35,49,32,63,38,77,92].map((n,i)=>'<u style="background:'+a[1+i%(a.length-1)]+';height:'+n+'%"></u>').join('')+
          '</div><span>Открыть отчёт →</span></section>';return;
      }
      if(example===2){
        frame.innerHTML='<section><b>Форма</b><small>Студия дизайна</small><div>'+a.map(c=>'<u style="background:'+c+'"></u>').join('')+'</div></section>'+
          '<section><strong>Форма × Москва</strong><b>↗</b><small>Айдентика и цифровые продукты</small></section>';return;
      }
      frame.innerHTML='<div style="background:'+bg+';color:'+fg+'"><strong>Сдвиг ↗</strong><b>Дни<br>дизайна</b><span style="color:'+ink(accent)+';background:'+accent+'">Программа →</span></div>'+
        '<div style="background:'+accent+'">'+a.map((c,i)=>'<i style="background:'+c+';transform:rotate('+i*23+'deg)"></i>').join('')+'</div>'+
        '<em style="background:linear-gradient(110deg,'+a.join(',')+')"></em>';
    }
    el.onchange=paint;paint();el.querySelector('[data-cmd=rotate]').onclick=()=>{a.push(a.shift());paint();};
  }
  let pasteIntoPhoto;
  document.addEventListener('paste',event=>{
    if(event.defaultPrevented||!panel.classList.contains('front')||!panel.getClientRects().length)return;
    if(event.target.closest?.('textarea,input:not([type=file],[type=range]),[contenteditable=true]'))return;
    if(!shade.hidden&&!pasteIntoPhoto)return;
    const data=event.clipboardData;
    if(!data)return;
    const image=[...data.files].find(f=>f.type.startsWith('image/'))||
      [...data.items].find(item=>item.kind==='file'&&item.type.startsWith('image/'))?.getAsFile();
    if(!image)return;
    event.preventDefault();
    if(shade.hidden)photo();
    pasteIntoPhoto(image);
  },{signal});
  function photo(){
    const el=dialog('Палитра из фото','<label class="pal-upload">'+icon('photo')+'Выберите или перетащите фото<small>Вставить из буфера · '+(/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ V':'Ctrl + V')+'</small><input type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/gif"></label><p>Фото остаётся на устройстве. Нажмите на снимок, чтобы уточнить выбранный цвет.</p><canvas hidden></canvas><div class="pal-picks"></div><div class="st-row pal-photo-actions"><label class="pal-range">Количество цветов<input type="range" min="2" max="10" value="'+items.length+'"> <output>'+items.length+'</output></label>'+
      dialogActions(action('apply','Применить'),btn('collage','Коллаж и фильтры','photo','Коллаж'))+'</div>');
    const canvas=el.querySelector('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true}),input=el.querySelector('[type=file]'),range=el.querySelector('[type=range]'),apply=el.querySelector('[data-cmd=apply]');
    let picks=[],index=0,request=0;
    const compose=el.querySelector('[data-cmd=collage]');
    compose.disabled=apply.disabled=true;
    function acceptPaste(){
      pasteIntoPhoto=load;
      disposeDialog=()=>{pasteIntoPhoto=null;};
    }
    acceptPaste();
    compose.onclick=()=>{
      // Keep the original DOM, including the sampled pixels, picks and selection.
      const photoModal=el.parentElement,top=el.scrollTop;
      collage(dialog,canvas,picks,colors());
      if(photoModal.matches('.st-sheet'))return;
      resumePhoto=()=>{
        shade.replaceChildren(photoModal);
        acceptPaste();el.scrollTop=top;
        compose.focus({preventScroll:true});
      };
    };
    function display(){
      $('.pal-picks').innerHTML=picks.map((c,i)=>'<button aria-label="'+c+'" title="'+c+'" aria-pressed="'+(i===index)+'" style="background:'+c+';color:'+ink(c)+'">'+(i===index?icon('check'):'')+'</button>').join('');
      compose.disabled=apply.disabled=!valid(picks);
    }
    function sample(){
      rangeProgress(range);
      el.querySelector('output').value=range.value;
      if(canvas.hidden)return;
      const small=document.createElement('canvas'),g=small.getContext('2d');
      small.width=small.height=160;g.drawImage(canvas,0,0,160,160);
      picks=extract(g.getImageData(0,0,160,160).data,+range.value);
      if(!picks.length){display();toast('На фото нет непрозрачных цветов');return;}
      while(picks.length<+range.value)picks.push(picks.at(-1));
      index=0;display();
    }
    async function load(file){
      if(!file)return;
      if(!/^image\/(png|jpeg|webp|avif|gif)$/.test(file.type)||file.size>30*1024*1024)return toast('Выберите JPG, PNG, GIF, AVIF или WebP до 30 МБ');
      const ticket=++request,url=URL.createObjectURL(file);
      try{
        const img=new Image();img.src=url;await img.decode();
        if(ticket!==request||!el.isConnected)return;
        const scale=Math.min(1,1000/Math.max(img.width,img.height));
        canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
        ctx.drawImage(img,0,0,canvas.width,canvas.height);canvas.hidden=false;sample();
      }catch{if(ticket===request&&el.isConnected)toast('Не удалось открыть фото');}finally{URL.revokeObjectURL(url);}
    }
    el.ondragover=e=>e.preventDefault();el.ondrop=e=>{e.preventDefault();load(e.dataTransfer.files[0]);};
    input.onchange=()=>{load(input.files[0]);input.value='';};range.oninput=sample;
    $('.pal-picks').onclick=e=>{const b=e.target.closest('button');if(b){index=[...b.parentElement.children].indexOf(b);display();}};
    canvas.onclick=e=>{
      const r=canvas.getBoundingClientRect();
      const p=ctx.getImageData((e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height,1,1).data;
      if(p[3]){picks[index]=hex([...p].slice(0,3));index=(index+1)%picks.length;display();}
    };
    apply.onclick=()=>{close();change(pack(picks));};
  }
  function save(index=-1,source=colors()){
    const entry=saved[index],a=entry?.colors||source;
    const el=dialog(entry?'Изменить палитру':'Сохранить палитру',strip(a)+'<form>'+
      ['Название','Проект','Коллекция','Теги через запятую'].map((name,i)=>'<label class="pal-field">'+name+'<input autocomplete="off" maxlength="100" aria-label="'+name+'" '+(i?'':'aria-required="true"')+'></label>').join('')+
      dialogActions('<button type="submit" class="st-btn st-primary">Сохранить</button>')+'</form>');
    const [name,project,collection,tags]=el.querySelectorAll('input');
    name.value=entry?.name||'Палитра '+(saved.length+1);project.value=entry?.project||'';collection.value=entry?.collection||'';tags.value=entry?.tags||'';
    if(!name.closest('.st-sheet')){name.focus();name.select()}
    el.querySelector('form').onsubmit=e=>{
      e.preventDefault();
      if(!name.value.trim())return toast('Введите название');
      const item={name:name.value.trim(),tags:tags.value,project:project.value.trim(),collection:collection.value.trim(),colors:a};
      const next=entry?saved.map((v,k)=>k===index?item:v):[item,...saved];
      if(!write('saved',next))return toast('Не удалось сохранить в браузере');
      saved=next;close();
      if(entry){
        const mine=topSheet()?.querySelector('#pal-tab-0');
        if(mine)mine.click();else library(0);
      }
      toast('Сохранено в «Моих»');
    };
  }
  function library(initial=saved.length?0:favorites.length?3:4){
    const labels=['Мои','Подборки','История','Избранное','Онлайн'];
    const el=dialog('Библиотека','<div class="case-tabs" role="tablist" aria-label="Разделы библиотеки">'+
      [4,0,1,2,3].map(i=>'<button type="button" role="tab" data-cmd="tab'+i+'" id="pal-tab-'+i+'" aria-controls="pal-results">'+
        (i===3?icon('heart'):'')+labels[i]+'</button>').join('')+'</div><div role="tabpanel" id="pal-results"></div>',true);
    el.parentElement.classList.add('pal-browser');
    const tabs=el.firstElementChild,content=el.lastElementChild;
    function selectTab(tab){
      menu.close();
      for(const button of tabs.querySelectorAll('[role=tab]')){
        const chosen=button.id==='pal-tab-'+tab;
        button.setAttribute('aria-selected',chosen);button.tabIndex=chosen?0:-1;
        if(chosen){
          content.setAttribute('aria-labelledby',button.id);
          if(button.offsetLeft<tabs.scrollLeft)tabs.scrollLeft=button.offsetLeft-4;
          else if(button.offsetLeft+button.offsetWidth>tabs.scrollLeft+tabs.clientWidth)tabs.scrollLeft=button.offsetLeft+button.offsetWidth-tabs.clientWidth+4;
        }
      }
      populate(tab,content);
    }
    selectTab(initial);
    disposeDialog=connectCaseTabs(tabs,button=>selectTab(+button.dataset.cmd.slice(3)));
  }
  function populate(tab,el){
    const projects=[...new Set(saved.map(i=>i.project).filter(Boolean))],collections=[...new Set(saved.map(i=>i.collection).filter(Boolean))];
    const filter=(label,choices)=>'<select aria-label="'+label+'">'+options(choices.map(escapeText))+'</select>';
    const credit=tab===4?'<div class="pal-source">'+sourceLink+btn('refresh','Обновить','reset','Обновить')+'</div>':'';
    el.innerHTML='<div class="pal-filter"><input type="search" aria-label="Поиск по библиотеке" placeholder="Название, тег или HEX">'+
      filter('Цвет',filters)+filter('Стиль',styles)+filter('Сортировка',['По порядку','Похожие','Светлее','Темнее','По имени'])+
      (!tab&&projects.length?filter('Проект',['Все проекты',...projects]):'')+
      (!tab&&collections.length?filter('Коллекция',['Все коллекции',...collections]):'')+'</div>'+
      '<div class="pal-results"><div class="pal-library"></div><div class="pal-more"></div>'+credit+'</div>';
    menu.enhance(el);
    const input=el.querySelector('input'),grid=$('.pal-library'),more=$('.pal-more');
    compactSearch(el.querySelector('.pal-filter'),input);
    if(tab===3)input.placeholder='Название или HEX';
    const [color,style,sort]=el.querySelectorAll('select');
    let list=[],limit=24,rows=[],loading=false;
    const project=el.querySelector('[aria-label="Проект"]'),collection=el.querySelector('[aria-label="Коллекция"]');
    function refresh(reset=true){
      if(loading)return;
      if(reset){limit=24;grid.parentElement.scrollTop=0;}
      const q=input.value.toLowerCase().trim(),value=normalize(q);
      rows=list.filter(row=>(!q||row.query.includes(q)||value&&row.colors.includes(value))&&
        (!+color.value||row.families.includes(filters[color.value]))&&(!+style.value||row.styles.includes(styles[style.value]))&&
        (!+project?.value||row.project===projects[project.value-1])&&(!+collection?.value||row.collection===collections[collection.value-1]));
      if(+sort.value===1)rows=similar(rows,colors());
      if(+sort.value===2)rows.sort((a,b)=>b.average-a.average);
      if(+sort.value===3)rows.sort((a,b)=>a.average-b.average);
      if(+sort.value===4)rows.sort((a,b)=>a.name.localeCompare(b.name,'ru'));
      grid.setAttribute('aria-label','Показано '+Math.min(limit,rows.length)+' из '+rows.length);
      grid.innerHTML=rows.slice(0,limit).map(({name,tags,colors:a,collection,project},i)=>{
        const isMine=saved.some(entry=>String(entry.colors)===String(a));
        const meta=[project,collection,tags].filter(Boolean).join(' · ');
        return '<article><button data-load="'+i+'" title="'+a.join(' ')+'">'+strip(a)+'<span>'+escapeText(name)+'</span>'+(meta?'<small>'+escapeText(meta)+'</small>':'')+'</button>'+
          '<div class="pal-card-actions">'+(tab===0?btn('rename','Изменить','tune'):'')+
          ([0,3].includes(tab)?btn('delete','Удалить','close'):btn('keep',isMine?'Сохранено':'Сохранить в мои',isMine?'check':'save'))+'</div></article>';
      }).join('')||'<p>'+(list.length?'По этим условиям ничего нет':tab===3?'Нажмите на сердце рядом с цветом, чтобы добавить его сюда.':'Здесь пока пусто')+'</p>';
      more.innerHTML=rows.length>limit?btn('moreRows','Показать ещё',null,'Ещё '+Math.min(24,rows.length-limit)):'';
    }
    function local(){
      const labels=tab===3?namesFor(favorites,colors()):[];
      const source=tab===3?favorites.map((c,i)=>({name:labels[i],tags:c,colors:[c]})):[saved,sets,recent][tab];
      list=source.map((v,index)=>describe({...v,index}));
      if(tab===2)list.forEach((v,i)=>{
        v.name=i===0?'Текущая палитра':[...new Set(namesFor(v.colors))].slice(0,2).join(' · ');
        v.query+=' '+v.name.toLowerCase();
      });
      refresh();
    }
    async function online(force=false){
      if(loading)return;
      loading=true;grid.setAttribute('aria-busy','true');
      if(!grid.childElementCount)grid.innerHTML='<p role="status">Загружаю палитры…</p>';
      const result=await loadLibrary(force);
      if(!result||!grid.isConnected)return;
      loading=false;grid.removeAttribute('aria-busy');
      list=result.colors.length?onlineIndex:sets.map(describe);
      if(result.offline)toast(result.colors.length?'Без сети · сохранённая копия':'Нет связи · локальные подборки');
      refresh();
    }
    if(tab===4)el.querySelector('[data-cmd=refresh]').onclick=()=>online(true);
    more.onclick=e=>{
      if(!e.target.closest('button'))return;
      const first=limit;limit+=24;refresh(false);
      grid.querySelector('[data-load="'+first+'"]')?.focus({preventScroll:true});
    };
    // Rebuilding cards on search blur would discard the pending click.
    input.oninput=()=>refresh();
    el.onchange=e=>{if(e.target.matches('select'))refresh();};
    grid.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      const row=rows[+b.closest('article').querySelector('[data-load]').dataset.load];
      const {colors:a,index}=row;
      if(b.dataset.load!=null){
        if(tab===3){
          if(items.length>=10)return toast('В палитре уже 10 цветов');
          close();change([...items,...pack(a)]);
        }else{close();change(pack(a));}
      }else if(b.dataset.cmd==='keep'){
        if(saved.some(v=>String(v.colors)===String(a)))return toast('Уже есть в «Моих»');
        const next=[{name:row.name,colors:a,tags:row.styles.join(', ')},...saved];
        if(!write('saved',next))return toast('Не удалось сохранить');
        saved=next;refresh(false);toast('Сохранено в «Моих»');
      }else if(b.dataset.cmd==='rename')save(index);
      else if(b.dataset.cmd==='delete'){
        if(b.dataset.confirm!=='true'){
          b.dataset.confirm='true';b.textContent='Удалить?';b.title='Нажмите ещё раз';
          setTimeout(()=>{if(b.isConnected){b.innerHTML=icon('close');b.dataset.confirm='false';b.title='Удалить';}},3000);
          return;
        }
        const remaining=(tab===0?saved:favorites).filter((_,k)=>k!==index);
        if(!write(tab===0?'saved':favoritesKey,remaining))return toast('Не удалось удалить из хранилища');
        if(tab===0)saved=remaining;else{favorites=remaining;render();}
        populate(tab,el);
      }
    };
    if(tab===4)online();else local();
  }
  function exportPalette(){
    const el=dialog('Экспорт палитры',strip(colors())+'<div class="pal-formats">'+['PNG','SVG','PDF','ASE'].map(v=>btn('file'+v,v,'export',v)).join('')+'</div><div class="pal-field">Формат экспорта<select aria-label="Формат экспорта">'+options(codes)+'</select></div><label class="pal-field">Код палитры<textarea readonly aria-label="Код палитры" rows="6"></textarea></label>'+
      dialogActions(action('code','Скопировать'),btn('link','Скопировать ссылку',null,'Ссылка'),btn('fileCode','Скачать код','export','Код')));
    const select=el.querySelector('select'),area=el.querySelector('textarea');
    select.onchange=()=>area.value=code(colors(),codes[select.value]);select.onchange();
    el.querySelector('[data-cmd=code]').onclick=()=>copy(area.value);
    el.querySelector('[data-cmd=link]').onclick=()=>copy(code(colors(),'Ссылка'));
    el.querySelector('[data-cmd=fileCode]').onclick=()=>download(area.value,'palette.'+({CSS:'css',SCSS:'scss',HTML:'html',Tailwind:'css',JSON:'json'}[codes[select.value]]||'txt'),'text/plain;charset=utf-8');
    el.querySelectorAll('[data-cmd^=file]:not([data-cmd=fileCode])').forEach(b=>b.onclick=()=>exportFile(colors(),b.title));
  }
  function importText(){
    const el=dialog('Вставить коды','<p>Вставьте от 2 до 10 цветов в HEX, RGB или HSL. Можно вставить CSS или ссылку на палитру.</p>'+
      '<label class="pal-field">Коды цветов<textarea aria-label="Коды цветов" spellcheck="false" rows="4" placeholder="#14213D, #FCA311, #E5E5E5"></textarea></label>'+
      '<div class="pal-parsed" aria-live="polite"></div>'+dialogActions(action('apply','Применить')));
    const area=el.querySelector('textarea'),apply=el.querySelector('[data-cmd=apply]');
    let next;
    function preview(){
      next=parse(area.value);apply.disabled=!valid(next);
      el.querySelector('.pal-parsed').innerHTML=!area.value.trim()?'':apply.disabled?
        '<p>'+(next.length>10?'Максимум 10 цветов. Сейчас найдено '+next.length+'.':'Укажите минимум два цвета, например #123 и #FFEEDD.')+'</p>':strip(next);
    }
    area.oninput=preview;preview();if(!area.closest('.st-sheet'))area.focus();
    area.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();apply.click();}};
    apply.onclick=()=>{close();change(pack(next));};
  }
  function gradient(){
    const a=colors(),stops=a.map((c,i)=>Math.round(i/(a.length-1)*100));
    const el=dialog('Градиент','<div class="pal-gradient"></div><div class="st-row pal-setting"><div class="pal-field">Вид градиента<select aria-label="Вид градиента"><option>Линейный</option><option>Радиальный</option></select></div><label class="pal-range">Угол<input type="range" min="0" max="360" value="90"><output></output></label></div>'+
      '<div class="pal-picks">'+a.map((c,i)=>'<button aria-label="'+c+'" style="background:'+c+';color:'+ink(c)+'" data-pos="'+i+'"></button>').join('')+'</div>'+
      '<label class="pal-range">Позиция<input type="range" min="0" max="100"><output></output></label><label class="pal-field">CSS градиента<textarea aria-label="CSS градиента" readonly rows="3"></textarea></label>'+
      dialogActions(action('gradientCode','Скопировать CSS'),btn('gradientPNG','Сохранить PNG','export','PNG')));
    const [angle,position]=el.querySelectorAll('input'),[deg,pos]=el.querySelectorAll('output'),type=el.querySelector('select'),area=el.querySelector('textarea');
    let index=0;
    function update(){
      const stopsCSS=a.map((c,i)=>c+' '+stops[i]+'%').join(', ');
      const css=type.selectedIndex?'radial-gradient(circle, '+stopsCSS+')':'linear-gradient('+angle.value+'deg, '+stopsCSS+')';
      area.value='background: '+css+';';
      el.firstElementChild.style.background=css;
      angle.parentElement.hidden=!!type.selectedIndex;
      rangeProgress(angle);rangeProgress(position);
      deg.value=angle.value+'°';pos.value=stops[index]+'%';
    }
    function select(i){
      index=i;
      position.value=stops[i];
      el.querySelectorAll('[data-pos]').forEach((b,j)=>b.innerHTML=i===j?icon('check'):'');
      update();
    }
    select(0);type.onchange=angle.oninput=update;
    position.oninput=()=>{
      stops[index]=Math.max(stops[index-1]??0,Math.min(stops[index+1]??100,+position.value));
      position.value=stops[index];update();
    };
    el.querySelectorAll('[data-pos]').forEach((b,i)=>b.onclick=()=>select(i));
    el.querySelector('[data-cmd=gradientCode]').onclick=()=>copy(area.value);
    el.querySelector('[data-cmd=gradientPNG]').onclick=()=>{
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
      canvas.width=1920;canvas.height=1080;
      const rad=angle.value*Math.PI/180,dx=Math.sin(rad),dy=-Math.cos(rad),radius=Math.abs(dx)*960+Math.abs(dy)*540;
      const grad=type.selectedIndex?ctx.createRadialGradient(960,540,0,960,540,Math.hypot(960,540)):
        ctx.createLinearGradient(960-dx*radius,540-dy*radius,960+dx*radius,540+dy*radius);
      a.forEach((c,i)=>grad.addColorStop(stops[i]/100,c));
      ctx.fillStyle=grad;ctx.fillRect(0,0,1920,1080);png(canvas,'gradient');
    };
  }
  function tools(){
    const groups=[
      ['Файл',[['save','Сохранить','save'],['export','Экспорт','export']]],
      ['Подбор',[['variations','Варианты','generate'],['dictionary','Словарь цветов','library'],['transition','Вставить переход','plus'],['scale','Шкала оттенков','shades'],['photo','Фото и коллаж','photo'],['gradient','Градиент','droplet'],['import','Вставить коды','copy']]],
      ['Просмотр и проверка',[['view','Примерить','view'],['adjust','Настройка цветов','tune'],['matrix','Контраст всех пар','grid'],['contrast','Контраст текста','contrast'],['blind','Цветовосприятие','view'],['zen','Только цвета','grid']]],
      ['Палитра',[['sort','По светлоте','shades'],['reverse','Обратный порядок','move'],['recent','История','undo']]]
    ];
    const el=dialog('Инструменты',groups.map(([name,choices])=>'<p>'+name+'</p><div class="pal-list">'+choices.map(([id,text,sym])=>btn(id,text,sym,text)).join('')+'</div>').join(''),true);
    const commands=[...el.querySelectorAll('[data-cmd]')].map(button=>[button,body.querySelector('.pal-top [data-cmd="'+button.dataset.cmd+'"]')]);
    function sync(){
      for(const [button,shortcut] of commands)button.hidden=!!shortcut?.getClientRects().length;
      for(const list of el.querySelectorAll('.pal-list')){
        list.hidden=list.previousElementSibling.hidden=!list.querySelector('button:not([hidden])');
      }
    }
    const ramp=el.querySelector('[data-cmd=transition]');
    if(items.length===10){
      ramp.disabled=true;ramp.title='В палитре уже 10 цветов. Удалите один, чтобы добавить переход.';
      ramp.querySelector('span').innerHTML+=' <small>Лимит 10 цветов</small>';
    }
    const observer=new ResizeObserver(sync);observer.observe(root);sync();
    disposeDialog=()=>observer.disconnect();
  }
  const extras=()=>workshop({items,method,dialog,change,close,copy,check,toast,replace,menu,librarySets});
  async function run(cmd,i){
    if(cmd==='close'){close();return;}
    // The pair inspector can link back to its own matrix.
    if(cmd==='matrix' && topSheet()?.previousElementSibling?.querySelector('.pal-matrix')){close();return;}
    if(cmd==='generate'){
      menu.close();
      if(items.every(x=>x.lock))return toast('Разблокируйте хотя бы один цвет');
      if(method===28&&!librarySets){
        const original=items;
        const b=$('[data-cmd=generate]');
        if(b.disabled)return;
        b.disabled=true;
        const result=await loadLibrary();
        b.disabled=false;
        if(!result||method!==28||items!==original||!shade.hidden)return;
        if(result.offline)toast(result.colors.length?'Из сохранённой копии':'Из локальных подборок');
      }
      const next=generate(items,method,librarySets);
      change(items.map((v,k)=>({...v,c:next[k]})));return;
    }
    const actions={undo:()=>historyStep(undo,redo),redo:()=>historyStep(redo,undo),save,library,photo,view,adjust,gradient,contrast:check,export:exportPalette,import:importText,tools,...extras(),
      recent:()=>library(2),zen:()=>{root.classList.add('pal-zen');panel.focus({preventScroll:true});},
      reverse:()=>change(items.slice().reverse()),sort:()=>change(items.slice().sort((a,b)=>lch(a.c)[0]-lch(b.c)[0])),
      add:()=>change([...items,...pack([generate([...items.map(v=>({...v,lock:true})),{}],method,librarySets).at(-1)])])};
    if(Object.hasOwn(actions,cmd)){
      if(!topSheet() || ['zen','reverse','sort','add','undo','redo'].includes(cmd))close();
      actions[cmd]();return;
    }
    if(!items[i])return;
    const c=items[i].c;
    if(!topSheet() || !['edit','shades'].includes(cmd))close();
    switch(cmd){
      case 'lock':change(items.map((v,j)=>i===j?{...v,lock:!v.lock}:v));break;
      case 'remove':change(items.filter((v,j)=>i!==j));break;
      case 'insert':change([...items.slice(0,i),...pack([blend(items[(i+items.length-1)%items.length].c,c,.5)]),...items.slice(i)]);break;
      case 'copy':copy(format(c,space));break;
      case 'more':choose(i);break;
      case 'left':move(i,i-1);break;
      case 'right':move(i,i+1);break;
      case 'edit':editor(i);break;
      case 'shades':shades(i);break;
      case 'favorite':{
        const remove=favorites.includes(c),next=remove?favorites.filter(x=>x!==c):[c,...favorites];
        if(!write(favoritesKey,next))return toast('Не удалось сохранить в браузере');
        favorites=next;render();
        toast(remove?'Цвет убран из избранного':'Цвет сохранён · Библиотека → Избранное');
        break;
      }
    }
  }
  root.onclick=e=>{
    if(root.classList.contains('pal-zen')){root.classList.remove('pal-zen');return;}
    if(e.target===shade)return close();
    if(e.target.matches('.pal-col,.pal-actions')){
      const col=e.target.closest('.pal-col');
      col.classList.toggle('pal-isolated');
      return;
    }
    const b=e.target.closest('[data-cmd]');if(!b||!root.contains(b)||!shade.hidden&&body.contains(b))return;
    run(b.dataset.cmd,+b.closest('[data-index]')?.dataset.index);
  };
  let hold;
  const cancelHold=()=>clearTimeout(hold);
  board.onpointerleave=board.onlostpointercapture=cancelHold;
  board.onpointerout=e=>{if(e.target.closest('[data-cmd=insert]')&&!e.target.contains(e.relatedTarget))cancelHold();};
  signal.addEventListener('abort',cancelHold);
  board.onpointerdown=e=>{
    const add=e.target.closest('[data-cmd=insert]');
    if(add&&e.button===0){
      const i=+add.closest('.pal-col').dataset.index;
      hold=setTimeout(()=>{if(add.isConnected&&shade.hidden)extras().transition(i);},450);
      return;
    }
    const handle=e.target.closest('[data-cmd=move]');
    if(!handle)return;
    const node=handle.closest('.pal-col'),i=+node.dataset.index;
    handle.setPointerCapture(e.pointerId);
    drag={node,i,j:i,x:e.clientX,y:e.clientY,vertical:getComputedStyle(board).flexDirection==='column'};
    node.classList.add('pal-drag');
  };
  board.onpointermove=e=>{
    if(!drag)return;
    const {node,vertical,x,y}=drag,r=board.getBoundingClientRect();
    const t=vertical?(e.clientY-r.top+board.scrollTop)/board.scrollHeight:(e.clientX-r.left)/r.width;
    drag.j=clamp(Math.floor(t*items.length),items.length-1);
    node.style.transform=vertical?'translateY('+(e.clientY-y)+'px)':'translateX('+(e.clientX-x)+'px)';
    [...board.children].forEach((col,k)=>col.classList.toggle('pal-target',k===drag.j&&k!==drag.i));
  };
  function endDrag(commit){
    if(!drag)return;
    const {node,i,j}=drag;drag=null;
    node.classList.remove('pal-drag');node.style.transform='';
    board.querySelector('.pal-target')?.classList.remove('pal-target');
    if(commit)move(i,j);
  }
  board.onpointerup=()=>{cancelHold();endDrag(true);};board.onpointercancel=()=>{cancelHold();endDrag(false);};
  panel.addEventListener('keydown',e=>{
    if(e.isComposing||!panel.classList.contains('front'))return;
    if(e.key==='Escape'&&$('.pal-isolated')&&shade.hidden){
      e.preventDefault();e.stopPropagation();$('.pal-isolated').classList.remove('pal-isolated');return;
    }
    if(e.key==='Escape'&&(!shade.hidden||root.classList.contains('pal-zen')||drag)){
      e.preventDefault();e.stopPropagation();endDrag(false);close();root.classList.remove('pal-zen');return;
    }
    if(!shade.hidden||e.target.closest('.st-return'))return;
    if(e.target.closest('input,textarea,select,.pal-dropdown'))return;
    if(e.target.closest('[data-cmd=move]')&&e.key.startsWith('Arrow')){
      e.preventDefault();const i=+e.target.closest('[data-index]').dataset.index;
      const j=i+(['ArrowRight','ArrowDown'].includes(e.key)?1:-1);
      move(i,j);board.children[j]?.querySelector('[data-cmd=move]').focus();return;
    }
    if(e.code==='Space'&&!e.target.closest('.window-bar')){
      e.preventDefault();if(!e.repeat)run('generate');return;
    }
    if(e.metaKey||e.ctrlKey){
      const cmd=({KeyZ:e.shiftKey||e.altKey?'redo':'undo',KeyY:'redo',KeyE:'export',KeyS:'save',KeyI:'view',KeyP:'library'})[e.code];
      if(cmd){e.preventDefault();run(cmd);}
    }
  },{signal});
  render();readAddress();persist();
  return {readAddress,destroy(){controller.abort();clearTimeout(toastTimer);}};
}
