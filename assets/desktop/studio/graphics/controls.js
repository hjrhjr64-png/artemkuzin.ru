import {button,icon,rangeProgress} from '../ui.js';

export const tools={
  kinetic:{
    heading:'Анимация текста',
    defaults:{text:'ВОЛНА',font:'Unbounded',color:'#e4ff57',background:'#3324e8',transparent:false,mode:'wave',amount:68,duration:4},
    sliders:[['amount','Амплитуда'],['duration','Длина цикла',2,8,' с']]
  },
  inflate:{
    heading:'Объёмные буквы',
    defaults:{text:'ПУХ',font:'Rubik',weight:900,color:'#ff487a',background:'#ffe7ce',transparent:false,
      material:'foil',amount:80,tracking:4,angle:-9,tilt:6,light:-35,shine:70,shadow:40},
    sliders:[]
  },
  fabric:{
    heading:'Материал',photo:true,
    defaults:{mode:'knit',size:48,relief:72,light:-35,mix:100,saturation:100,contrast:100,resolution:'native',quality:92},
    modes:{knit:'Вязка',cross:'Вышивка',weave:'Плетение',terry:'Махра',denim:'Джинса',
      beads:'Бисер',sequin:'Пайетки',mosaic:'Мозаика',honeycomb:'Соты'},
    sliders:[]
  },
  glass:{
    heading:'Вид стекла',photo:true,
    defaults:{mode:'fluted',size:58,angle:0,amount:68,shine:62,dispersion:24,blur:0,mix:100,
      saturation:100,contrast:100,resolution:'native',quality:92},
    modes:{fluted:'Рифлёное',frost:'Матовое',prism:'Призма',wave:'Волны',lenses:'Линзы',blocks:'Блоки',
      rain:'Капли',rings:'Кольца',ice:'Лёд'},
    sliders:[]
  },
  dither:{
    heading:'Дизеринг',photo:true,
    defaults:{mode:'bayer',size:40,strength:100,matrix:'8',angle:0,threshold:41,contrast:118,gamma:100,
      colors:'duo',ink:'#201539',paper:'#ffd771',transparent:false,levels:'3',
      shadow:'#1a1238',low:'#663995',high:'#f27770',light:'#ffe59b',resolution:'native',quality:92},
    modes:{bayer:'Байер',floyd:'Флойд',atkinson:'Аткинсон',noise:'Шум',dots:'Растр',lines:'Линии',
      diamond:'Ромбы',wave:'Волны',cross:'Кресты'},
    sliders:[]
  }
};

const pairings=[
  ['#e4ff57','#3324e8'],['#ff487a','#ffe7ce'],['#201539','#ffd771'],['#ee4f22','#ffeedb'],
  ['#a8e7ff','#162d2f'],['#181818','#ffffff'],
  ['#fff19c','#c21d46'],['#193753','#f2bfaf'],['#d6afff','#411857'],['#f5ffd7','#0d704f'],
  ['#064ada','#c0f7ef'],['#f9f1e7','#462a20'],
  ['#ff89d8','#28235f'],['#003e3c','#c7fa59'],['#ff7b32','#31122e'],['#fffcf3','#6f49ef'],
  ['#550020','#fcbfcf'],['#ffffff','#181818']
];

function select(name,label,options){
  return '<div class="gx-select"><span>'+label+'</span><select aria-label="'+label+'" name="'+name+'">'+
    Object.entries(options).map(([v,s])=>'<option value="'+v+'">'+s+'</option>').join('')+'</select></div>';
}
function slider([name,label,min=0,max=100,unit='%']){
  return '<label class="gx-slider"><span>'+label+'</span><span aria-hidden="true"></span>'+
    '<input type="range" min="'+min+'" max="'+max+'" name="'+name+'" data-unit="'+unit+'"></label>';
}
function color(name,title){
  return '<div class="gx-color"><span>'+title+'</span>'+
    '<input type="color" aria-label="'+title+'" name="'+name+'" hidden></div>';
}
function colors(text){
  return '<div class="gx-colors gx-section">'+(text?color('color','Буквы'):color('ink','Краска'))+
    '<button type="button" class="st-btn" data-cmd="swap" title="Поменять цвета местами" aria-label="Поменять цвета местами">'+
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h16l-4-4M20 16H4l4 4"/></svg></button>' +(text?color('background','Фон'):color('paper','Бумага'))+
    '</div><div class="gx-presets"><span>Палитры</span><div class="gx-pairs" role="group" aria-label="Палитры">'+pairings.map(([a,b],i)=>
      '<button type="button" data-pair="'+i+'" style="--ink:'+a+';--paper:'+b+'" aria-label="Цвета '+a+' и '+b+'"></button>').join('')+'</div></div>'+
    (text?'<label class="gx-check">Прозрачный фон<input type="checkbox" role="switch" name="transparent"></label>':'');
}
const filePicker='<input type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/gif" hidden>';
function timeline(){
  return '<div class="gx-time">'+button('play','Пауза','pause')+
    '<input type="range" min="0" max="1000" value="0" aria-label="Кадр анимации"><span aria-hidden="true"></span></div>';
}
function variants(modes){
  return '<div class="gx-variants">'+Object.entries(modes).map(([key,title])=>
    '<button type="button" data-mode="'+key+'"><canvas width="150" height="114" aria-hidden="true"></canvas>'+title+'</button>').join('')+'</div>';
}

export function layout(id,renderer,videoFormats){
  const {heading,sliders,modes,photo}=tools[id];
  const motion=id==='kinetic';
  const face=photo?variants(modes):
    '<label class="gx-type">Текст<input type="text" name="text" maxlength="22" spellcheck="false" autocomplete="off" placeholder="Введите текст"></label>'+
    '<div class="gx-select">Шрифт<button type="button" class="ft-face-picker" data-choose="0" aria-haspopup="dialog" aria-expanded="false"><span></span></button>'+
    '<small class="gx-note" role="status"></small></div>'+
    (motion?select('mode','Эффект',renderer.kineticModes):renderer.inflateControls(slider,select));
  const view='<div class="gx-view"><canvas class="gx-result" role="img" aria-label="'+heading+'"></canvas><span class="gx-message" hidden></span></div>';
  return '<div class="gx-stage">'+
      (photo?renderer.photoPreview(id,filePicker,view):view+(motion?timeline():renderer.camera()))+
    '</div><div class="gx-side"><div class="gx-fields">'+
      '<div class="gx-caption"><h3>'+heading+'</h3>'+button('reset','Сбросить настройки','reset')+'</div>'+
      face+(photo?renderer.photoControls(slider,select,colors,color):sliders.map(slider).join('')+colors(true))+
    '</div><div class="gx-export">'+
      (photo?select('format','Формат',renderer.photoFormats()):
        select('format','Формат',motion?
          {gif:'GIF',...Object.fromEntries(videoFormats.map(key=>[key,key==='mp4'?'MP4':'WebM'])),png:'PNG'}:
          {png:'PNG',glb:'GLB · 3D'})) +
      button('save','Скачать','export','Скачать','st-primary')+
    (!photo?'<small class="gx-note" role="status"></small>':'')+
    '</div></div><div role="status" class="st-toast" hidden></div>';
}

export function applyPair(settings,index,photo){
  const [ink,paper]=photo?['ink','paper']:['color','background'];
  [settings[ink],settings[paper]]=index===undefined?[settings[paper],settings[ink]]:pairings[index];
}

export function updateRange(input){
  rangeProgress(input);
  if(input.dataset.unit){
    const value=input.value+input.dataset.unit;
    input.previousElementSibling.textContent=value;
    input.setAttribute('aria-valuetext',value);
  }
}

export function updateControls(root,settings){
  for(const field of root.querySelectorAll('.gx-fields [name]')){
    const value=settings[field.name];
    if(field.type==='checkbox')field.checked=value;
    else if(field.value!==String(value))field.value=value;
    if(field.type==='range')updateRange(field);
    if(field.type==='color'){
      field.disabled=(field.name==='background'||field.name==='paper') && settings.transparent;
    }
  }
  const face=root.querySelector('.ft-face-picker');
  if(face && face.value!==settings.font){
    face.value=settings.font;
    face.querySelector('span').textContent=settings.font;
    face.setAttribute('aria-label','Шрифт · '+settings.font);
  }
  for(const tile of root.querySelectorAll('[data-pair]')){
    const [a,b]=pairings[tile.dataset.pair];
    tile.setAttribute('aria-pressed',String((settings.color||settings.ink)===a && (settings.background||settings.paper)===b));
  }
  for(const option of root.querySelectorAll('[data-mode]'))option.setAttribute('aria-pressed',String(option.dataset.mode===settings.mode));
}

export function transport(root,playing,phase,duration){
  const play=root.querySelector('[data-cmd=play]');
  const track=root.querySelector('.gx-time input');
  const label=playing?'Пауза':'Воспроизвести';
  if(play.title!==label){
    play.setAttribute('aria-label',label);
    play.title=label;
    play.innerHTML=icon(playing?'pause':'play');
  }
  track.value=Math.round(phase*1000);
  updateRange(track);
  const position=(phase*duration).toFixed(1).replace('.',',')+' / '+duration+' с';
  if(track.nextElementSibling.textContent!==position){
    track.nextElementSibling.textContent=position;
    track.setAttribute('aria-valuetext',position);
  }
}
