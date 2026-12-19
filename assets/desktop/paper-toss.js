import {createWorld, levels, trajectory} from './paper-physics.js';
import {drawBin, drawBody, drawSling} from './paper-props.js';
import {paintRoom} from './paper-room.js';

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const key='ak:paper-sling:v1';
const trialKey='ak:paper-rush:v1';
const trialStart=levels.findIndex(level=>level.wind);
const trialLength=levels.length-trialStart;
const icons={
  map:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  reset:'<path d="M3 4v6h6M3.3 10a9 9 0 1 1 1.5 7"/>',
  audio:'<path d="M3 9h4l5-4v14l-5-4H3z M16 9q3 3 0 6M19 6q6 6 0 12"/>',
  mute:'<path d="M3 9h4l5-4v14l-5-4H3z M16 10l5 5M21 10l-5 5"/>',
  star:'<path stroke="none" fill="currentColor" d="M12 1l3.45 7 7.7 1.13-5.58 5.44L18.9 22 12 18.4 5.1 22l1.33-7.43L.85 9.13 8.55 8z"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  arrow:'<path d="M4 12h16m-7-7 7 7-7 7"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>'
};
const icon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const tool=(id,title)=>`<button type="button" class="pt-${id}" aria-label="${title}" title="${title}">${icon(id)}</button>`;
const stars=n=>`<span class="pt-stars" aria-label="Звёзд ${n} из 3">${[1,2,3].map(i=>`<i class="${n>=i?'lit':''}">${icon('star')}</i>`).join('')}</span>`;
const number=n=>String(n).padStart(2,'0');
const focus=el=>el?.focus({preventScroll:true});

function readRecords(){
  let data;
  try{data=JSON.parse(localStorage.getItem(key))}catch{}
  return levels.map((_,i)=>{
    const row=data?.[i];
    return {score:Number.isSafeInteger(row?.score)?Math.max(0,row.score):0,
      stars:Number.isInteger(row?.stars)?clamp(row.stars,0,3):0};
  });
}
function bestTrial(){
  try{
    const data=JSON.parse(localStorage.getItem(trialKey));
    if(Number.isInteger(data?.count)&&data.count>=0&&data.count<=trialLength&&
       Number.isSafeInteger(data.score)&&data.score>=0)return data;
  }catch{}
  return {count:0,score:0};
}
function sounds(){
  let audio;
  return {
    toggle(enabled){
      if(!enabled)return true;
      try{
        audio??=new AudioContext();
        audio.resume().catch(()=>{});
        return true;
      }catch{return false}
    },
    play(freq,to,duration,delay=0,kind='sine'){
      if(!audio||audio.state==='closed')return;
      const at=audio.currentTime+delay, osc=audio.createOscillator(),gain=audio.createGain();
      osc.type=kind;
      osc.frequency.setValueAtTime(freq,at);osc.frequency.exponentialRampToValueAtTime(to,at+duration);
      gain.gain.setValueAtTime(.001,at);gain.gain.linearRampToValueAtTime(.085,at+.008);
      gain.gain.exponentialRampToValueAtTime(.001,at+duration);
      osc.connect(gain);gain.connect(audio.destination);osc.start(at);osc.stop(at+duration+.01);
    },
    destroy(){audio?.close().catch(()=>{})}
  };
}

export function mountPaper(host){
  const root=document.createElement('section');
  root.className='pt-scene';
  root.innerHTML=`
    <div class="pt-game">
      <canvas class="pt-field" tabindex="0" role="application" aria-label="Сбей стикеры бумажным шариком. Потяни его назад и отпусти. Стрелки вверх и вниз меняют угол, вправо и влево силу. Пробел — бросок, R — заново, M — карта."></canvas>
      <div class="pt-hud">
        <button class="pt-map" type="button" aria-haspopup="dialog">${icon('map')}<span><small></small><b></b></span></button>
        <div class="pt-score">${icon('star')}<strong>0</strong></div>
        <button class="pt-fast" type="button" aria-haspopup="dialog">На вылет</button>
        ${tool('mute','Включить звук')}${tool('reset','Начать уровень заново (R)')}
      </div>
      <div class="pt-wind" hidden></div>
      <div class="pt-strip">
        <span class="pt-stat pt-ammo"><canvas width="76" height="76"></canvas><b></b></span>
        <div class="pt-instruction"><strong class="pt-guide"></strong><small class="pt-keys"></small></div>
        <span class="pt-stat pt-count"><canvas width="76" height="76"></canvas><b></b></span>
      </div>
      <div class="pt-pad">
        <label>Угол <input type="range" min="0" max="78" step="1" aria-label="Угол броска"><output></output></label>
        <label>Сила <input type="range" min="15" max="100" step="1" aria-label="Сила броска"><output></output></label>
        <button type="button" class="pt-fire pt-main">Бросить${icon('arrow')}</button>
      </div>
    </div>
    <div class="pt-shade" hidden></div>
    <span class="pt-announcer" role="status" aria-live="polite"></span>`;
  host.append(root);
  const el=k=>root.querySelector('.pt-'+k);
  const panel=host.closest('.os-window'),game=el('game'),canvas=el('field'),shade=el('shade');
  const ctx=canvas.getContext('2d',{alpha:false}),room=document.createElement('canvas');
  const bg=room.getContext('2d',{alpha:false});
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const signal=new AbortController();
  const on=(target,name,fn)=>target.addEventListener(name,fn,{signal:signal.signal});
  const [tilt,force]=root.querySelectorAll('input');
  const records=readRecords(),sound=sounds();
  let trial=false,bank=0,best=bestTrial();
  const unlock=()=>{const i=records.findIndex(x=>!x.stars);return i===-1?levels.length-1:i};
  let active=false,alive=true,volume=false,world,index,tries,hits,score,combo;
  let frame=0,previous=0,clock=0,acc=0,delay=0,flight=0,dirty=true,lastImpact=-1;
  let view,drag,angle,power,aiming,phase,menu='',burst=[],path=[],lastPath=[];
  const announce=text=>el('announcer').textContent=text;
  const tone=(...args)=>{if(volume)sound.play(...args)};
  const goal=()=>levels[index].targets;
  const starsForWin=()=>Math.max(1,3-Math.max(0,levels[index].shots-tries-levels[index].par));
  const targetText=()=>`Сбито ${hits} из ${goal()}. Осталось бросков ${tries}.`;
  for(const [name,kind] of [['ammo','ball'],['count','target']]){
    const c=el(name+' canvas').getContext('2d');
    drawBody(c,{kind,id:2,x:38,y:38,angle:-.13,w:62,h:62},0);
  }
  function hud(){
    const stage=levels[index];
    const label=trial?`На вылет · ${index-trialStart+1} / ${trialLength}`:`Уровень ${index+1} / ${levels.length}`;
    el('map small').textContent=label;
    el('map b').textContent=stage.name;
    el('map').setAttribute('aria-label',`Карта уровней. ${label}, ${stage.name}`);
    el('fast').hidden=trial;
    el('reset').title=trial?'Начать серию заново (R)':'Начать уровень заново (R)';
    el('reset').setAttribute('aria-label',el('reset').title);
    el('score strong').textContent=score+bank;
    el('wind').hidden=!stage.wind;
    el('wind').textContent=stage.wind?'Ветер '+(stage.wind<0?'← ':'→ ')+Math.abs(stage.wind):'';
    el('score').setAttribute('aria-label','Очки '+(score+bank));
    el('ammo b').textContent='× '+tries;
    el('ammo').setAttribute('aria-label','Бросков осталось '+tries);
    el('count b').textContent=hits+' / '+goal();
    el('count').setAttribute('aria-label',targetText());
    for(const node of [tilt,force,el('fire')])node.disabled=phase!=='ready';
    guidance();
  }
  function guidance(){
    let title,detail='';
    if(phase==='ready'){
      tilt.value=angle;force.value=Math.round(power*100);
      for(const input of [tilt,force])input.style.setProperty('--fill',100*(input.value-input.min)/(input.max-input.min)+'%');
      tilt.nextElementSibling.textContent=angle+'°';
      force.nextElementSibling.textContent=force.value+'%';
      if(aiming){
        title=`Угол ${angle}°  ·  Сила ${force.value}%`;
        detail=drag?'Отпусти, чтобы бросить':'↑ ↓ угол   ·   ← → сила   ·   Shift — шаг 5   ·   Пробел — бросок';
      }else{
        title=index===0?'Сбей стикер! Потяни шарик назад':index===1?'Попробуй разбить голубые опоры':tries<goal()-hits?'Сбей несколько стикеров одним броском':'Сбей все стикеры';
        detail=trial?'Без прицела · Учитывай ветер · R начнёт серию заново':'Потяни влево и вниз или используй стрелки и пробел';
      }
    }else{
      title=hits===goal()?'Все правки в корзине!':combo>1?`Серия ×${combo}!`:combo?'Есть попадание!':phase==='wait'?'Мимо!':'В полёте…';
    }
    el('guide').textContent=title;el('keys').textContent=detail;
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const dpr=Math.min(2,Math.max(1,devicePixelRatio),Math.sqrt(4e6/(w*h)));
    const hudH=el('hud').offsetHeight, bottom=el('strip').offsetHeight+el('pad').offsetHeight;
    const scale=Math.min(w/994,Math.max(.24,(h-hudH-bottom)/(410+22)));
    const floor=h-bottom-25*scale;
    view={w,h,dpr,scale,x:(w-1000*scale)/2,y:floor-470*scale,floor,hudH};
    canvas.width=room.width=Math.round(w*dpr);
    canvas.height=room.height=Math.round(h*dpr);
    bg.setTransform(dpr,0,0,dpr,0,0);
    paintRoom(bg,w,h,floor,scale,index);
    redraw();
  }
  function closeSheet(){
    if(!menu)return;
    shade.hidden=true;shade.replaceChildren();game.inert=false;
    menu='';previous=0;focus(canvas);redraw();
  }
  function start(n){
    cancelAim();
    closeSheet();
    index=n;world=createWorld(index);
    phase='ready';hits=score=combo=0;tries=trial?levels[n].par:levels[n].shots;
    angle=30;power=.65;aiming=false;burst=[];path=[];lastPath=[];acc=delay=0;
    hud();announce(levels[n].name+'. '+targetText());
    if(view)resize();
  }
  function restart(){
    bank=0;
    start(trial?trialStart:index);
    focus(canvas);
  }
  function openSheet(type,highlightTrial=false){
    cancelAim();
    menu=type;shade.hidden=false;game.inert=true;
    const map=type==='map',win=hits===goal();
    const card=document.createElement('div');
    card.className='pt-card '+(map?'pt-selection':'pt-final');
    card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');
    const last=index===levels.length-1;
    const title=map?'Уровни':win?(last?(trial?'Все шесть башен!':'Мастер правок!'):'Уровень пройден!'):trial?'Серия прервана':'Броски закончились';
    card.setAttribute('aria-label',title);
    if(map){
      card.innerHTML=`<div class="pt-top"><h3>Уровни</h3><span>${icon('star')}${records.reduce((a,b)=>a+b.stars,0)} / ${3*levels.length}</span>${tool('close','Закрыть карту')}</div>
        <button type="button" class="pt-trial"><span>${trial?'Новая серия':'На вылет'} ${icon('arrow')}</span><small>Шесть башен с ветром. Без прицела. Проигрыш сбросит серию.${best.count?` Рекорд — ${best.count} из ${trialLength} · ${best.score} очк.`:''}</small></button>
        <div class="pt-grid">${levels.map((stage,i)=>`<button type="button" data-choice="${i}" aria-label="${i+1}. ${stage.name}. Звёзд ${records[i].stars} из 3" ${i===(trial?unlock():index)?'aria-current="step"':''} ${i>unlock()?'disabled':''}>
          ${i>unlock()?icon('lock'):number(i+1)}${stars(records[i].stars)}</button>`).join('')}</div>
        <p>${trial?'Выбор обычного уровня завершит серию.':`Сбей все стикеры. Голубые опоры хрупкие, книги прочнее. Три звезды за ${levels[index].par===1?'один бросок':levels[index].par+' броска'} на этом уровне.`}</p>`;
    }else if(trial){
      card.innerHTML=`<small>На вылет · ${levels[index].name}</small>
        <h3>${title}</h3>
        <p>Башен пройдено ${index-trialStart+Number(win)} из ${trialLength} · ${bank+(win?score:0)} очк.<br>Рекорд — ${best.count} из ${trialLength} · ${best.score} очк.</p>
        <div class="pt-actions">${tool('map','Карта уровней')}
        <button type="button" class="pt-main pt-next">${win?(last?'К уровням':'Дальше'):'Начать серию заново'}${icon('arrow')}</button></div>`;
    }else{
      card.innerHTML=`<small>${index+1} / ${levels.length} · ${levels[index].name}</small>
        <h3>${title}</h3>${win?stars(starsForWin()):''}
        <p>${win?`${score} очков · Рекорд ${records[index].score}`:`Сбито ${hits} из ${goal()}. Попробуй выбить опору.`}</p>
        <div class="pt-actions">${tool('map','Карта уровней')}${win?tool('reset','Повторить'):''}
        <button type="button" class="pt-main pt-next">${win?(index===levels.length-1?'К уровням':'Дальше'):'Ещё раз'}${icon('arrow')}</button></div>`;
    }
    shade.replaceChildren(card);
    card.onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b.matches('.pt-trial')){trial=true;restart()}
      else if(b.matches('[data-choice]')){trial=false;bank=0;start(Number(b.dataset.choice))}
      else if(b.matches('.pt-close'))returnFromMap();
      else if(b.matches('.pt-map')||b.matches('.pt-next')&&win&&index===levels.length-1)openSheet('map');
      else if(trial&&!win)restart();
      else {
        if(trial)bank+=score;
        start(b.matches('.pt-next')&&win?index+1:index);
      }
    };
    const initial=card.querySelector(!map?'.pt-next':highlightTrial?'.pt-trial':'[aria-current]');
    focus(initial);
    if(initial.offsetTop+initial.offsetHeight>card.scrollTop+card.clientHeight){
      initial.scrollIntoView({block:'nearest'});
    }
  }
  function returnFromMap(){if(phase==='end')openSheet('result');else closeSheet()}
  function saveWin(){
    if(trial){
      const count=index-trialStart+1;
      const current={count,score:bank+score};
      for(const row of [bestTrial(),current]){
        if(row.count>best.count||(row.count===best.count&&row.score>best.score))best=row;
      }
      try{localStorage.setItem(trialKey,JSON.stringify(best))}catch{}
    }else{
      const stored=readRecords();
      records.forEach((v,i)=>{
        v.score=Math.max(v.score,stored[i].score,i===index?score:0);
        v.stars=Math.max(v.stars,stored[i].stars,i===index?starsForWin():0);
      });
      try{localStorage.setItem(key,JSON.stringify(records))}catch{}
    }
  }
  function finish(){
    phase='end';
    if(hits===goal()){
      score+=tries*50;
      saveWin();
      [523,659,784,1047].forEach((v,i)=>tone(v,v,.18,i*.082));
    }else tone(240,105,.38);
    hud();openSheet('result');
  }

  function eventFx(e){
    const target=e.type==='target',broken=e.type==='break';
    if(target||broken){
      const points=target?100+25*combo:15;
      score+=points;
      if(target){hits++;combo++;tone(560+combo*90,880+combo*120,.22)}
      else tone(e.material==='glass'?1500:185,95,.1);
      const x=clamp(e.x,35,965),y=clamp(e.y,80,440);
      burst.push({x,y,type:'points',points,age:0,ttl:.8});
      if(!reduced.matches){
        if(target)burst.push({x,y,type:'note',age:0,ttl:.72});
        const inks=target?['#ffd74c','#fff4dc','#fa4789']:e.material==='glass'?['#84fff9','#50caff']:['#ffc861','#fc8371'];
        for(let i=0;i<(target?16:7);i++){
          burst.push({x,y,type:'spark',vx:(Math.random()-.5)*380,vy:-300*Math.random()-28,
            age:0,ttl:.32+.4*Math.random(),ink:inks[i%inks.length]});
        }
      }
      hud();
    }else if(clock-lastImpact>.1){
      tone(128,37,.11,0,'triangle');lastImpact=clock;
    }
  }
  function simulate(dt){
    clock+=dt;
    if(phase==='flight'){
      flight+=dt;
      // Quicken the tail of a long collapse without skipping collisions or changing scores.
      acc+=dt*(1+Math.min(1.5,Math.max(0,flight-1.6)*2));
      while(acc>=1/120&&!world.settled){
        const events=world.step(1/120);
        for(const e of events)eventFx(e);
        acc-=1/120;
      }
      const ball=world.bodies.find(b=>b.kind==='ball');
      if(ball&&(!path.length||Math.hypot(path.at(-1).x-ball.x,path.at(-1).y-ball.y)>20))path.push({x:ball.x,y:ball.y});
      if(world.settled){
        phase='wait';delay=(hits===goal()||!tries) ? .48 : .22;
        guidance();
      }
    }else if(phase==='wait'){
      delay-=dt;
      if(delay<=0){
        if(!tries||hits===goal())finish();
        else{
          phase='ready';lastPath=path;path=[];
          hud();announce(targetText());
        }
      }
    }
    for(const particle of burst)particle.age+=dt;
    if(burst.length)burst=burst.filter(p=>p.age<p.ttl);
  }
  function circle(x,y,r,ink){
    ctx.fillStyle=ink;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  function drawEffect(p){
    ctx.save();
    const t=p.age/p.ttl;
    if(p.type==='spark'){
      const y=p.y+p.vy*p.age+350*p.age*p.age;
      ctx.translate(p.x+p.vx*p.age,y);ctx.rotate(p.age*10);
      ctx.globalAlpha=1-t*t;ctx.fillStyle=p.ink;ctx.fillRect(-3,-6,6,12);
    }else if(p.type==='points'){
      ctx.globalAlpha=Math.min(1,3-3*t);
      ctx.font='bold '+Math.min(39,Math.max(28,16/view.scale))+'px system-ui';ctx.textAlign='center';
      ctx.lineWidth=5;ctx.strokeStyle='#4b2340';ctx.fillStyle='#ffed84';
      const text='+'+p.points,x=clamp(p.x,75,925),y=p.y-35-(reduced.matches?0:t*66);
      ctx.strokeText(text,x,y);ctx.fillText(text,x,y);
    }else{
      const k=1-(1-t)**2,size=45-30*t;
      drawBody(ctx,{x:p.x+(57-p.x)*k,y:p.y+(439-p.y)*t-185*Math.sin(Math.PI*t),angle:8*t,w:size,h:size,kind:'target'},0);
    }
    ctx.restore();
  }
  function drawAim(){
    const wind=levels[index].wind||0;
    const span=index<2 ? 1.14 : index<6 ? .74 : index<12 ? .47 : .31;
    for(let t=.06;t<span;t+=.037){
      const p=trajectory(angle,power,t,wind);
      if(p.y>450)break;
      const r=(1-t/span)*2.6+2.5;
      circle(p.x,p.y,r+1.6,'#26112e55');
      circle(p.x,p.y,r,'#fff6b8');
    }
  }
  function draw(){
    const {x,y,scale,dpr,hudH}=view;
    ctx.setTransform(1,0,0,1,0,0);
    ctx.drawImage(room,0,0);
    ctx.setTransform(scale*dpr,0,0,scale*dpr,x*dpr,y*dpr);
    const time=reduced.matches?0:clock;
    const ball=phase==='ready'?{kind:'ball',x:170,y:350,id:11,w:44,h:44,angle:0}:null;
    if(aiming&&ball){
      const a=angle*Math.PI/180;
      ball.x-=Math.cos(a)*power*108;ball.y+=Math.sin(a)*power*108;
      ball.angle=-power*.26;
    }
    drawBin(ctx,55,436,67);
    for(const b of world.bodies){
      if(b.y+b.h*.5<443&&b.kind!=='ball')continue;
      ctx.fillStyle='#17092655';ctx.beginPath();
      ctx.ellipse(b.x+5,470,b.w*.54,5,0,0,Math.PI*2);ctx.fill();
    }
    if(!reduced.matches){
      if(!trial)for(const p of lastPath.slice(0,36))circle(p.x,p.y,2.4,'#ffefe354');
      for(const p of path.slice(-15))circle(p.x,p.y,3.8,'#fff4c79c');
    }
    if(aiming&&ball&&!trial)drawAim();
    drawSling(ctx,ball,time,false);
    if(ball)drawBody(ctx,ball,time);
    drawSling(ctx,ball,time,true);
    for(const b of world.bodies){
      if(b.kind==='ball'&&b.y<(hudH-y)/scale){
        const r=15,cy=(hudH-y)/scale+18;
        circle(b.x,cy,r,'#ffc347');circle(b.x,cy,9,'#fff3c9');
      }else drawBody(ctx,b,time);
    }
    if(index===0&&!aiming&&phase==='ready'&&tries===levels[0].shots){
      ctx.save();
      ctx.translate(130-4*Math.sin(time*4),381+3*Math.sin(time*4));ctx.rotate(-.53);
      ctx.strokeStyle='#fff9d6';ctx.shadowColor='#50203b';ctx.shadowBlur=4;ctx.lineWidth=5;
      ctx.lineCap=ctx.lineJoin='round';
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-31,0);ctx.moveTo(-20,-10);ctx.lineTo(-31,0);ctx.lineTo(-20,10);ctx.stroke();ctx.restore();
    }
    for(const p of burst)drawEffect(p);
  }
  function tick(now){
    frame=0;
    if(!active||menu||!view||!alive)return;
    const dt=previous?Math.min(.065,(now-previous)/1000):0;
    const running=phase!=='ready'||burst.length;
    if(dirty||running||dt>=.04){
      previous=now;
      dirty=false;simulate(dt);draw();
    }
    if(!menu&&(phase!=='ready'||burst.length||!reduced.matches))schedule();
  }
  function schedule(){
    if(!frame&&active&&alive&&!menu)frame=requestAnimationFrame(tick);
  }
  function redraw(){dirty=true;schedule()}
  function cancelAim(){
    const id=drag?.id;drag=null;aiming=false;
    if(id!==undefined&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
    if(world){guidance();redraw()}
  }
  function launch(){
    if(!active||menu||phase!=='ready'||!world.launch(angle,power))return;
    aiming=false;phase='flight';tries--;combo=0;flight=0;acc=0;previous=0;
    tone(240,680,.12);tone(720,165,.18,.05);
    hud();redraw();
  }
  function pull(e){
    const dx=drag.x-e.clientX,dy=e.clientY-drag.y;
    const distance=Math.hypot(dx,Math.max(0,dy));
    aiming=dx>0&&distance>=drag.slack;
    if(aiming){
      angle=clamp(Math.round(Math.atan2(dy,dx)*180/Math.PI),0,78);
      power=clamp(Math.round(distance*100/drag.range)/100,.15,1);
    }
    guidance();redraw();
  }
  on(canvas,'pointerdown',e=>{
    if(!active||menu||phase!=='ready'||drag||!e.isPrimary||e.button!==0)return;
    e.preventDefault();focus(canvas);
    const x=e.clientX-canvas.getBoundingClientRect().left;
    drag={x:e.clientX,y:e.clientY,id:e.pointerId,slack:e.pointerType==='touch'?7:4,
      range:Math.max(20,Math.min(x-5,Math.max(108*view.scale,e.pointerType==='touch'?96:64)))};
    canvas.setPointerCapture(e.pointerId);
  });
  on(canvas,'pointermove',e=>{if(e.pointerId===drag?.id)pull(e)});
  on(canvas,'pointerup',e=>{
    if(e.pointerId!==drag?.id)return;
    pull(e);drag=null;
    if(aiming)launch();else cancelAim();
  });
  for(const name of ['pointercancel','lostpointercapture'])on(canvas,name,e=>{if(e.pointerId===drag?.id)cancelAim()});
  on(window,'blur',()=>{if(drag)cancelAim()});
  function prime(){
    aiming=true;guidance();redraw();
    announce(el('guide').textContent);
  }
  for(const input of [tilt,force])on(input,'input',()=>{
    if(phase!=='ready')return;
    angle=Number(tilt.value);power=Number(force.value)/100;prime();
  });
  on(el('fire'),'click',()=>{focus(canvas);launch()});
  on(el('map'),'click',()=>openSheet('map'));
  on(el('fast'),'click',()=>openSheet('map',true));
  on(el('reset'),'click',restart);
  on(el('mute'),'click',()=>{
    const b=el('mute');
    if(!sound.toggle(!volume)){announce('Звук недоступен');return}
    volume=!volume;b.innerHTML=icon(volume?'audio':'mute');
    b.title=volume?'Выключить звук':'Включить звук';
    b.setAttribute('aria-label',b.title);tone(660,740,.11);focus(canvas);
  });
  on(shade,'click',e=>{if(e.target===shade&&menu==='map')returnFromMap()});
  on(panel||root,'keydown',e=>{
    if(!active||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
    if(menu){
      if(e.key==='Escape'&&menu==='map'){
        e.preventDefault();e.stopPropagation();returnFromMap();
      }else if(e.key==='Tab'&&shade.contains(e.target)){
        const nodes=shade.querySelectorAll('button:enabled');
        if(e.shiftKey&&e.target===nodes[0]){e.preventDefault();focus(nodes[nodes.length-1])}
        else if(!e.shiftKey&&e.target===nodes[nodes.length-1]){e.preventDefault();focus(nodes[0])}
      }
      return;
    }
    if(e.key==='Escape'&&(aiming||drag)){
      e.preventDefault();e.stopPropagation();cancelAim();return;
    }
    if(e.code==='KeyR'||e.code==='KeyM'){
      e.preventDefault();if(e.repeat)return;
      if(e.code==='KeyR')restart();else openSheet('map');
      return;
    }
    if((e.target!==canvas&&e.target!==panel)||drag||phase!=='ready')return;
    if(e.code==='Space'||e.key==='Enter'){e.preventDefault();if(!e.repeat)launch();return}
    const dir={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[1,0],ArrowDown:[-1,0]}[e.key];
    if(!dir)return;
    e.preventDefault();
    const step=e.shiftKey?5:1;
    angle=clamp(angle+dir[0]*step,0,78);
    power=clamp(Math.round(power*100)+dir[1]*step,15,100)/100;
    prime();
  });
  function visibility(){
    const visible=alive&&!document.hidden&&host.isConnected&&(!panel||panel.classList.contains('front'))&&
      !host.closest('[hidden],[inert],[data-minimized]')&&host.getClientRects().length>0;
    if(active===visible)return;
    active=visible;previous=0;
    if(active)resize();
    else{
      if(drag)cancelAim();
      cancelAnimationFrame(frame);frame=0;
    }
  }
  on(document,'visibilitychange',visibility);
  on(reduced,'change',redraw);
  start(unlock());
  const observer=new MutationObserver(visibility);
  if(panel)observer.observe(panel,{attributes:true,attributeFilter:['class','inert','hidden','data-minimized']});
  const dimensions=new ResizeObserver(()=>{visibility();if(active)resize()});
  dimensions.observe(host);
  visibility();
  return {destroy(){
    alive=false;active=false;
    cancelAnimationFrame(frame);observer.disconnect();dimensions.disconnect();signal.abort();sound.destroy();
    root.remove();
  }};
}
