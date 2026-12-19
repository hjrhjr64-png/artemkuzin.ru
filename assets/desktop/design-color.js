// Local exercises in colour and composition. All coordinates belong to the game board.
const pick = n => Math.floor(Math.random()*n);
const shuffle = list => {
  for(let i=list.length-1;i>0;i--){
    const j=pick(i+1);
    [list[i],list[j]]=[list[j],list[i]];
  }
  return list;
};
const rgb = channels => 'rgb('+channels.join(' ')+')';
const distance = (a,b) => Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
const el = (type,className,parent,text='')=>{
  const node=document.createElement(type);
  node.className='dc-'+className;
  if(type==='button')node.type='button';
  node.textContent=text;
  parent.append(node);
  return node;
};
export function colorRound(options){
  switch(options.id){
    case 'practice-color': return palette(options);
    case 'practice-colorfle': return mixture(options);
    case 'practice-kolor': return flash(options);
    case 'practice-unsee': return detective(options);
    case 'practice-centred': return centre(options);
  }
  throw new Error('Неизвестное упражнение');
}
// Native Tab/Enter also work. Arrows navigate in the same order as the visible grid.
function wireChoices(buttons,cols,listen,answer){
  buttons.forEach((button,index)=>{
    listen(button,'keydown',event=>{
      if(event.metaKey||event.ctrlKey||event.altKey)return;
      const width=typeof cols==='function'?cols():cols;
      const move={ArrowRight:1,ArrowLeft:-1,ArrowDown:width,ArrowUp:-width}[event.key];
      if(!move)return;
      event.preventDefault();
      buttons[(index+move+buttons.length)%buttons.length].focus({preventScroll:true});
    });
    listen(button,'click',()=>answer(index));
  });
}
function mark(buttons,chosen,expected){
  buttons.forEach((choice,i)=>{
    choice.disabled=true;
    choice.classList.toggle('dc-missed',chosen===i&&chosen!==expected);
    choice.classList.toggle('dc-correct',i===expected);
    if(i===expected||i===chosen){
      el('b','badge',choice,i===expected?'✓':'×');
      choice.setAttribute('aria-label',choice.getAttribute('aria-label')+(i===expected?' · верно':' · ошибка'));
    }
  });
}

function swatches(board,target){
  const host=el('div','workbench',board);
  const samples=el('div','samples',host);
  const sample=name=>{
    const col=el('div','sample',samples);
    el('span','label',col,name);
    return el('i','paint',col);
  };
  const ref=sample('Образец');
  ref.style.background=target;
  const mine=sample('Твой цвет');
  return {host,mine,ref};
}

const hsl=([h,s,l])=>'hsl('+h+' '+s+'% '+l+'%)';
const tones=[
  [[80,50],[80,50],[80,50],[80,50],[80,50],[80,50]],
  [[70,15],[70,85],[70,30],[70,65],[70,45],[70,55]],
  [[25,75],[85,35],[40,65],[65,25],[15,55],[90,80]],
  [[75,45],[35,70],[55,30],[90,65],[20,40],[45,85]],
  [[65,40],[30,75],[80,25],[45,60],[12,50],[95,70]]
];
const stages=['Найди тон','Настрой светлоту','Повтори оттенок','Совмести цвета','Цвет по памяти'];
function palette({board,heading,detail,round,info,submit,finish,listen,hint,exam}){
  const stage=Math.floor(round/6),n=round%6;
  const axes=['Тон','Сочность','Светлота'],max=[359,100,100];
  const order=[[0],[2],[1,2],[0,1,2],[0,1,2]][stage];
  const target=[([359,38,112,178,227,302][n]+pick(25)+348)%360,...tones[stage][n]];
  const limit=[13,9,7,5,3][stage]-(n>>1);
  const val=target.slice();
  for(const i of order){
    val[i]=i===0?(val[i]+(pick(2)?1:-1)*(65+pick(90))+360)%360:
      val[i]+(val[i]>50?-1:1)*(23+pick(25));
  }
  heading.textContent=stages[stage];
  detail.textContent=[
    'Сдвинь ползунок, чтобы граница двух цветов исчезла.',
    'Слева на шкале чёрный, справа белый. Сравни половины.',
    'Сначала подбери светлоту, затем усили или приглуши цвет.',
    'Настрой все три шкалы. Для точности используй «−» и «+».',
    'Образец скроется при настройке. Коснись его для повтора.'
  ][stage];
  hint?.([
    'Тон идёт по кругу. Края радуги почти одного цвета.',
    'Чем светлее образец, тем правее нужно сдвинуть ползунок.',
    'Сочность — насыщенность цвета. Чем левее ползунок, тем ближе цвет к серому.',
    'Подбери тон по радуге. Затем сравни светлоту и в конце насыщенность.',
    'Настраивай по одной шкале. Открой образец перед настройкой следующей.'
  ][stage]+' Попади в допуск '+limit+' по сумме отклонений.');
  const {host,mine,ref}=swatches(board,hsl(target));
  let reveal;
  if(stage===4){
    reveal=el('button','reveal',ref,'Показать');
    reveal.hidden=true;
    listen(reveal,'click',()=>{
      reveal.hidden=true;
      inputs[0].input.focus({preventScroll:true});
    });
  }
  const controls=el('div','sliders',host);
  const inputs=order.map(i=>{
    const label=el('div','channel',controls);
    el('span','name',label,axes[i]);
    const input=el('input','range',label);
    input.type='range';input.min=0;input.max=max[i];input.value=val[i];
    input.setAttribute('aria-label',axes[i]);
    const minus=el('button','nudge',label,'−');
    const value=el('span','value',label);
    const plus=el('button','nudge',label,'+');
    function move(step){
      input.stepUp(step);
      val[i]=input.valueAsNumber;
      if(reveal)reveal.hidden=false;
      paint();
    }
    minus.setAttribute('aria-label',axes[i]+'. Уменьшить на 1');
    plus.setAttribute('aria-label',axes[i]+'. Увеличить на 1');
    listen(minus,'click',()=>move(-1));
    listen(plus,'click',()=>move(1));
    listen(input,'keydown',event=>{
      if(event.key==='Enter'){event.preventDefault();check()}
    });
    listen(input,'input',()=>move(0));
    return {i,input,value};
  });
  function paint(){
    mine.style.background=hsl(val);
    for(const {i,input,value} of inputs){
      const samples=Array.from({length:i===0?13:3},(_,k)=>{
        const stop=val.slice();
        stop[i]=i===0?k*30:k*50;
        return hsl(stop);
      });
      input.style.setProperty('--dc-ramp','linear-gradient(90deg,'+samples.join(',')+')');
      value.textContent=val[i];
      input.setAttribute('aria-valuetext',val[i]+(i===0?'°':'%'));
    }
    info.textContent=exam?'Сравни цвета': 'Разница '+errorSum()+' · допуск '+limit;
  }
  function errorSum(){
    return order.reduce((sum,i)=>{
      const d=Math.abs(val[i]-target[i]);
      return sum+(i===0?Math.min(d,360-d):d);
    },0);
  }
  function check(){
    if(reveal)reveal.hidden=true;
    for(const node of controls.querySelectorAll('button,input'))node.disabled=true;
    const error=errorSum();
    finish(Math.max(0,100-Math.max(0,error-limit)*2),
      !error?'Точное совпадение!':exam?'Разница '+error+' · допуск '+limit:'Цель '+target[0]+'° · '+target[1]+'% · '+target[2]+'%');
  }
  paint();
  submit(check);
  return inputs[0].input;
}

// Each formula has an integer solution. Colour comes from weighted pigment transmission.
const recipes=[
  '5100','2400','3030','1320','4110','2220',
  '7300','5410','6220','4321','1522','3331',
  '8400','6600','8220','3630','6222','2442',
  '6431','4523','7232','5513','4217','3335',
  '5443','3643','2374','8233','1528','7171'
];
const sum=values=>values.reduce((a,b)=>a+b,0);
const gcd=(a,b)=>b?gcd(b,a%b):a;
function mixture({board,heading,detail,round,info,submit,finish,listen,hint}){
  const stage=Math.floor(round/6),swap=stage===4,letters='АБВГ';
  const colors=[['Голубая',33,164,235],['Малиновая',228,45,92],['Жёлтая',255,225,60],['Белая',255,255,255]];
  const recipe=Array.from(recipes[round],Number),limit=sum(recipe);
  const amounts=colors.map(()=>swap?4:0);
  let from=-1;
  function blend(values){
    const total=sum(values);
    if(!total)return [255,255,255];
    return [1,2,3].map(channel=>Math.round(Math.exp(
      values.reduce((v,n,i)=>v+n*Math.log(colors[i][channel]),0)/total
    )));
  }
  const [a,b,c]=recipe;
  const formula='А + Б = '+(a+b)+' · А + В = '+(a+c)+' · Б + В = '+(b+c);
  const clue=[
    'Капли по порядку — '+recipe.join(' · '),
    'Доли — '+recipe.map((v,i)=>i===round%4?'?':v*10+'%').join(' · '),
    'Пропорция — '+recipe.map(v=>v/recipe.reduce(gcd)).join(' ∶ '),
    formula,formula
  ][stage];
  heading.textContent=['Собери рецепт','Раздели 10 капель','Смешай 12 капель','Найди 14 капель','Замени капли'][stage];
  detail.textContent=clue;
  hint?.([
    'Числа идут слева направо. Нажми на краску, чтобы добавить каплю, или на минус, чтобы убрать.',
    'Одна капля — 10%. Вычти видимые доли из 100% и раздели на десять.',
    'Сложи части. Раздели 12 на их сумму и умножь каждую часть на полученное число.',
    'Сложи первые две суммы и вычти третью. Получится удвоенное А. Остаток из 14 отдай Г.',
    'Сумма первых двух пар минус третья — это два А. Всего 16 капель. Сначала выбери лишнюю краску, потом новую.'
  ][stage]);
  const target=blend(recipe);
  const {host,mine}=swatches(board,rgb(target));
  const rack=el('div','rack',host);
  const meter=el('div','meter',rack);
  meter.setAttribute('aria-hidden','true');
  const cells=Array.from({length:limit},()=>el('i','unit',meter));
  const pots=el('div','pots',rack);
  const slots=colors.map(([name,...color],i)=>{
    const slot=el('div','pot',pots);
    const add=el('button','add',slot);
    add.title=name;
    const drop=el('i','drop',add);
    drop.style.background=rgb(color);
    const counter=el('b','amount',add);
    const remove=swap?null:el('button','remove',slot,'−');
    if(remove){
      remove.setAttribute('aria-label','Убрать каплю. '+name);
      listen(remove,'click',()=>{
        if(amounts[i])amounts[i]--;
        if(!amounts[i])add.focus({preventScroll:true});
        paint();
      });
    }
    listen(add,'click',()=>{
      if(swap){
        if(from===-1){
          if(!amounts[i]){info.textContent='Выбери краску с каплями';return}
          from=i;
        }else{
          amounts[from]--;amounts[i]++;from=-1;
        }
      }else{
        if(sum(amounts)===limit){info.textContent='Сначала убери каплю кнопкой «−»';return}
        amounts[i]++;
      }
      paint();
    });
    return {add,counter,remove};
  });
  function paint(){
    const total=sum(amounts);
    let cursor=0;
    for(const cell of cells)cell.style.background='';
    slots.forEach(({add,counter,remove},i)=>{
      for(let j=0;j<amounts[i];j++)cells[cursor++].style.background=rgb(colors[i].slice(1));
      counter.textContent=letters[i]+' · '+amounts[i];
      add.setAttribute('aria-label',(swap?'Выбрать. ':'Добавить каплю. ')+letters[i]+'. '+colors[i][0]+'. Капель '+amounts[i]);
      if(remove)remove.disabled=!amounts[i];
      if(swap)add.setAttribute('aria-pressed',String(i===from));
    });
    const mixed=blend(amounts);
    mine.style.background=rgb(mixed);
    info.textContent=swap?(from<0?'Замени одну каплю другой':letters[from]+' → выбери замену'):
      'Капли '+total+' / '+limit+(total?' · разница '+distance(mixed,target):'');
    if(recipe.every((v,i)=>v===amounts[i]))info.textContent='Рецепт совпал!';
  }
  listen(host,'keydown',event=>{
    if(event.ctrlKey||event.altKey||event.metaKey||!(/^[1-4]$/.test(event.key)))return;
    event.preventDefault();
    const button=slots[Number(event.key)-1].add;
    button.focus({preventScroll:true});button.click();
  });
  paint();
  submit(()=>{
    if(sum(amounts)<limit){info.textContent='Нужно ещё '+(limit-sum(amounts))+' из '+limit;return}
    const moves=recipe.reduce((k,v,i)=>k+Math.max(0,v-amounts[i]),0);
    slots.forEach(({add,remove})=>{add.disabled=true;if(remove)remove.disabled=true});
    finish(Math.max(0,100-15*moves),!moves?'Точный рецепт!':'Рецепт — '+recipe.join(' · '));
  });
  return slots[0].add;
}

// A flash only starts on request. Interrupting a sequence never consumes a turn.
function flash({round,board,heading,detail,info,finish,listen,hint,signal}){
  const level=Math.floor(round/6),n=round%6;
  const length=level<3?1:[2,2,3,3,4,4][n]+(level===4?1:0);
  const decoys=level===2||level===4?1+n%2:0;
  const step=[60,[45,36,28,22,16,12][n],30-6*(n>>1),45,[30,24,30,24,24,18][n]][level];
  const duration=[[2000,1600,1300,1000,800,600][n],1100,900,n%2?800:1100,n%2?750:900][level];
  const base=pick(360);
  const order=shuffle([0,1,2,3,4,5]);
  const paint=i=>hsl([(base+order[i]*step)%360,72,56]);
  const sequence=shuffle([0,1,2,3,4,5]).slice(0,length);
  if(round>=21)sequence[length-1]=sequence[pick(length-1)];
  const strip=sequence.concat(shuffle([0,1,2,3,4,5].filter(i=>!sequence.includes(i))).slice(0,decoys));
  const answer=[];
  const message=decoys?'Игнорируй перечёркнутые кадры.':round>=21?'В серии есть повтор.':'';
  hint?.([
    'Запомни название цвета и сравни его с шестью образцами после вспышки.',
    'Сравни, к какому цвету ближе оттенок. Например, к жёлтому или к красному.',
    'Удерживай в памяти первый цвет. Всё, что появится с крестом, пропускай.',
    'Дай каждому кадру короткое имя. Воспроизведи их по порядку, включая повторы.',
    'Разбей серию на пары и проговори их. Повторы учитываются, кадры с крестом пропусти.'
  ][level]+' Серия доступна повторно.');
  const host=el('div','flash',board);
  const photo=el('div','photo',host);
  const number=el('span','frame-number',photo);
  const grid=el('div','memory',host);
  grid.style.setProperty('--dc-cols',3);
  grid.style.setProperty('--dc-rows',2);
  const tiles=order.map((_,i)=>{
    const tile=el('button','tile',grid);
    tile.style.background=paint(i);
    tile.setAttribute('aria-label','Цвет '+(i+1)+' из 6');
    el('span','digit',tile,i+1);
    return tile;
  });
  const result=el('div','results',host);
  const controls=el('div','film',host);
  const switcher=el('button','switch',controls);
  const slots=el('div','slots',controls);
  const cells=sequence.map((_,i)=>el('span','cell',slots,i+1));
  const undo=el('button','undo',controls);
  undo.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5 4 10l5 5M4 10h10a6 6 0 0 1 6 6v3"/></svg>';
  undo.setAttribute('aria-label','Отменить последний цвет');
  let timer=0,mode='';
  const restore=()=>{
    clearTimeout(timer);
    observer.disconnect();
  };
  const observer=new MutationObserver(interrupt);
  signal?.addEventListener('abort',restore,{once:true});
  listen(document,'visibilitychange',interrupt);
  function interrupt(){
    if(mode==='playing'&&(document.hidden||host.closest('[hidden],[inert],[data-minimized]'))){
      restore();
      idle(true);
    }
  }
  function idle(interrupted=false){
    mode='idle';
    heading.textContent=length===1?'Запомни цвет':'Запомни цвета по порядку';
    detail.textContent='Кадров — '+length+'. '+message;
    number.hidden=false;
    number.textContent=interrupted?'Пауза':String(duration/1000).replace('.',',')+' с';
    grid.hidden=slots.hidden=undo.hidden=result.hidden=true;
    photo.hidden=switcher.disabled=false;
    photo.style.background='';
    photo.classList.remove('dc-decoy');
    switcher.textContent=interrupted?'Показать заново':'Начать показ';
    info.textContent='Можно пересмотреть без штрафа';
  }
  function start(){
    idle();
    mode='playing';
    switcher.disabled=true;
    switcher.textContent='Смотри на кадры';
    info.textContent='После показа выбери оттенки';
    answer.length=0;
    for(let parent=host.parentElement;parent;parent=parent.parentElement)
      observer.observe(parent,{attributes:true,attributeFilter:['inert','hidden','data-minimized']});
    interrupt();
    function frame(i){
      if(mode!=='playing'||signal?.aborted)return;
      if(i===strip.length){choose();return}
      const decoy=i>=length;
      number.textContent=decoy?'Пропусти':(i+1)+' / '+length;
      number.hidden=false;
      photo.classList.toggle('dc-decoy',decoy);
      photo.style.background=paint(strip[i]);
      timer=setTimeout(()=>{
        photo.classList.remove('dc-decoy');
        number.hidden=true;
        photo.style.background='';
        timer=setTimeout(()=>frame(i+1),i===strip.length-1?400:200);
      },decoy?400:duration);
    }
    frame(0);
  }
  function update(){
    cells.forEach((cell,j)=>{
      cell.style.background=j<answer.length?paint(answer[j]):'';
      cell.textContent=j<answer.length?'':j+1;
    });
    undo.disabled=!answer.length;
    switcher.textContent=answer.length===length?'Проверить':'Ещё раз';
    info.textContent=length>1?'Выбрано '+answer.length+' из '+length:'Выбери один из шести цветов';
  }
  function choose(){
    restore();
    mode='choose';
    heading.textContent=length===1?'Какой цвет был в кадре?':'Повтори серию';
    detail.textContent=length===1?'Выбери тот же оттенок.':'Нажимай цвета по порядку. '+message;
    photo.hidden=true;grid.hidden=switcher.disabled=false;
    slots.hidden=undo.hidden=length===1;
    update();
    if(!board.closest('[hidden],[inert]'))tiles[0].focus({preventScroll:true});
  }
  function check(){
    mode='done';
    const near=(a,b)=>Math.abs(order[a]-order[b])===1||(step===60&&Math.abs(order[a]-order[b])===5);
    const points=sequence.map((goal,i)=>goal===answer[i]?100:near(goal,answer[i])?40:0);
    if(length===1){
      mark(tiles,answer[0],sequence[0]);
      switcher.disabled=true;
      switcher.textContent='Образец';
      switcher.style.setProperty('--dc-color',paint(sequence[0]));
    }else{
      grid.hidden=controls.hidden=true;
      result.hidden=false;
      heading.textContent='Сравни кадры';
      detail.textContent='Сверху образец, снизу твои цвета.';
      sequence.forEach((goal,i)=>{
        const col=el('div','pair',result);
        el('span','still',col).style.background=paint(goal);
        el('b',points[i]===100?'hit':'miss',col,points[i]===100?'✓':'×');
        el('span','still',col).style.background=paint(answer[i]);
      });
    }
    const correct=points.filter(v=>v===100).length;
    finish(Math.round(sum(points)/length),correct===length?'Точное совпадение!':'Верных кадров '+correct+' из '+length);
  }
  listen(switcher,'click',()=>{if(answer.length===length)check();else start()});
  listen(undo,'click',()=>{
    const last=answer.pop();
    update();
    tiles[last]?.focus({preventScroll:true});
  });
  listen(host,'keydown',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey||mode!=='choose')return;
    if(/^[1-6]$/.test(event.key)||event.key==='Backspace'){
      event.preventDefault();
      if(event.repeat)return;
      if(event.key==='Backspace')undo.click();else tiles[+event.key-1].click();
    }
  });
  wireChoices(tiles,3,listen,index=>{
    if(mode!=='choose'||answer.length>=length)return;
    answer.push(index);
    update();
    if(length===1)check();
    else if(answer.length===length)switcher.focus({preventScroll:true});
  });
  idle();
  return switcher;
}

// A small set of drawing primitives keeps every layout in the same 180 × 120 space.
const ink='#242842',blue='#7460e3',coral='#f36a47',mint='#18ae97',gold='#ffbc53',grey='#b4b8cb';
const rect=(x,y,w,h,fill,r=4)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'"/>';
const dot=(x,y,r,fill)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"/>';
const line=(x,y,x2,y2,stroke,w=2)=>'<path d="M'+x+' '+y+' L'+x2+' '+y2+'" stroke="'+stroke+'" stroke-width="'+w+'" stroke-linecap="round"/>';
const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
const accents=[mint,blue,gold,coral,ink,blue];
const guide=(x,y,x2,y2)=>'<g class="dc-guide" stroke-dasharray="4 3">'+line(x,y,x2,y2,'#dc2f74',2)+'</g>';
const guideBox=(x,y,w,h)=>'<rect class="dc-guide" x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="3" stroke="#dc2f74" stroke-width="2" fill="none"/>';
// Zero is the intended design. Nonzero variants move or alter exactly one feature.
const briefs=[
  ['Левый край','Где кнопка и текст начинаются на одной линии?','Сравни начало кнопки с началом заголовка.',f=>
    rect(18,18,77,14,ink)+rect(18,42,128,6,grey)+rect(18,55,98,6,grey)+
    rect(18+f*16,78,72,24,blue,10)+rect(37+f*16,88,34,4,'white')+guide(18,10,18,108)],
  ['Чек','Где цены и итог стоят по правому краю?','Смотри на правые концы полос в каждой строке.',f=>
    repeat(4,i=>rect(18,16+25*i,50+9*i,9,i===3?ink:grey)+rect(126-i*6-(i===f-1?14:0),16+25*i,34+i*6,10,i===3?blue:ink))+guide(160,8,160,110)],
  ['Диаграмма','Где все столбцы стоят на одной линии?','Сравни нижние границы. Высота столбцов разная.',f=>
    repeat(5,i=>{const h=[45,80,62,38,70][i];return rect(17+30*i,100-h-(i===f&&f?13:0),23,h,accents[i])})+guide(12,100,168,100)],
  ['Список','Где точки на одной вертикали?','Мысленно проведи линию от первой точки к последней.',f=>
    repeat(5,i=>dot(i===f&&f?35:25,16+i*22,6,accents[i])+rect(52,12+i*22,106-i%3*15,8,ink))+guide(25,6,25,114)],
  ['Фотолента','Где все фотографии начинаются на одной высоте?','Важен верх цветной области, подписи могут быть на разной высоте.',f=>
    repeat(4,i=>{
      const y=18+(f===i+1?10:0),x=11+41*i,h=[44,62,55,45][i];
      return rect(x,y,34,h,accents[i])+dot(x+11,y+11,5,'#ffffffaa')+rect(x,y+h+8,26,6,grey);
    })+guide(6,18,174,18)],
  ['Заголовок','Где все строки выровнены по центру?','Сравни центры строк с центром круглой аватарки.',f=>
    dot(90,22,14,blue)+repeat(4,i=>{
      const w=[86,138,110,56][i];
      return rect(90-w/2+(i===f-1?9:0),46+i*16,w,i?7:10,i?grey:ink);
    })+guide(90,6,90,114)],
  ['Пробелы','Где интервалы между столбцами одинаковы?','Сравни просветы, а не высоту столбцов.',f=>
    repeat(4,i=>{const h=[58,82,50,73][i];return rect(16+i*40+(f===i+1?8:0),100-h,28,h,accents[i],6)})],
  ['Строфа','Где строки идут с одинаковым шагом?','Сравни расстояния от верхней кромки до следующей.',f=>
    repeat(5,i=>rect(22,12+i*22+(i===f&&f?7:0),[130,112,136,100,74][i],8,i?grey:ink))],
  ['Кнопки','Где равны поля слева и справа от каждой надписи?','У всех цветных кнопок текст должен быть ровно посередине.',f=>
    repeat(3,i=>rect(20,12+i*34,140,28,accents[i],9)+rect(60+(f===i+1?11:0),23+i*34,60,6,'white'))],
  ['Карточки','Где оба белых прохода одинаковой ширины?','Сопоставь вертикальный и горизонтальный просветы в центре.',f=>
    repeat(4,i=>{
      const gx=[12,24,6,16][f],gy=[12,12,16,6][f];
      return rect(i%2?90+gx/2:15,i>1?60+gy/2:10,75-gx/2,50-gy/2,accents[i]);
    })],
  ['Контакты','Где отступ от фото до имени одинаковый?','Сравни зазор между правой точкой круга и началом строки.',f=>
    repeat(3,i=>{
      const x=21+14*i,y=25+i*35;
      return dot(x,y,14,accents[i])+rect(x+26+(f===i+1?9:0),y-6,75,12,ink);
    })],
  ['Шкала','Где все деления идут с равным шагом?','Сравни расстояния между центрами соседних меток.',f=>
    line(18,60,162,60,grey,5)+repeat(7,i=>dot(18+24*i+(f&&i===f+1?6:0),60,7,i%2?blue:ink))],
  ['Главное действие','Где только у правой кнопки есть заливка?','Вторичная кнопка слева должна быть контурной.',f=>
    rect(16,18,87,14,ink)+rect(16,44,142,8,grey)+repeat(2,i=>{
      const x=16+i*78,filled=[2,1,3,0][f]&(1<<i);
      return rect(x,67,70,34,blue,9)+(filled?'':rect(x+3,70,64,28,'white',6))+rect(x+16,81,38,6,filled?'white':blue);
    })],
  ['Вкладки','Где линия под самой тёмной вкладкой?','Сравни центр синего штриха и широкой тёмной надписи.',f=>
    repeat(4,i=>rect(13+40*i,24,33,i===1?10:7,i===1?ink:grey))+rect(13+40*[1,2,3,0][f],43,33,5,blue)+rect(13,60,151,43,'#e5e2fb')],
  ['Первый план','Где заголовок крупнее каждой строки?','Первая полоса должна быть толще всех следующих.',f=>
    repeat(4,i=>rect(17,12+i*26,i===0?90:152-i*10,f===i&&f?20:i?7:14,i?grey:ink))],
  ['Выбранный тариф','Где в колонке со звездой цветная кнопка?','Ищи кнопку того же цвета, что и звезда над тарифом.',f=>
    repeat(4,i=>{
      const x=9+i*41;
      return rect(x,24,37,80,'#f1f0fa',8)+rect(x+6,44,25,8,ink)+rect(x+9,61,19,4,grey)+rect(x+5,77,27,19,i===[2,1,0,3][f]?blue:grey);
    })+'<path d="M109 8l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2Z" fill="'+blue+'"/>'],
  ['Индикатор шага','Где заполнено три шага и активен третий?','Активный шаг обведён тёмным кольцом.',f=>
    repeat(5,i=>{
      const x=26+32*i,active=i===[2,1,3,2][f];
      return (active?dot(x,42,15,ink):'')+dot(x,42,12,'white')+dot(x,42,10,i<(f===3?2:3)?mint:grey);
    })+rect(38,77,104,10,ink)+rect(54,94,72,5,grey)],
  ['Новые сообщения','Где точка стоит только у выделенной строки?','Сравни толщину текста с положением оранжевой точки справа.',f=>
    repeat(4,i=>dot(23,21+i*26,10,accents[i])+rect(44,17+i*26,82+i%2*13,i===2?10:5,ink)+(i===[2,0,1,3][f]?dot(154,21+i*26,5,coral):''))],
  ['Направление света','Где все тени падают вниз вправо?','Освещение одно. Проверь каждую серую тень.',f=>
    repeat(3,i=>{
      const x=35+i*54,y=[40,78,40][i],dy=f===i+1?-7:7;
      const shape=(x,y,color)=>i?rect(x-19,y-19,38,38,color,8):dot(x,y,21,color);
      return shape(x+7,y+dy,grey)+shape(x,y,accents[i]);
    })],
  ['Скругления','Где все шесть плиток одного радиуса?','Проверь, как далеко от угла начинается дуга.',f=>
    repeat(6,i=>rect(17+i%3*52,12+52*Math.floor(i/3),42,42,accents[i],f&&i===2*f-1?17:8))],
  ['Толщина линий','Где у всех знаков одинаковая толщина штриха?','Сравни толщину линий у крайних знаков с центром.',f=>
    ['M23 41 38 16 53 41Z','M77 18h26v24H77Z','M129 29l13-13 13 13-13 14Z','M26 75h25M38 63v24','M81 64l19 22M100 64 81 86','M129 82l13-15 13 15'].map((d,i)=>
      '<path d="'+d+'" transform="translate(0 8)" fill="none" stroke="'+[blue,ink,mint,coral,ink,blue][i]+'" stroke-width="'+(f&&i===f+1?7:4)+'" stroke-linejoin="round" stroke-linecap="round"/>').join('')],
  ['Видоискатель','Где все точки находятся в центре своих колец?','Сравни толщину белого просвета вокруг каждой точки.',f=>
    repeat(6,i=>{
      const x=37+i%3*53,y=33+54*Math.floor(i/3);
      return dot(x,y,21,accents[i])+dot(x,y,16,'white')+dot(x+(f&&i===f+1?6:0),y,8,ink);
    })],
  ['Параллели','Где все штрихи наклонены одинаково?','Присмотрись к нижним концам. Шаг должен совпадать с верхним.',f=>
    repeat(6,i=>line(43+i*24,25,16+i*24+(f&&i===f?9:0),95,accents[i],8))],
  ['Перекрестия','Где у каждого плюса все лучи равны?','Один из коротких лучей может превратить плюс в крест.',f=>
    repeat(6,i=>{
      const x=37+i%3*53,y=33+54*Math.floor(i/3);
      return line(x-16,y,x+16,y,accents[i],6)+line(x,y-16,x,y+16-(f&&i===2*f-1?7:0),accents[i],6);
    })],
  ['Колонки','Где во всех трёх столбцах совпадают края плиток?','Сравни внешние границы верхней и нижней карточек в каждой колонке.',f=>
    repeat(6,i=>{
      const x=16+i%3*52+(f&&i===f+2?6:0),y=12+Math.floor(i/3)*52;
      return rect(x,y,44,44,accents[i],7)+rect(x+7,y+7,15,15,'#ffffff90',8)+rect(x+7,y+32,29,4,'#ffffffaa',2);
    })+repeat(3,i=>guide(16+i*52,5,16+i*52,115))],
  ['Панель','Где полосы сходятся у центрального прохода?','Сравни внутренние края всех секций. Один из них может выступать.',f=>
    repeat(3,i=>{
      const y=13+i*33,shift=i+1===f?6:0;
      return rect(19,y,52+shift,26,accents[i])+rect(81+shift,y,80-shift,26,accents[5-i]);
    })+guide(71,8,71,112)+guide(81,8,81,112)],
  ['Общий ряд','Где точки совпадают с серединой полос в каждой строке?','Проверь середину полосы по горизонтальной оси каждого круга.',f=>
    repeat(4,i=>{
      const y=19+i*27;
      return dot(27,y,10,accents[i])+rect(49,y-4+(f===i+1?5:0),80+i%2*20,8,ink)+dot(158,y,5,grey)+guide(8,y,172,y);
    })],
  ['Мозаика','Где совпадают все горизонтали и вертикали?','В каждом ряду должно быть пять плиток с одинаковыми просветами.',f=>
    repeat(15,i=>{
      const x=15+i%5*31,y=16+31*Math.floor(i/5);
      const shift=f&&i===[0,3,6,12][f]?5:0;
      return rect(x,y+shift,25,25,accents[i%6],5);
    })+repeat(3,i=>guide(9,16+31*i,171,16+31*i))],
  ['Ряды столбцов','Где столбики выровнены по нижнему краю в каждом ряду?','Сначала сравни нижние края верхнего ряда, затем нижнего.',f=>
    repeat(10,i=>{
      const h=14+(i*13)%28,y=i<5?53:104;
      return rect(16+i%5*31,y-h+(f&&i===f*3?5:0),22,h,accents[i%6],3);
    })+guide(8,53,172,53)+guide(8,104,172,104)],
  ['Последний пиксель','Где все подписи начинаются ровно под плитками?','Сравни левый край каждой тёмной строки с цветной плиткой над ней.',f=>
    repeat(8,i=>{
      const x=13+i%4*40,y=i<4?12:65;
      return rect(x,y,33,30,accents[i%6],6)+rect(x+(f&&i===2*f?5:0),y+35,20+6*(i%2),6,ink,2)+guide(x,y-2,x,y+45);
    })]
];
function detective({round,board,heading,detail,info,finish,listen,hint}){
  const [title,rule,advice,draw]=briefs[round];
  heading.textContent=title;detail.textContent=rule;
  hint?.(advice);
  const grid=el('div','layouts',board);
  const fields=shuffle(round<3?[0,1]:[0,1,2,3]);
  const names='АБВГ';
  if(fields.length===2)grid.classList.add('dc-duo');
  const choices=fields.map((fault,i)=>{
    const button=el('button','layout',grid);
    button.setAttribute('aria-label','Вариант '+names[i]);
    button.innerHTML='<svg aria-hidden="true" viewBox="0 0 180 120">'+draw(fault)+'</svg>';
    el('span','letter',button,names[i]);
    return button;
  });
  info.textContent='Выбери один макет';
  wireChoices(choices,()=>getComputedStyle(grid).gridTemplateColumns.split(' ').length,listen,index=>{
    const goal=fields.indexOf(0);
    mark(choices,index,goal);
    grid.classList.add('dc-checked');
    detail.textContent=advice;
    finish(goal===index?100:0,goal===index?'Верно! Вариант '+names[goal]:'Верный макет — '+names[goal]);
  });
  return choices[0];
}

const offsets=[
  [17,0],[0,0],[12,0],[9,0],[0,0],[6,0],
  [0,11],[8,0],[0,0],[0,7],[0,0],[5,0],
  [7,7],[6,4],[0,0],[4,4],[3,5],[0,0],
  [4,0],[0,0],[0,3],[4,3],[0,0],[2.5,2.5],
  [3,0],[0,4],[3,2],[4,3],[5,4],[4,6]
];
function centre({round,board,heading,detail,info,finish,listen,hint,submit,exam}){
  const level=Math.floor(round/6),n=round%6,move=level===4;
  const words=['вверх влево','вверх','вверх вправо','влево','по центру','вправо','вниз влево','вниз','вниз вправо'];
  const options=level===0?[3,4,5]:level===1?[1,3,4,5,7]:words.map((_,i)=>i);
  const [dx,dy]=offsets[round].map(v=>v*(pick(2)?1:-1));
  const target=4+Math.sign(dx)+3*Math.sign(dy);
  heading.textContent=move?'Сдвинь точно в центр':'По центру?';
  detail.textContent=move?'Двигай фигуру стрелками. Круговая стрелка вернёт её на старт.':
    'Куда смещена фигура в рамке? Мишень означает точное совпадение.';
  hint?.([
    'Сравни пустые поля слева и справа. Фигура смещена к меньшему полю.',
    'Сначала проверь горизонталь, затем вертикаль. Сравни края, независимо от пропорций фигуры.',
    'Проверь обе оси. Если сверху и справа меньше места, фигура смещена вверх вправо.',
    'Само поле сдвинуто. Сравни расстояния до его краёв, игнорируя границы игрового окна.',
    'Ориентируйся на контур фигуры. Внутренний рисунок отвлекает. Добейся нулевого отклонения.'
  ][level]);
  const host=el('div','alignment',board),field=el('div','frame',host);
  const shape=el('div','object',field);
  const kind=[0,2,n%2?0:4,[3,1,2,4,1,3][n],0][level];
  shape.classList.add('dc-object-'+kind);
  if(level===0)shape.style.borderRadius='10%';
  if(level===1){
    shape.style.aspectRatio=[2,.6,1.4,.8,2.3,.7][n];
    shape.style.width=n%2?'21%':'35%';
  }
  if(level===3)field.style.transform='translate('+(n%2?4:-4)+'%,'+(n%3?2:-2)+'%)';
  if(move){
    shape.classList.add('dc-optical');
    shape.style.setProperty('--dc-twist',n*60+'deg');
    shape.style.borderRadius=['50%','20%','50%','12%','32%','50%'][n];
  }
  let x=dx,y=dy;
  const step=move?[2.8,2.5,2.2,2,1.7,1.5][n]:1;
  function paint(){
    shape.style.left=(50+x*step)+'%';shape.style.top=(50+y*step)+'%';
    info.textContent=!move?'Укажи направление смещения':exam?'Совмести центры':
      'Отклонение в шагах — '+(Math.abs(x)+Math.abs(y));
  }
  paint();
  const pad=el('div','pad',host);
  const arrows=options.map(n=>{
    const button=el('button','direction',pad);
    button.style.gridArea=(1+Math.floor(n/3))+' / '+(1+n%3);
    button.title=n===4?(move?'Вернуть на старт':'По центру'):(move?'Сдвинуть ':'Смещение ')+words[n];
    button.setAttribute('aria-label',button.title);
    const degrees=Math.atan2(Math.floor(n/3)-1,n%3-1)*180/Math.PI;
    const glyph=n!==4?'<path transform="rotate('+degrees+' 12 12)" d="M4 12H20M13 5L20 12 13 19"/>':
      move?'<path d="M4 5v6h6M4 11a8 8 0 1 1 2 7"/>':'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/>';
    button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+glyph+'</svg>';
    return button;
  });
  const reply=index=>{
    if(move){
      const n=options[index];
      const clamp=v=>Math.max(-10,Math.min(10,v));
      x=n===4?dx:clamp(x+n%3-1);y=n===4?dy:clamp(y+Math.floor(n/3)-1);
      paint();
      return;
    }
    const goal=options.indexOf(target);
    mark(arrows,index,goal);
    field.classList.add('dc-measured');
    const fact=target===4?'Точно по центру':'Смещение '+words[target];
    finish(index===goal?100:target!==4&&options[index]!==4?40:0,index===goal?'Верно! '+words[target]:fact);
  };
  arrows.forEach((button,index)=>{
    listen(button,'click',()=>reply(index));
    listen(button,'keydown',event=>{
      const dir={ArrowUp:-3,ArrowDown:3,ArrowLeft:-1,ArrowRight:1}[event.key];
      if(!dir||event.ctrlKey||event.metaKey||event.altKey)return;
      event.preventDefault();
      if(move){reply(4+dir);return}
      const position=options[index],desired=position+dir;
      if(Math.abs(dir)===1&&Math.floor(position/3)!==Math.floor(desired/3))return;
      arrows[options.indexOf(desired)]?.focus({preventScroll:true});
    });
  });
  if(move)submit(()=>{
    field.classList.add('dc-measured');
    arrows.forEach(button=>button.disabled=true);
    const error=Math.abs(x)+Math.abs(y);
    finish(Math.max(0,100-12*error),error?'До цели · шагов '+error:'Точно по центру!');
  });
  return arrows[options.indexOf(4)];
}
