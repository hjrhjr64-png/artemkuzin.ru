import {photoZoom} from './photo-zoom.js';
import {connectCaseTabs} from '../../liquid-flow.js';
import {button} from '../ui.js';

const mime = {png:'image/png', jpg:'image/jpeg', webp:'image/webp'};

export function photoFormats() {
  const formats = {png:'PNG', jpg:'JPEG'};
  const probe = document.createElement('canvas');
  probe.width = probe.height = 1;
  if (probe.toDataURL(mime.webp).startsWith('data:image/webp;')) formats.webp = 'WebP';
  return formats;
}

export function outputControls(slider, select) {
  return '<div class="gx-settings gx-section"><h4>Цвет</h4>' +
    slider(['saturation','Насыщенность',0,200]) + slider(['contrast','Контраст',0,200]) + '</div>' +
    imageControls(slider,select);
}

export function imageControls(slider,select) {
  return '<div class="gx-settings gx-section"><h4>Изображение</h4>' +
    select('resolution','Размер в пикселях',{native:'По размеру фото',s:'1024',m:'2048',l:'4096'}) +
    slider(['quality','Качество',1]) + '<small class="gx-note gx-jpeg" hidden>В JPEG прозрачные области станут белыми.</small></div>';
}

// Cover the sample area with the central crop of the current file.
export function photoSamples(root, image, defaults, render) {
  const sample = document.createElement('canvas');
  const w = sample.width = 180, h = sample.height = 128;
  const scale = Math.max(w/image.naturalWidth,h/image.naturalHeight);
  const ctx = sample.getContext('2d',{willReadFrequently:true});
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image,(image.naturalWidth-w/scale)/2,(image.naturalHeight-h/scale)/2,w/scale,h/scale,0,0,w,h);
  for (const tile of root.querySelectorAll('[data-mode]')) {
    const canvas = tile.querySelector('canvas');
    canvas.width = w;
    canvas.height = h;
    render(canvas,sample,{...defaults,mode:tile.dataset.mode});
  }
}

export function encodePhoto(canvas, type, quality) {
  if (type === 'jpg') {
    const ctx = canvas.getContext('2d');
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
  }
  return new Promise((resolve,reject) => {
    canvas.toBlob(blob => {
      if (blob?.type === mime[type]) resolve(blob);
      else reject(Error('Unsupported image encoder'));
    },mime[type],quality/100);
  });
}

const arrows = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 8l-4 4 4 4m6-8 4 4-4 4"/></svg>';

export function photoPreview(id,filePicker,view) {
  const tab = (name,label,compact) =>
    '<button type="button" role="tab" id="'+id+'-'+name+'" data-view="'+name+'" aria-controls="'+id+'-preview" aria-label="'+label+'">'+
      '<span>'+label+'</span><span aria-hidden="true">'+compact+'</span></button>';
  return '<div class="st-bar gx-photo-bar">'+
    button('upload','Загрузить изображение','folder','Загрузить')+filePicker+
    '<div class="case-tabs gx-views" role="tablist" aria-label="Просмотр изображения">'+
      tab('original','Оригинал','До')+tab('result','Результат','После')+tab('split','Сравнить',arrows)+
    '</div></div>'+
    '<div class="gx-preview" role="tabpanel" id="'+id+'-preview">'+view+
      '<div class="gx-zoom" role="group" aria-label="Масштаб просмотра">'+
        button('zoom-out','Уменьшить','minus')+button('fit','Вписать в окно',null,'100%')+button('zoom-in','Увеличить','plus')+
      '</div></div>';
}

// Only the view is clipped and magnified. Neither the split nor the pan
// position affects the renderer, the original pixels or the saved file.
export function bindPhotoView(root, settings, signal, menus, refresh, setView) {
  const find = s => root.querySelector(s);
  const output = find('.gx-result'), preview = find('.gx-preview');
  const tabs = find('.gx-views'), modes = [...tabs.querySelectorAll('[role=tab]')];
  const frame = document.createElement('div');
  frame.className = 'gx-inspect';
  output.before(frame);
  frame.innerHTML = '<div class="gx-before" hidden></div>' +
    '<div class="gx-divider" role="slider" aria-label="Доля оригинала слева" aria-valuemin="0" aria-valuemax="100" tabindex="0" hidden><span>'+arrows+'</span></div>';
  frame.prepend(output);
  const before = find('.gx-before'), divider = find('.gx-divider');
  const zoom = photoZoom(root,frame,divider,signal);
  function showView(name) {
    for (const tab of modes) {
      const current = tab.dataset.view === name;
      tab.setAttribute('aria-selected',String(current));
      tab.tabIndex = current ? 0 : -1;
      if (current) preview.setAttribute('aria-labelledby',tab.id);
    }
    if (name === 'split' && before.hidden) zoom.divide(50);
    before.hidden = divider.hidden = name !== 'split';
  }
  const disconnect = connectCaseTabs(tabs,tab => {
    setView(tab.dataset.view);
    refresh();
  });
  signal.addEventListener('abort',disconnect,{once:true});

  const resolution = find('[name=resolution]'), format = find('[name=format]');
  const quality = find('[name=quality]').closest('label');
  const sizes = {};
  function sync() {
    quality.hidden = format.value === 'png';
    find('.gx-jpeg').hidden = format.value !== 'jpg';
  }
  function reset() {
    setView('result');
    zoom.reset();
  }
  return {
    sync, reset, showView,
    size:() => sizes[settings.resolution],
    loaded(source,image) {
      before.replaceChildren(source);
      frame.style.setProperty('--ratio',source.width/source.height);
      reset();
      const w = image.naturalWidth, h = image.naturalHeight, edge = Math.max(w,h);
      const limits = {native:Math.min(edge,4096),s:1024,m:2048,l:4096};
      for (const option of resolution.options) {
        const key = option.value, limit = limits[key];
        const size = sizes[key] = [w,h].map(n => Math.max(1,Math.round(n*limit/edge)));
        option.textContent = size.join(' × ')+(key === 'native' && edge <= 4096 ? ' · Исходный' : '');
        option.hidden = key !== 'native' && limit === limits.native;
      }
      if (limits[settings.resolution] === limits.native) settings.resolution = 'native';
      resolution.value = settings.resolution;
      menus.sync(resolution);
      sync();
    },
    disable(disabled) {
      for (const tab of modes) tab.disabled = disabled;
      zoom.disable(disabled);
      if (resolution.disabled !== disabled) {
        resolution.disabled = disabled;
        menus.sync(resolution);
      }
    }
  };
}
