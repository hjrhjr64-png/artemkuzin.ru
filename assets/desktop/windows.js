import {compact,installWindowControls} from './mobile-shell.js';
import {setDockSlot,windowOrigin,interrupt,transitionWindow} from './window-motion.js';
import {enableWindowGestures,fitWindows,cascadeWindow} from './window-geometry.js';
let layer = 10;
let compactMaximized = false;
const origins = new WeakMap();
export const panels = [];
export const foremost = () => panels.filter(p=>!p.hidden && !p.inert && (!p.matches('dialog') || p.open)).sort((a,b)=>+b.style.zIndex - +a.style.zIndex)[0];
const workspace = document.querySelector('.desktop .workspace');
function updateWorkspace(active) {
  if (workspace) workspace.inert = compact.matches && Boolean(active);
}
compact.addEventListener('change',() => updateWorkspace(foremost()));
function setFront(active) {
  updateWorkspace(active);
  for (const panel of panels) {
    const front = panel === active;
    if (panel.classList.contains('front') === front) continue;
    panel.classList.toggle('front', front);
    panel.dispatchEvent(new CustomEvent('windowfrontchange', {detail: front}));
  }
}
export function raise(panel) {
  panel.style.zIndex = ++layer;
  setFront(panel);
}
// Finder may have just been raised to pick another image. Keep the other preview
// title bars visible beneath the new one, without changing their focus or playback.
const previewParents = new WeakMap();
export function stackPreviews(panel, origin) {
  const parent = origin?.closest('.os-window,.image-preview');
  if (!parent) return;
  const siblings = panels.filter(other => other.open && !other.inert && previewParents.get(other) === parent);
  siblings.sort((a,b) => Number(a.style.zIndex) - Number(b.style.zIndex));
  for (const sibling of siblings) sibling.style.zIndex = ++layer;
  previewParents.set(panel,parent);
}
function thumbnail(panel,button){
  const title=panel.querySelector('.window-bar h2').textContent.trim();
  const label='Восстановить: '+title;
  button.setAttribute('aria-label',label);
  button.querySelector('.hint').textContent=title;
  const thumb=button.querySelector('.window-thumb');
  const folder=panel.dataset.finderRoot;
  const badge=panel.querySelector('.case-mark img,.game-mark');
  const kind=folder ? ({cases:'work',interface:'work','dribbble-folder':'dribbble','behance-folder':'behance'}[folder] || folder)
    : panel.classList.contains('web-window') ? 'browser'
    : panel.id==='channel-window' ? 'channel'
    : panel.id==='mail-window' ? 'mail'
    : panel.querySelector('.profile-portrait') ? 'card' : 'resume';
  const src=badge?.src || '/artemkuzin.ru/assets/desktop/icons/glass-'+kind+'.webp';
  thumb.style.setProperty('--thumb-app','url('+JSON.stringify(src)+')');
  thumb.replaceChildren();
  thumb.style.removeProperty('background-image');
  if (folder) {
    const covers=panel.querySelectorAll('.files .file-icon > img,.files .archive-cover img,.files .brand-tile img,.files .folder-icon > img');
    for (const cover of Array.from(covers).slice(0,6)) {
      const tile=document.createElement('span');
      tile.style.backgroundImage='url('+JSON.stringify(cover.currentSrc || cover.src)+')';
      thumb.append(tile);
    }
  } else if (panel.classList.contains('web-window')) {
    thumb.style.backgroundImage=panel.style.getPropertyValue('--archive-still');
  } else {
    const image=panel.querySelector('.paper .case-hero img,.pdf-paper img,.channel-posts .channel-photos img') || panel.querySelector('.paper img:not([data-preview-ignore])');
    if (image) thumb.style.backgroundImage='url('+JSON.stringify(image.currentSrc || image.src)+')';
  }
}
export function present(panel, origin = document.activeElement, savedSize) {
  const restore=document.querySelector('[data-restore="'+panel.id+'"]');
  const minimized=!!panel.dataset.minimized;
  const slot=minimized && setDockSlot(restore,false);
  const entering=panel.hidden || panel.inert;
  const interrupted=entering?interrupt(panel):null;
  if(entering && !minimized && !interrupted){
    if(!origin || origin===document.body || panel.contains(origin))origin=null;
    origins.set(panel,windowOrigin(origin));
  }
  const previous=foremost();
  if (savedSize !== undefined) {
    panel.classList.toggle('maximized',savedSize);
    setZoomState(panel);
  } else if (previous !== panel && !minimized) inheritWindowSize(panel,previous);
  panel.hidden=false;panel.inert=false;
  if(entering && !minimized && !interrupted)cascadeWindow(panel,previous);
  delete panel.dataset.minimized;
  raise(panel);
  if(minimized)transitionWindow(panel,'restore',slot,interrupted);
  else if(entering)transitionWindow(panel,'open',origins.get(panel),interrupted);
  restore.hidden=true;
  panel.focus({preventScroll:true});
}
export function inheritWindowSize(panel,previous,maximized = previous?.classList.contains('maximized') ?? compactMaximized) {
  if (!compact.matches) return;
  panel.classList.toggle('maximized',maximized);
  setZoomState(panel);
}
function setZoomState(panel) {
  const expanded = panel.classList.contains('maximized');
  const button = panel.querySelector('.lights .green');
  if (!button) return;
  button.setAttribute('aria-pressed',String(expanded));
  button.title = expanded ? 'Вернуть обычный размер' : 'Развернуть на весь экран';
  button.setAttribute('aria-label',button.title);
}
export function dismiss(panel,minimize=false,onClosed){
  if((panel.inert || panel.hidden) && !panel.dataset.minimized)return;
  const interrupted=interrupt(panel);
  const restore=document.querySelector('[data-restore="'+panel.id+'"]');
  const origin=origins.get(panel);
  if(minimize){
    thumbnail(panel,restore);
    panel.dataset.minimized='true';
    panel.inert=true;
    const slot=setDockSlot(restore,true);
    restore.focus({preventScroll:true});
    transitionWindow(panel,'minimize',slot,interrupted,()=>{
      panel.hidden=true;
      panel.inert=false;
    });
  }else{
    restore.hidden=true;
    delete panel.dataset.minimized;
    panel.inert=true;
    const previous=origin?.element;
    focusAfterClose(previous);
    const finish=()=>{
      panel.hidden=true;panel.inert=false;
      panel.classList.remove('maximized','positioned');
      setZoomState(panel);
      onClosed?.();
    };
    if(panel.hidden)finish();
    else transitionWindow(panel,'close',origin,interrupted,finish);
  }
  refreshFront();
}
// Returning focus to a file can raise its Finder over the next window in the stack.
export function focusAfterClose(origin) {
  const next = foremost();
  const visibleOrigin = origin?.isConnected && origin !== document.body && !origin.closest('[inert],[hidden]') && origin.getClientRects().length;
  const target = visibleOrigin && (!next || next.contains(origin)) ? origin : next;
  (target || document.querySelector('.identity'))?.focus({preventScroll:true});
}
export function refreshFront() {
  setFront(foremost());
}
export function zoom(panel) {
  const before=interrupt(panel)?.rect || panel.getBoundingClientRect();
  panel.classList.toggle('maximized');
  if (compact.matches) compactMaximized = panel.classList.contains('maximized');
  setZoomState(panel);
  raise(panel);
  transitionWindow(panel,'zoom',before);
}
export function registerWindowLayer(panel) {
  panels.push(panel);
  installWindowControls(panel);
  setZoomState(panel);
  panel.addEventListener('pointerdown',()=>{
    raise(panel);
    if (!panel.contains(document.activeElement)) panel.focus({preventScroll:true});
  });
  panel.addEventListener('focusin',()=>{if(foremost()!==panel)raise(panel);});
}
export function registerWindow(panel) {
  registerWindowLayer(panel);
  const bar = panel.querySelector('.window-bar');
  bar.addEventListener('dblclick',e=>{if (!e.target.closest('button,input,a,label')) zoom(panel);});
  enableWindowGestures(panel, bar);
}
export function forgetWindow(panel){
  const index=panels.indexOf(panel);
  if(index>=0)panels.splice(index,1);
  refreshFront();
}
document.querySelectorAll('.os-window').forEach(registerWindow);
window.addEventListener('resize', fitWindows);
