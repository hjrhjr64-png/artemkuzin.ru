import {updateRange} from './controls.js';
import {materials, makeShader} from './inflate-materials.js';

const views = [
  ['Вид слева', 32, 16, 'M3 6l6-3 12 3v12l-12 3-6-4zM3 6l6 3 12-3M9 9v12'],
  ['Вид спереди', 0, 0, 'M4 4h16v16H4z'],
  ['Вид справа', -32, 16, 'M21 6l-6-3L3 6v12l12 3 6-4zM21 6l-6 3L3 6m12 3v12']
];

export function camera() {
  const icon = path => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
  return '<div class="gx-camera" role="group" aria-label="Ракурс">'+
    '<span>'+icon('M4 9a10 5 0 1 1-1 5m1-9v5h5')+'Тяните за буквы</span>'+
    views.map(([title,,,path], i) => '<button type="button" class="st-btn" data-view="'+i+'" title="'+title+'" aria-label="'+title+'">'+icon(path)+'</button>').join('')+
    '</div>';
}

export function inflateControls(slider, select) {
  const finish = Object.entries(materials).map(([id,{title}]) =>
    '<button type="button" data-material="'+id+'"><canvas width="96" height="96" aria-hidden="true"></canvas>'+title+'</button>').join('');
  return '<div class="gx-finishes gx-section"><span>Материал</span><div role="group" aria-label="Материал">'+finish+'</div></div>'+
    slider(['amount','Объём',1]) + select('weight','Толщина шрифта',{}) + slider(['tracking','Межбуквенный интервал',0,30]) +
    '<div class="gx-section gx-settings"><h4>Ракурс</h4>'+slider(['angle','Поворот',-55,55,'°'])+slider(['tilt','Наклон',-40,40,'°'])+'</div>'+
    '<div class="gx-section gx-settings"><h4>Освещение</h4>'+slider(['light','Направление света',-180,180,'°'])+
    slider(['shine','Блеск'])+slider(['shadow','Тень'])+'</div>';
}

// Each swatch is lit with the same rig as the text, including colour edits.
function sphere(canvas, settings) {
  const size = canvas.width, radius = size/2 - 1;
  const image = new ImageData(size, size);
  const shade = makeShader(settings);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x + .5 - size/2) / radius, ny = (size/2 - y - .5) / radius;
      const d = nx*nx + ny*ny;
      if (d >= 1) continue;
      const nz = Math.sqrt(1-d), offset = 4*(y*size+x);
      shade(image.data, offset, nx, ny, nz, nx*.14, ny*.14, nz*.14);
      image.data[offset+3] = 255 * Math.min(1, (1-d)*radius/2);
    }
  }
  canvas.getContext('2d').putImageData(image, 0, 0);
}

function weightsFor({variable,weights}) {
  if (!variable) return [...weights];
  const [min,max] = weights, values = [min];
  for (let n = 100; n < max; n += 100) if (n > min) values.push(n);
  if (max > min) values.push(max);
  return values;
}

const labels = ['','Тонкий','Сверхсветлый','Светлый','Обычный','Средний','Полужирный','Жирный','Сверхжирный','Тяжёлый','Сверхтяжёлый'];

export function bindInflate(root, settings, library, changed, refresh) {
  const find = selector => root.querySelector(selector);
  const canvas = find('.gx-result'), weight = find('[name=weight]'), shadow = find('[name=shadow]');
  const yaw = find('[name=angle]'), pitch = find('[name=tilt]');
  const samples = [...root.querySelectorAll('[data-material]')];
  const buttons = [...root.querySelectorAll('.gx-camera button')];
  let drag, swatchKey, family;

  function syncView() {
    buttons.forEach((button,i) => button.setAttribute('aria-pressed',String(views[i][1] === settings.angle && views[i][2] === settings.tilt)));
  }
  function turn(x, y) {
    yaw.value = Math.round(x);
    pitch.value = Math.round(y);
    if (yaw.valueAsNumber === settings.angle && pitch.valueAsNumber === settings.tilt) return;
    settings.angle = yaw.valueAsNumber;
    settings.tilt = pitch.valueAsNumber;
    updateRange(yaw);
    updateRange(pitch);
    syncView();
    refresh();
  }
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label','Объёмные буквы. Поворачивайте перетаскиванием или стрелками. Home возвращает вид спереди.');
  canvas.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0 || drag) return;
    canvas.setPointerCapture(e.pointerId);
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY, angle:settings.angle, tilt:settings.tilt};
    canvas.classList.add('gx-turning');
  };
  canvas.onpointermove = e => {
    if (e.pointerId !== drag?.id) return;
    turn(drag.angle + (e.clientX-drag.x)*140/canvas.clientWidth, drag.tilt + (e.clientY-drag.y)*110/canvas.clientHeight);
  };
  canvas.onlostpointercapture = () => {
    drag = null;
    canvas.classList.remove('gx-turning');
  };
  canvas.onkeydown = e => {
    const step = e.shiftKey ? 15 : 5;
    const {angle:x, tilt:y} = settings;
    const pose = {ArrowLeft:[x-step,y],ArrowRight:[x+step,y],ArrowUp:[x,y-step],ArrowDown:[x,y+step],Home:[0,0]}[e.key];
    if (!pose) return;
    e.preventDefault();
    e.stopPropagation();
    turn(...pose);
  };
  buttons.forEach((button,i) => {
    const [,x,y] = views[i];
    button.onclick = () => turn(x,y);
  });
  for (const sample of samples) sample.onclick = () => {
    settings.material = sample.dataset.material;
    changed();
  };
  return function sync() {
    const selected = library.weightFor(settings.font, settings.weight);
    if (family !== settings.font) {
      family = settings.font;
      const values = weightsFor(library.catalog.get(family));
      // Preserve a non-hundred value carried over from a different variable face.
      if (!values.includes(selected)) values.push(selected);
      values.sort((a,b) => a-b);
      weight.replaceChildren(...values.map(n => new Option(labels[n/100] ? n+' · '+labels[n/100] : String(n), n)));
      weight.disabled = values.length === 1;
    }
    const key = [settings.color, settings.light, settings.shine].join('/');
    for (const sample of samples) {
      const {material} = sample.dataset;
      sample.setAttribute('aria-pressed',String(material === settings.material));
      if (swatchKey !== key) sphere(sample.querySelector('canvas'), {...settings, material});
    }
    swatchKey = key;
    syncView();
    shadow.disabled = settings.transparent;
    return {...settings, weight:selected};
  };
}
