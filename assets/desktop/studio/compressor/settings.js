import {button, icon} from '../ui.js';

export const formats = {
  original:['Оригинал'],
  webp:['WebP','webp','image/webp'],
  jpeg:['MozJPEG','jpg','image/jpeg'],
  avif:['AVIF','avif','image/avif'],
  oxipng:['OxiPNG','png','image/png'],
  jxl:['JPEG XL','jxl','image/jxl'],
  qoi:['QOI','qoi','image/qoi'],
  wp2:['WebP 2','wp2','image/webp2'],
  'browser-jpeg':['JPEG · браузер','jpg','image/jpeg'],
  'browser-png':['PNG · браузер','png','image/png']
};
for (const [type,label] of [['webp','WebP'],['gif','GIF']]) {
  const mime = 'image/'+type;
  if (document.createElement('canvas').toDataURL(mime).startsWith('data:'+mime)) {
    formats['browser-'+type] = [label+' · браузер',type,mime];
  }
}

const algorithms = {
  lanczos3:'Lanczos 3', mitchell:'Mitchell', catrom:'Catmull-Rom', triangle:'Треугольный',
  pixelated:'Ближайший пиксель', hqx:'HQX · пиксель-арт',
  'browser-low':'Браузер · низкое', 'browser-medium':'Браузер · среднее', 'browser-high':'Браузер · высокое'
};
const subsampling = {0:'Монохромный',1:'4:2:0',2:'4:2:2',3:'4:4:4'};
const lossless = ['webp','avif','jxl','wp2'];
const fixed = ['oxipng','qoi','browser-png','browser-gif'];
const field = (name,label,value,min=0,max=100,step=1) => [name,label,value,min,max,step];
// Values and defaults mirror the individual WASM encoders. Hidden controls
// retain their last values while switching between formats or sides.
const advanced = {
  jpeg:[
    field('progressive','Прогрессивная загрузка',true),field('optimize_coding','Оптимизация кодирования',true),
    field('baseline','Базовая совместимость',false),field('smoothing','Сглаживание',0),
    field('color_space','Цветовая модель',3,{1:'Монохромная',2:'RGB',3:'YCbCr'}),
    field('quant_table','Таблица квантования',3,0,8),
    field('auto_subsample','Автосубдискретизация',true),
    field('chroma_subsample','Дискретизация цвета',2,{1:'4:4:4',2:'4:2:0',4:'4:1:0'}),
    field('separate_chroma_quality','Отдельное качество цвета',false),
    field('chroma_quality','Качество цвета',75),
    field('trellis_multipass','Несколько проходов Trellis',false),
    field('trellis_opt_zero','Оптимизация нулей',false),
    field('trellis_opt_table','Оптимизация таблицы',false),
    field('trellis_loops','Проходы Trellis',1,1,10)
  ],
  webp:[
    field('method','Усилие сжатия',4,0,6),field('alpha_quality','Качество альфа-канала',100),
    field('exact','Цвет скрытых пикселей',false),field('near_lossless','Near-lossless',100),
    field('autofilter','Автофильтр',false),field('filter_strength','Сила фильтра',60),
    field('filter_sharpness','Резкость фильтра',0,0,7),field('filter_type','Фильтр границ блоков',1,{0:'Простой',1:'Сильный'}),
    field('sns_strength','Распределение качества',50),field('segments','Сегменты',4,1,4),
    field('pass','Проходы',1,1,10),field('use_sharp_yuv','Sharp YUV',false),
    field('alpha_compression','Сжатие прозрачности',1,{0:'Нет',1:'Без потерь'}),
    field('alpha_filtering','Фильтр прозрачности',1,{0:'Нет',1:'Быстрый',2:'Качественный'}),
    field('partition_limit','Предел разбиения',0),field('low_memory','Экономия памяти',false)
  ],
  avif:[
    field('speed','Скорость',6,0,10),field('qualityAlpha','Альфа · −1 как у цвета',-1,-1,100),
    field('subsample','Субдискретизация',1,subsampling),field('sharpness','Резкость',0,0,7),
    field('tune','Оптимизация',0,{0:'Авто',1:'PSNR',2:'SSIM'}),
    field('chromaDeltaQ','Коррекция цвета',false),field('enableSharpYUV','Sharp YUV',false),
    field('denoiseLevel','Подавление шума',0,0,50),field('tileColsLog2','Столбцы плиток',0,0,3),
    field('tileRowsLog2','Ряды плиток',0,0,3)
  ],
  jxl:[
    field('effort','Усилие сжатия',7,1,9),field('progressive','Прогрессивная загрузка',false),
    field('epf','Сглаживание краёв',-1,-1,3),field('decodingSpeedTier','Скорость чтения',0,0,4),
    field('photonNoiseIso','Зерно ISO',0,0,50000,100),field('lossyPalette','Палитра с потерями',false),
    field('lossyModular','Модульный режим с потерями',false)
  ],
  wp2:[
    field('effort','Усилие сжатия',5,0,9),field('alpha_quality','Качество альфа-канала',75),
    field('pass','Проходы',1,1,10),field('sns','Распределение качества',50),
    field('error_diffusion','Рассеивание ошибки',0),
    field('uv_mode','Цветовые каналы',3,{0:'Адаптивно',1:'4:2:0',2:'4:4:4',3:'Авто'}),
    field('csp_type','Пространство',0,{0:'YCoCg',1:'YCbCr',2:'Своё',3:'YIQ'}),
    field('use_random_matrix','Случайная матрица',false)
  ],
  oxipng:[field('interlace','Чересстрочная развёртка',false),field('optimiseAlpha','Оптимизация прозрачности',false)]
};

export function defaults(width,height,format) {
  return {format, width,height, resize:false,locked:true, fit:'stretch', kernel:'lanczos3',
    linearRGB:true, premultiply:true, quantize:false, zx:false, colors:256,dither:1, background:'#ffffff',
    codecs:Object.fromEntries(Object.keys(formats).map(key=>[key,{
      quality:key==='avif'?50:75, lossless:false, level:2,
      ...Object.fromEntries((advanced[key]||[]).map(([field,,value])=>[field,value]))
    }]))
  };
}

export function parameters(state, rotation) {
  const {codecs,format,...rest} = state;
  return {...rest,...codecs[format],format,mime:formats[format][2],rotation};
}

export function select(name,label,options,value) {
  return '<select aria-label="'+label+'" name="'+name+'">'+
    Object.entries(options).map(([key,title])=>'<option value="'+key+'"'+(key===String(value)?' selected':'')+'>'+
      (Array.isArray(title)?title[0]:title)+'</option>').join('')+'</select>';
}

function toggle(name,label,checked) {
  return '<label class="cm-toggle"><span>'+label+'</span><input type="checkbox" role="switch" name="'+name+'"'+
    (checked?' checked':'')+'></label>';
}

function range(name,label,value,min=0,max=100,step=1) {
  const attrs=' name="'+name+'" value="'+value+'" min="'+min+'" max="'+max+'" step="'+step+'"';
  return '<div class="cm-range"><span>'+label+'</span><input type="range" aria-label="'+label+'"'+attrs+
    '><input type="number" aria-label="'+label+', значение" inputmode="'+(step<1?'decimal':'numeric')+'"'+attrs+'></div>';
}

function control(state,[key,label,,min,max,step]) {
  const value = state[key];
  if (typeof value === 'boolean') return toggle(key,label,value);
  if (typeof min === 'object') return '<div class="cm-choice"><span>'+label+'</span>'+select(key,label,min,value)+'</div>';
  return range(key,label,value,min,max,step);
}

export function quality(state) {
  const {format,codecs} = state, c=codecs[format];
  if (format==='oxipng') return range('level','Уровень сжатия',c.level,0,6);
  if (format==='browser-gif') return '<span class="cm-hint">Один кадр · до 256 цветов</span>';
  if (format==='webp' && c.lossless && c.near_lossless<100) return '<span class="cm-hint">Near-lossless · '+c.near_lossless+'</span>';
  if (fixed.includes(format) || c.lossless) return '<span class="cm-hint">Сжатие без потерь</span>';
  return range('quality','Качество',c.quality);
}

function showOption(key,c) {
  if (key==='chroma_quality') return c.separate_chroma_quality;
  if (key==='chroma_subsample') return !c.auto_subsample;
  if (key==='near_lossless') return c.lossless;
  if (key==='enableSharpYUV') return c.subsample===1;
  if (key==='filter_strength') return !c.autofilter;
  if (c.lossless) return ['method','effort','speed','progressive','exact','decodingSpeedTier','low_memory'].includes(key);
  return true;
}

export function settings(state,vector,side) {
  const {format,codecs,resize,quantize,locked,width,height,kernel,fit,background} = state;
  const c=codecs[format], fields=advanced[format];
  const copyTo='Скопировать настройки '+(side?'влево':'вправо');
  const size=(name,label,value)=>'<label>'+label+'<input type="number" name="'+name+
    '" min="1" max="16384" inputmode="numeric" value="'+value+'"></label>';
  return '<div class="cm-section">'+
    (lossless.includes(format)?toggle('lossless','Без потерь',c.lossless):'')+
    '<div class="cm-quick">'+quality(state)+'</div>'+
    (format==='wp2'?'<span class="cm-hint">Экспериментальный формат. Цвета могут искажаться.</span>':'')+
    (formats[format][2]==='image/jpeg'?'<div class="cm-choice"><span>Фон вместо прозрачности</span><input name="background" aria-label="Фон вместо прозрачности" type="color" value="'+background+'" hidden></div>':'')+
    '</div><div class="cm-section">'+toggle('resize','Изменить размер',resize)+
    (resize?'<div class="cm-dims">'+size('width','Ширина',width)+
      button('lock','Сохранять пропорции',locked?'lock':'unlock','',locked?'is-on':'')+size('height','Высота',height)+'</div>'+
      '<div class="cm-presets" role="group" aria-label="Размер от оригинала">'+[25,50,75,100,150,200].map(n=>'<button class="st-btn" type="button" data-scale="'+n+'">'+n+'%</button>').join('')+'</div>'+
      (locked?'':'<div class="cm-choice cm-method"><span>Размещение</span>'+select('fit','Размещение',{stretch:'Растянуть',contain:'Вписать целиком',cover:'Обрезать по центру'},fit)+'</div>')+
      '<div class="cm-choice cm-method"><span>Метод масштабирования</span>'+select('kernel','Метод масштабирования',vector?{vector:'Векторный · SVG',...algorithms}:algorithms,kernel)+'</div>'+
      (kernel==='vector'||kernel==='pixelated'||kernel.startsWith('browser-')?'':toggle('premultiply','Учитывать прозрачность',state.premultiply)+
      toggle('linearRGB','Линейный RGB',state.linearRGB)):'')+
    '</div><div class="cm-section">'+toggle('quantize','Сократить палитру',quantize)+
    (quantize?toggle('zx','Палитра ZX Spectrum',state.zx)+
    (state.zx?'':range('colors','Число цветов',state.colors,2,256))+range('dither','Дизеринг',state.dither,0,1,.01):'')+
    '</div>'+(fields?'<details class="cm-section" data-section="advanced"><summary>Дополнительно'+icon('right')+'</summary>'+
    fields.filter(([name])=>showOption(name,c)).map(row=>control(c,row)).join('')+'</details>':'')+
    '<details class="cm-section" data-section="saved"><summary>Мои настройки'+icon('right')+'</summary>'+
    '<div class="cm-other">'+button('store','Сохранить настройки','save','Сохранить настройки')+
    button('recall','Применить сохранённые','undo','Применить сохранённые')+
    '</div><small class="cm-feedback" role="status"></small></details>'+
    '<div class="cm-other">'+button('copy',copyTo,'copy',copyTo)+
    button('reset','Сбросить настройки','reset','Сбросить настройки')+'</div>';
}

// Restore only known keys of the expected type. No files or pixel data are
// persisted. Keep a saved width but follow the newly opened image's ratio.
export function recall(text,width,height,vector) {
  const saved=JSON.parse(text);
  if (!Object.hasOwn(formats,saved.format) || saved.format==='original') throw new Error();
  const state=defaults(width,height,saved.format);
  function restore(target,from) {
    for (const key of Object.keys(target)) {
      if (typeof target[key]==='number' && Number.isFinite(from[key])) target[key]=from[key];
      if (typeof target[key]==='boolean' && typeof from[key]==='boolean') target[key]=from[key];
    }
  }
  restore(state,saved);
  restore(state.codecs[state.format],saved.codecs[state.format]);
  if (Object.hasOwn(algorithms,saved.kernel) || (vector && saved.kernel==='vector')) state.kernel=saved.kernel;
  if (['cover','contain','stretch'].includes(saved.fit)) state.fit=saved.fit;
  if (/^#[0-9a-f]{6}$/i.test(saved.background)) state.background=saved.background;
  if (!state.resize) {state.width=width;state.height=height;}
  else if (state.locked) state.height=Math.max(1,Math.round(height*state.width/width));
  return state;
}
