import {button, icon} from './ui.js';
import {application,select} from './type-ui.js';
import {catalog,family,weightFor,registerFaces,loadFamily} from './font-library.js';
import {fontChooser,specimen} from './fonts-catalog.js';
import {library,forFace,supportsRussian} from './font-pairs.js';
import {pairRack,pairTray} from './font-tray.js';
import {compactSearch} from './compact-search.js';
import {touchLayout} from './studio-windows.js';
import {connectCaseTabs} from '../liquid-flow.js';

const papers=[
  ['Сирень','#e6e1ff','#302153'],['Бумага','#fffdf8','#2e241d'],['Лёд','#dcf2f8','#112c42'],
  ['Лимон','#fff3b7','#412412'],['Коралл','#ff644d','#2d1414'],['Ночь','#1c1c25','#f5efff']
];
const examples={
  details:'Дд Жж Лл Фф Цц Щщ Ыы Ъъ Ээ Юю Яя Ёё Йй',
  letters:'А Б В Г Д Е Ё Ж З И Й К Л М Н О П Р С Т У Ф Х Ц Ч Ш Щ Ъ Ы Ь Э Ю Я\nа б в г д е ё ж з и й к л м н о п р с т у ф х ц ч ш щ ъ ы ь э ю я',
  phrase:'Съешь ещё этих мягких французских булок да выпей чаю.',
  figures:'«Ёлочки» „Лапки“\n№ 0123456789 · 25 %\n?! — – … @ & + #'
};
const savedKey='studio-font-pairs-v1';
const initial=['Белые ночи','Ночью у Невы светло, как днём. На набережной собираются люди, чтобы увидеть, как расходятся пролёты моста и первый корабль проходит между ними.'];
const latinExample=['White nights','The night is as bright as day. People gather by the river to watch the bridges rise and the first ship sail through.'];
const limit=(n,min,max)=>Math.max(min,Math.min(n,max));

function slider(id,label,min,max,value,step=1) {
  return '<label class="ft-range"><span>'+label+'</span>'+
    '<input aria-label="'+label+'" name="'+id+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"><output></output></label>';
}
function inspector(i) {
  const title=i?'Текст':'Заголовок';
  return '<section class="ft-face" data-slot="'+i+'"><div class="ty-row"><strong>'+title+'</strong><span class="st-gap"></span>'+
    button('hold'+i,'Закрепить при подборе','unlock')+'</div>'+
    '<button type="button" class="ft-face-picker" name="face'+i+'" aria-haspopup="listbox" aria-expanded="false"><span></span></button>'+
    '<p class="ft-face-note" role="status"></p>'+
    '<div class="ft-tuning">'+slider('size'+i,'Размер',i?12:20,i?52:144,20)+
    slider('weight'+i,'Насыщенность',100,900,400,50)+'</div></section>';
}
function editor(i,label) {
  return '<div class="ft-edit ft-style'+i+'"><textarea rows="1" spellcheck="false" autocorrect="off" autocomplete="off" aria-label="'+label+'" placeholder="'+label+'"></textarea></div>';
}
// The specimen stays in place. These two shortcuts open the same chooser
// as the controls in the settings sheet, with their own focus return point.
function mobileActions(){
  const faces=[0,1].map(i=>'<button type="button" class="ft-quick" data-choose="'+i+'" aria-haspopup="dialog" aria-expanded="false">'+
    '<small></small><span></span></button>').join('');
  return '<div class="ft-mobile"><div class="ft-current">'+faces+'</div>'+
    '<div class="ft-tools">'+button('catalog','Открыть каталог пар','grid','Каталог пар')+
    button('shuffle','Подобрать другую пару','generate','Подобрать пару','st-primary')+'</div></div>';
}

export function mount(stage) {
  registerFaces();
  const ui=application(stage,'ty-fonts',
    '<div class="ty-bar ft-bar"><div class="case-tabs ft-switch" role="tablist" aria-label="Режим примерки">'+
      '<button type="button" role="tab" data-cmd="pair">Пары</button><button type="button" role="tab" data-cmd="compare">Кириллица</button>'+
    '</div><span class="st-gap"></span>'+
    button('saved','Избранные пары','heart','Избранное')+
    button('settings','Настройки шрифтов','tune')+button('pick','Подобрать другую пару','generate','Подобрать пару','st-primary')+'</div>'+
    '<div class="ft-workspace"><div class="ft-stage">'+
      '<section class="ft-paper"><div class="ty-row ft-caption">'+
        button('edit','Изменить свой текст',null,'Свой текст')+'<span class="st-gap"></span>'+
        button('like','Добавить в избранное','heart')+'</div>'+
        '<div class="ft-article">'+editor(0,'Заголовок')+editor(1,'Основной текст')+'</div>'+
        '<div class="ft-comparison" hidden><div class="ty-row ft-options">'+
          select('example','Текст для сравнения',[['details','Сложные буквы'],['letters','Весь алфавит'],['phrase','Панграмма'],['figures','Числа и знаки'],['own','Свой текст']],'details')+
          slider('compareSize','Размер',16,112,42)+slider('compareWeight','Насыщенность',400,700,400,50)+'</div>'+
          '<div class="ft-samples">'+[0,1].map(i=>'<div class="ft-sample ft-style'+i+'"><strong></strong><div lang="ru"></div></div>').join('')+'</div>'+
        '</div></section>'+
      pairRack()+
    '</div><aside class="ft-controls" aria-label="Настройки пары">'+inspector(0)+inspector(1)+
      '<div class="ft-swatches"><strong>Фон</strong><div class="ty-row">'+papers.map(([title,bg,ink],i)=>
        '<button style="--swatch:'+bg+';color:'+ink+'" title="'+title+'" aria-label="'+title+'" data-paper="'+i+'">'+icon('check')+'</button>').join('')+'</div></div>'+
      '<div class="ft-actions">'+button('swap','Поменять шрифты местами',null,'Поменять местами')+
        button('reset','Сбросить настройки','reset','Сбросить')+
        button('copy','Скопировать названия и параметры','copy','Скопировать')+'</div></aside></div>'+mobileActions());
  const {root,q,modal,toast}=ui;
  const btn=id=>q('[data-cmd="'+id+'"]'), field=name=>q('[name="'+name+'"]');
  const editors=[q('.ft-edit.ft-style0 textarea'),q('.ft-edit.ft-style1 textarea')];
  btn('swap').insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h16l-4-4M20 16H4l4 4"/></svg>');
  const mobile=()=>stage.clientWidth<670 || (touchLayout.matches && stage.clientHeight<420);
  const sizes=()=>mobile()?[40,16]:[Math.round(limit((stage.clientWidth-300)/12.5,42,76)),stage.clientHeight<520?16:19];
  const slots=[0,1], locks=[false,false];
  let page=0, compare=false, demo=true, pairSnapshot=null;
  let anchor=null;
  let faces, weights, fontSizes, saved=[], compareText='';
  try{
    const records=JSON.parse(localStorage.getItem(savedKey)||'[]');
    saved=records.filter(r=>[r?.faces,r?.sizes,r?.weights].every(v=>Array.isArray(v)&&v.length===2) &&
      slots.every(i=>catalog.has(r.faces[i]) && Number.isFinite(r.sizes[i]) && Number.isFinite(r.weights[i])) &&
      Number.isInteger(r.paper) && papers[r.paper]);
  }catch{}

  const favorite=(names=faces)=>saved.findIndex(r=>r.faces.every((name,i)=>name===names[i]));
  function save() {
    try{localStorage.setItem(savedKey,JSON.stringify(saved))}
    catch{toast('Избранное доступно до закрытия окна')}
    syncHeart();
    tray.syncFavorites();
  }
  function toggleFavorite(pair,fixed=null){
    const idx=favorite(pair.faces);
    if(idx===-1){
      // A catalog heart saves that card without changing the open specimen.
      const current=pair.faces.every((name,i)=>name===faces[i]);
      const values=pair.weights.map((value,i)=>current||fixed===i?weights[i]:value);
      saved.unshift({faces:pair.faces.slice(),weights:values,sizes:fontSizes.slice(),paper:page});
    }else saved.splice(idx,1);
    if(!q('.ft-catalog-sheet'))toast(idx===-1?'Пара в избранном':'Пара удалена из избранного');
    save();
  }
  function syncHeart(){
    const active=favorite()!==-1;
    const label=active?'Убрать из избранного':'Добавить в избранное';
    btn('like').setAttribute('aria-pressed',String(active));
    btn('like').setAttribute('aria-label',label);
    btn('like').title=label;
  }
  function setText(values) {
    editors.forEach((field,i)=>field.value=values[i]);
    syncText();
  }
  const pending=[null,null];
  const comparisonWeight=i=>weightFor(faces[i],+field('compareWeight').value);
  function showFace(i,text,weight){
    const name=faces[i],info=catalog.get(name),note=q('[data-slot="'+i+'"] .ft-face-note');
    const missing=!info.cyrillic && /[А-Яа-яЁё]/.test(text);
    const message=missing?'Нет кириллицы. '+(info.latin?'Попробуйте латиницу.':'Выберите другой шрифт.'):
      !!specimen(name) && /[a-z]/i.test(text)?'В этом шрифте нет латиницы.':'';
    if(info.bundled){
      pending[i]=null;
      note.replaceChildren();
      return;
    }
    const key=[name,weight,text];
    if(pending[i]?.every((v,k)=>v===key[k]))return;
    pending[i]=key;
    note.textContent='Загрузка шрифта…';
    loadFamily(name,weight,text+(info.latin?'Aa':'')).then(()=>{
      if(pending[i]!==key)return;
      note.textContent=message;
      if(missing && info.latin){
        const sample=document.createElement('span');
        sample.style.font=weight+' 22px '+family(name);
        sample.textContent='Aa';
        note.prepend(sample);
      }
    }).catch(()=>{
      if(pending[i]!==key)return;
      note.textContent='Шрифт не загрузился.';
      const retry=document.createElement('button');
      retry.type='button';
      retry.textContent='Повторить';
      retry.onclick=()=>{
        // Both downloads may have failed during the same interruption.
        for(const slot of slots){
          if(q('[data-slot="'+slot+'"] .ft-face-note button'))pending[slot]=null;
        }
        render();
        tray.retry();
      };
      note.append(retry);
    });
  }
  function syncText(){
    for(const node of editors)node.parentElement.dataset.text=node.value || node.placeholder;
    if(compare)renderSample();
    else if(faces)for(const i of slots)showFace(i,editors[i].value,weights[i]);
  }
  function renderSample(){
    const str=examples[field('example').value]??(compareText || editors[1].value || editors[0].value);
    for(const i of slots){
      const sample=q('.ft-sample.ft-style'+i);
      const weight=comparisonWeight(i);
      showFace(i,str,weight);
      const unsupported=!catalog.get(faces[i]).cyrillic && /[А-Яа-яЁё]/.test(str);
      sample.querySelector('strong').textContent=faces[i]+(weight===+field('compareWeight').value?'':' · '+weight);
      const block=sample.querySelector('div');
      block.classList.toggle('ft-unsupported',unsupported);
      sample.style.setProperty('--compareWeight',weight);
      if(unsupported){
        block.classList.remove('ft-glyphs');
        block.textContent='У этого шрифта нет кириллицы. Включите фильтр «Кириллица» при выборе шрифта.';
        continue;
      }
      const detail=field('example').value==='details';
      block.classList.toggle('ft-glyphs',detail);
      if(detail){
        // Keep corresponding glyphs on the same row for faces of different widths.
        block.replaceChildren(...str.split(' ').map((word,i)=>{
          const span=document.createElement('span');
          span.textContent=(i?' ':'')+word;
          return span;
        }));
      }else block.textContent=str;
    }
  }
  function scale(input,value,display=value){
    input.value=String(value);
    const unit=input.name.toLowerCase().includes('size')?' px':'';
    input.style.setProperty('--pos',(input.value-input.min)/(input.max-input.min||1)*100+'%');
    input.nextElementSibling.textContent=display+unit;
    input.setAttribute('aria-valuetext',display+unit);
  }
  function render() {
    if(demo && !compare){
      const copy=supportsRussian(faces)?initial:latinExample;
      editors.forEach((field,i)=>{
        const value=specimen(faces[i]) || copy[i];
        if(field.value!==value){field.value=value;field.parentElement.dataset.text=value}
      });
    }
    const paper=q('.ft-paper');
    paper.style.setProperty('--stock',papers[page][1]);
    paper.style.setProperty('--ink',papers[page][2]);
    for(const node of root.querySelectorAll('[data-paper]'))node.setAttribute('aria-pressed',String(+node.dataset.paper===page));
    root.classList.toggle('ft-compare',compare);
    q('.ft-comparison').hidden=!compare;
    q('.ft-article').hidden=compare;
    for(const mode of ['pair','compare']){
      const active=compare===(mode==='compare');
      btn(mode).setAttribute('aria-selected',String(active));
      btn(mode).tabIndex=active?0:-1;
    }
    btn('shuffle').disabled=btn('pick').disabled=locks.every(Boolean);
    for(const i of slots){
      const info=catalog.get(faces[i]), input=field('weight'+i);
      input.min=info.variable?info.weights[0]:0;
      input.max=info.variable?info.weights[1]:info.weights.length-1;
      input.step=info.bundled?50:1;
      input.disabled=input.min===input.max;
      weights[i]=weightFor(faces[i],Math.round(weights[i]/input.step)*input.step);
      scale(input,info.variable?weights[i]:info.weights.indexOf(weights[i]),weights[i]);
      scale(field('size'+i),fontSizes[i]);
      root.style.setProperty('--face'+i,family(faces[i]));
      root.style.setProperty('--size'+i,fontSizes[i]+'px');
      root.style.setProperty('--weight'+i,weights[i]);
      const trigger=field('face'+i), label=compare?'Шрифт '+(i+1):i?'Текст':'Заголовок';
      const quick=q('[data-choose="'+i+'"]');
      const size=compare?field('compareSize').value:fontSizes[i];
      quick.firstElementChild.textContent=label+' · '+size+' px';
      quick.querySelector('span').textContent=quick.value=faces[i];
      quick.setAttribute('aria-label',label+' · '+faces[i]+'. Выбрать шрифт');
      quick.classList.toggle('ft-locked',locks[i]);
      trigger.value=faces[i];
      trigger.firstElementChild.textContent=faces[i];
      trigger.setAttribute('aria-label',label+' · '+faces[i]+'. Выбрать шрифт Google Fonts');
      q('[data-slot="'+i+'"] strong').textContent=label;
      if(!compare)showFace(i,editors[i].value,weights[i]);
      const lock=btn('hold'+i);
      lock.innerHTML=icon(locks[i]?'lock':'unlock');
      lock.setAttribute('aria-pressed',String(locks[i]));
      lock.title=(locks[i]?'Открепить ':'Закрепить при подборе · ')+faces[i];
      lock.setAttribute('aria-label',lock.title);
    }
    for(const key of ['compareSize','compareWeight']){
      const el=field(key);
      scale(el,el.value);
      root.style.setProperty('--'+key,el.value+(key==='compareSize'?'px':''));
    }
    tray.sync(faces);
    root.classList.toggle('ft-wide-letter',faces.some(name=>['Unbounded','Comfortaa','Montserrat','Shantell Sans','Raleway'].includes(name)));
    if(compare)renderSample();
    syncHeart();
  }
  function applyPair(pair,keep=null){
    for(const i of slots){
      if(i===keep)continue;
      faces[i]=pair.faces[i];
      weights[i]=pair.weights[i];
    }
  }
  const tray=pairTray(ui,(pair,fixed)=>{
    if(compare && !pair.cyrillic)return;
    applyPair(pair,fixed);
    anchor=fixed;
    render();
    q('.ft-catalog-sheet')?.dismiss();
  },()=>{anchor=null},{has:names=>favorite(names)!==-1,toggle:toggleFavorite});
  function reset(){
    locks.fill(false);
    faces=[]; weights=[]; fontSizes=sizes();
    page=0;
    field('compareSize').value=mobile()?26:stage.clientHeight<610?26:32;
    field('compareWeight').value=400;
    applyPair(library[0]);
    anchor=null;
    tray.reset(faces,compare);
    render();
  }
  function changeFace(i,name){
    if(compare && !catalog.get(name).cyrillic)return;
    faces[i]=name;
    weights[i]=weightFor(name,weights[i]);
    anchor=compare?null:i;
    // In comparison mode each font can be changed independently. In Pairs,
    // a locked partner keeps its font, while an unlocked one follows the edit.
    if(!compare && !locks[1-i]){
      const best=forFace(name,i)[0];
      if(best)applyPair(best);
    }
    tray.reset(faces,compare,anchor);
    render();
  }
  function switchMode(next){
    if(next===compare)return;
    closeChooser();
    if(next){
      pairSnapshot={faces:faces.slice(),weights:weights.slice(),locks:locks.slice(),anchor};
      if(!supportsRussian(faces)){
        const valid=slots.find(i=>catalog.get(faces[i]).cyrillic);
        if(valid===undefined)applyPair(library[0]);
        else applyPair(forFace(faces[valid],valid,true)[0],valid);
        toast('Для сравнения выбраны шрифты с кириллицей');
      }
      anchor=null;
    }else{
      ({faces,weights,anchor}=pairSnapshot);
      locks.splice(0,2,...pairSnapshot.locks);
      pairSnapshot=null;
    }
    compare=next;
    tray.reset(faces,compare,anchor);
    render();
  }
  for(const i of slots){
    field('size'+i).oninput=e=>{fontSizes[i]=+e.target.value;render()};
    field('weight'+i).oninput=e=>{
      const info=catalog.get(faces[i]);
      weights[i]=info.variable?+e.target.value:info.weights[+e.target.value];
      render();
    };
    editors[i].oninput=()=>{demo=false;syncText()};
    btn('hold'+i).onclick=()=>{locks[i]=!locks[i];render()};
  }
  btn('pick').onclick=()=>{
    if(locks.every(Boolean))return;
    const fixed=locks.includes(true)?locks.indexOf(true):null;
    const russian=compare || /[А-Яа-яЁё]/.test(editors.map(el=>el.value).join(''));
    const source=fixed===null?library:forFace(faces[fixed],fixed,compare);
    const available=source.filter(p=>
      (p.cyrillic || (!compare && (!russian || (fixed!==null && !catalog.get(faces[fixed]).cyrillic)))) &&
      p.faces.some((face,i)=>face!==faces[i]));
    const offline=available.filter(p=>p.local);
    const options=!navigator.onLine && offline.length?offline:available;
    if(!options.length)return;
    const pair=options[Math.floor(Math.random()*options.length)];
    applyPair(pair,fixed);
    anchor=fixed;
    tray.reset(faces,compare,anchor,pair);
    render();
  };
  btn('shuffle').onclick=()=>btn('pick').click();

  // Move the existing controls so that live values, locks, filters and
  // image/font observers always belong to one specimen.
  function openPanel(title,type,nodes){
    const sheet=modal(title,'',true);
    sheet.classList.add(type);
    const inside=sheet.querySelector('.ty-inside');
    const slots=nodes.map(node=>{
      const slot=document.createComment('settings');
      node.replaceWith(slot);
      inside.append(node);
      return slot;
    });
    sheet.addEventListener('st-dismiss',()=>nodes.forEach((node,i)=>slots[i].replaceWith(node)),{once:true});
    return sheet;
  }
  btn('settings').onclick=()=>{
    const ranges=compare?[...q('.ft-options').querySelectorAll('.ft-range')]:[];
    const controls=q('.ft-controls'), actions=q('.ft-actions'), copy=btn('copy');
    const sheet=openPanel('Настройки шрифтов','ft-settings-sheet',[...ranges,controls]);
    // Keep actions outside the scrolling settings, even on short screens.
    sheet.append(actions);
    actions.classList.add('st-sheet-actions');
    copy.classList.add('st-primary');
    sheet.addEventListener('st-dismiss',()=>{
      controls.append(actions);
      actions.classList.remove('st-sheet-actions');
      copy.classList.remove('st-primary');
    },{once:true});
  };
  btn('catalog').onclick=()=>{
    const rack=q('.ft-rack');
    const sheet=openPanel('Каталог пар','ft-catalog-sheet',[rack]);
    const head=rack.querySelector('.ft-rack-head');
    compactSearch(head,head.querySelector('input'));
    tray.openCatalog(sheet);
  };
  const closeChooser=fontChooser(root,changeFace);
  const disconnectTabs=connectCaseTabs(q('.ft-switch'),tab=>switchMode(tab.dataset.cmd==='compare'));
  // Keep the same picker and its keyboard position when switching layouts.
  const options=q('.ft-options'), example=field('example');
  function placeOptions(){
    q(touchLayout.matches?'.ft-caption':'.ft-comparison').prepend(options);
  }
  placeOptions();
  touchLayout.addEventListener('change',placeOptions);
  field('compareSize').oninput=field('compareWeight').oninput=render;
  let appliedExample=example.value;
  example.onchange=()=>{
    if(touchLayout.matches && example.value==='own'){
      // Keep the current sample until the user applies the edited text.
      example.value=appliedExample;
      editText();
      return;
    }
    appliedExample=example.value;
    if(compare)renderSample();
  };
  btn('reset').onclick=reset;
  btn('swap').onclick=()=>{
    faces.reverse();
    locks.reverse();
    anchor=null;
    tray.reset(faces,compare);
    render();
  };
  q('.ft-swatches').onclick=e=>{
    const node=e.target.closest('[data-paper]');
    if(node){page=+node.dataset.paper;render()}
  };
  btn('like').onclick=()=>toggleFavorite({faces,weights});
  btn('saved').onclick=()=>{
    const sheet=modal('Избранные пары','<div class="ft-favorites"></div>');
    const list=sheet.querySelector('.ft-favorites');
    function show(){
      list.replaceChildren();
      if(!saved.length){
        list.innerHTML='<div class="folder-empty" role="status">'+
          '<div class="ft-empty-art" aria-hidden="true"><img src="/assets/desktop/icons/glass-fonts.svg" alt="">'+icon('heart')+'</div>'+
          '<strong>Пока нет избранных пар</strong><p>Нажмите на сердце у образца или в каталоге, чтобы сохранить пару.</p></div>';
        return;
      }
      saved.forEach((r,i)=>{
        const row=document.createElement('div');
        row.className='ty-row';
        const choose=document.createElement('button');
        choose.textContent=r.faces.join(' + ');
        if(compare && !supportsRussian(r.faces)){
          choose.disabled=true;
          choose.textContent+=' · Нет кириллицы';
        }
        choose.onclick=()=>{
          faces=r.faces.slice();
          weights=r.weights.slice();
          fontSizes=r.sizes.slice();
          page=r.paper;
          sheet.dismiss();
          anchor=null;
          tray.reset(faces,compare,null,library.find(p=>p.faces.every((name,i)=>name===faces[i])));
          render();
        };
        row.innerHTML=button('remove','Убрать из избранного','heart');
        row.lastElementChild.onclick=()=>{
          saved.splice(i,1);save();show();
          // Rebuilding the list removes the focused row. Escape must still
          // reach this panel, even when the last favorite has been deleted.
          const next=list.querySelectorAll('[data-cmd=remove]')[Math.min(i,saved.length-1)];
          (next || sheet.querySelector('.sheet-close,.lights .red')).focus({preventScroll:true});
        };
        row.prepend(choose);
        list.append(row);
      });
    }
    show();
  };
  btn('copy').onclick=()=>ui.copy(faces.map((face,i)=>
    (compare?'Шрифт '+(i+1):i?'Текст':'Заголовок')+' — '+face+', '+
    (compare?field('compareSize').value:fontSizes[i])+' px, '+(compare?comparisonWeight(i):weights[i])).join('\n'));
  btn('edit').onclick=editText;
  function editText(){
    const editingCompare=compare;
    const sheet=modal('Свой текст',(editingCompare?'':'<label>Заголовок<textarea rows="2"></textarea></label>')+
      '<label>Текст<textarea rows="6"></textarea></label><div class="ty-row ft-end">'+
      button('default','Сбросить текст к примеру','reset','Пример')+'<span class="st-gap"></span>'+
      button('show','Применить текст',null,'Применить','st-primary')+'</div>',true);
    const fields=[...sheet.querySelectorAll('textarea')];
    const fill=values=>fields.forEach((el,i)=>el.value=values[i]);
    fill(editingCompare?[compareText || editors[1].value]:editors.map(el=>el.value));
    if(!sheet.open){fields[0].focus();fields[0].select()}
    sheet.querySelector('[data-cmd=default]').onclick=()=>fill(editingCompare?[examples.phrase]:initial);
    sheet.querySelector('[data-cmd=show]').onclick=()=>{
      if(editingCompare){
        compareText=fields[0].value;
        appliedExample=example.value='own';
        example.dispatchEvent(new Event('input',{bubbles:true}));
        renderSample();
      }else{
        const values=fields.map(el=>el.value);
        demo=values.every((value,i)=>value===initial[i]);
        setText(values);
        render();
      }
      sheet.dismiss();
    };
  }
  reset();
  return {destroy(){touchLayout.removeEventListener('change',placeOptions);tray.destroy();closeChooser();disconnectTabs();ui.destroy()}};
}
