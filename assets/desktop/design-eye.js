const random=(lo,hi)=>lo+Math.floor(Math.random()*(hi-lo+1));
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const arrows={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
const plain=e=>!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing;
const coord=(el,x,y)=>{el.style.left=x+'%';el.style.top=y+'%';};

export function eyeRound(c){
  if(c.id==='practice-focus')return aim(c);
  if(c.id==='practice-space')return spacing(c);
  return tint(c);
}

// Diametrically opposite points or equal rotations about the same centre.
function radial(n,blade=false){
  const vertices=[];
  const point=(angle,r)=>{
    vertices.push((50+Math.cos(angle)*r)+'% '+(50+Math.sin(angle)*r)+'%');
  };
  for(let i=0;i<n;i++){
    const angle=i*2*Math.PI/n-Math.PI/2;
    point(angle,49);
    if(blade){
      point(angle+1.9/n,46);
      point(angle+3.6/n,13);
    }
  }
  return vertices.join(',');
}
const outlines={
  circle:'circle(48%)',square:'inset(12% round 5%)',rect:'inset(24% 7% round 7%)',
  ellipse:'ellipse(48% 29%)',diamond:'polygon(50% 1%,88% 50%,50% 99%,12% 50%)',
  triangle:'polygon('+radial(3)+')',pentagon:'polygon('+radial(5)+')',hex:'polygon('+radial(6)+')',
  cross:'polygon(34% 4%,66% 4%,66% 34%,96% 34%,96% 66%,66% 66%,66% 96%,34% 96%,34% 66%,4% 66%,4% 34%,34% 34%)',
  skew:'polygon(29% 20%,98% 20%,71% 80%,2% 80%)',
  zig:'polygon(14% 12%,86% 12%,86% 30%,44% 69%,86% 69%,86% 88%,14% 88%,14% 70%,56% 31%,14% 31%)',
  stair:'polygon(3% 39%,42% 39%,42% 7%,97% 7%,97% 61%,58% 61%,58% 93%,3% 93%)',
  fan3:'polygon('+radial(3,true)+')',fan4:'polygon('+radial(4,true)+')',fan5:'polygon('+radial(5,true)+')'
};
const forms=[
  ['circle','square','rect','ellipse','diamond','triangle'],
  ['rect','ellipse','diamond','pentagon','cross','hex'],
  ['skew','zig','stair','fan3','fan4','fan5'],
  ['circle','square','ellipse','diamond','hex','cross'],
  ['circle','square','diamond','ellipse','skew','fan5']
];

function aim({board,heading,detail,round,info,submit,finish,listen,hint}){
  const stage=Math.floor(round/6),i=round%6,form=forms[stage][i];
  const angle=[0,17+i*9,8+i*12,18+i*5,9+i*7][stage]*(random(0,1)?1:-1);
  heading.textContent=['Где центр фигуры?','Найди центр поворота','Где ось вращения?','Восстанови фигуру','Не верь фону'][stage];
  detail.textContent=stage===3?'Представь целую фигуру и отметь её центр':stage===4?'Найди центр цветной фигуры, игнорируя линии фона':'Поставь прицел в центр и проверь попадание';
  hint([
    form==='triangle'?'От вершины до центра две трети расстояния до середины противоположной стороны.':'Сравни расстояния до противоположных краёв. Сначала по горизонтали, потом по вертикали.',
    'Представь, что крутишь фигуру. Какая точка останется на месте?',
    i<3?'Мысленно соедини противоположные углы. Середина отрезка и есть центр.':'Представь, что одна лопасть поворачивается на место соседней. Цель в центре этого вращения.',
    'Продли оборванные края. Смотри на контур целиком, не на площадь видимой части.',
    'Линии сдвинуты специально. Сравни расстояния от прицела до противоположных точек контура.'
  ][stage]);
  info.innerHTML='<span class="dp-keys">Стрелки для точности · Enter для проверки</span><span class="dp-touch">Потяни прицел для точной наводки</span>';
  board.innerHTML=`<button type="button" class="dp-focus" aria-label="Навести прицел стрелками. Enter для проверки">
    <i class="dp-shape"></i><i class="dp-center"></i><i class="dp-sight"></i>
    <svg class="dp-trace" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line vector-effect="non-scaling-stroke"/></svg>
    </button>`;
  const action=board.firstElementChild,shape=action.children[0],center=action.children[1],sight=action.children[2];
  const x=random(40,60),y=random(40,60);
  coord(shape,x,y);coord(center,x,y);
  shape.style.cssText+=`--h:${random(0,359)};--diam:${73-stage*4-i};--angle:${angle}deg;clip-path:${outlines[form]}`;
  if(stage===3)shape.style.maskImage=`conic-gradient(from ${random(0,359)}deg,transparent ${10+i*5}%,#000 0)`;
  if(stage===4)action.classList.add('dp-illusion-'+i);
  // The lens shows only the player's cursor and the contour, never the answer.
  const lens=document.createElement('span'),replica=shape.cloneNode();
  lens.className='dp-lens';lens.hidden=true;lens.ariaHidden='true';
  lens.append(replica);
  action.append(lens);
  let sx=50,sy=50,drag;
  function magnify(r){
    lens.hidden=false;
    lens.style.left=sx>50?'8px':'auto';
    lens.style.right=sx>50?'auto':'8px';
    lens.style.top=sy>50?'8px':'auto';
    lens.style.bottom=sy>50?'auto':'8px';
    replica.style.left='calc(50% + '+(x-sx)*r.width*.03+'px)';
    replica.style.top='calc(50% + '+(y-sy)*r.height*.03+'px)';
  }
  function point(a,b){
    sx=clamp(a,0,100);sy=clamp(b,0,100);
    coord(sight,sx,sy);
    action.classList.add('dp-aiming');
  }
  function answer(){
    if(!action.classList.contains('dp-aiming')){
      info.textContent=matchMedia('(pointer:coarse)').matches?'Коснись центра фигуры':'Укажи центр мышью или стрелками';
      action.focus({preventScroll:true});
      return;
    }
    const rect=action.getBoundingClientRect();
    const dx=(sx-x)*rect.width/100,dy=(sy-y)*rect.height/100;
    const d=Math.hypot(dx,dy),pct=d*100/shape.offsetWidth;
    const line=action.querySelector('line');
    for(const [attr,value] of Object.entries({x1:sx,y1:sy,x2:x,y2:y}))line.setAttribute(attr,value);
    shape.style.maskImage='none';
    lens.hidden=true;
    action.disabled=true;
    const miss=Math.max(0,Math.ceil(pct-1-1e-6));
    finish(100-miss*5,miss?'До центра '+Math.round(d)+' px · '+Math.round(pct)+'%':'В яблочко!');
  }
  submit(answer);
  listen(action,'pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    const r=action.getBoundingClientRect(),a=100*(e.clientX-r.left)/r.width,b=100*(e.clientY-r.top)/r.height;
    const fine=action.classList.contains('dp-aiming')&&Math.hypot((a-sx)*r.width,(b-sy)*r.height)/100<22;
    if(!fine)point(a,b);
    if(e.pointerType!=='mouse')magnify(r);
    action.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,sx,sy,r,scale:fine?25:100};
  });
  listen(action,'pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    const {x,y,sx,sy,scale,r}=drag;
    point(sx+(e.clientX-x)*scale/r.width,sy+(e.clientY-y)*scale/r.height);
    if(!lens.hidden)magnify(r);
  });
  listen(action,'lostpointercapture',()=>{drag=null;lens.hidden=true;});
  listen(action,'keydown',e=>{
    if(!plain(e))return;
    if(e.key==='Enter'||e.key===' '){e.preventDefault();answer();return;}
    const vector=arrows[e.key];
    if(!vector)return;
    e.preventDefault();
    const step=e.shiftKey?5:1;
    point(sx+vector[0]*100*step/action.clientWidth,sy+vector[1]*100*step/action.clientHeight);
  });
  return action;
}

// Digits give relative gaps, separators pin a block to its solved location.
const rhythms=[
  ['11','11','111','111','1111','11111'],
  ['11','111','111','1111','1111','11111'],
  ['11|11','11|11','111|11','11|111','11|11|11','11|11|11'],
  ['12','121','212','1231','13231','213212'],
  ['12|21','112|31','23|121','312|213','12|23|31','132|213']
];
function spacing({round,board,heading,detail,info,submit,finish,listen,hint,svg}){
  const stage=Math.floor(round/6),i=round%6;
  const pattern=rhythms[stage][i],weights=pattern.replaceAll('|','').split('').map(Number);
  const fixed=new Set([0,weights.length]);
  let split=0;
  for(const char of pattern)if(char==='|')fixed.add(split);else split++;
  const vertical=stage>=2&&i%2===1;
  const axis=vertical?'top':'left',length=vertical?'height':'width',client=vertical?'clientY':'clientX';
  const unit=Math.floor((stage?480:540)/weights.reduce((a,b)=>a+b));
  const widths=Array.from({length:weights.length+1},(_,j)=>{
    if(!stage)return [194,125,155,96,98,70][i];
    return fixed.has(j)?random(45,76):random(86,134);
  });
  const targets=[];
  let size=0;
  for(const [j,w] of widths.entries()){
    targets.push(size);
    size+=w+unit*(weights[j]||0);
  }
  const pct=n=>n/size*100+'%';
  heading.textContent=stage<3?'Выровняй интервалы':'Задай ритм';
  detail.textContent=stage<3?'Сделай зазоры между блоками одинаковыми':
    (vertical?'Сверху вниз':'Слева направо')+' · '+weights.join(' : ');
  hint(['Смотри на края блоков. Между каждой парой должно остаться одинаковое расстояние.',
    'Ширина у блоков разная. Сравнивай пустое место между ними, а не их центры.',
    'Замки отмечают опоры. Начни с короткого ряда между двумя замками.',
    'Цифры показывают соотношение просветов. На двойку оставь вдвое больше места, чем на единицу.',
    'Сначала расставь блоки по одну сторону замка. Используй самый узкий промежуток как мерку для остальных.'][stage]);
  info.textContent='Выбери блок и подвинь его';
  board.innerHTML=`<div class="dp-rail ${vertical?'dp-vertical':''}">
    <div class="dp-lane"></div>
    <div class="dp-fine"><button type="button" aria-label="Сдвинуть ${vertical?'вверх':'влево'}">${vertical?'↑':'←'}</button>
    <button type="button" class="dp-pick" title="Следующий блок"></button><button type="button" aria-label="Сдвинуть ${vertical?'вниз':'вправо'}">${vertical?'↓':'→'}</button></div>
    </div>`;
  const lane=board.querySelector('.dp-lane'),tools=board.querySelector('.dp-fine'),label=tools.querySelector('.dp-pick');
  const movable=[];
  let selected,drag;
  function select(b){
    selected?.el.classList.remove('dp-picked');
    selected=b;b.el.classList.add('dp-picked');
    label.textContent='Блок '+(movable.indexOf(b)+1);
    label.setAttribute('aria-label',label.textContent+' из '+movable.length+'. Выбрать следующий блок');
  }
  const blocks=widths.map((w,j)=>{
    const el=document.createElement('span'),pinned=fixed.has(j);
    el.className='dp-block '+(pinned?'dp-lock':'dp-move');
    el.style[length]=pct(w);el.style[axis]=pct(targets[j]);lane.append(el);
    const block={el,j,x:targets[j],w};
    if(pinned){el.innerHTML=svg('lock');return block;}
    movable.push(block);el.tabIndex=0;
    el.setAttribute('role','slider');el.setAttribute('aria-label','Блок '+movable.length);
    el.setAttribute('aria-orientation',vertical?'vertical':'horizontal');
    el.setAttribute('aria-valuemax',size);
    el.innerHTML='<i></i>';
    listen(el,'focus',()=>select(block));
    listen(el,'pointerdown',e=>{
      if(!e.isPrimary||e.button!==0||drag)return;
      el.focus({preventScroll:true});select(block);el.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e[client],from:block.x,width:lane.getBoundingClientRect()[length]};
      e.preventDefault();
    });
    listen(el,'pointermove',e=>{
      if(drag?.id===e.pointerId)move(block,drag.from+(e[client]-drag.x)*size/drag.width);
    });
    listen(el,'lostpointercapture',()=>{drag=null;});
    listen(el,'keydown',e=>{
      if(!plain(e))return;
      if(e.key==='Enter'){e.preventDefault();answer();return;}
      const dir=arrows[e.key];
      if(!dir)return;
      e.preventDefault();move(block,block.x+(dir[0]+(vertical?dir[1]:-dir[1]))*(e.shiftKey?10:1));
    });
    return block;
  });
  function move(b,x){
    const prev=blocks[b.j-1],next=blocks[b.j+1];
    b.x=clamp(Math.round(x),prev.x+prev.w+8,next.x-b.w-8);
    b.el.style[axis]=pct(b.x);
    b.el.setAttribute('aria-valuenow',b.x);
  }
  const sign=random(0,1)?1:-1;
  movable.forEach((b,index)=>{
    const step=Math.min(weights[b.j-1],weights[b.j])*unit;
    move(b,b.x+(index%2?sign:-sign)*step*random(29,40)/100);
  });
  select(movable[0]);
  label.disabled=movable.length===1;
  listen(label,'click',()=>select(movable[(movable.indexOf(selected)+1)%movable.length]));
  [...tools.querySelectorAll('button:not(.dp-pick)')].forEach((el,j)=>{
    listen(el,'click',()=>move(selected,selected.x+(j?1:-1)));
  });
  function answer(){
    let worst=0,incorrect=0;
    const scale=lane.getBoundingClientRect()[length]/size;
    const tol=[9,7,5,4,2][stage];
    for(const [j,weight] of weights.entries()){
      const start=blocks[j].x+widths[j],actual=blocks[j+1].x-start;
      const delta=actual-unit*weight;
      if(Math.abs(delta)>Math.abs(worst)){worst=delta;incorrect=j;}
      const line=document.createElement('span');
      line.className='dp-ruler';
      line.style[axis]=pct(start);line.style[length]=pct(actual);
      line.innerHTML='<b>'+Math.round(actual*scale)+'</b>';
      lane.append(line);
    }
    const error=Math.max(0,Math.abs(worst)-tol);
    if(error)lane.querySelectorAll('.dp-ruler')[incorrect].classList.add('dp-off');
    for(const b of movable){
      b.el.tabIndex=-1;b.el.setAttribute('aria-disabled','true');
      const mark=document.createElement('span');
      mark.className='dp-target';mark.style[axis]=pct(targets[b.j]);mark.style[length]=pct(b.w);lane.append(mark);
    }
    tools.style.visibility='hidden';
    finish(100-error*160/unit,error?'Зазор '+(incorrect+1)+(worst>0?' шире на ':' уже на ')+Math.max(1,Math.round(Math.abs(worst)*scale))+' px':'Все интервалы совпали!');
  }
  submit(answer);
  return selected.el;
}

const shifts=[
  [.155,.125,.095,.075,.05,.035],
  [.07,.06,.05,.042,.034,.027],
  [65,52,44,36,28,21],
  [.075,.05,42,.048,.035,28],
  [.052,.039,32,.032,.022,18]
];
function tint({round,board,heading,detail,info,submit,finish,listen,hint,svg}){
  const stage=Math.floor(round/6),i=round%6;
  const property=stage<3?stage:i%3;
  const side=[3,4,4,5,5][stage],count=Math.max(1,stage-1);
  const channel=['светлоте','насыщенности','тону'][property];
  const options=Array.from({length:side*side},(_,k)=>k);
  const answer=new Set(),choice=new Set();
  while(answer.size<count)answer.add(options.splice(random(0,options.length-1),1)[0]);
  const base=[.7,.083,random(0,359)];
  const shift=shifts[stage][i]*(property===1?-1:random(0,1)?1:-1);
  const noise=property===0?2:0;
  // In later rounds a second attribute varies independently, even on target tiles.
  const variations=Array.from({length:side**2},(_,j)=>stage<3?0:
    (j%3===0&&stage===3?0:random(0,1)?1:-1)*(noise===0 ? .016 : 10)*(stage===3 ? .65 : 1));
  const paint=([l,c,h])=>'oklch('+l+' '+c+' '+h+')';
  heading.textContent=count===1?'Найди лишний оттенок':count===2?'Найди две плитки':'Найди три плитки';
  detail.textContent='Выбери отличия по '+channel+(stage===3||stage===4?' · '+(noise===0?'светлота':'тон')+' может меняться':'');
  hint(['Слегка расфокусируй взгляд. Ищи плитку светлее или темнее образца, даже если у неё другой тон.',
    'Сравни чистоту цвета. Ищи более серую плитку. Яркость может сбивать с толку.',
    'Сравни с образцом, где цвет теплее или холоднее. Разница в светлоте не считается.'][property]);
  board.innerHTML='<div class="dp-swatches"><div class="dp-example"><i></i>Образец</div><div class="dp-palette"></div></div>';
  board.querySelector('.dp-example i').style.background=paint(base);
  const grid=board.querySelector('.dp-palette');
  grid.style.setProperty('--side',side);
  const tiles=[];
  const update=()=>{info.textContent='Выбрано '+choice.size+' из '+count;};
  function answerNow(){
    if(choice.size!==count){info.textContent='Выбери ещё '+(count-choice.size);return;}
    let correct=0;
    for(const [j,tile] of tiles.entries()){
      const ok=answer.has(j),marked=choice.has(j);
      if(ok&&marked)correct++;
      tile.disabled=true;
      tile.innerHTML=ok?svg('check'):marked?svg('cross'):'';
      if(ok||marked)tile.setAttribute('aria-label',tile.getAttribute('aria-label')+(ok?'. Цель':'. Лишний выбор'));
    }
    const result=correct===count?'Точно!':('Найдено '+correct+' из '+count+'. Цели отмечены ✓');
    finish(correct*100/count,result);
  }
  for(let j=0;j<side*side;j++){
    const shade=base.slice();
    if(answer.has(j))shade[property]+=shift;
    shade[noise]+=variations[j];
    const tile=document.createElement('button');
    tile.type='button';tile.className='dp-tile';tile.tabIndex=j?-1:0;
    tile.setAttribute('aria-label','Ряд '+(1+Math.floor(j/side))+', столбец '+(1+j%side));
    tile.setAttribute('aria-pressed','false');
    tile.style.backgroundColor=paint(shade);
    grid.append(tile);tiles.push(tile);
    listen(tile,'keydown',e=>{
      if(!plain(e))return;
      if(e.key==='Enter'&&choice.size===count){e.preventDefault();answerNow();return;}
      const dir=arrows[e.key];
      if(!dir)return;
      e.preventDefault();
      const dest=(j+dir[0]+dir[1]*side+tiles.length)%tiles.length;
      tile.tabIndex=-1;tiles[dest].tabIndex=0;
      tiles[dest].focus({preventScroll:true});
    });
    listen(tile,'click',()=>{
      if(choice.has(j))choice.delete(j);
      else{
        if(choice.size===count){
          if(count!==1){info.textContent='Сними лишнюю отметку';return;}
          choice.clear();
        }
        choice.add(j);
      }
      tiles.forEach((b,k)=>{b.setAttribute('aria-pressed',String(choice.has(k)));b.tabIndex=j===k?0:-1;});
      update();
    });
  }
  update();submit(answerNow);
  return tiles[0];
}
