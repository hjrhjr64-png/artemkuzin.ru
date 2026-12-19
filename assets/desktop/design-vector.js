const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
// Only reward progress from the initial position. Later levels demand greater precision.
const score=(error,initial,tolerance,level)=>{
  if(error<=tolerance)return 100;
  const progress=clamp((initial-error)/(initial-tolerance),0,1);
  return Math.min(99,Math.round(100*progress**(.78+.18*level)));
};
const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
const node=(tag,style,parent,text='')=>{
  const el=document.createElement(tag);
  el.className='dv-'+style;
  el.textContent=text;
  parent.append(el);
  return el;
};

export function vectorRound(c){
  if(c.id==='practice-kern')return kerning(c);
  if(c.id==='practice-boolean')return booleanRound(c);
  if(c.id==='practice-triangle')return paragraph(c);
  return drawing(c);
}

// A small drag can begin on the edge of a handle. Preserve the grab offset.
function draggable(c,el,delta,move,ruler,check,horizontal=false) {
  let drag;
  c.listen(el,'pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    e.preventDefault();el.focus({preventScroll:true});el.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,scale:ruler()};
  });
  const adjust=e=>{
    if(drag?.id!==e.pointerId)return;
    move((e.clientX-drag.x)*drag.scale,(e.clientY-drag.y)*drag.scale,e);
    drag.x=e.clientX;drag.y=e.clientY;
  };
  c.listen(el,'pointermove',adjust);
  c.listen(el,'pointerup',adjust);
  c.listen(el,'lostpointercapture',()=>{drag=null;});
  c.listen(el,'keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return;
    if((e.key==='Enter'||e.key===' ')&&!e.repeat){e.preventDefault();check();return;}
    const direction=directions[e.key];
    if(!direction)return;
    e.preventDefault();
    const d=delta*(e.shiftKey?6:1);
    move((direction[0]-(horizontal?direction[1]:0))*d,direction[1]*d);
  });
}

// The first coordinate is the pen position. Every subsequent triplet is a cubic
// segment (outgoing handle, incoming handle, end point), in a 480 × 252 grid.
const curves=[
  ['Подъём',[40,210,90,36,260,32,435,48],[1]],
  ['Спуск',[36,49,193,35,398,70,441,206],[2]],
  ['Арка',[44,201,110,28,370,28,436,201],[1]],
  ['Чаша',[44,56,126,222,354,222,436,56],[2]],
  ['Горка',[36,180,302,200,335,28,444,36],[2]],
  ['Крючок',[44,170,445,225,414,26,240,74],[1]],

  ['Купол',[75,215,75,24,405,24,405,215],[1,2]],
  ['Качели',[55,42,146,224,350,196,430,92],[1,2]],
  ['Четверть круга',[146,30,250,30,334,114,334,218],[1,2]],
  ['Волна',[34,146,120,24,335,224,446,109],[1,2]],
  ['Серпантин',[60,203,430,219,72,30,423,34],[1,2]],
  ['Петля',[154,222,431,24,49,24,326,222],[1,2]],

  ['Холм',[28,183,100,183,145,54,240,54,335,54,375,183,452,183],[1,2,5]],
  ['Ложбина',[32,70,118,32,145,186,240,186,335,186,360,32,448,70],[1,2,5]],
  ['Прилив',[32,128,64,28,172,46,240,126,308,206,410,222,448,126],[1,2,5]],
  ['Каскад',[36,79,148,207,144,36,240,126,336,216,360,42,444,181],[1,2,5]],
  ['Поворот',[35,177,200,213,268,217,240,126,212,35,350,28,445,82],[1,2,5]],
  ['Вензель',[26,156,150,29,312,194,233,126,154,58,385,221,449,110],[1,2,5]],

  ['Парус',[73,216,143,169,185,77,210,32,244,99,306,175,407,216,290,195,186,195,73,216],[1,4,5,7]],
  ['Клюв',[38,191,85,54,165,33,240,88,316,100,361,114,444,157,370,143,304,168,240,202],[1,2,5,8]],
  ['Зубец',[38,195,92,198,150,123,185,72,211,154,254,175,290,81,326,137,383,182,442,187],[1,4,5,8]],
  ['Росчерк',[44,202,130,38,311,45,380,70,289,74,191,160,119,166,255,140,365,115,438,153],[1,2,5,8]],
  ['Лента',[42,194,118,34,164,50,203,106,261,218,341,191,426,88,327,145,295,54,229,35],[1,4,5,8]],
  ['Хвост ласточки',[55,36,167,68,337,71,440,48,362,105,294,105,220,130,313,125,373,187,438,215],[1,2,5,8]],

  ['Перо',[48,214,119,128,133,33,281,56,337,61,375,35,428,32,399,113,332,209,221,178,163,162,94,189,48,214],[1,2,7,8,11]],
  ['Лист',[54,199,177,192,132,37,240,50,307,58,389,39,426,36,403,91,359,209,240,201,177,197,122,203,54,199],[1,2,5,7,8]],
  ['Рыбка',[42,132,106,31,255,34,349,128,384,100,421,87,441,63,429,109,429,153,441,199,412,164,377,163,349,128,253,219,111,225,42,132],[1,2,7,13,14]],
  ['Профиль',[103,219,62,28,267,28,291,80,303,113,345,126,350,142,344,157,322,148,306,161,316,219,283,228,218,198],[1,2,5,7,11]],
  ['В полёте',[28,39,103,57,179,73,240,170,306,80,348,57,452,39,344,109,361,163,240,214,118,166,131,101,28,39],[1,2,4,5,8]],
  ['Подпись',[31,178,163,39,194,52,134,148,83,226,257,148,239,99,212,28,129,200,267,157,360,128,396,28,344,126,306,226,400,156,448,109],[1,4,7,11,13]]
];

function curveSpec(r) {
  const [title,raw,ids]=curves[r],smooth=r>=12&&r<18;
  const vertices=[];
  for(let i=0;i<raw.length;i+=2)vertices.push(raw.slice(i,i+2));
  function path(ps){
    const verts=vertices.slice();
    ids.forEach((v,i)=>{verts[v]=ps[i];});
    if(smooth)verts[4]=verts[3].map((n,j)=>2*n-verts[2][j]);
    return {d:'M'+verts[0]+' C'+verts.slice(1).join(' '),
      lines:verts.map((p,i)=>ids.includes(i)||(smooth&&i===4)?'M'+verts[i%3===1?i-1:i+1]+'L'+p:'').join(' ')};
  }
  return {title,goal:ids.map(i=>vertices[i]),anchors:vertices.filter((p,i)=>i%3===0),path,
    detail:smooth?'Средняя ручка меняет обе дуги. Повтори пунктир':'Двигай ручки до совпадения с пунктиром',
    hint:[
      'Чем дальше ручка от конца, тем сильнее она тянет кривую к себе.',
      'Сначала настрой направление на входе в кривую, затем на выходе.',
      'Начни со средней ручки. По обе стороны от узла линия должна идти плавно.',
      'У квадратного узла можно менять каждый изгиб отдельно. Сравни наклоны.',
      'Разбей силуэт на дуги между квадратами. Перемещай ручки по очереди.'
    ][Math.floor(r/6)]};
}
function shapeSpec(r) {
  const v=r%6;
  if(r<6){
    const [title,vertices,ids]=[
      ['Треугольник',[[95,202],[240,34],[385,202]],[1]],
      ['Парус',[[200,26],[200,216],[398,216],[315,152]],[3]],
      ['Дом',[[106,210],[106,112],[240,32],[374,112],[374,210]],[1,2]],
      ['Стрелка',[[52,95],[278,95],[278,32],[428,126],[278,220],[278,157],[52,157]],[1,3]],
      ['Молния',[[156,30],[327,30],[241,107],[344,107],[128,222],[198,142],[104,142]],[0,2,4]],
      ['Корона',[[106,206],[62,47],[164,120],[240,30],[316,120],[418,47],[374,206]],[1,3,5]]
    ][v];
    return {title,goal:ids.map(i=>vertices[i]),anchors:vertices.filter((p,i)=>!ids.includes(i)),
      path:ps=>({d:'M'+vertices.map((p,i)=>ps[ids.indexOf(i)]||p).join(' L')+' Z'}),
      detail:'Перетащи круглые вершины на пунктир',
      hint:'Квадраты закреплены. Начни с вершины, соседней с квадратом.'};
  }
  if(r<12){
    const angle=[90,60,45,120,135,30][v],cx=angle>90?216:172,cy=211,radius=170;
    const project=a=>[cx+Math.cos(a*Math.PI/180)*radius,cy-Math.sin(a*Math.PI/180)*radius];
    return {title:'Угол '+angle+'°',goal:[project(angle)],anchors:[[cx,cy],project(0)],
      path:([p])=>({d:'M'+project(0)+' L'+[cx,cy]+' L'+p}),
      guide:'M'+project(0)+' A170 170 0 0 0 '+project(180),angle,project,cx,cy,
      detail:'Поверни луч по дуге на заданный угол',
      hint:'Прямой угол равен 90°. Двигай ручку по окружности. Влево угол растёт.'};
  }
  if(r<18){
    const [x,y]=[[1,1],[2,1],[3,2],[4,3],[5,4],[9,16]][v],h=156;
    const left=240-h*x/y/2;
    return {title:'Формат '+x+' ∶ '+y,goal:[[480-left,126]],anchors:[[left,48],[left,204]],
      path:([[end]])=>({d:'M'+left+' 48 H'+end+' V204 H'+left+' Z'}),
      horizontal:true,detail:'Подбери ширину рамки при заданной высоте',
      hint:'Первое число — ширина. Раздели высоту на '+y+' и возьми '+x+' таких частей.'};
  }
  const both=r>=24,vertical=both||v%2===0;
  const [title,half]=[
    ['Бабочка',[[62,37],[98,196]]],['Стрела',[[130,63],[300,83]]],
    ['Тюльпан',[[140,29],[52,113],[165,185]]],['Кристалл',[[136,45],[230,79],[344,30]]],
    ['Маска',[[103,40],[140,98],[61,160],[178,214]]],['Ракета',[[115,28],[150,78],[247,38],[358,66]]],
    ['Воздушный змей',[[113,110],[185,160]]],['Щит',[[92,58],[112,161],[184,199]]],
    ['Ваза',[[119,41],[167,100],[102,176],[130,220]]],['Эмблема',[[81,32],[118,104],[68,149],[170,181]]],
    ['Пламя',[[176,97],[133,40],[61,144],[131,211],[178,165]]],['Крылья',[[50,30],[88,105],[160,119],[108,176],[169,196]]]
  ][r-18];
  const ends=vertical?[[240,65],[240,222]]:[[47,126],[433,126]];
  if(both)ends[0]=[240,v===0?32:v===1?28:79];
  const reflect=([x,y])=>vertical?[480-x,y]:[x,252-y];
  function path(ps){
    const a=both?ps:half, b=both?ps.map(reflect):ps;
    return {d:'M'+ends[0]+' L'+a.join(' ')+' L'+ends[1]+' L'+b.slice().reverse().join(' ')+' Z'};
  }
  return {title,goal:both?half:half.map(reflect),anchors:both?ends:[...half,...ends],path,
    guide:vertical?'M240 10 V242':'M20 126 H460',
    detail:both?'Двигай левые вершины. Правые повторят движение':'Отрази вершины относительно оси',
    hint:both?'Сначала сравни ширину фигур вверху и внизу. Затем настрой расстояния до оси.':
      'Проведи мысленную линию от каждого квадрата поперёк оси. Отложи равное расстояние.'};
}

const dist=([x,y],[a,b])=>Math.hypot(x-a,y-b);
function drawing(c){
  const {board,info,round:r,finish,heading,detail}=c;
  const curve=c.id==='practice-bezier',level=Math.floor(r/6);
  const spec=curve?curveSpec(r):shapeSpec(r);
  const {goal,path,anchors,angle,guide}=spec;
  let degrees=angle?angle+(r%2?34:-32):0;
  const points=[];
  goal.forEach(([x,y],i)=>{
    if(angle)return points.push(spec.project(degrees));
    if(spec.horizontal)return points.push([x+(r%2?46:-58),y]);
    // Space initial controls apart even when a silhouette doubles back.
    const options=Array.from({length:16},(_,j)=>{
      const a=(r*3+i*5+j)*Math.PI/8,rad=42+((i+r)%4)*8;
      return [Math.round(x+Math.cos(a)*rad),Math.round(y+Math.sin(a)*rad)];
    }).filter(([x,y])=>x>=25&&x<=455&&y>=26&&y<=226&&(r<24||curve||x<=215));
    const space=p=>Math.min(...[...points,...anchors,...goal].map(q=>dist(p,q)));
    points.push(options.sort((a,b)=>space(b)-space(a))[0]);
  });
  heading.textContent=spec.title;
  detail.textContent=spec.detail;
  c.hint?.(spec.hint);
  info.textContent=matchMedia('(pointer:coarse)').matches?'Тяни за круглые точки':'Tab и стрелки';
  const stage=node('div','drawing',board);
  stage.innerHTML='<svg viewBox="0 0 480 252" aria-hidden="true"><path class="dv-reference" d="'+path(goal).d+'"/><path class="dv-live"/><path class="dv-levers"/><path class="dv-guide" d="'+(guide||'')+'"/><g class="dv-anchors">'+anchors.map(([x,y])=>'<rect x="'+(x-5)+'" y="'+(y-5)+'" width="10" height="10" rx="1"/>').join('')+'</g><path class="dv-correction"/></svg>';
  const [reference,live,levers,,correction]=stage.querySelectorAll('path');
  // Angle, ratio and reflection are estimation tasks. Reveal the solution after checking.
  if(!curve&&level>=1&&level<=3)stage.classList.add('dv-estimate');
  const buttons=[];
  function render(){
    const {d,lines=''}=path(points);
    live.setAttribute('d',d);
    levers.setAttribute('d',lines);
    buttons.forEach((b,i)=>{
      b.style.left=points[i][0]/4.8+'%';b.style.top=points[i][1]/2.52+'%';
    });
  }
  function deviation(){
    if(angle)return Math.abs(degrees-angle);
    if(!curve)return Math.max(...points.map((p,i)=>dist(p,goal[i])));
    const a=reference.getTotalLength(),b=live.getTotalLength();
    let error=0;
    for(let i=0;i<=120;i++){
      const target=reference.getPointAtLength(a*i/120),actual=live.getPointAtLength(b*i/120);
      error=Math.max(error,Math.hypot(target.x-actual.x,target.y-actual.y));
    }
    return error;
  }
  function check(){
    const error=deviation(),tolerance=(angle?5:curve?[6,5,4,3.5,2.5][level]:[8,5,5,4,3][level])*(1-r%6*.06);
    stage.classList.add('dv-checked');
    buttons.forEach(btn=>btn.disabled=true);
    const distance=angle?Math.round(error)+'°':(error*stage.clientWidth/480).toFixed(1).replace('.',',')+' px';
    if(error>tolerance){
      correction.setAttribute('d',points.map((p,i)=>'M'+p+' L'+goal[i]).join(' '));
      detail.textContent=angle?'Получилось '+Math.round(degrees)+'°. Эталон показан пунктиром':'Оранжевые линии показывают сдвиг до эталона';
    }
    finish(score(error,initial,tolerance,level),error<=tolerance?'Точное совпадение':'Отклонение до '+distance);
  }
  for(const [i,p] of points.entries()){
    const btn=node('button','pin',stage);
    btn.type='button';
    btn.setAttribute('aria-label',(curve?'Ручка ':'Вершина ')+(i+1)+' из '+points.length);
    buttons.push(btn);
    draggable(c,btn,1,(dx,dy,pointer)=>{
      if(angle){
        if(pointer){
          const rect=stage.getBoundingClientRect();
          const x=(pointer.clientX-rect.x)*480/rect.width,y=(pointer.clientY-rect.y)*252/rect.height;
          degrees=Math.atan2(Math.max(0,spec.cy-y),x-spec.cx)*180/Math.PI;
        }else degrees-=dx+dy;
        degrees=clamp(degrees,5,155);
        [p[0],p[1]]=spec.project(degrees);
      }else{
        p[0]=clamp(p[0]+dx,spec.horizontal?anchors[0][0]+24:20,!curve&&r>=24?222:460);
        if(!spec.horizontal)p[1]=clamp(p[1]+dy,20,232);
        if(pointer?.type==='pointerup'&&(curve||level===0||level===4)&&dist(p,goal[i])<=5){
          [p[0],p[1]]=goal[i];
        }
      }
      render();
    },()=>480/stage.getBoundingClientRect().width,check,spec.horizontal);
  }
  render();
  const initial=deviation();
  c.submit(check);
  return buttons[0];
}

// Positive tracking is deliberately different for short display words. Use the
// native font's kerning for each pair and keep the entire suffix together.
const words=[
  'AV','WA','To','Ta','Yo','VA',
  'ГА','УА','ТО','РА','АТ','ТА',
  'ДОМ','САД','ЛУК','ТОМ','ЧАЙ','ГОД',
  'ВОДА','УТРО','ЛИГА','ТЕМА','ВОЛЯ','ЁЛКА',
  'Волна','Такси','Трава','Город','Афиша','Книга'
];

function kerning(c){
  const {board,info,round:r,finish,heading,detail}=c;
  const level=Math.floor(r/6),word=words[r];
  heading.textContent='Кернинг · '+word;
  detail.textContent=word.length===2?'Сдвинь вторую букву, как в образце':'Сдвигай буквы слева направо. За буквой движется всё слово справа';
  info.textContent=matchMedia('(pointer:coarse)').matches?'Сдвигай буквы':'Tab и стрелки';
  c.hint?.([
    'Смотри на белый просвет между диагоналями. Следи за верхним краем у «Т».',
    'Сравни с образцом площадь просвета. Свес буквы может заходить над соседней.',
    'Сначала настрой второй знак. Последний поедет вслед за ним.',
    'Сверяй буквы попарно слева направо. Ориентируйся на центры просветов.',
    'Учитывай и высоту, и форму букв. Округлые края зрительно добавляют воздуха.'
  ][level]);
  const stage=node('div','type',board);
  stage.style.setProperty('--dv-letter-size',(86/word.length)+'cqw');
  node('span','caption',stage,'Образец');
  const model=node('div','model',stage);
  const line=node('div','word',stage);
  const sliders=[];
  const deviation=()=>Math.max(...sliders.map(b=>Math.abs(b.x)));
  function check(){
    const error=deviation();
    sliders.forEach(({el})=>el.disabled=true);
    stage.classList.add('dv-checked');
    const tolerance=[.032,.025,.02,.016,.012][level]-.001*(r%6);
    const result=score(error,initial,tolerance,level);
    const i=sliders.findIndex(b=>Math.abs(b.x)===error);
    if(result<100)detail.textContent='Пара «'+word.slice(i,i+2)+'» получилась '+(sliders[i].x>0?'слишком широкой':'слишком тесной');
    finish(result,result===100?'Буквы на месте':'Эталон отмечен контуром');
  }
  const metrics=document.createElement('canvas').getContext('2d');
  metrics.font='550 200px '+getComputedStyle(line).fontFamily;
  metrics.fontKerning='normal';
  const width=text=>metrics.measureText(text).width;
  function refresh(){
    let shift=0;
    for(const b of sliders){
      shift+=b.x;
      b.el.style.transform='translateX('+shift+'em)';
    }
  }
  for(const [i,letter] of [...word].entries()){
    const gap=i?((width(word[i-1]+letter)-width(letter)-width(word[i-1]))/200+.08)+'em':'0';
    node('span','glyph',model,letter).style.marginLeft=gap;
    const slot=node('span','slot',line,letter);
    slot.style.marginLeft=gap;
    if(!i)continue;
    slot.classList.add('dv-shift');
    const el=node('button','letter',slot,letter);
    el.type='button';
    el.setAttribute('aria-label','Интервал '+word.slice(i-1,i+1)+', позиция '+i);
    const b={el,x:((r+i)%2?-1:1)*(.18-(r%6)*.012-level*.014+(i%2)*.018)};
    sliders.push(b);
    const move=(dx,dy,pointer)=>{
      b.x=clamp(b.x+dx,-.20,.22);
      if(pointer?.type==='pointerup'&&Math.abs(b.x)<.018)b.x=0;
      refresh();
    };
    draggable(c,el,.005,move,()=>1/parseFloat(getComputedStyle(el).fontSize),check,true);
  }
  refresh();
  const initial=deviation();
  c.submit(check);return sliders[0].el;
}
// Each group of six has different operand geometry. 0 union, 1 intersection,
// 2 subtraction, 3 exclusive or, 4 reversed subtraction.
const combinations=[
  ['Линза',1],['Серп',2],['Свод',0],['Уголок',2],['Створки',3],['Крест',1],
  ['Сердцевина',1,1],['Прорезь',0,2],['Мозаика',2,0],['Прожектор',3,1],['Блики',1,3],['Зажим',3,2],
  ['Края',0,1,2],['Паз',2,0,2],['Лепестки',3,3,1],['Накладка',1,0,3],['Клапан',3,2,0],['Печать',0,3,2],
  ['Звенья',1,1,0],['Маски',0,0,1],['Коллаж',2,2,0],['Рамка',0,1,2],['Перья',3,2,1],['Шеврон',1,0,3],
  ['Инверсия',4,0,1],['Резец',3,4,0],['Осколки',1,3,4],['Контрформа',4,2,3],['Флюгер',4,4,0],['Орнамент',3,4,4]
];

function booleanRound(c){
  const {board,info,round:r,finish,heading,detail}=c;
  const [title,...answer]=combinations[r],level=Math.floor(r/6),v=r%6;
  const grouped=level>=3,count=level===4?5:level===0&&v<3?3:4;
  const names=['Сложить','Пересечь','Вычесть','Исключить','Наоборот'];
  const labels=grouped?['A и B','C и D','Итог']:['A и B','Затем C','Затем D'];
  heading.textContent=title;
  detail.textContent=grouped?'Собери две пары и выбери операцию между ними':level?'Примени операции по очереди, чтобы повторить образец':'Подбери операцию для двух фигур';
  info.textContent=level===4?'Наоборот — из второй вычесть первую':level?'Исключить — убрать общее':'Сравни контуры';
  c.hint?.([
    'Пересечение сохраняет только общую область. Вычитание оставляет часть первой фигуры.',
    'Вторая операция действует на результат первой. Сначала посмотри, что осталось от C.',
    'Начни мысленно с последнего слоя D. Проверь, где он перекрывает уже собранную фигуру.',
    'Собери A и B отдельно от C и D. Последняя операция действует на две готовые группы.',
    '«Наоборот» меняет порядок вычитания. Для пар это B минус A или D минус C, для итога — вторая пара минус первая.'
  ][level]+' Первая операция — «'+names[answer[0]].toLowerCase()+'».');
  const stage=node('div','combine',board);
  const pair=node('div','panels',stage);
  const controls=node('div','selects',stage);
  function canvas(label){
    const sample=node('div','sample',pair);
    node('span','caption',sample,label);
    const cnv=node('canvas','figure',sample);cnv.width=500;cnv.height=416;
    return cnv.getContext('2d');
  }
  const model=canvas('Образец'),live=canvas('Результат');
  // Sample the 16 possible coverage regions once. Equivalent solutions get
  // the same score regardless of antialiasing along shared edges.
  const buffer=document.createElement('canvas');
  buffer.width=500;buffer.height=416;
  const ctx=buffer.getContext('2d',{willReadFrequently:true});
  ctx.scale(2,2);
  const shapes=[],regions=new Uint8Array(500*416),population=new Uint32Array(16);
  const anchors=[[33,101],[218,102],[124,16],[123,192]];
  const forms=['ooor','orod','rodr','ddrr','dooo','rrdd'][v];
  for(let i=0;i<=answer.length;i++){
    const p=new Path2D(),[x,y]=[[85,104],[165,104],[125,77],[125,131]][i];
    const radius=60+level;
    if(forms[i]==='o')p.arc(x,y,radius,0,Math.PI*2);
    if(forms[i]==='r')p.rect(x-58,y-56,116,112);
    if(forms[i]==='d'){
      p.moveTo(x,y-70);p.lineTo(x+70,y);p.lineTo(x,y+70);p.lineTo(x-70,y);p.closePath();
    }
    shapes.push(p);ctx.clearRect(0,0,250,208);ctx.fill(p);
    const data=ctx.getImageData(0,0,500,416).data;
    for(let j=0;j<regions.length;j++)if(data[j*4+3]>127)regions[j]|=1<<i;
  }
  for(const n of regions)population[n]++;
  function results(seq){
    const op=(a,b,k)=>[a||b,a&&b,a&&!b,a!==b,b&&!a][k];
    return Array.from({length:16},(_,bits)=>{
      const [a,b,x,y]=[1,2,4,8].map(n=>!!(bits&n));
      const first=op(a,b,seq[0]);
      if(grouped)return op(first,op(x,y,seq[1]),seq[2]);
      if(seq.length===1)return first;
      const second=op(first,x,seq[1]);
      return seq.length===2?second:op(second,y,seq[2]);
    });
  }
  const current=answer.map((_,i)=>i?0:answer[0]===0?1:0);
  const goal=results(answer);
  function paint(out,mask,lines){
    const image=out.createImageData(500,416);
    for(let i=0;i<regions.length;i++){
      if(!mask[regions[i]])continue;
      image.data[i*4]=145;image.data[i*4+1]=105;image.data[i*4+2]=230;image.data[i*4+3]=255;
    }
    out.putImageData(image,0,0);
    if(!lines)return;
    out.save();out.scale(2,2);
    out.strokeStyle=getComputedStyle(stage).getPropertyValue('--dp-soft');out.lineWidth=1.1;out.setLineDash([5,4]);
    shapes.forEach(p=>out.stroke(p));
    out.font='bold 18px sans-serif';out.textAlign='center';out.textBaseline='middle';
    shapes.forEach((p,i)=>{
      const [x,y]=anchors[i];
      out.fillStyle='#26233e';out.beginPath();out.arc(x,y,13,0,2*Math.PI);out.fill();
      out.fillStyle='white';out.fillText('ABCD'[i],x,y+1);
    });
    out.restore();
  }
  paint(model,goal,false);paint(live,results(current),true);
  const selects=current.map((val,i)=>{
    const label=node('label','field',controls);
    node('span','caption',label,labels[i]);
    const select=node('select','operation',label);
    for(let j=0;j<count;j++)select.add(new Option(names[j],j));
    select.value=String(val);
    c.listen(select,'change',()=>{current[i]=Number(select.value);paint(live,results(current),true);});
    return select;
  });
  const difference=mask=>population.reduce((n,area,bits)=>n+(goal[bits]!==mask[bits]?area:0),0);
  const initial=difference(results(current));
  c.submit(()=>{
    selects.forEach(s=>s.disabled=true);
    const mask=results(current),error=difference(mask);
    paint(live,mask,false);
    if(error)detail.textContent='Решение — '+answer.map(i=>names[i]).join(' → ');
    const union=population.reduce((n,area,bits)=>n+(goal[bits]||mask[bits]?area:0),0);
    finish(error===0?100:Math.round(95*clamp(1-error/initial,0,1)),error===0?'Фигуры совпали':'Совпадение '+Math.round((1-error/union)*100)+'%');
  });
  return selects[0];
}

// Weight, size, leading and tracking. CSS uses the five Inter weights available
// in the portfolio. Text and line breaks stay constant while the player edits.
const specimens=[
  ['ВХОДНОЙ','БИЛЕТ',800,19,23,.4],['Свет над','заливом',600,18,24,0],
  ['«Пора','лететь»',400,19,24,.2],['Рис. 1','Фасад',500,15,20,.4],
  ['Город','и ветер',700,17,23,0],['Привет,','Артём!',500,18,24,0],
  ['КИНО','В ПАРКЕ',800,20,24,.4],['Город','у воды',600,17,25,0],
  ['«Выше','облаков»',500,19,24,-.2],['Илл. 4','Берег',400,13,19,.3],
  ['Круги','на воде',700,18,26,0],['Доброе','утро!',600,16,24,0],
  ['МАРШ','ОГНЕЙ',800,18,20,.3],['Новая','сцена',600,17,26,0],
  ['«Ветер','с моря»',400,16,24,.2],['Кадр 8','Площадь',500,14,18,0],
  ['История','шрифта',700,18,28,-.2],['Жду на','мосту',400,15,22,.2],
  ['СЕАНС','В 18:00',800,19,22,1],['Музей','во дворе',600,17,23,-.4],
  ['«Ищи','свой путь»',500,16,22,.6],['План 3','Анфилада',400,13,18,.8],
  ['Истоки','формы',700,18,25,-.2],['Спасибо','за ответ',400,15,22,.2],
  ['ЛУНА','В ИЮЛЕ',800,19.5,23,.4],['Кофе','с собой',600,16.5,24,.6],
  ['«Время','света»',500,17,25.5,-.4],['Схема 2','Север',400,13.5,19,.3],
  ['Детали','фасада',700,18.5,24.5,-.3],['До новой','встречи!',500,15.5,22.5,.1]
];

function paragraph(c){
  const {board,info,round:r,finish,heading,detail}=c;
  const [first,second,...goal]=specimens[r],level=Math.floor(r/6),v=r%6;
  const options=[['Вес',400,800,100],['Кегль',12,20,level===4?.5:1],
    ['Строка',18,29,level===4?.5:1],['Трекинг',-.8,1.2,level===4?.1:.2]];
  const fields=[
    [0],v<3?[1]:[0,1],v<2?[2]:[1,2],v<2?[3]:v<4?[0,3]:[1,2,3],
    [[0,2],[1,3],[0,2,3],[1,2,3],[0,1,2,3],[0,1,2,3]][v]
  ][level];
  const current=goal.slice();
  for(const i of fields){
    const [,min,max,step]=options[i],mid=(min+max)/2;
    const distance=i===0?[3,2,2,2,1,1][v]:[5,4,4,3,3,2][v];
    current[i]=+clamp(goal[i]+(goal[i]>=mid?-1:1)*step*distance,min,max).toFixed(2);
  }
  heading.textContent=['Афиша','Лид','Цитата','Подпись','Статья','Письмо'][v]+' · '+['вес','кегль','интерлиньяж','трекинг','набор'][level];
  detail.textContent=['Повтори толщину штрихов','Подбери размер букв по образцу','Повтори ритм строк','Сравни расстояния между буквами','Восстанови все параметры текста'][level];
  info.textContent='Удерживай свой текст для сравнения';
  c.hint?.([
    'Сравни толщину вертикальных штрихов. Увеличение веса делает их темнее.',
    'Смотри на высоту прописных букв. Кегль влияет и на длину строки.',
    'Интерлиньяж измеряют между базовыми линиями. Сначала сравни высоту букв.',
    'Сравни длину самой длинной строки. Положительный трекинг раздвигает буквы.',
    'Начни с толщины штрихов и кегля. Затем сравни высоту строк и расстояния между буквами.'
  ][level]+' Удерживай свой текст или пробел над ним, чтобы увидеть образец.');
  const stage=node('div','paragraph',board);
  const pair=node('div','pages',stage);
  const adjust=node('div','adjust',stage);
  function example(title,interactive){
    const wrapper=node(interactive?'button':'div','page',pair);
    node('span','caption',wrapper,title);
    return node('span','copy',wrapper,first+'\n'+second);
  }
  function apply(p,[weight,size,line,spacing]){
    p.style.fontWeight=weight;
    p.style.fontSize=size+'px';p.style.lineHeight=line+'px';p.style.letterSpacing=spacing+'px';
  }
  apply(example('Образец'),goal);
  const sample=example('Твой набор',true),compare=sample.parentNode;
  compare.type='button';
  compare.setAttribute('aria-label','Удерживай для сравнения с образцом');
  const peek=on=>{
    apply(sample,on?goal:current);
    compare.firstChild.textContent=on?'Образец':'Твой набор';
    compare.classList.toggle('dv-comparing',on);
  };
  c.listen(compare,'pointerdown',e=>{compare.setPointerCapture(e.pointerId);peek(true);});
  for(const type of ['pointerup','lostpointercapture','blur'])c.listen(compare,type,()=>peek(false));
  c.listen(compare,'keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();peek(true);}});
  c.listen(compare,'keyup',e=>{if(e.key===' '||e.key==='Enter')peek(false);});
  apply(sample,current);
  const deviation=()=>fields.reduce((n,i)=>n+Math.abs(goal[i]-current[i])/options[i][3],0);
  const initial=deviation();
  const inputs=fields.map(i=>{
    const [label,min,max,step]=options[i];
    const parent=node('label','field',adjust);
    const caption=node('span','caption',parent,label+' ');
    const output=node('b','value',caption,String(current[i]).replace('.',','));
    const control=node('input','range',parent);
    Object.assign(control,{type:'range',min,max,step,value:current[i]});
    c.listen(control,'input',()=>{
      current[i]=control.valueAsNumber;
      output.textContent=control.value.replace('.',',');
      apply(sample,current);
    });
    c.listen(control,'keydown',e=>{if(e.key==='Enter'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();check();}});
    return control;
  });
  function check(){
    peek(false);
    compare.disabled=true;
    inputs.forEach(input=>input.disabled=true);
    const error=deviation();
    if(error){
      detail.textContent=fields.map(i=>options[i][0]+' '+String(goal[i]).replace('.',',')).join('  ·  ');
      inputs.forEach((input,i)=>input.closest('label').classList.toggle('dv-missed',current[fields[i]]!==goal[fields[i]]));
    }
    finish(score(error,initial,0,level),error?'Сверь значения сверху':'Набор совпал');
  }
  c.submit(check);
  return inputs[0];
}
