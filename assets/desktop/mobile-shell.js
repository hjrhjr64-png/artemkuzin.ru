// A short touch landscape needs the same shell as a portrait phone.
export const compact = matchMedia('(max-width: 680px), (pointer: coarse) and (max-height: 540px) and (max-width: 1024px)');
const touchControls = matchMedia('(pointer: coarse), (max-width: 680px)');
const root = document.querySelector('#mobile-sheet');
const layers = [];

// A taller child must still leave its parent's header visible. Native
// modal dialogs keep interaction and focus in the top layer.
export function stackSheet(parent, child) {
  if (!parent) return;
  const depth = 1 + Number(parent.dataset.depth || 0);
  child.dataset.depth = depth;
  child.classList.add('sheet-child');
  const scrolled = [...parent.querySelectorAll('*')].filter(el=>el.scrollTop || el.scrollLeft)
    .map(el=>[el,el.scrollLeft,el.scrollTop]);
  const fit = () => {
    const height = window.visualViewport?.height || innerHeight;
    const gap = Math.min(height < 440 ? 52 : 60, Math.floor(height / (depth + 3)));
    child.style.setProperty('--stack-limit', Math.max(100, height - gap * depth - 8) + 'px');
    parent.style.minHeight = Math.min(height - 6, child.offsetHeight + gap) + 'px';
  };
  let frame;
  const observer = new ResizeObserver(()=>{
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{if(child.open && child.isConnected)fit()});
  });
  observer.observe(child);
  fit();
  child.addEventListener('close', () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    parent.style.removeProperty('min-height');
    for (const [el,x,y] of scrolled) if (el.isConnected) el.scrollTo(x,y);
  }, {once:true});
}

function syncViewport() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  for (const {panel} of layers) {
    panel.style.setProperty('--sheet-bottom', Math.max(0, innerHeight - viewport.height - viewport.offsetTop) + 'px');
    panel.style.setProperty('--sheet-height', viewport.height + 'px');
  }
}
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const departing = new Map();
const rest = 'translateY(0)';
const below = 'translateY(100%)';

function travel(panel, from, to, duration) {
  panel.style.removeProperty('transform');
  return panel.animate([{transform:from}, {transform:to}], {
    duration, easing:'cubic-bezier(.22,.72,.22,1)', fill:'both'
  });
}
function releaseLayer(layer) {
  const {panel, origin} = layer;
  panel.close();
  if (origin?.hasAttribute('aria-expanded')) origin.setAttribute('aria-expanded','false');
  if (origin?.isConnected && origin.getClientRects().length) origin.focus({preventScroll:true});
}
function clearLayer(layer) {
  layer.flight?.cancel();
  layer.cleanup?.();
  layer.panel.style.removeProperty('transform');
  layer.panel.removeAttribute('data-leaving');
  if (layer.panel !== root) layer.panel.remove();
}
// Commands may need the current tap to focus a search field or open a link.
// Release modality immediately while the outgoing surfaces finish sliding away.
export function closeSheet() {
  while (layers.length) {
    const depth = layers.length;
    const layer = layers.pop();
    const {panel} = layer;
    const from = getComputedStyle(panel).transform;
    layer.flight?.cancel();
    releaseLayer(layer);
    if (reducedMotion.matches || !compact.matches) { clearLayer(layer); continue; }
    panel.dataset.leaving = '';
    panel.inert = true;
    panel.style.zIndex = String(100001 + depth);
    const finish = () => {
      if (!departing.delete(panel)) return;
      panel.style.removeProperty('z-index');
      panel.inert = false;
      clearLayer(layer);
    };
    departing.set(panel,finish);
    layer.flight = travel(panel,from,below,200);
    layer.flight.finished.then(finish, () => {});
  }
}
function dismissLayer() {
  const layer = layers.at(-1);
  if (!layer || layer.closing) return;
  layer.closing = true;
  const {panel} = layer;
  const from = getComputedStyle(panel).transform;
  layer.flight?.cancel();
  const finish = () => {
    if (layers.at(-1) !== layer) return;
    layers.pop();
    releaseLayer(layer);
    clearLayer(layer);
  };
  if (reducedMotion.matches) return finish();
  panel.dataset.leaving = '';
  layer.flight = travel(panel,from,below,210);
  layer.flight.finished.then(finish, () => {});
}
function bindSheetDrag(panel) {
  let start, offset = 0, mouseDragged = false;
  function begin(x,y,target) {
    const layer = layers.at(-1);
    if (layer?.panel !== panel || layer.closing || target.closest('input,textarea,button')) return;
    for (let node = target; node && node !== panel; node = node.parentElement) {
      if (node.scrollTop > 1) return;
    }
    start = {x,y};
    offset = 0;
  }
  function move(x,y) {
    if (!start) return false;
    const dy = y - start.y;
    if (!offset && Math.max(Math.abs(x-start.x),Math.abs(dy)) < 6) return false;
    if (!offset && (dy <= 0 || dy < Math.abs(x-start.x))) { start = null; return false; }
    layers.at(-1)?.flight?.cancel();
    offset = Math.max(0,dy);
    panel.style.transform = 'translateY('+offset+'px)';
    return true;
  }
  function end(cancelled) {
    start = null;
    if (!offset) return;
    const distance = offset;
    offset = 0;
    if (!cancelled && distance >= Math.min(95,panel.offsetHeight*.32)) return dismissLayer();
    const from = panel.style.transform;
    panel.style.removeProperty('transform');
    if (!reducedMotion.matches) layers.at(-1).flight = travel(panel,from,rest,150);
  }
  // Scrollable lists keep the gesture when scrolled or when the first move is up.
  panel.addEventListener('touchstart', e => {
    mouseDragged = false;
    if (e.touches.length !== 1) { end(true); return; }
    begin(e.touches[0].clientX,e.touches[0].clientY,e.target);
  }, {passive:true});
  panel.addEventListener('touchmove', e => {
    if (e.touches.length === 1 && e.cancelable && move(e.touches[0].clientX,e.touches[0].clientY)) e.preventDefault();
  }, {passive:false});
  panel.addEventListener('touchend', () => end(false));
  panel.addEventListener('touchcancel', () => end(true));
  panel.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    mouseDragged = false;
    begin(e.clientX,e.clientY,e.target);
  });
  panel.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || !start) return;
    if (!(e.buttons & 1)) { end(true); return; }
    if (move(e.clientX,e.clientY)) {
      e.preventDefault();
      mouseDragged = true;
      panel.setPointerCapture(e.pointerId);
    }
  });
  panel.addEventListener('pointerup', e => { if (e.pointerType === 'mouse') end(false); });
  panel.addEventListener('pointercancel', e => { if (e.pointerType === 'mouse') end(true); });
  panel.addEventListener('click', e => {
    if (!mouseDragged || !e.detail) return;
    mouseDragged = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  },true);
}
function bindPanel(panel) {
  bindSheetDrag(panel);
  panel.querySelector('.sheet-close').onclick = dismissLayer;
  panel.addEventListener('click', event => {
    if (layers.at(-1)?.closing) { event.preventDefault(); event.stopImmediatePropagation(); }
  },true);
  panel.addEventListener('cancel', event => { event.preventDefault(); dismissLayer(); });
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); dismissLayer(); }
    if (event.key === 'Tab') {
      const stops = [...panel.querySelectorAll('a[href],button,input,[tabindex]')].filter(node =>
        node.tabIndex >= 0 && !node.disabled && node.getClientRects().length);
      const index = stops.indexOf(document.activeElement);
      if (stops.length) {
        event.preventDefault();
        stops[(index + (event.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
      }
    }
    event.stopPropagation();
  });
  panel.addEventListener('click', event => {
    const r = panel.getBoundingClientRect();
    if (event.target === panel && (event.clientY < r.top || event.clientY > r.bottom || event.clientX < r.left || event.clientX > r.right)) dismissLayer();
  });
}
export function openSheet(title, origin, render) {
  if (!root || layers.at(-1)?.closing) return;
  for (const finish of departing.values()) finish();
  const parent = layers.at(-1)?.panel;
  let panel = root;
  if (parent) {
    panel = document.createElement('dialog');
    panel.className = 'mobile-sheet sheet-child';
    const header = root.querySelector('header').cloneNode(true);
    header.querySelector('.sheet-tools')?.remove();
    header.querySelector('h2').id = 'sheet-title-' + layers.length;
    panel.setAttribute('aria-labelledby', header.querySelector('h2').id);
    panel.append(header,root.querySelector('.sheet-body').cloneNode(false));
    document.body.append(panel);
    bindPanel(panel);
  }
  const layer = {panel,origin};
  layers.push(layer);
  if (origin?.hasAttribute('aria-haspopup')) origin.setAttribute('aria-expanded','true');
  const body = panel.querySelector('.sheet-body');
  body.replaceChildren();
  panel.querySelector('h2').textContent = title;
  panel.showModal();
  syncViewport();
  layer.cleanup = render(body);
  stackSheet(parent,panel);
  body.scrollTop = 0;
  if (!reducedMotion.matches) layer.flight = travel(panel,below,rest,285);
}
export function actionSheet(title, origin, entries, appendContent) {
  openSheet(title, origin, body => {
    for (const entry of entries) {
      if (!entry) { body.append(document.createElement('hr')); continue; }
      const [label, action, , checked, icon] = entry;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sheet-action';
      button.textContent = label;
      button.setAttribute('aria-label',label);
      if (icon) button.prepend(icon.cloneNode(true));
      if (origin.classList.contains('window-list')) button.classList.add('sheet-window');
      if (typeof checked === 'boolean') button.setAttribute('aria-pressed',String(checked));
      if (action.submenu) {
        button.setAttribute('aria-haspopup','dialog');
        button.onclick = () => action.submenu(button);
      } else button.onclick = () => { closeSheet(); action(); };
      body.append(button);
    }
    appendContent?.(body);
  });
}
if (root) {
  bindPanel(root);
  compact.addEventListener('change', closeSheet);
  window.visualViewport?.addEventListener('resize', syncViewport);
  window.visualViewport?.addEventListener('scroll', syncViewport);
}

let expanded;
function foldLights(focus = false) {
  if (!expanded) return;
  const trigger = expanded.previousElementSibling;
  expanded.removeAttribute('data-expanded');
  trigger.setAttribute('aria-expanded','false');
  expanded = null;
  if (focus) trigger.focus({preventScroll:true});
}
export function installWindowControls(panel) {
  const lights = panel.querySelector('.lights');
  if (!lights) return;
  // A newly cloned Finder or browser can already contain the original's trigger.
  let trigger = lights.previousElementSibling;
  if (!trigger?.matches('.lights-toggle')) {
    trigger = document.createElement('button');
    trigger.className = 'lights-toggle';
    trigger.type = 'button';
    trigger.setAttribute('aria-label','Управление окном');
    for (const color of ['red','yellow','green']) {
      const dot = document.createElement('i');
      dot.className = color;
      trigger.append(dot);
    }
    lights.before(trigger);
  }
  lights.removeAttribute('data-expanded');
  trigger.setAttribute('aria-expanded','false');
  trigger.onclick = event => {
    foldLights();
    expanded = lights;
    lights.dataset.expanded = '';
    trigger.setAttribute('aria-expanded','true');
    if (event.detail === 0) lights.querySelector('button').focus({preventScroll:true});
  };
  lights.addEventListener('click', () => foldLights());
  panel.addEventListener('windowfrontchange', event => {
    if (!event.detail && expanded === lights) foldLights();
  });
}
document.addEventListener('pointerdown', event => {
  if (expanded && !expanded.contains(event.target)) foldLights();
},true);
document.addEventListener('focusin', event => {
  if (expanded && !expanded.contains(event.target) && expanded.previousElementSibling !== event.target) foldLights();
});
document.addEventListener('keydown', event => {
  if (expanded && event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); foldLights(true); }
},true);
touchControls.addEventListener('change', () => foldLights());
