import {element} from './library.js';

// Separate pupils, lids and pads let the small figures act independently of
// the jump, squash and turn applied by the physics loop to the whole sprite.
function expression(canine=false) {
  const y=canine?21:24;
  const eye=(x,side)=>`<g transform="translate(${x} ${y})">
    <g class="pg-eye ${side}">
      <g class="pg-pupil">
        <ellipse rx="${canine?3.5:3}" ry="3.6" fill="#292034"/>
        <circle cx="1" cy="-1" r="1.1" fill="#fff"/>
      </g>
      <path class="pg-lid" d="M-3.6 1Q0-3 3.6 1" stroke="#291930" stroke-width="2.2" stroke-linecap="round" fill="none"/>
      <path class="pg-heart" d="M0 5C-10-2-3-7 0-3C3-7 10-2 0 5" fill="#fa385c" stroke="#ffedf0" stroke-width=".8"/>
    </g>
  </g>`;
  return `<g class="pg-blush" fill="#ff8191">
    <ellipse cx="${canine?19:28}" cy="${y+4}" rx="4" ry="2"/>
    <ellipse cx="${canine?49:56}" cy="${y+4}" rx="4" ry="2"/>
  </g>
  <g class="pg-gaze">${eye(canine?23:32,'left')}${eye(canine?45:52,'right')}</g>`;
}

function paw(canine=false){
  return `<g transform="${canine?'translate(44 41) scale(-1 1)':'translate(31 43)'}">
    <g class="pg-paw" stroke="#38264d" stroke-width="1.6" stroke-linecap="round" fill="#fffdf7">
      <path d="M1 4Q-9 5-19-11C-27-13-25-24-20-24Q-17-28-14-24Q-8-24-10-15Q-7-7 1-5"/>
      <g fill="#fa8b9b" stroke="none">
        <circle cx="-21" cy="-20" r="1.55"/><circle cx="-17" cy="-22" r="1.6"/><circle cx="-13" cy="-20" r="1.55"/>
        <ellipse cx="-17" cy="-16" rx="3.45" ry="2.65"/>
      </g>
    </g>
  </g>`;
}

function cat(id,mini) {
  const cat=element('span','pg-pet '+id);
  cat.innerHTML=`<svg viewBox="0 0 70 56" aria-hidden="true">
    <path class="pg-tail" d="M27 48C3 52 16 25 6 29" fill="none" stroke="var(--fur)" stroke-linecap="round" stroke-width="8"/>
    <g fill="#fffdf7" stroke="#38264d" stroke-width="1.5" stroke-linejoin="round">
      <path d="M18 48C17 35 25 26 37 26S55 35 54 49Q57 55 48 55H23Q15 55 18 48Z"/>
      <path fill="var(--fur)" stroke="none" d="M19 48Q18 32 34 29L39 35Q29 36 29 47Z"/>
      <path class="pg-foreleg" d="M30 43V51Q24 56 34 55Q38 55 38 51V46"/>
      <path d="M45 45V51Q41 55 49 55"/>
    </g>
    <g class="pg-head">
    <g fill="#fffdf7" stroke="#38264d" stroke-width="1.5" stroke-linejoin="round">
      <path d="M22 18L22 3Q22 1 25 3L35 10Q41 8 48 10L59 3Q61 2 61 5L60 19C69 38 48 39 40 39S12 36 22 18Z"/>
    </g>
    <path fill="var(--fur)" d="M23 18V4L35 11L41 10Q36 26 20 25Z"/>
    <path fill="var(--patch)" d="M59 19L60 4L48 11L43 10Q48 25 61 24Z"/>
    <path fill="#f3a5a2" d="M25 14V8L31 12ZM57 14L58 8L52 12Z"/>
    ${mini?expression():`<g fill="#292034"><ellipse cx="32" cy="24" rx="3" ry="3.6"/><ellipse cx="52" cy="24" rx="3" ry="3.6"/></g>
    <g fill="#fff"><circle cx="33" cy="23" r="1"/><circle cx="53" cy="23" r="1"/></g>`}
    ${mini?'<path class="pg-grin" d="M38 31Q42 29 46 31C46 39 38 39 38 31Z" stroke="#493045" fill="#ff8390"/>':''}
    <path fill="#ed8989" d="M39 27Q42 26 45 27L42 30Z"/>
    <path d="M38 31Q40 33 42 30Q44 33 46 31M26 29L16 28M26 32L17 34M57 29L66 28M57 32L65 34"
      stroke="#493045" stroke-linecap="round" fill="none"/>
    </g>
    ${mini?paw():''}
  </svg>`;
  return cat;
}

function dog(mini) {
  const bas=element('span','pg-pet bas');
  bas.innerHTML=`<svg viewBox="0 0 70 56" aria-hidden="true">
    <g stroke="#38264d" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5">
      <path class="pg-tail" d="M47 48Q62 54 65 38" fill="none" stroke="#656373" stroke-width="6"/>
      <path fill="#686673" d="M15 49Q13 30 34 29Q54 28 54 51Q54 55 48 55H20Q13 55 15 49Z"/>
      <path fill="#fffdf7" d="M21 36Q19 43 23 49Q17 55 26 55Q32 55 31 52V48"/>
      <path class="pg-foreleg" fill="#fffdf7" d="M46 36Q48 43 44 49Q50 55 41 55Q35 55 36 52V48"/>
    </g>
    <g class="pg-head">
    <g stroke="#38264d" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5">
      <path fill="#686673" d="M12 19Q12 4 33 4T55 20Q56 39 34 40T12 19Z"/>
      <path class="pg-ear left" fill="#55505e" d="M21 8Q1 1 4 11L11 21Z"/>
      <path class="pg-ear right" fill="#55505e" d="M47 8Q66 1 64 11L57 21Z"/>
      <path fill="#fffdf7" stroke="none" d="M31 5H36Q33 16 42 23Q53 37 34 39Q14 37 25 23Q34 16 31 5Z"/>
      <path class="pg-tongue" fill="#f6979d" d="M29 32V36C29 46 39 46 39 36V32Z"/>
      <path fill="#fffdf7" d="M23 27Q16 38 29 36Q32 36 34 33Q43 41 46 31L45 27"/>
    </g>
    ${mini?expression(true):`<g fill="#292034"><circle cx="23" cy="21" r="3.5"/><circle cx="45" cy="21" r="3.5"/></g>
    <g fill="white"><circle cx="24" cy="20" r="1.2"/><circle cx="46" cy="20" r="1.2"/></g>`}
    <path d="M28 27C28 23 40 23 40 27Q34 36 28 27Z" fill="#292034"/>
    <ellipse cx="31" cy="26.5" rx="1.5" ry=".9" fill="#ecacae"/>
    </g>
    ${mini?paw(true):''}
  </svg>`;
  return bas;
}

const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const names=['Эйва','Жора','Бас'];
// Independent cycles keep repeated taps varied without consuming any random
// numbers from the game (which control the next receiver and the pass time).
const reactions=[
  {
    idle:[['wave','👋'],['wink','😉'],['tilt','🤔'],['cheer','😽']],
    hello:[['wink','😉'],['wave','👋'],['cheer','🥰']],
    catch:[['cheer','😻'],['wink','✨'],['wave','🏆']],
    ready:['wave','perk'],throw:['swat','nod']
  },
  {
    idle:[['nap','💤'],['tilt','🤨'],['nod','😌'],['wave','🐾']],
    hello:[['jolt','😳'],['tilt','🤔'],['wink','😼']],
    catch:[['wink','😎'],['nod','😸'],['cheer','🎯']],
    ready:['jolt','swat'],throw:['nod','swat']
  },
  {
    idle:[['love','💕'],['tilt','🐶'],['wave','🐾'],['perk','🤩']],
    hello:[['love','💞'],['perk','🤩'],['wave','👋']],
    catch:[['love','💖'],['cheer','🥳'],['perk','⭐️']],
    ready:['perk','wave'],throw:['swat','perk']
  }
];
const recordKey='pet-game-high-score';
const duration=45;
const holdTime=.32;
const glyphs={
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  cup:'<path d="M6 4h12v6a6 6 0 0 1-12 0Zm6 12v4m-4 0h8M6 6H2q0 6 5 6m11-6h4q0 6-5 6"/>',
  star:'<path fill="#ffcc47" stroke="#ad6500" stroke-width="1.2" d="m12 2 3.2 6.4 7 1-5 5 .9 7-6.1-3.3-6.1 3.3.9-7-5-5 7-1Z"/>',
  bounce:'<path stroke-width="2.7" d="m3 5 8 12 10-13m-7 1 7-1 1 7M7 21h9"/>',
  pause:'<path stroke-width="4" d="M8 5v14M16 5v14"/>',
  restart:'<path d="M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6"/>',
  play:'<path d="M6 4v16l13-8Z" fill="currentColor"/>'
};
const glyph=k=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+glyphs[k]+'</svg>';

function buildRoom(root){
  root.innerHTML='<header class="pg-hud"><span>'+glyph('clock')+'<b class="pg-time"></b></span>'+
    '<span>'+glyph('star')+'<b class="pg-score"></b></span><span class="pg-best">'+glyph('cup')+'<b></b></span>'+
    '<button type="button" class="pg-reset" title="Начать заново (R)" aria-label="Начать заново">'+glyph('restart')+'</button>'+
    '<button type="button" class="pg-pause"></button></header>'+
    '<div class="pg-landscape" aria-hidden="true"><div class="pg-window"><i></i><i></i><i></i></div>'+
    '<div class="pg-plant"><i></i><i></i><i></i></div><div class="pg-shelf"><i></i><i></i><i></i><i></i><i></i></div>'+
    '<div class="pg-rug"></div></div><div class="pg-progress"></div>'+
    '<div class="pg-task" role="status" aria-atomic="true"><span class="pg-stage"></span>'+glyph('star')+
    '<strong></strong><span class="pg-order"></span><b class="pg-chain"></b><i class="pg-meter"></i></div>'+
    '<div class="pg-feedback" role="status" hidden></div>'+
    '<div class="pg-intro"><h2></h2><p></p><button type="button"></button></div>'+
    '<footer class="pg-tip"></footer>';
}

// Positions are measured in CSS pixels from the left edge and up from the floor.
// Both the album strip and the timed game use the same gravity and catch rules.
export function mountGame(host,{arcade=false}={}){
  const root=element('div','pg-root '+(arcade?'pg-full':'pg-mini'));
  const panel=host.closest('.os-window'),area=arcade?host:host.closest('.finder-content')||host;
  const abort=new AbortController(),on=(node,event,handler)=>node.addEventListener(event,handler,{signal:abort.signal});
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const $=s=>root.querySelector(s);
  host.append(root);
  if(arcade)buildRoom(root);
  const scene=element('div','pg-scene');
  root.append(scene);
  scene.tabIndex=0;
  scene.setAttribute('role','group');
  scene.setAttribute('aria-label','Перебросить мяч. Клавиши 1, 2, 3 выбирают Эйву, Жору и Баса.');
  const pets=[cat('eiva',!arcade),cat('zhora',!arcade),dog(!arcade)].map((node,i)=>{
    const shade=element('span','pg-shadow');
    const label=element('span','pg-name');
    const mark=element('span','pg-mark');
    mark.innerHTML=glyph('star')+(arcade?glyph('bounce'):'');
    label.innerHTML='<kbd>'+(i+1)+'</kbd>'+names[i];
    scene.append(shade,node);
    if(arcade)scene.append(label,mark);
    return {i,node,shade,label,mark,x:0,y:0,jump:0,turn:0,landing:0};
  });
  const ball=element('span','pg-ball');
  ball.setAttribute('aria-hidden','true');
  scene.append(ball);
  const start=$('.pg-intro button'),pause=$('.pg-pause'),reset=$('.pg-reset');
  const timeLabel=$('.pg-time'),progress=$('.pg-progress');
  const task=$('.pg-task'),meter=$('.pg-meter'),feedback=$('.pg-feedback');
  let phase=arcade?'intro':'play',score=0,streak=0,record=0,remaining=duration,target=0,roundBest=0;
  let stage=0,bank=false,pattern=0,windowTime=0,deadline=0,press=null,flightType='',noticeUntil=0,readyAt=0;
  let hits=0,bestStreak=0;
  try {record=Number(localStorage.getItem(recordKey))||0;}catch{}
  let w=0,h=0,size=0,radius=0,g=0,frame=0,last=0,clock=0,autoAt=1.35;
  let holder=1,aim=0,flight=0,bounces=0,drag,x=0,y=0,vx=0,vy=0,spin=0,passes=0;
  let tower=null,watching=true,catchStart=null;
  let idleAt=.24,idlePet=0,hover=-1,badge=null,stripHeight=0;
  if(!arcade)for(const p of pets){
    p.gaze=p.node.querySelector('.pg-gaze');
    p.cue={};p.until=0;p.helloUntil=0;
  }
  function pose(p,name,icon){
    p.node.dataset.pose=name;
    p.until=clock+(name==='nap'?1.5:1.04);
    // Let a greeting finish even when a neighbour catches the ball.
    if(!icon||(badge&&clock<badge.p.helloUntil&&clock>=p.helloUntil))return;
    badge?.node.remove();
    const node=element('span','pg-reaction');
    if(p.i===2)node.classList.add('from-right');
    node.append(element('span','',icon));
    node.setAttribute('aria-hidden','true');
    scene.append(node);
    badge={p,node,until:clock+1.04};
  }
  function react(p,event){
    if(arcade||reduced.matches||!p)return;
    if(clock<p.helloUntil)return;
    const choices=reactions[p.i][event];
    const index=p.cue[event]||0;
    p.cue[event]=(index+1)%choices.length;
    const cue=choices[index];
    if(event==='hello'){
      p.helloUntil=clock+.54;
      idleAt=clock+1.5;
    }
    if(event==='ready'&&p.node.dataset.pose==='nap')pose(p,'jolt','😳');
    else if(Array.isArray(cue))pose(p,...cue);
    else pose(p,cue);
  }
  function rest(){
    if(arcade)return;
    badge?.node.remove();badge=null;
    tower=catchStart=null;
    for(const p of pets){
      p.x=home(p.i);
      p.y=p.jump=p.landing=p.turn=0;
      p.until=p.helloUntil=0;
      delete p.node.dataset.pose;
      p.gaze.style.transform='';
      p.look='';
    }
    idleAt=clock+.55;
    hover=-1;
  }
  function expressions(){
    if(reduced.matches)return;
    if(!drag&&holder>=0&&!tower&&clock>=idleAt){
      react(pets[idlePet++%3],'idle');
      idleAt=clock+2;
    }
    for(const p of pets){
      if(p.until&&clock>=p.until){
        delete p.node.dataset.pose;
        p.until=0;
      }
      // The centre cat is mirrored. Round to single SVG units and update
      // just the eyes when the ball moves to a different part of the room.
      const dx=Math.round(clamp((x-p.x)/size,-1,1)*1.6)*(p.i===1?-1:1);
      const dy=Math.round(clamp((p.y+size*.45-y)/size,-1,1)*1.4);
      const look='translate('+dx+'px,'+dy+'px)';
      if(p.look!==look){p.gaze.style.transform=look;p.look=look;}
    }
    if(badge){
      if(clock>=badge.until){badge.node.remove();badge=null;return;}
      const {p,node}=badge;
      const side=p.i===2?-1:1;
      place(node,clamp(p.x+side*(size*.52+8),17,w-17),Math.min(h-40,p.y+size*.62),'translateX(-50%)');
    }
  }
  const home=i=>w*[.18,.5,.82][i];
  const awake=()=>watching && !document.hidden && (!panel || panel.classList.contains('front') && !panel.hidden && !panel.inert);
  const currentStage=()=>remaining>30?1:remaining>15?2:3;
  const available=()=>phase==='play'&&!press&&!drag&&holder>=0&&clock>=readyAt;
  function notice(text,miss=false){
    feedback.hidden=false;
    feedback.textContent=text;
    feedback.toggleAttribute('data-miss',miss);
    noticeUntil=clock+(miss?.95:.76);
  }
  function cue(missed=false){
    const changeStage=stage!==currentStage();
    stage=currentStage();
    target=missed&&target!==holder?3-holder-target:next(holder);
    // Each group of three contains both kinds of pass. The third is a surprise.
    bank=stage===3&&(pattern%3===0||(pattern%3===2&&Math.random()<.5));
    if(stage===3)pattern++;
    windowTime=stage===1?0:stage===2?1.12+(remaining-15)*.042:.86+remaining*.027+(bank?holdTime:0);
    if(changeStage&&stage>1){
      windowTime+=.85;
      notice(stage===2?'Время на пас убывает':'Отскок даёт двойные очки');
    }
    deadline=clock+windowTime;
    message();
  }
  function clearPress(){
    if(!press)return;
    delete pets[press.i].mark.dataset.hold;
    press=null;
  }
  function cancelChoice(){
    clearPress();
    if(drag){
      holder=drag.owner;
      drag=null;
      catchStart=null;
    }
  }
  function miss(reason){
    streak=0;readyAt=clock+.3;
    notice(reason,true);
  }
  function message(){
    if(!arcade)return;
    const playing=phase==='play',intro=phase==='intro',over=phase==='end';
    root.dataset.phase=phase;
    $('.pg-intro').hidden=playing;
    task.hidden=!playing;
    if(!playing)feedback.hidden=true;
    root.dataset.stage=stage;
    root.dataset.pass=bank?'bounce':'direct';
    $('.pg-stage').textContent=stage+' / 3';
    $('.pg-task strong').textContent='Ловит '+names[target];
    $('.pg-order').textContent=bank?'Зажми':stage===3?'Нажми':stage===2?'Успей':'Пас';
    $('.pg-chain').textContent='×'+Math.min(5,streak+1);
    meter.hidden=!windowTime;
    $('.pg-score').textContent=score;
    $('.pg-score').parentElement.setAttribute('aria-label','Очки '+score);
    $('.pg-best b').textContent=record;
    $('.pg-best').title='Рекорд '+record;
    $('.pg-best').setAttribute('aria-label','Рекорд '+record);
    pause.disabled=intro||over;
    reset.disabled=intro;
    pause.innerHTML=glyph(phase==='pause'?'play':'pause');
    pause.title=(phase==='pause'?'Продолжить':'Пауза')+' (пробел)';
    pause.setAttribute('aria-label',pause.title);
    const touch=matchMedia('(pointer:coarse)').matches;
    $('.pg-tip').textContent=over||phase==='pause'?'':playing&&stage===3?'Зажми для отскока, нажми для паса':
      playing&&stage===2?'Успей до конца шкалы, чтобы сохранить серию':
      touch?'Нажми на питомца со звездой':'1, 2, 3  ·  Передача    Пробел  ·  Старт и пауза';
    if(playing)return;
    $('.pg-intro h2').textContent=intro?'Лови мяч!':over?(score>roundBest?'Новый рекорд!':'Время вышло'):'Пауза';
    $('.pg-intro p').textContent=intro?
      'За 45 секунд пройди три этапа. Нажимай на питомца со звездой, следи за шкалой и зажимай для отскока.':
      over?'Очки — '+score+' · Пасы — '+hits+'\nЛучшая серия — '+bestStreak:
      stage===3?'Нажми для прямого паса. Для отскока держи до броска.':'Передавай мяч по звезде. Точные пасы подряд увеличивают очки до пяти раз.';
    start.innerHTML=glyph('play')+(intro?'Играть':over?'Ещё раз':'Продолжить');
  }
  function timer(){
    if(!arcade)return;
    const text='0:'+String(Math.ceil(remaining)).padStart(2,'0');
    if(timeLabel.textContent!==text)timeLabel.textContent=text;
    progress.style.transform='scaleX('+remaining/duration+')';
    if(windowTime&&!flightType){
      const ratio=clamp((deadline-clock)/windowTime,0,1);
      meter.style.transform='scaleX('+ratio+')';
      meter.toggleAttribute('data-low',ratio<.35);
    }
    if(press)pets[press.i].mark.style.setProperty('--charge',String(clamp((clock-press.start)/holdTime,0,1)));
    if(!feedback.hidden&&clock>=noticeUntil)feedback.hidden=true;
  }
  function reposition(){
    const a=area.getBoundingClientRect(),b=scene.getBoundingClientRect();
    if(!b.width||!b.height)return;
    const oldW=w,oldH=h;
    w=scene.clientWidth;h=arcade?scene.clientHeight:Math.max(scene.clientHeight,b.bottom-a.top);
    stripHeight=scene.clientHeight;
    size=arcade?clamp(Math.min(w*.21,h*.28),48,118):clamp(w*.165,39,68);
    radius=clamp(size*.17,9,19);
    g=clamp(h*4.4,920,2420);
    for(const pet of pets){
      pet.x=oldW?pet.x*w/oldW:home(pet.i);
      pet.node.style.width=size+'px';
      pet.shade.style.width=size*.78+'px';
    }
    ball.style.width=ball.style.height=radius*2+'px';
    if(oldW&&oldH){x*=w/oldW;y*=h/oldH;}
    draw();
  }
  function place(node,x,y,extra=''){
    const position='translate3d('+x.toFixed(2)+'px,'+(-y).toFixed(2)+'px,0) '+extra;
    if(node.position!==position){node.style.transform=position;node.position=position;}
  }
  function draw(){
    for(const p of pets){
      const tilt=p.turn?360*(1-p.turn/.52):0;
      const squish=p.landing*.7;
      place(p.node,p.x-size/2,p.y,'rotate('+tilt+'deg) scale('+(1+squish)+','+(1-squish)+')');
      place(p.shade,p.x-size*.39,0,'scaleX('+clamp(1-p.y/h,.35,1)+')');
      if(!arcade)continue;
      place(p.label,p.x,-33,'translateX(-50%)');
      const hide=phase!=='play'||target!==p.i;
      if(p.mark.hidden!==hide)p.mark.hidden=hide;
      if(!p.mark.hidden)place(p.mark,p.x,p.y+size*.84+6+(!reduced.matches?Math.sin(clock*5)*3:0),'translateX(-50%)');
    }
    if(holder>=0&&!drag){
      const p=pets[holder];
      x=p.x+(p.i===2?-1:1)*size*.36;y=p.y+radius*1.25;
      if(catchStart){
        const weight=Math.max(0,1-(clock-catchStart.time)/.12)**2;
        x+=(catchStart.x-x)*weight;y+=(catchStart.y-y)*weight;
        if(!weight)catchStart=null;
      }
    }
    place(ball,x-radius,y-radius,'rotate('+spin+'deg)');
    if(!arcade)expressions();
  }
  function point(event){
    const rect=scene.getBoundingClientRect();
    return {x:clamp(event.clientX-rect.left,radius,w-radius),y:clamp(rect.bottom-event.clientY,radius,h-radius)};
  }
  function nearest(px,exclude=-1){
    return pets.filter(p=>p.i!==exclude).reduce((a,b)=>Math.abs(a.x-px)<Math.abs(b.x-px)?a:b).i;
  }
  function next(i){return (i+1+(Math.random()<.5?1:0))%3;}
  function jump(p,height,flip=false){
    if(reduced.matches || p.y>1)return;
    p.jump=Math.sqrt(2*g*Math.max(0,height));
    if(flip)p.turn=.52;
  }
  function burst(p,text){
    if(reduced.matches)return;
    const dot=element('span','pg-pop',text);
    scene.append(dot);place(dot,p.x,Math.min(h-40,p.y+size*.85+9),'translateX(-50%)');
    const animation=dot.animate([{translate:'0 0',opacity:1},{translate:'0 -32px',opacity:0}],{duration:760,easing:'ease-out'});
    animation.onfinish=()=>dot.remove();
  }
  function caught(p){
    catchStart=reduced.matches?null:{time:clock,x,y};
    holder=p.i;passes++;autoAt=clock+1.6+Math.random()*1.7;
    const hit=p.i===target&&(stage<3||bank===(bounces>0));
    if(arcade){
      if(hit){
        hits++;streak++;bestStreak=Math.max(streak,bestStreak);
        const earned=(bank?20:10)*Math.min(5,streak);
        score+=earned;
        if(score>record){
          record=score;
          try{localStorage.setItem(recordKey,String(record));}catch{}
        }
        if(reduced.matches||h<235)notice('+'+earned);
        else burst(p,'+'+earned);
      }else{
        miss(p.i!==target?'Мимо':bank?'Нужен отскок':'Нужен прямой пас');
      }
      flightType='';
      delete root.dataset.flight;
      cue();
    }
    if(!arcade&&!reduced.matches){
      idleAt=clock+1.08;
      react(p,'catch');
    }
    if((!arcade||hit)&&passes%2===0)jump(p,Math.min(size*.92,h*.17),true);
    else p.landing=.15;
    if(!arcade&&passes%4===0&&!reduced.matches){
      const buddy=pets[nearest(p.x,p.i)];
      tower={base:p,buddy,start:clock};
      pose(buddy,'perk','🤸');
    }
  }
  function release(dx,dy,receiver,type='free'){
    if(tower)tower=null;
    catchStart=null;
    if(!arcade){
      react(pets[holder],'throw');
      react(pets[receiver],'ready');
    }else{
      flightType=type;
      root.dataset.flight=type;
    }
    holder=-1;aim=receiver;flight=0;bounces=0;vx=dx;vy=dy;
    wake();
  }
  function pass(i,high=0,destination=pets[i].x,bounce=false){
    if(i===holder&&arcade){
      miss('Мяч уже здесь');message();return;
    }
    const dx=destination-x;
    if(bounce){
      // Land on the rug first. After floor friction the ball covers the rest
      // of the horizontal distance in roughly one more half arc.
      const fall=clamp(.24+Math.abs(dx)/w*.32,.34,.45);
      const lift=g*fall*.5+(radius-y)/fall;
      const rise=(g*fall-lift)*.78/g;
      jump(pets[holder],size*.21);
      release(dx/(fall+.8*rise*1.7),lift,i,'bounce');
      return;
    }
    const peak=clamp(Math.max(high,Math.min(h*.6,Math.abs(dx)*.42+size)),y+10,h-radius);
    const lift=Math.sqrt(2*g*Math.max(0,peak-y));
    const time=Math.max(.2,(lift+Math.sqrt(2*g*Math.max(0,peak-radius)))/g);
    if(holder>=0)jump(pets[holder],size*.34);
    release(dx/time,lift,i,'direct');
  }
  function startPress(i){
    press={i,start:clock};
    pets[i].mark.dataset.hold='';
  }
  function sendPass(i,bounce=false){
    clearPress();drag=null;
    pass(i,0,home(i),bounce);
  }
  function simulate(dt){
    clock+=dt;
    if(arcade){
      remaining=Math.max(0,remaining-dt);
      if(!remaining){change('end');return;}
      // The shot clock stops during flight. An airborne ball keeps its cue
      // across a stage boundary, so an accepted choice cannot become a miss.
      if(!flightType){
        if(stage!==currentStage()){
          cancelChoice();
          cue();
        }
        if(windowTime&&clock>=deadline){
          cancelChoice();
          miss('Время на пас вышло');
          cue(true);
          deadline+=.3;
        }else if(press&&clock-press.start>=holdTime)sendPass(press.i,true);
      }
    }
    if(!arcade&&!reduced.matches&&holder>=0&&!drag&&clock>autoAt)pass(next(holder),h*.46);
    let elapsed=tower?clock-tower.start:0;
    const bankShot=flightType==='bounce';
    const guided=bankShot||flightType==='direct';
    for(const p of pets){
      const stack=tower&&p===tower.buddy;
      let goal=stack?tower.base.x:home(p.i);
      if(!drag&&holder<0&&aim===p.i&&(!bankShot||bounces)){
        // A guided throw already lands at home. Chasing its projected
        // position runs past the catch on wide, shallow playing fields.
        if(!guided){
          const pursuit=bounces>0?w:Math.min(size*.72,w*.085);
          goal=clamp(x+vx*.13,goal-pursuit,goal+pursuit);
        }
        if(y<size*2.15 && vy<0 && flight>.14 && !bounces)jump(p,Math.min(y*.36,size*.68));
      }
      goal=clamp(goal,size*.47,w-size*.47);
      const step=stack?w*.96:w*.63;
      p.x+=clamp(goal-p.x,-step*dt,step*dt);
      if(stack&&elapsed>.13&&elapsed<.16&&!p.jump)jump(p,size*1.4);
      p.jump-=g*dt;
      p.y+=p.jump*dt;
      const floor=stack && elapsed>.36 && elapsed<1.04 && Math.abs(p.x-tower.base.x)<size*.42 ? tower.base.y+size*.71:0;
      if(p.y<=floor){
        if(p.jump<-90)p.landing=.15;
        p.y=floor;p.jump=0;
      }
      p.turn=Math.max(0,p.turn-dt);p.landing=Math.max(0,p.landing-dt);
    }
    if(tower&&elapsed>=1.04){
      tower.buddy.jump=Math.sqrt(g*size);tower.buddy.turn=.52;tower=null;
    }
    if(holder>=0||drag)return;
    flight+=dt;
    x+=vx*dt;y+=vy*dt-.5*g*dt*dt;vy-=g*dt;spin+=vx*dt*2;
    if(x<radius||x>w-radius){
      x=clamp(x,radius,w-radius);vx*=-.79;aim=nearest(x+vx*.22);
    }
    if(y>h-radius){y=h-radius;vy=-Math.abs(vy)*.73;}
    if(y<=radius){
      y=radius;vy=Math.abs(vy)*(bankShot?.78:.52);vx*=bankShot?.8:.7;
      if(!bounces++&&!guided)aim=nearest(x);
      if(vy<32)vy=0;
    }
    const p=pets[aim];
    const reachable=bankShot?bounces>0&&vy<=0:vy<=0||bounces>0;
    if(flight>.16 && (reachable&&Math.abs(x-p.x)<size*.5+radius&&y<p.y+size*.7+radius || flight>3.1))caught(p);
  }
  function loop(now){
    frame=0;
    if(phase!=='play'||!awake()||!w)return;
    let dt=Math.min(.09,(now-(last||now))/1000);
    last=now;
    while(dt>0&&phase==='play'){
      const step=Math.min(1/100,dt);simulate(step);dt-=step;
    }
    timer();draw();
    if(arcade || !reduced.matches || holder<0 || drag)wake();
  }
  function wake(){
    if(!frame&&phase==='play'&&awake())frame=requestAnimationFrame(loop);
  }
  function stop(){
    if(frame)cancelAnimationFrame(frame);
    frame=0;last=0;
    if(arcade)cancelChoice();
    else if(drag){drag=null;holder=nearest(x);}
  }
  function change(state){
    stop();
    phase=state;
    if(arcade){
      message();timer();
      if(awake())(phase==='play'?scene:start).focus({preventScroll:true});
    }
    draw();wake();
  }
  function begin(){
    if(arcade){
      cancelChoice();flightType='';stage=pattern=hits=bestStreak=readyAt=noticeUntil=clock=0;
      delete root.dataset.flight;
      feedback.hidden=true;
      scene.querySelectorAll('.pg-pop').forEach(el=>el.remove());
    }
    holder=1;passes=score=streak=spin=0;remaining=duration;roundBest=record;tower=catchStart=null;
    if(arcade)cue();
    else target=next(holder);
    for(const p of pets){p.x=home(p.i);p.jump=p.turn=p.y=p.landing=0;}
    change('play');
  }
  function toggle(){if(phase==='intro'||phase==='end')begin();else change(phase==='play'?'pause':'play');}
  function visibility(){
    if(!arcade){
      root.toggleAttribute('data-sleeping',!awake());
      if(reduced.matches)rest();
    }
    if(!awake()){
      if(arcade&&phase==='play')change('pause');else stop();
    }else wake();
  }
  function down(event){
    if(phase!=='play'||event.button!==0||!event.isPrimary||drag||!w)return;
    if(arcade&&!available())return;
    if(!scene.contains(event.target)&&event.target.closest('a,button,input,[data-file],.team-album,select,.pg-hud,.pg-intro'))return;
    if(!arcade&&event.pointerType==='touch'&&!scene.contains(event.target))return;
    const p=point(event);
    if(!arcade&&p.y<=size){
      const actor=pets[nearest(p.x)];
      if(Math.abs(actor.x-p.x)<size*.5)react(actor,'hello');
    }
    drag={id:event.pointerId,from:p,at:p,time:event.timeStamp,vx:0,vy:0,moved:false};
    if(arcade){
      drag.owner=holder;
      drag.i=nearest(p.x);
      if(stage===3)startPress(drag.i);
    }
    scene.setPointerCapture(event.pointerId);
    scene.focus({preventScroll:true});
    event.preventDefault();
  }
  function move(event){
    if(!arcade&&!drag&&event.pointerType==='mouse'&&event.target===scene){
      const actor=pets[nearest(event.offsetX)];
      const over=Math.abs(event.offsetX-actor.x)<size*.46 && event.offsetY>=stripHeight-size*.84;
      if(over&&hover!==actor.i&&clock>=actor.helloUntil)react(actor,'hello');
      hover=over?actor.i:-1;
    }
    if(!drag||drag.id!==event.pointerId)return;
    const p=point(event);
    if(!drag.moved && Math.hypot(p.x-drag.from.x,p.y-drag.from.y)<(arcade?14:4))return;
    if(arcade)clearPress();
    const dt=Math.max(.008,(event.timeStamp-drag.time)/1000);
    if(!arcade&&!drag.moved&&!reduced.matches){
      pose(pets[nearest(p.x)],'tilt','👀');
      for(const actor of pets)if(!actor.until)react(actor,'ready');
    }
    drag.vx=(p.x-drag.at.x)/dt;
    drag.vy=(p.y-drag.at.y)/dt;
    drag.at=p;drag.time=event.timeStamp;drag.moved=true;
    x=p.x;y=p.y;holder=-1;tower=null;draw();
  }
  function up(event){
    if(!drag||drag.id!==event.pointerId)return;
    if(arcade&&event.type!=='pointerup'){cancelChoice();return;}
    const d=drag;drag=null;
    if(!d.moved){
      if(arcade){sendPass(d.i);return;}
      const i=nearest(d.from.x);
      if(!arcade&&d.from.y>size)pass(i,d.from.y,d.from.x);
      else pass(i===holder&&!arcade?next(holder):i,d.from.y);
      return;
    }
    const held=event.timeStamp-d.time>120;
    const dx=held?0:clamp(d.vx,-w*2,w*2),dy=held?0:clamp(d.vy,-h*2.2,h*2.2);
    release(dx,dy,nearest(x+dx*.2));
  }
  function keys(e){
    if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.target.closest('input,textarea,select'))return;
    if(arcade&&!awake())return;
    if(e.target.closest('button')&&(e.key===' '||e.key==='Enter'))return;
    if(['1','2','3'].includes(e.key)&&phase==='play'&&!drag){
      const i=Number(e.key)-1;
      if(!arcade)pass(i);
      else if(available()){
        if(stage===3)startPress(i);
        else sendPass(i);
      }
    }
    else if(arcade&&e.code==='KeyR')begin();
    else if(arcade&&(e.key===' '||e.key==='Enter'))toggle();
    else if(!arcade&&(e.key===' '||e.key==='Enter'))pass(next(holder));
    else return;
    e.preventDefault();e.stopPropagation();
  }
  if(arcade){
    on(start,'click',toggle);on(reset,'click',begin);on(pause,'click',toggle);message();timer();
    on(window,'keyup',e=>{
      if(!drag&&press&&e.key===String(press.i+1)&&phase==='play')sendPass(press.i);
    });
  }
  on(arcade?panel||host:scene,'keydown',keys);
  on(arcade?root:area,'pointerdown',down);
  on(scene,'pointermove',move);on(scene,'pointerup',up);
  if(!arcade)on(scene,'pointerleave',()=>{hover=-1;});
  on(scene,'lostpointercapture',up);
  if(panel)on(panel,'windowfrontchange',visibility);
  on(document,'visibilitychange',visibility);
  on(reduced,'change',visibility);
  const resize=new ResizeObserver(()=>{reposition();wake();});
  resize.observe(host);
  if(area!==host)resize.observe(area);
  const visibilityObserver=new IntersectionObserver(([entry])=>{watching=entry.isIntersecting;visibility();});
  visibilityObserver.observe(host);
  reposition();wake();
  return ()=>{stop();abort.abort();resize.disconnect();visibilityObserver.disconnect();root.remove();};
}
