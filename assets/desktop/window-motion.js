import {compact} from './mobile-shell.js';
import {bendContent,dockFrames} from './dock-fold.js';
// Read geometry at the boundaries. No frame-by-frame DOM reads or cloned windows.
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const active = new Map();

export function restingBounds(panel) {
  return active.get(panel)?.bounds ?? panel.getBoundingClientRect();
}

export function interrupt(panel) {
  const current = active.get(panel);
  if (!current) return null;
  const {flight, fold, closing} = current;
  const state = {rect: panel.getBoundingClientRect(), opacity: Number(getComputedStyle(panel).opacity)};
  if (current.shortcut) state.reveal = flight.effect.getComputedTiming().progress;
  if (fold) {
    const progress = flight.effect.getComputedTiming().progress ?? 0;
    state.fold = closing ? progress : 1 - progress;
  }
  active.delete(panel);
  current.release?.();
  flight.cancel();
  panel.classList.remove('in-flight');
  return state;
}
function iconBounds(origin) {
  if (!origin || origin === document.body) return null;
  const glyph = origin?.querySelector(':scope > .file-icon > :is(img,.brand-tile,.archive-cover,.resource-icon), :scope > .dock-art > img') ||
    origin?.querySelector(':scope > :is(.app,.window-thumb,.file-icon,.folder-icon,.folder-art)');
  const rect = (glyph || origin)?.getBoundingClientRect();
  return rect?.width && rect.height ? rect : null;
}
// Grouping or sorting rebuilds the desktop. Find the same shortcut again for
// the return trip, including keyboard focus. Other launchers may be transient.
export function windowOrigin(origin) {
  const shortcut = origin?.matches('.objects > .object');
  const initial = iconBounds(origin);
  return {
    shortcut,
    get element() {
      if (!shortcut || origin.isConnected) return origin;
      const key = origin.dataset.folder ? 'folder' : 'file';
      return document.querySelector('.objects > [data-'+key+'="'+CSS.escape(origin.dataset[key])+'"]');
    },
    get bounds() { return iconBounds(this.element) || initial; }
  };
}
function pose(rect, panel) {
  if (!rect) return 'translateY(6px) scale(.975)';
  const dx = rect.left + rect.width / 2 - panel.left - panel.width / 2;
  const sx = rect.width / panel.width;
  const sy = rect.height / panel.height;
  const centerY = rect.top + rect.height / 2;
  const dy = centerY - panel.top - panel.height / 2;
  return `translate(${dx}px,${dy}px) scale(${sx},${sy})`;
}
let dockMoves = [];
function endDockMoves() {
  for (const move of dockMoves) move.cancel();
  dockMoves = [];
}
export function setDockSlot(button, show) {
  // Capture the list button before the last minimized window leaves it.
  if (compact.matches || reduced.matches || !button.animate) {
    button.hidden = !show;
    if (!compact.matches) return null;
    return iconBounds(document.querySelector('.window-list')) || iconBounds(document.querySelector('.identity'));
  }
  endDockMoves();
  const dock = button.parentElement;
  const neighbors = [...dock.children].filter(other => other !== button && !other.hidden);
  const centers = neighbors.map(item => item.offsetLeft + item.offsetWidth/2);
  const oldWidth = dock.offsetWidth;
  const from = !show && button.getBoundingClientRect();
  button.hidden = !show;
  // The slot stays at its final coordinates. Move only the surrounding items
  // while the Dock opens up, and let the window emerge before closing the gap.
  const slot = from || button.getBoundingClientRect();
  const width = dock.offsetWidth;
  if (oldWidth && width && oldWidth !== width) {
    const ratio = oldWidth/width;
    const duration = parseFloat(getComputedStyle(dock).getPropertyValue('--desk-dock-time')) || 500;
    const timing = {duration:duration*.42,delay:show ? 0 : duration*.58,easing:'cubic-bezier(.22,.7,.25,1)',fill:'backwards'};
    const offsets = neighbors.map((item,i) => centers[i]/ratio-item.offsetLeft-item.offsetWidth/2);
    dockMoves.push(dock.animate({transform:['scaleX('+ratio+')','scaleX(1)']},timing));
    neighbors.forEach((item,i) => {
      const start = 'translateX('+offsets[i]+'px) scaleX('+(1/ratio)+')';
      dockMoves.push(item.animate({transform:[start,'translateX(0) scaleX(1)']},timing));
    });
    if (show) dockMoves.push(button.animate({opacity:[0,1]},{duration:duration*.26,delay:duration*.64,fill:'backwards'}));
  }
  return slot.width && slot.height ? slot : null;
}

export function transitionWindow(panel, kind, source, interrupted, done) {
  const bounds = panel.getBoundingClientRect();
  if (reduced.matches || !bounds.width || !bounds.height || !panel.animate) {
    done?.();
    return;
  }
  const closing = kind === 'close' || kind === 'minimize';
  const dock = kind === 'minimize' || kind === 'restore';
  const zoom = kind === 'zoom';
  const anchor = dock || zoom ? source : source?.bounds;
  const shortcut = source?.shortcut && anchor && (!interrupted || interrupted.reveal != null);
  const rest = 'translate(0px,0px) scale(1,1)';
  const css = getComputedStyle(panel);
  const endpoint = pose(anchor, bounds);
  const start = interrupted ? pose(interrupted.rect, bounds) : closing ? rest : endpoint;
  panel.classList.add('in-flight');
  const timing=zoom ? (panel.classList.contains('maximized') ? 'zoom-in' : 'zoom-out')
    : dock ? 'dock' : shortcut ? 'shortcut' : closing ? 'exit' : 'enter';
  const duration = parseFloat(css.getPropertyValue('--desk-'+timing+'-time')) || 240;
  const base = css.transform;
  const prefix = base === 'none' ? '' : base + ' ';
  const fold = dock && anchor && (!interrupted || interrupted.fold != null) && anchor.width < bounds.width;
  // Fade only at the icon. The rest of the trip is a single continuous zoom
  // with the same path and timing in either direction.
  const frames = fold ? dockFrames(bounds,anchor,prefix,!closing) : shortcut ? [
    {transform:prefix + endpoint, opacity:0, easing:'cubic-bezier(.34,.06,.26,1)'},
    {opacity:1, offset:.19},
    {transform:prefix + rest, opacity:1}
  ] : [
    {transform:prefix + start, opacity:interrupted?.opacity ?? (closing || zoom ? 1 : .12)},
    {transform:prefix + (closing ? endpoint : rest), opacity:closing ? .04 : 1}
  ];
  const flight = panel.animate(frames, {
    duration, easing:fold || shortcut ? 'linear' : closing ? 'cubic-bezier(.36,.08,.64,.62)' : css.getPropertyValue('--desk-out').trim(),
    direction:shortcut && closing ? 'reverse' : 'normal',
    fill:'both', composite:'replace'
  });
  if (fold && interrupted) flight.currentTime = (closing ? interrupted.fold : 1-interrupted.fold)*duration;
  if (shortcut && interrupted) flight.currentTime = (closing ? 1-interrupted.reveal : interrupted.reveal)*duration;
  const release = fold ? bendContent(panel,bounds,anchor,flight,!closing) : null;
  active.set(panel, {flight, bounds, fold, shortcut, closing, release});
  flight.onfinish = () => {
    if (active.get(panel)?.flight !== flight) return;
    active.delete(panel);
    release?.();
    flight.cancel();
    panel.classList.remove('in-flight');
    done?.();
  };
}
reduced.addEventListener('change', () => {
  if (!reduced.matches) return;
  endDockMoves();
  for (const {flight} of active.values()) flight.finish();
});
