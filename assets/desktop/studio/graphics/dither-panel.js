import {imageControls} from './photo-panel.js';
import {screens} from './dither.js';
export {bindPhotoView,encodePhoto,photoFormats,photoPreview,photoSamples} from './photo-panel.js';
export {render} from './dither.js';

// Colours run from darkest to lightest. The four stops remain editable.
const stops=['shadow','low','high','light'];
const palettes=[
  ['Вечер','#1a1238','#663995','#f27770','#ffe59b'],
  ['Газета','#151515','#565656','#acacac','#fafafa'],
  ['Мох','#102f2c','#326550','#94b65f','#eaffad'],
  ['Кобальт','#111b59','#2140ce','#61b6ff','#f2faff'],
  ['Малина','#370d31','#b22055','#ff8a87','#fff1d2'],
  ['Кофе','#261b21','#805346','#d19c69','#fff1c8'],
  ['Неон','#110e29','#6321bd','#f93cb3','#8fffe9'],
  ['Море','#052638','#08626c','#46c9bd','#e7ffd1'],
  ['Ирис','#231b53','#6450b5','#b4a1ed','#fff1fb'],
  ['Манго','#411626','#ad3625','#ff8b23','#fff179'],
  ['Графит','#121b2c','#42586e','#87a8b7','#e8f4eb'],
  ['Полынь','#291d38','#75516d','#cc9291','#f1f3bb']
];

function fourColors(color){
  const labels=['Тени','Полутени','Полусвет','Свет'];
  const controls=stops.map((name,i)=>color(name,labels[i])).join('');
  const swatches=palettes.map(([title,a,b,c,d],i)=>
    '<button type="button" data-quad="'+i+'" title="'+title+'" aria-label="'+title+'" '+
    'style="background:linear-gradient(115deg,'+a+' 28%,'+b+' 28% 50%,'+c+' 50% 72%,'+d+' 72%)"></button>').join('');
  return '<div class="gx-four">'+controls+'</div>'+
    '<div class="gx-presets"><span>Палитры</span><div class="gx-pairs" role="group" aria-label="Четырёхцветные палитры">'+
    swatches+'</div></div><button type="button" class="st-btn" data-cmd="reverse">Обратить палитру</button>';
}

export function photoControls(slider,select,colors,color){
  return '<div class="gx-settings gx-section"><h4>Узор</h4>'+
    slider(['size','Размер зерна',1])+slider(['strength','Сила узора'])+
    select('matrix','Матрица Байера',{2:'2 × 2',4:'4 × 4',8:'8 × 8'})+
    slider(['angle','Угол растра',-90,90,'°'])+'</div>'+
    '<div class="gx-settings gx-section"><h4>Тон</h4>'+
    slider(['threshold','Порог'])+slider(['contrast','Контраст',0,200])+slider(['gamma','Гамма',30,220])+'</div>'+
    '<div class="gx-settings gx-section"><h4>Цвет</h4>'+
    select('colors','Режим цвета',{duo:'Два цвета',quad:'Четыре цвета',rgb:'Цвета фото'})+
    '<div class="gx-settings" data-palette="duo">'+colors(false)+
    '<label class="gx-check">Прозрачная бумага<input type="checkbox" role="switch" name="transparent"></label></div>'+
    '<div class="gx-settings" data-palette="quad">'+fourColors(color)+'</div>'+
    '<div data-palette="rgb">'+select('levels','Максимум цветов',{2:'8',3:'27',4:'64',5:'125',6:'216'})+'</div></div>'+
    imageControls(slider,select);
}

export function setQuad(settings,index){
  const values=index===undefined?stops.map(k=>settings[k]).reverse():palettes[index].slice(1);
  stops.forEach((key,i)=>settings[key]=values[i]);
}

export function syncControls(root,settings){
  root.querySelector('[name=angle]').closest('label').hidden=!screens.includes(settings.mode);
  root.querySelector('[name=matrix]').closest('.gx-select').hidden=settings.mode!=='bayer';
  for(const panel of root.querySelectorAll('[data-palette]'))panel.hidden=panel.dataset.palette!==settings.colors;
  for(const tile of root.querySelectorAll('[data-quad]')){
    const palette=palettes[tile.dataset.quad];
    tile.setAttribute('aria-pressed',String(stops.every((name,i)=>settings[name]===palette[i+1])));
  }
}

// Keep thumbnails legible even when the working grain is fine.
export function sampleStyle({colors,ink,paper,shadow,low,high,light,levels,matrix,transparent}){
  return {colors,ink,paper,shadow,low,high,light,levels,matrix,transparent,sampleColumns:60};
}

export const fixedGrid=true;
