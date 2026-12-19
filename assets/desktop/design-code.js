function shuffle(items) {
  const result=items.slice();
  for(let i=result.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}

function add(parent,tag,name,text='') {
  const node=document.createElement(tag);
  node.className='dpc-'+name;
  if(tag==='button')node.type='button';
  node.textContent=text;
  parent.append(node);
  return node;
}

function mark(button,state) {
  button.dataset.result=state;
  const labels={correct:'Верно',wrong:'Неверно',missed:'Пропущено'};
  button.setAttribute('aria-label',(button.getAttribute('aria-label')||button.textContent)+'. '+labels[state]);
  const badge=add(button,'i','badge',{correct:'✓',wrong:'×',missed:'+'}[state]);
  badge.setAttribute('aria-hidden','true');
}

// Only one tab stop per grid. Moving by rendered rows also works after a resize.
function keyboard(buttons,listen) {
  const arrows=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
  function activate(button){
    for(const item of buttons)item.tabIndex=item===button?0:-1;
  }
  activate(buttons[0]);
  for(const [index,button] of buttons.entries()){
    listen(button,'focus',()=>activate(button));
    listen(button,'keydown',event=>{
      if(!arrows.includes(event.key)||event.metaKey||event.ctrlKey||event.altKey)return;
      event.preventDefault();
      event.stopPropagation();
      const direction=event.key==='ArrowLeft'||event.key==='ArrowUp'?-1:1;
      let next=(index+direction+buttons.length)%buttons.length;
      if(event.key==='ArrowUp'||event.key==='ArrowDown'){
        const rows=[...new Set(buttons.map(b=>b.offsetTop))];
        if(rows.length>1){
          const y=rows[(rows.indexOf(button.offsetTop)+direction+rows.length)%rows.length];
          const distance=b=>Math.abs(b.offsetLeft+b.offsetWidth/2-button.offsetLeft-button.offsetWidth/2);
          const target=buttons.filter(b=>b.offsetTop===y).sort((a,b)=>distance(a)-distance(b))[0];
          next=buttons.indexOf(target);
        }
      }
      buttons[next].focus({preventScroll:true});
    });
  }
  return buttons[0];
}

const pick=items=>items[Math.floor(Math.random()*items.length)];
const plain=(node,value)=>{node.textContent=value;};
const snippet=(node,value)=>add(node,'code','rule',value);

function announce(ctx,title,task,hint,code=false){
  ctx.heading.textContent=title;
  ctx.detail.replaceChildren();
  (code?snippet:plain)(ctx.detail,task);
  ctx.hint?.(hint);
}

function choose(ctx,host,options,answer,explain,draw,onPick){
  const {info,listen,finish,submit}=ctx;
  let current;
  const order=shuffle(options);
  const buttons=order.map((value,index)=>{
    const button=add(host,'button','answer');
    button.setAttribute('aria-pressed','false');
    draw(button,value,index);
    listen(button,'click',()=>{
      current=value;
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      info.textContent='Выбран вариант '+(index+1);
      onPick?.(value);
    });
    return button;
  });
  const buttonFor=value=>buttons[order.indexOf(value)];
  function check(){
    if(current===undefined){info.textContent='Сначала выбери вариант';return;}
    buttons.forEach(b=>{b.disabled=true;});
    mark(buttonFor(answer),'correct');
    if(current!==answer)mark(buttonFor(current),'wrong');
    finish(current===answer?100:0,explain);
  }
  info.textContent='Выбери один вариант';
  listen(host,'keydown',event=>{
    if(event.metaKey||event.ctrlKey||event.altKey||event.repeat)return;
    const button=buttons[Number(event.key)-1];
    if(!button)return;
    event.preventDefault();
    button.focus({preventScroll:true});
    button.click();
  });
  submit(check);
  return keyboard(buttons,listen);
}

const styles=[
  ['Длина полосы','width','36px|60px|84px|108px','Вся шкала занимает 120 px. Один шаг сетки равен 12 px.','Ширина отсчитывается от левого края'],
  ['Высота столбца','height','12px|24px|48px|60px','Шкала высотой 72 px разбита на шесть отрезков.','Высоту покажет число делений'],
  ['Радиус углов','border-radius','0|12.5%|30%|50%','Сравни дугу с половиной стороны. При 50% квадрат превращается в круг.','50% даёт круг, 0 оставляет острый угол'],
  ['Рамка значка','border-width','0|2px|6px|10px','Внешний квадрат не меняется. Рядом показана линия толщиной 2 px.','Рамка растёт внутрь квадрата'],
  ['Прозрачность','opacity','0.2|0.4|0.6|0.8','Слева и справа крайние значения 0 и 1. Сравни с ними яркость средней плашки.','Чем ближе к 1, тем плотнее заливка'],
  ['Смещение тени','box-shadow','8px 8px|-8px 8px|8px -8px|-8px -8px','Первое число сдвигает тень вправо, второе вниз. Минус меняет направление.','Сначала сдвиг по X, затем по Y'],

  ['Внутри слева','padding-left','0|8px|16px|24px','Смотри на расстояние от левого края плашки до белой точки. Шаг сетки 8 px.','Padding сдвигает содержимое внутри'],
  ['Внутри сверху','padding-top','0|8px|16px|24px','Считай клетки по 8 px от верхней кромки плашки до белой точки.','Верхний отступ действует на точку'],
  ['Снаружи слева','margin-left','0|8px|16px|24px','Считай зазор от края рамки до всей цветной плашки. Одна клетка равна 8 px.','Margin двигает всю плашку'],
  ['Снаружи сверху','margin-top','0|8px|16px|24px','Учитывай только зазор над плашкой. Одна клетка равна 8 px.','Внешний отступ виден над плашкой'],
  ['Между плитками','gap','0|4px|8px|12px','Сравни зазор с шириной плитки. Ширина каждой плитки 12 px.','Gap добавляет зазор между плитками'],
  ['Зазор у контура','outline-offset','-4px|0|4px|8px','Контур толщиной 2 px. Отрицательный отступ помещает его внутрь.','Отрицательное значение уводит внутрь'],

  ['Главная ось','flex-direction','row|column|row-reverse|column-reverse','Посмотри, куда идёт ряд от первой плитки к четвёртой.','Reverse меняет начало главной оси'],
  ['Распределение','justify-content','center|space-between|space-around|space-evenly','Сравни внешние поля с промежутками между плитками.','Сравни крайний и внутренний зазоры'],
  ['Высота ряда','align-items','flex-start|center|flex-end|stretch','Проверь, совпадают ли верх, середина или низ плиток. Stretch растягивает их.','Общее правило для поперечной оси'],
  ['Рост плитки 2','flex-grow','0|1|2|4','Все плитки начинали с одной ширины. У соседей flex-grow равен 1.','Распределяется свободное место'],
  ['Порядок плитки 4','order','0|1|2|3','У первых трёх плиток order равен их номеру. При равенстве четвёртая идёт после них.','Одинаковый order сохраняет очерёдность'],
  ['Позиция плитки 3','align-self','flex-start|center|flex-end|stretch','Только третья плитка меняет выравнивание по вертикали.','Align-self задаёт положение одной плитки'],

  ['Сдвиг по X','translateX',[-36,-24,-12,0,12,24,36],'Сдвиг по X со знаком плюс перемещает фигуру вправо.','px'],
  ['Сдвиг по Y','translateY',[-24,-18,-12,-6,0,6,12,18,24],'В CSS положительное направление по Y идёт вниз.','px'],
  ['Угол поворота','rotate',[-90,-60,-45,-30,0,30,45,60,90],'Исходная стрелка смотрит вправо. Положительные углы идут по часовой стрелке.','deg'],
  ['Масштаб','scale',[.5,.65,.8,.9,1,1.1,1.2,1.35,1.5],'При значении 1 размер исходный. Масштаб меняет обе стороны.',''],
  ['Наклон по X','skewX',[-40,-30,-20,-10,0,10,20,30,40],'При положительном наклоне нижняя кромка уходит вправо.','deg'],
  ['Точка вращения','transform-origin',['0% 0%','50% 0%','100% 0%','0% 50%','50% 50%','100% 50%','0% 100%','50% 100%','100% 100%'],'Фигура повёрнута на 36°. Сдвигай опорную точку по узлам сетки, начиная слева сверху.',''],

  ['Две ширины','width','40px|60px|50%|75%','Рамки шириной 80 и 120 px. Постоянная ширина в px не зависит от рамки.','Процент считается от ширины рамки'],
  ['Элемент или корень','width','2em|3em|2rem|3rem','Размер шрифта в первом примере 12 px, во втором 20 px. Rem зависит только от корня страницы.','Em зависит от кегля самого элемента'],
  ['Внутри или снаружи','spacing','padding: 8px|margin: 8px|padding: 0 8px|margin: 0 8px','Смотри, где появился зазор. Снаружи цветной плашки действует margin, внутри padding.','Два значения задают вертикаль и бока'],
  ['Край плашки','stroke','border: 3px solid|outline: 3px solid|border: 6px solid|outline: 6px solid','Включён border-box. Угловые метки показывают отведённый размер. Outline выходит наружу.','Outline не занимает места в блоке'],
  ['Гибкий интервал','space','gap: 8px|gap: 16px|justify-content: space-between|justify-content: space-evenly','В обеих рамках три плитки по 12 px. Проверь, что изменилось у краёв и между плитками.','Gap фиксирован, распределение гибкое'],
  ['Ширина или масштаб','scaleX','width: 50%|width: 75%|transform: scaleX(.5)|transform: scaleX(.75)','Заготовка занимает всю ширину. При scaleX вместе с ней сжимается и круглая метка.','Масштаб сжимает и само содержимое']
];

const describe=(prop,value)=>value.includes(':')?value:prop+': '+value;
function apply(node,prop,value){
  if(value.includes(':'))[prop,value]=value.split(': ');
  node.style.setProperty(prop,value);
}

function sample(parent,prop,value){
  const area=add(parent,'div','sample');
  area.dataset.property=prop;
  const box=add(area,'div','box');
  const tile=add(box,'div','tile');
  if(prop==='opacity'){
    box.prepend(document.createElement('i'));
    box.append(document.createElement('i'));
  }
  if(prop==='gap'){
    add(box,'div','tile');
    add(box,'div','tile');
  }
  if(prop==='box-shadow')value+=' var(--dpc-shadow)';
  apply(prop==='gap'?box:tile,prop,value);
  return area;
}

function flex(parent,prop,value,label){
  const area=add(parent,'div','flex');
  add(area,'span','label',label);
  const line=add(area,'div','line');
  line.dataset.property=prop;
  const blocks=[1,2,3,4].map(n=>add(line,'i','block',String(n)));
  const target={'flex-grow':1,'order':3,'align-self':2}[prop];
  if(prop==='order')blocks.forEach((b,i)=>{b.style.order=String(i+1);});
  const item=target===undefined?line:blocks[target];
  apply(item,prop,value);
  return choice=>apply(item,prop,choice);
}

function pair(parent,prop,value){
  const group=add(parent,'div','pair');
  group.dataset.property=prop;
  for(const [index,width] of [80,120].entries()){
    const em=value.endsWith('em');
    const size=index===0?12:20;
    const pane=add(group,'div','spec');
    const box=add(pane,'div','box');
    box.style.width=width+'px';
    box.style.fontSize=size+'px';
    const tile=add(box,'div','tile');
    if(prop==='space'){
      add(box,'div','tile');
      add(box,'div','tile');
    }
    apply(prop==='space'?box:tile,prop,value);
    add(pane,'span','label',em?'Шрифт '+size+' px':width+' px');
  }
}

function transformTask(ctx,question){
  const {board,info,submit,finish,listen}=ctx;
  const [title,prop,values,hint,unit]=question;
  const origin=prop==='transform-origin';
  const center=Math.floor(values.length/2);
  const target=pick(values.map((_,i)=>i).filter(i=>i!==center));
  const code=i=>origin?values[i]:prop+'('+values[i]+unit+')';
  announce(ctx,title,origin?'Совмести контуры. Поворот задан на 36°':'Совмести стрелку с пунктирным контуром',hint);
  const wrap=add(board,'div','transform');
  const canvas=add(wrap,'div','canvas');
  canvas.dataset.property=prop;
  const guide=add(canvas,'i','guide');
  const object=add(canvas,'i','object');
  const goal=add(canvas,'i','goal');
  guide.setAttribute('aria-hidden','true');
  goal.setAttribute('aria-label','Цель. '+code(target));
  goal.setAttribute('role','img');
  function paint(node,i){
    node.style.transform=origin?'rotate(36deg)':code(i);
    if(origin)node.style.transformOrigin=code(i);
  }
  paint(goal,target);
  const controls=add(wrap,'div','controls');
  const output=add(controls,'output','value');
  const less=add(controls,'button','step','−');
  const input=add(controls,'input','range');
  const more=add(controls,'button','step','+');
  less.setAttribute('aria-label','На шаг назад');
  more.setAttribute('aria-label','На шаг вперёд');
  input.setAttribute('aria-label',title);
  input.type='range';input.min=0;input.max=values.length-1;input.value=center;
  function refresh(){
    const i=Number(input.value);
    paint(object,i);
    output.textContent=code(i);
    input.setAttribute('aria-valuetext',output.textContent);
    less.disabled=i===0;more.disabled=i===values.length-1;
  }
  listen(input,'input',refresh);
  listen(less,'click',()=>{input.stepDown();refresh();});
  listen(more,'click',()=>{input.stepUp();refresh();});
  refresh();
  info.textContent='Подгони по контуру';
  submit(()=>{
    const delta=Math.abs(target-Number(input.value));
    input.disabled=less.disabled=more.disabled=true;
    wrap.dataset.solved=String(delta===0);
    finish(delta?Math.max(0,100-25*delta):100,delta?'Цель — '+code(target):'Контуры совпали!');
  });
  return input;
}

function styleTask(ctx){
  const {round,board}=ctx;
  const question=styles[round];
  const [title,prop,choices,hint,explain]=question;
  if(round>=18 && round<24)return transformTask(ctx,question);
  const values=choices.split('|');
  const answer=pick(values);
  const mode=round<6?'guess':round<12?'illustration':round<18?'flex':'pair';
  const instruction=mode==='illustration'?describe(prop,answer):mode==='pair'?
    (prop==='width'?'Выбери width для обоих примеров':'Какой стиль работает в обоих примерах?'):
    (prop==='box-shadow'?'Выбери смещение тени по X и Y':'Выбери значение '+prop);
  announce(ctx,title,instruction,hint,mode==='illustration');
  const layout=add(board,'div','quiz');
  layout.dataset.mode=mode;
  const preview=add(layout,'div','preview');
  const options=add(layout,'div','choices');
  let render;
  if(mode==='guess')sample(preview,prop,answer);
  if(mode==='pair')pair(preview,prop,answer);
  if(mode==='flex'){
    flex(preview,prop,answer,'Образец');
    render=flex(preview,prop,values.find(v=>v!==answer),'Твой вариант');
  }
  function draw(button,value,index){
    if(mode==='illustration'){
      sample(button,prop,value);
      button.setAttribute('aria-label','Вариант '+(index+1)+' · '+describe(prop,value));
    }else{
      const node=add(button,'code','code',value);
      if(value.includes(': ')){
        const [name,v]=value.split(': ');
        node.replaceChildren(name+':',document.createElement('br'),v);
        button.setAttribute('aria-label',value);
      }
    }
  }
  return choose(ctx,options,values,answer,explain,draw,render);
}

// A space at the left of a line is one visible level of the tree. Each column
// is a real sibling subtree in a detached fragment, never a live link or field.
const trees={
  basics:[['a.hot','button#buy.btn','span.hot','a.btn','p.new','button.hot']],
  states:[['a.btn','button.hot','a.btn.hot','p.new','button.btn.hot','span.hot']],
  data:[['a.new','button[data-state=new]','p[data-state=old]','i.new','a[data-state=new]','b']],
  groups:[['a.hot','button.new','a#buy','span.hot','button.btn.hot','p.new']],
  links:[['nav',' a',' div','  a',' a.hot'],['main',' a',' nav','  span','  a']],
  card:[['div.card',' a',' div','  a','  span'],['div.card',' div','  p','   a',' a']],
  siblings:[['div',' h2',' p',' span',' p'],['div',' p',' h2',' i',' p']],
  chain:[['main',' nav','  a','  div','   a',' a'],['footer',' a',' p','  a',' a']],
  ads:[['a','a.ad','p','a.hot','a.ad.hot'],['button','a.ad','a.new','span.ad','a']],
  buttons:[['button','input','button[disabled]','a','button.hot'],['button[disabled]','input[disabled]','a.btn','button.new','button']],
  exclusions:[['a.btn.hot','a.btn','i.new','a.hot','a.btn.new'],['p.btn','i.btn.new','a','button.btn','b.hot']],
  muted:[['div.card.off',' a',' a.off',' div','  a'],['div.card',' a.off',' a',' div','  a']],
  nested:[['nav',' div','  a',' a',' button'],['article',' a',' div','  a',' nav','  a']],
  paragraphs:[['div',' p',' p',' span',' p',' b'],['section',' b',' p',' p',' i',' p']],
  checks:[['form',' input[checked]',' input',' button',' input[checked]'],['form',' input',' button',' input[checked]',' input']],
  forms:[['form',' input[checked]',' button',' button[disabled]',' div','  button'],
    ['form',' div','  input[checked]',' button',' button[disabled]']]
};

const selectors=[
  ['Ссылки','basics','a','Имя тега стоит в начале записи. Дополнительные классы не мешают.'],
  ['Класс','basics','.hot','Точка ищет класс на любом элементе. Выбери все совпадения.'],
  ['Идентификатор','basics','#buy','После решётки указан уникальный ID. Не путай его с классом кнопки.'],
  ['Тег и класс','basics','a.hot','Нужны одновременно тег a и класс hot на одной строке.'],
  ['Два класса','states','.btn.hot','Две точки без пробела требуют оба класса на одном элементе.'],
  ['Атрибут','data','[data-state="new"]','Ищи значение внутри скобок. Один класс new без атрибута не подходит.'],

  ['Два тега','groups','a, button','Запятая объединяет результаты. Подойдёт любой из двух тегов.',
    ['a, p','button, p','a.btn']],
  ['Два множества','groups','.hot, .new','Два класса через запятую означают хотя бы один из них.',
    ['.hot', '.new', '.btn, .new']],
  ['Тег или класс','groups','a, .hot','Ссылка с классом hot попадает в обе группы, но выделяется только раз.',
    ['a.hot','a, .new','button, .hot']],
  ['Два признака','groups','#buy, .btn','Решётка называет конкретный элемент, точка — группу.',
    ['#buy, .hot','#buy, button','.btn, .new']],
  ['Пара условий','groups','a.hot, button.new','В каждой группе сначала проверяй тег, затем его класс.',
    ['a.hot, button.hot','a, button.new','a.hot, .new']],
  ['Общий фильтр','groups',':is(a,button).hot','Класс после закрывающей скобки обязателен для обоих тегов.',
    [':is(a,p).hot','a, button.hot',':is(a,button).new']],

  ['Внутри меню','links','nav a','Пробел допускает любую глубину. Пройди по каждой ветке внутри nav.'],
  ['Прямые дети','links','nav > a','Между nav и ссылкой не должно быть дополнительного уровня.'],
  ['Ветви карточки','card','.card > div a','У div должен быть родитель .card. А ссылка может быть глубже.'],
  ['Ближайший сосед','siblings','h2 + p','Ищи первый элемент после h2 на том же уровне. Пропускать теги нельзя.'],
  ['Все соседи','siblings','h2 ~ p','После h2 подойдут все p с тем же родителем, включая дальние.'],
  ['Два маршрута','chain','main > nav a, footer > a','В main учитывай все ссылки меню. В footer подходят только прямые дети.'],

  ['Без рекламы','ads','a:not(.ad)','Исправь готовый выбор. Исключи ссылки с классом ad, даже если у них есть другие классы.','a'],
  ['Только активные','buttons','button:not([disabled])','Нужны только кнопки без атрибута disabled. Поля input не подходят.','button, input:not([disabled])'],
  ['Два исключения','exclusions','.btn:not(.hot,.new)','Любой класс из списка в :not исключает элемент. Оставь остальные .btn.','.btn:not(.new)'],
  ['Проверка родителя','muted','.card:not(.off) > a','Проверь класс off у карточки, а не у ссылки. Глубокие потомки не подходят.','.card > a:not(.off)'],
  ['Проверка ссылки','muted','.card > a:not(.off)','Теперь исключение относится к ссылке. Родитель может иметь класс off.','.card:not(.off) > a'],
  ['Вне меню','nested','a:not(nav a)','У подходящей ссылки ни один из предков не является меню nav.','a:not(nav > a)'],

  ['Первая позиция','paragraphs','p:first-child','Подходит p, если перед ним у родителя нет других элементов.'],
  ['Последняя позиция','paragraphs','p:last-child','Последний абзац подходит, только если он завершает весь список детей.'],
  ['Второй элемент','paragraphs','p:nth-child(2)','Считай все элементы внутри каждого родителя с единицы, затем проверь тег.'],
  ['Второй абзац','paragraphs','p:nth-of-type(2)','Считай только абзацы p, не учитывая другие теги того же уровня.'],
  ['Отмеченные поля','checks','input:checked','Атрибут checked показывает исходное состояние поля. Выбор строки его не меняет.'],
  ['Проверка формы','forms','form:has(> input:checked) button:enabled','Сначала найди форму с отмеченным полем прямо внутри неё. Выбери в ней все доступные кнопки.']
];

function makeTree(key){
  const tree=document.createDocumentFragment();
  const columns=[];
  for(const rows of trees[key]){
    const stack=[tree], records=[];
    for(const line of rows){
      const token=line.trim();
      const depth=line.length-token.length;
      const [tag,...parts]=token.match(/[.#]?[\w-]+|\[[^\]]+\]/g);
      const element=document.createElement(tag);
      if(tag==='input')element.type='checkbox';
      for(const attr of parts){
        if(attr[0]==='.')element.classList.add(attr.slice(1));
        if(attr[0]==='#')element.id=attr.slice(1);
        if(attr[0]==='['){
          const [name,value='']=attr.slice(1,-1).split('=');
          element.setAttribute(name,value);
        }
      }
      stack[depth].append(element);
      stack[depth+1]=element;
      records.push({element,tag,parts,token,depth});
    }
    columns.push(records);
  }
  return {tree,columns};
}

function label(node,record){
  const tag=add(node,'code','node');
  add(tag,'b','tag',record.tag);
  for(const part of record.parts)add(tag,'span','attr',part);
}

function selectTask(ctx){
  const {round,board,finish,info,listen,submit}=ctx;
  const [title,key,rule,hint,variant]=selectors[round];
  const infer=Array.isArray(variant);
  const repair=typeof variant==='string';
  announce(ctx,title,infer?'Какой селектор дал это выделение?':rule,hint,!infer);
  const {tree,columns}=makeTree(key);
  const target=new Set(tree.querySelectorAll(rule));
  const size=target.size;
  if(infer){
    const quiz=add(board,'div','quiz');
    quiz.dataset.mode='infer';
    const group=add(quiz,'div','chips');
    for(const entry of shuffle(columns[0])){
      const node=add(group,'div','chip');
      label(node,entry);
      const selected=target.has(entry.element);
      node.classList.toggle('is-target',selected);
      node.setAttribute('role','img');
      node.setAttribute('aria-label',entry.token+(selected?', выделен':', не выделен'));
    }
    return choose(ctx,add(quiz,'div','choices'),[rule,...variant],rule,rule,
      (b,value)=>add(b,'code','code',value));
  }

  const single=columns.length===1;
  const grid=add(board,'div',single?'basics':'tree');
  grid.setAttribute('role','group');
  grid.setAttribute('aria-label','Выбор элементов '+rule);
  const selected=new Set(repair?tree.querySelectorAll(variant):[]);
  const buttons=[],records=[];
  const update=()=>{info.textContent=(repair?'Исправь выбор · ':'Выбрано ')+selected.size+' / '+size;};
  for(const [col,rows] of columns.entries()){
    const branch=single?grid:add(grid,'div','branch');
    for(const [index,entry] of (single?shuffle(rows):rows).entries()){
      const {element,token,depth}=entry;
      const button=add(branch,'button','cell');
      if(depth)button.style.setProperty('--level',depth);
      const parent=element.parentElement;
      const location=single?'':', ветка '+(col+1)+', строка '+(index+1)+(parent?', внутри '+parent.tagName.toLowerCase():'');
      button.setAttribute('aria-label',token+location);
      button.setAttribute('aria-pressed',String(selected.has(element)));
      label(button,entry);
      listen(button,'click',()=>{
        if(selected.has(element))selected.delete(element);
        else selected.add(element);
        button.setAttribute('aria-pressed',String(selected.has(element)));
        update();
      });
      buttons.push(button);
      records.push({button,element});
    }
  }
  update();
  submit(()=>{
    if(!selected.size){info.textContent='Выбери элементы';return;}
    let hits=0;
    for(const {button,element} of records){
      button.disabled=true;
      if(selected.has(element)&&target.has(element)){hits++;mark(button,'correct');}
      else if(selected.has(element))mark(button,'wrong');
      else if(target.has(element))mark(button,'missed');
    }
    const extra=selected.size-hits;
    const points=100*Math.max(0,hits-extra)/size;
    finish(points,points===100?'Все совпадения найдены!':'Пропусков '+(size-hits)+' · лишних '+extra);
  });
  return keyboard(buttons,listen);
}

export function codeRound(context){
  return context.id==='practice-select'?selectTask(context):styleTask(context);
}
