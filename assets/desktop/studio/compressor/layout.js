import {button,icon} from '../ui.js';

const paths = {
  folder:'M2 7V5a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7Zm0 3h20',
  turn:'M20 3v6h-6m6 0a9 9 0 0 0-16 0M5 13h8v8H5zM17 19a8 8 0 0 0 3-6',
  minus:'M5 12h14', fit:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5',
  swap:'M3 8h17l-4-4M21 16H4l4 4',
  arrows:'M9 8l-4 4 4 4m6-8 4 4-4 4',
  pixels:'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18m6-18v18'
};
function tool(cmd,title,path,text='') {
  return button(cmd,title,'photo',text).replace(/<path d="[^"]*"/,'<path d="'+paths[path]+'"');
}

const picker = '<input hidden type="file" accept="image/*,.avif,.jxl,.qoi,.wp2,.svg">';
const start = '<div class="cm-home"><div class="cm-drop">'+
  '<div class="cm-welcome"><img class="cm-mark" alt="" src="/assets/desktop/icons/glass-compressor.svg">'+
  '<h3>Перетащите изображение</h3>'+
  '<div class="cm-intro"><h3>Сожмите изображение</h3><p>Выберите формат и качество, затем сравните результат с оригиналом.</p></div>'+
  '<p class="cm-paste-help">или вставьте из буфера обмена <kbd>'+(/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ V':'Ctrl + V')+'</kbd></p>'+
  tool('open','Выбрать файл','folder','Выбрать файл').replace('st-btn ','st-btn st-primary ')+
  '</div></div></div>';

const actions = '<div class="cm-actions">'+button('more','Действия','tools')+
  '<div class="cm-extra" role="group" aria-label="Действия" hidden>'+
  tool('swap','Поменять стороны местами','swap','Поменять стороны местами')+
  tool('rotate','Повернуть на 90° по часовой стрелке','turn','Повернуть на 90°')+
  '<hr>'+button('actual','Масштаб 100%','view','Масштаб 100%')+
  button('background','Сетка прозрачности','contrast','Сетка прозрачности')+
  tool('pixels','Пиксели без сглаживания','pixels','Пиксели без сглаживания')+
  '<hr>'+button('back','Закрыть изображение','close','Закрыть изображение')+'</div></div>';

const toolbar = '<div class="st-bar pal-top cm-toolbar">'+
  tool('open','Сменить файл','folder','Сменить файл')+
  '<span class="cm-name"></span><span class="st-gap"></span>'+actions+'</div>';

const zoomTools = '<div class="cm-zoom-tools" role="group" aria-label="Масштаб изображения">'+
  tool('zoom-out','Уменьшить','minus')+
  '<label class="cm-zoom"><input type="text" inputmode="decimal" aria-label="Масштаб в процентах" maxlength="7" autocomplete="off">%</label>'+
  button('zoom-in','Увеличить','plus')+'<i class="st-div"></i>'+tool('fit','Вписать в окно','fit')+'</div>';

const view = '<div class="cm-view cm-grid"><div class="cm-layer"><canvas></canvas></div>'+
  '<div class="cm-layer"><canvas></canvas></div>'+
  '<div class="cm-handle" role="slider" tabindex="0" aria-label="Разделитель сравнения" aria-valuemin="0" aria-valuemax="100">'+
  '<span>'+icon('left').replace(/<path d="[^"]*"/,'<path d="'+paths.arrows+'"')+'</span></div>'+
  '<div class="cm-badges" aria-hidden="true"><span></span><span></span></div></div>';

function card(i) {
  const title=i?'Справа':'Слева';
  return '<section class="cm-side" data-side="'+i+'" aria-label="'+title+'">'+
    '<div class="cm-row"><div class="cm-format"></div>'+
    button('edit','Настройки '+title.toLowerCase(),'tune')+
    '<div class="cm-quality"></div></div>'+
    '<div class="cm-result"><div class="cm-stats"><div class="cm-info" aria-live="polite"></div><span class="cm-dim"></span></div>'+
    button('download','Скачать '+title.toLowerCase(),'export','Скачать<em> '+title.toLowerCase()+'</em>','st-primary')+'</div></section>';
}

export const markup = '<div class="st-app pal cm-app">'+picker+start+
  '<div class="cm-editor" hidden>'+toolbar+
  '<div class="cm-middle"><div class="cm-preview">'+view+zoomTools+'</div>'+
  '<aside class="cm-inspector" hidden></aside></div><div class="cm-footer">'+card(0)+card(1)+'</div></div>'+
  '<div class="st-toast" role="status" hidden></div></div>';
