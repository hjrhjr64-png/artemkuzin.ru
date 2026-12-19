import {element} from './library.js';
import {compact} from './mobile-shell.js';
import {toolbarIcon} from './toolbar-icons.js';

const timecode = seconds => Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
const icon = name => {
  const image=element('img');
  image.alt=''; image.src='/artemkuzin.ru/assets/desktop/icons/viewers/'+name+'.svg';
  return image;
};
function button(cls,label,content,action){
  const node=element('button',cls);
  node.type='button';
  node.setAttribute('aria-label',label);
  node.title=label;
  node.append(content);
  node.onclick=action;
  return node;
}

// A single video element survives orientation, window and player mode changes.
export function reelViewer(dialog,video,entries,switchEntry){
  const stage=dialog.querySelector('.media-stage');
  let current=0, locked=false, idleTimer;
  const host=element('div','reel-contents');
  const times=entries.map(item=>item.id==='showreel-2025'?25:33);
  const title=element('strong','reel-title');
  const barTitle=dialog.querySelector('.preview-bar strong');
  const setTitle=()=>{barTitle.textContent=compact.matches?'Плеер':entries[current].title;};
  compact.addEventListener('change',setTitle);
  const position=element('span','reel-position'), total=element('span','reel-duration');
  const seek=element('input','reel-seek');
  seek.type='range'; seek.min='0'; seek.step='.1'; seek.value='0';
  seek.setAttribute('aria-label','Позиция видео');
  const volume=element('input','reel-volume');
  volume.type='range'; volume.min='0'; volume.max='1'; volume.step='.05'; volume.value=String(video.volume);
  volume.setAttribute('aria-label','Громкость');
  volume.oninput=()=>{video.volume=Number(volume.value);video.muted=video.volume===0;};
  video.onvolumechange=()=>{volume.value=String(video.muted?0:video.volume);};
  const transport=element('div','reel-transport');
  const play=button('reel-play','Воспроизвести',icon('play'),toggle);
  const previous=button('reel-previous','Предыдущий шоурил',icon('previous'),()=>choose(current-1));
  const next=button('reel-next','Следующий шоурил',icon('next'),()=>choose(current+1));
  previous.append(toolbarIcon('previous')); next.append(toolbarIcon('next'));
  const enlarge=button('reel-expand','На весь экран',icon('expand'),toggleFull);
  const other=button('reel-alternate','Другой шоурил',toolbarIcon('next'),()=>choose(current+1));
  dialog.querySelector('.preview-bar').append(other);
  const list=element('div','reel-list');
  list.append(element('strong','','Шоурилы'));
  const rows=entries.map((item,i)=>{
    const poster=element('img');
    poster.src=item.image; poster.alt='';
    const row=button('reel-entry',item.title,poster,()=>i===current?toggle():choose(i));
    const text=element('span');
    text.append(element('span','',item.title),element('small','',timecode(times[i])));
    const level=element('span','reel-meter');
    level.setAttribute('aria-hidden','true');
    for(let n=0;n<4;n++)level.append(element('i'));
    row.append(text,icon('playlist-play'),level);
    list.append(row);
    return row;
  });
  const problem=element('div','reel-error');
  problem.setAttribute('role','status');
  problem.hidden=true;
  const retry=button('reel-retry','Повторить',toolbarIcon('reload'),()=>{
    problem.hidden=true;video.load();start();
  });
  retry.append('Повторить');
  problem.append('Не удалось открыть видео',retry);
  previous.hidden=next.hidden=list.hidden=other.hidden=entries.length<2;
  transport.append(previous,play,next);
  host.append(video,title,enlarge,seek,position,total,volume,transport,list,problem);
  stage.append(host);
  function choose(i){
    const index=(i+entries.length)%entries.length;
    if(index===current)return;
    switchEntry(index);
    start();
  }
  function start(){
    video.play().catch(()=>{if(video.error)problem.hidden=false;});
  }
  function toggle(){if(video.paused)start();else video.pause();}
  function updateTime(){
    const elapsed=video.currentTime || 0;
    const duration=Number.isFinite(video.duration)?video.duration:times[current];
    position.textContent=timecode(elapsed);
    total.textContent=timecode(times[current]);
    seek.max=String(duration);seek.value=String(elapsed);
    seek.setAttribute('aria-valuetext',position.textContent+' из '+total.textContent);
    seek.style.setProperty('--reel-progress',100*elapsed/duration+'%');
  }
  function updatePlay(){
    const label=video.paused?'Воспроизвести':'Пауза';
    host.classList.toggle('is-playing',!video.paused);
    play.title=label;
    play.setAttribute('aria-label',label);
    play.replaceChildren(icon(video.paused?'play':'pause'));
    rows[current].setAttribute('aria-label',label+' — '+entries[current].title);
    wake();
  }
  function wake(){
    clearTimeout(idleTimer);
    host.classList.remove('reel-idle');
    if(dialog.hasAttribute('data-reel-expanded') && !video.paused){
      idleTimer=setTimeout(()=>host.classList.add('reel-idle'),2600);
    }
  }
  function resizePlayer(expand){
    dialog.toggleAttribute('data-reel-expanded',expand);
    enlarge.title=expand?'Выйти из полного экрана':'На весь экран';
    enlarge.setAttribute('aria-label',enlarge.title);
    enlarge.replaceChildren(icon(expand?'restore':'expand'));
    wake();
    if(!expand && locked) {screen.orientation.unlock();locked=false;}
  }
  async function toggleFull(){
    const expanded=dialog.hasAttribute('data-reel-expanded');
    resizePlayer(!expanded);
    if(expanded){
      if(document.fullscreenElement===stage)await document.exitFullscreen().catch(()=>{});
      return;
    }
    // A CSS landscape layer remains available when the browser restricts fullscreen or rotation.
    try{
      await stage.requestFullscreen();
      if(compact.matches && document.fullscreenElement===stage){
        await screen.orientation.lock('landscape');
        if(document.fullscreenElement===stage)locked=true;
        else screen.orientation.unlock();
      }
    }catch{}
  }
  stage.addEventListener('fullscreenchange',()=>{
    if(document.fullscreenElement!==stage)resizePlayer(false);
  });
  host.addEventListener('pointermove',wake);
  host.addEventListener('pointerdown',wake);
  host.addEventListener('focusin',wake);
  video.onclick=toggle;
  video.onplay=video.onpause=updatePlay;
  video.ontimeupdate=updateTime;
  video.onloadedmetadata=()=>{
    if(Number.isFinite(video.duration))times[current]=Math.round(video.duration);
    rows[current].querySelector('small').textContent=timecode(times[current]);
    updateTime();
  };
  video.onerror=()=>{problem.hidden=false;};
  seek.oninput=()=>{video.currentTime=Number(seek.value);updateTime();};
  dialog.addEventListener('keydown',e=>{
    if(e.ctrlKey || e.metaKey || e.altKey)return;
    if(e.key==='Escape' && dialog.hasAttribute('data-reel-expanded')){
      e.stopPropagation();e.preventDefault();toggleFull();return;
    }
    if(e.target.matches('input'))return;
    if(e.key===' ' && !e.target.closest('button,a') || e.key==='k')toggle();
    else if(e.key==='m')video.muted=!video.muted;
    else if(e.key==='f')toggleFull();
    else return;
    e.preventDefault();
  });
  return {
    display(index){
      current=index;
      const item=entries[index], alt=entries[(index+1)%entries.length];
      problem.hidden=true;
      title.textContent=item.title;
      setTitle();
      host.style.setProperty('--reel-poster','url('+JSON.stringify(item.image)+')');
      other.title=alt.title;
      other.setAttribute('aria-label',alt.title);
      other.replaceChildren(alt.title.replace('Showreel','Шоурил'),toolbarIcon('next'));
      for(const [i,row] of rows.entries()){
        row.setAttribute('aria-pressed',String(i===index));
        row.setAttribute('aria-label',entries[i].title);
      }
      video.poster=item.image;
      video.setAttribute('aria-label',item.title);
      video.src=item.href;
      updatePlay();updateTime();
    },
    destroy(){
      clearTimeout(idleTimer);
      compact.removeEventListener('change',setTitle);
      if(dialog.hasAttribute('data-reel-expanded'))toggleFull();
      video.onerror=null;
    }
  };
}
