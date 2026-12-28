import {compactSearch} from './compact-search.js';
import {contrast,generate,ink,methods,simulate} from './color.js';
import {lab,lch,blend,dist} from './spaces.js';
import {swatches} from './names.js';
import {rangeProgress,button as btn,action,dialogActions,strip,options} from './ui.js';
import {paletteScale} from './controls.js';

const select=(name,colors)=>'<div class="pal-field">'+name+'<select aria-label="'+name+'">'+options(colors)+'</select></div>';
const weights=[50,100,200,300,400,500,600,700,800,900,950];

export function workshop({items,method,dialog,change,close,copy,check,toast,replace,menu,librarySets}){
  const colors=items.map(x=>x.c);
  function variations(){
    if(items.every(x=>x.lock))return toast('Разблокируйте хотя бы один цвет');
    const el=dialog('Варианты палитры',strip(colors)+'<div class="st-row"><p>Закреплённые цвета останутся на месте.</p><i class="st-gap"></i>'+
      btn('shuffle','Другие сочетания','generate','Ещё варианты')+'</div><div class="pal-variants"></div>',true);
    const list=el.lastElementChild;
    function paint(){
      const modes=[method,...[0,17,7,8,1,3,14,15,16,12,24,21,22,25,26].filter(i=>i!==method).slice(0,11)];
      const results=modes.map(i=>generate(items,i,librarySets));
      list.innerHTML=results.map((a,i)=>'<button data-variant="'+i+'">'+strip(a)+methods[modes[i]]+'</button>').join('');
      list.onclick=e=>{
        const node=e.target.closest('button');
        if(!node)return;
        const chosen=results[node.dataset.variant];
        close();change(items.map((item,k)=>({...item,c:chosen[k]})));
      };
    }
    el.querySelector('[data-cmd=shuffle]').onclick=paint;paint();
  }
  function matrix(){
    const el=dialog('Контраст всех пар','<p>Строка задаёт цвет текста, столбец — фон. Выберите пару для проверки. Для обычного текста AA начинается с 4,5, AAA — с 7.</p>'+
      '<div class="pal-matrix" style="--n:'+colors.length+'"><i></i>'+
      colors.map(c=>'<i style="background:'+c+'" title="'+c+'"></i>').join('')+
      colors.map((fg,i)=>'<i style="background:'+fg+'" title="'+fg+'"></i>'+colors.map((bg,j)=>{
        const score=contrast(fg,bg);
        return i===j?'<span>·</span>':'<button data-row="'+i+'" data-col="'+j+'" title="'+fg+' на '+bg+'" style="background:'+bg+';color:'+ink(bg)+'">'+
          (Math.floor(score*100)/100).toFixed(2)+'<small>'+(score>=7?'AAA':score>=4.5?'AA':'—')+'</small></button>';
      }).join('')).join('')+'</div>',true);
    el.onclick=e=>{
      const b=e.target.closest('[data-row]');if(b)check(+b.dataset.row,+b.dataset.col);
    };
  }
  function scale(){
    const el=dialog('Шкала оттенков','<div class="st-row pal-setting">'+select('Исходный цвет',colors)+select('Код шкалы',['CSS','Tailwind','JSON'])+
      '</div><div class="pal-scale"></div><p>11 ступеней светлоты в OKLCH. Нажмите на оттенок, чтобы скопировать HEX.</p>'+
      dialogActions(action('copyScale','Скопировать шкалу')));
    const [base,format]=el.querySelectorAll('select');
    let shades;
    function paint(){
      shades=paletteScale(lch(colors[base.value]).slice(1));
      el.querySelector('.pal-scale').innerHTML=shades.map((c,i)=>'<button style="background:'+c+';color:'+ink(c)+'" data-hex="'+c+'">'+weights[i]+'<span>'+c+'</span></button>').join('');
    }
    base.onchange=paint;paint();
    el.querySelector('.pal-scale').onclick=e=>{const b=e.target.closest('button');if(b)copy(b.dataset.hex);};
    el.querySelector('[data-cmd=copyScale]').onclick=()=>{
      const declarations=shades.map((c,i)=>'  --color-brand-'+weights[i]+': '+c+';').join('\n');
      copy(+format.value===2?JSON.stringify(Object.fromEntries(weights.map((w,i)=>[w,shades[i]])),null,2):
        (+format.value?'@theme':':root')+' {\n'+declarations+'\n}');
    };
  }
  function dictionary(){
    const el=dialog('Словарь цветов','<div class="pal-filter"><input type="search" aria-label="Поиск цвета" placeholder="Название или HEX">'+select('Заменить цвет',colors)+'</div>'+
      '<p>Ближайшие к выбранному цвету показаны первыми. Нажмите на образец для замены.</p><div class="pal-words"></div>',true);
    const search=el.querySelector('input'),dest=el.querySelector('select'),list=el.lastElementChild;
    compactSearch(el.querySelector('.pal-filter'),search);
    function paint(){
      const point=lab(colors[dest.value]),q=search.value.toLowerCase().trim();
      list.innerHTML=swatches.filter(s=>(s.c+' '+s.name).toLowerCase().includes(q))
        .sort((a,b)=>dist(point,a.point)-dist(point,b.point)).map(({c,name})=>'<button data-hex="'+c+'"><i style="background:'+c+'"></i><span>'+name+'<small>'+c+'</small></span></button>').join('')||'<p>Совпадений нет</p>';
    }
    search.oninput=dest.onchange=paint;paint();
    list.onclick=e=>{const b=e.target.closest('button');if(b){close();replace(+dest.value,b.dataset.hex);}};
  }
  function transition(before=1){
    const limit=10-items.length;
    if(limit<=0)return toast('В палитре уже 10 цветов');
    const el=dialog('Вставить переход','<div class="st-row pal-setting">'+select('Между цветами',colors.slice(1).map((c,i)=>colors[i]+' → '+c))+
      '</div><div class="pal-ramp"></div><label class="pal-range">Новые оттенки<input aria-label="Количество промежуточных цветов" type="range" min="1" max="'+limit+'" value="'+Math.min(3,limit)+'"><output></output></label>'+
      '<div class="pal-ramp-all"></div>'+dialogActions(action('applyRamp','Добавить')));
    const range=el.querySelector('input'),pair=el.querySelector('select'),apply=el.querySelector('[data-cmd=applyRamp]');
    let next;
    function paint(){
      rangeProgress(range);
      const at=+pair.value+1,n=+range.value;
      const steps=Array.from({length:n},(_,k)=>({c:blend(colors[at-1],colors[at],(k+1)/(n+1)),lock:false}));
      next=[...items.slice(0,at),...steps,...items.slice(at)];
      el.querySelector('output').value=n;
      const segment=[items[at-1],...steps,items[at]];
      el.querySelector('.pal-ramp').innerHTML=strip(segment.map(x=>x.c));
      el.querySelector('.pal-ramp-all').innerHTML=strip(next.map(x=>x.c));
      el.querySelectorAll('.pal-ramp .st-strip i').forEach((node,i)=>{
        const c=segment[i].c;
        node.title=c;node.style.color=ink(c);
        if(i>0&&i<segment.length-1)node.textContent='+';
      });
      const duplicates=new Set(segment.map(v=>v.c)).size!==segment.length;
      apply.disabled=duplicates;
      const text=duplicates?'Выберите более разные цвета':'Добавить '+n+(n===1?' оттенок':n<5?' оттенка':' оттенков');
      apply.querySelector('span').textContent=text;apply.title=text;apply.setAttribute('aria-label',text);
    }
    pair.value=String(before-1);range.disabled=limit===1;
    menu.enhance(el);
    range.oninput=pair.onchange=paint;paint();
    apply.onclick=()=>{close();change(next);};
  }
  function blind(){
    const modes=['Протанопия','Дейтеранопия','Тританопия','Ахроматопсия','Протаномалия','Дейтераномалия','Тританомалия','Ахроматомалия'];
    dialog('Цветовосприятие','<p>Приближённая симуляция. Исходная палитра остаётся без изменений.</p>'+strip(colors)+
      '<div class="pal-variants">'+modes.map((name,i)=>'<div>'+strip(colors.map(c=>i<4?simulate(c,i):blend(c,simulate(c,i-4),.6)))+name+'</div>').join('')+'</div>',true);
  }
  return {matrix,scale,variations,dictionary,transition,blind};
}
