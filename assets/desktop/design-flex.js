// Each exercise fixes the properties which are outside its scope.
// The sequence is a stable sort of the DOM indices by order.
const props={
  direction:['flex-direction','row','row-reverse','column','column-reverse'],
  justify:['justify-content','flex-start','center','flex-end','space-between','space-around','space-evenly'],
  align:['align-items','flex-start','center','flex-end'],
  gap:['gap','0px','3px','6px','9px']
};
const stages=[
  ['Вправо',0,0,1,1,'d','Смотри на первую книгу. В обычном ряду она слева.'],
  ['Обратный ряд',1,0,1,1,'d','В обратном ряду первая книга у правого края.'],
  ['Стопка',2,0,1,1,'d','В колонке первая книга лежит сверху.'],
  ['Снизу вверх',3,0,1,1,'d','У обратной колонки первая книга снизу.'],
  ['Конец ряда',1,2,2,1,'d','Здесь justify-content = flex-end. Разверни ряд, чтобы прижать его влево.'],
  ['Переворот',3,2,0,1,'d','При flex-end колонка с обратным порядком окажется сверху.'],

  ['В начале',1,0,1,0,'j','Начало обратного ряда находится справа.'],
  ['Посередине',1,1,1,0,'j','Одинаковые поля с обеих сторон. Внутренних промежутков нет.'],
  ['В конце',1,2,1,0,'j','У обратного ряда конец находится слева.'],
  ['Края стопки',2,3,1,0,'j','Обе крайние книги касаются границ полки. Всё свободное место между книгами.'],
  ['Воздух у края',2,4,1,0,'j','У края половина внутреннего промежутка. У каждой книги одинаковые поля с двух сторон.'],
  ['Пять пробелов',2,5,1,0,'j','От края до книги столько же места, сколько между книгами.'],

  ['Угол полки',0,2,0,1,'ja','В ряду justify-content отвечает за горизонталь. Начало поперечной оси сверху.'],
  ['Перекрёсток',2,1,2,1,'ja','Колонка идёт сверху вниз. Выставь середину по вертикали и правый край по горизонтали.'],
  ['Крайние книги',0,3,2,0,'ja','Растяни ряд от края до края, затем выровняй книги по нижней кромке.'],
  ['Левый стеллаж',3,0,0,1,'ja','Обратная колонка начинается снизу. Вторая ось по-прежнему идёт слева направо.'],
  ['Обратный ряд',1,4,0,0,'ja','Внешние интервалы вдвое меньше внутренних. Корешки касаются верха полки.'],
  ['Вертикальный ритм',2,5,1,0,'ja','Проверь равенство всех пяти просветов и выровняй стопку по центру.'],

  ['Плотный ряд',0,1,1,0,'g','Соседние обложки соприкасаются. Проверь зазор в середине ряда.'],
  ['Мелкий шаг',2,1,2,1,'ga','Самый маленький ненулевой шаг. Стопка прижата вправо.'],
  ['На одной линии',0,1,2,2,'ga','Сравни зазор в 3 px и в 9 px. Нужен средний шаг, выравнивание по низу.'],
  ['Редкая стопка',3,2,0,3,'gj','Выбери максимальный шаг. У обратной колонки конец наверху.'],
  ['К середине',1,1,1,2,'gj','Вся группа по центру. Постоянный просвет равен двум шагам по 3 px.'],
  ['Левый край',1,2,2,1,'gj','Малый зазор в 3 px. Для ряда справа налево конец окажется слева.'],

  ['Сначала пятая',0,1,1,1,'o','Задай пятой книге order меньше, чем у остальных.','51234'],
  ['Последний том',0,1,2,1,'o','Сдвинь первую книгу в конец. Равный order сохраняет последовательность номеров.','23451'],
  ['Через одну',0,1,1,1,'o','Дай нечётным номерам меньший order. Внутри каждой группы порядок сохранится.','13524'],
  ['Чётные вперёд',0,0,1,1,'oj','Поставь чётные в начало ряда и прижми группу к левому краю.','24135'],
  ['Три группы',2,1,2,1,'oa','Раздели порядок на восходящие группы 35, 14 и 2. Задай им −1, 0 и 1.','35142'],
  ['Обратный каталог',1,1,1,2,'odg','Первая книга справа. Три группы по порядку чтения справа налево — 4, 25 и 13.','42513']
];

function make(parent,tag,name,text=''){
  const item=document.createElement(tag);
  item.className='dpf-'+name;
  item.textContent=text;
  parent.append(item);
  return item;
}

function ranks(sequence){
  const values=[];
  let rank=-1;
  for(let i=0;i<sequence.length;i++){
    if(i>0&&sequence[i]<sequence[i-1])rank++;
    values[Number(sequence[i])-1]=rank;
  }
  return values;
}

function setLayout(stack,key,value){
  stack.style.setProperty(key,value);
  if(key==='flex-direction')stack.classList.toggle('is-column',value.startsWith('column'));
}

function drawPanel(parent,label,config,order){
  const panel=make(parent,'div','panel');
  make(panel,'div','title',label);
  const stack=make(panel,'div','stack');
  for(const [key,val] of Object.entries(config))setLayout(stack,key,val);
  order.forEach((value,i)=>{
    const book=make(stack,'span','book',String(i+1));
    book.style.order=String(value);
  });
  return stack;
}

export function shelf({board,heading,detail,round,info,submit,finish,listen,hint}){
  const [title,d,j,a,g,fields,tip,sequence]=stages[round];
  const count=round<6?3:sequence?5:4;
  const target={},start={},settings=[];
  for(const [name,index] of Object.entries({direction:d,justify:j,align:a,gap:g})){
    const [key,...options]=props[name];
    target[key]=options[index];
    start[key]=target[key];
    if(fields.includes(name[0])){
      const other=options.filter(value=>value!==target[key]);
      start[key]=other[Math.floor(Math.random()*other.length)];
      settings.push({key,options});
    }
  }
  heading.textContent=title;
  detail.textContent=sequence?'Меняй order нажатием на номер книги':'Повтори расстановку слева';
  hint?.(tip);

  const root=make(board,'div','puzzle');
  const panels=make(root,'div','panels');
  const order=Array(count).fill(0);
  const goal=drawPanel(panels,'Образец',target,sequence?ranks(sequence):order);
  const live=drawPanel(panels,'Твоя полка',start,order);
  const goalBooks=[...goal.children],books=[...live.children];
  const form=make(root,'div','form');
  const controls=[];

  // Compare rendered positions, not order or the selected values. Equal orders
  // preserve DOM order and can produce several equally good solutions.
  function checkPositions(){
    const a=goal.getBoundingClientRect(),b=live.getBoundingClientRect();
    const wrong=[];
    for(const [i,book] of books.entries()){
      const src=book.getBoundingClientRect(),dest=goalBooks[i].getBoundingClientRect();
      const dx=src.left-b.left-(dest.left-a.left);
      const dy=src.top-b.top-(dest.top-a.top);
      const off=Math.max(Math.abs(dx),Math.abs(dy),Math.abs(src.width-dest.width),Math.abs(src.height-dest.height));
      if(off>1)wrong.push({i,dx,dy});
    }
    return wrong;
  }
  function update(){
    const wrong=checkPositions();
    for(const [i,book] of books.entries()){
      const ok=!wrong.some(error=>error.i===i);
      book.classList.toggle('is-right',ok);
      goalBooks[i].classList.toggle('is-right',ok);
    }
    info.textContent=wrong.length?'На месте '+(count-wrong.length)+' из '+count:'Все книги на месте';
    return wrong;
  }
  for(const {key,options} of settings){
    const label=make(form,'label','field',key);
    const select=make(label,'select','value');
    select.name=key;
    for(const value of options)select.append(new Option(value,value));
    select.value=start[key];
    controls.push(select);
    listen(select,'change',()=>{
      setLayout(live,key,select.value);
      update();
    });
  }
  if(sequence){
    const row=make(form,'div','orders');
    row.setAttribute('role','group');
    row.setAttribute('aria-label','Порядок книг');
    for(const [i,book] of books.entries()){
      const button=make(row,'button','order');
      button.type='button';
      make(button,'b','number',String(i+1));
      const tag=make(button,'span','tag');
      const set=value=>{
        order[i]=value;
        tag.textContent=value===-1?'−1':value===1?'+1':'0';
        button.setAttribute('aria-label','Книга '+(i+1)+', order '+value+'. Нажми для смены');
        book.style.order=String(value);
      };
      set(0);
      controls.push(button);
      listen(button,'click',()=>{set(order[i]===1?-1:order[i]+1);update();});
      listen(button,'keydown',event=>{
        if(event.altKey||event.metaKey||event.ctrlKey)return;
        if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
        event.preventDefault();
        event.stopPropagation();
        if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
          row.children[(i+(event.key==='ArrowLeft'?-1:1)+count)%count].focus();
        }else{
          set(Math.max(-1,Math.min(1,order[i]+(event.key==='ArrowUp'?1:-1))));
          update();
        }
      });
    }
  }
  info.textContent=sequence?'Меньший order идёт первым':'Сравни номера и зазоры';
  submit(()=>{
    const wrong=update();
    for(const control of controls)control.disabled=true;
    for(const {i} of wrong)books[i].classList.add('is-off');
    if(!wrong.length){finish(100,'Все книги на месте');return;}
    const {i,dx,dy}=wrong[0];
    const horizontal=Math.abs(dx)>Math.abs(dy);
    const side=horizontal?(dx>0?'правее':'левее'):(dy>0?'ниже':'выше');
    const px=Math.round(Math.abs(horizontal?dx:dy));
    const message=px>1?'Книга №'+(i+1)+' на '+px+' px '+side+' цели':'Проверь направление книг';
    finish(Math.round(100*(count-wrong.length)/count),message);
  });
  return controls[0];
}
