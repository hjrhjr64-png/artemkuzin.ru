import {compact} from './mobile-shell.js';
// Pointer coordinates and window bounds both use CSS pixels in the viewport.
import {interrupt,restingBounds} from './window-motion.js';

const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
export const workTop = () => parseFloat(getComputedStyle(document.body).getPropertyValue('--desk-worktop'));

function place(panel, left, top, width, height) {
  panel.style.setProperty('--left', left + 'px');
  panel.style.setProperty('--top', top + 'px');
  panel.style.setProperty('--window-width', width + 'px');
  panel.style.setProperty('--window-height', height + 'px');
  panel.classList.add('positioned');
}

export function cascadeWindow(panel, previous) {
  if (!document.body.classList.contains('desktop') || !previous || previous === panel ||
      panel.classList.contains('positioned') || compact.matches || (matchMedia('(pointer: coarse)').matches && innerWidth <= 900)) return;
  const archive = panel.classList.contains('web-window');
  // The primary archive has its own near-full desktop layout, even when launched from Finder.
  if (archive && !previous.classList.contains('web-window')) return;
  const parent = restingBounds(previous);
  const bounds = archive ? parent : panel.getBoundingClientRect();
  if (!parent.width || !bounds.width) return;
  const step = 28, margin = 6;
  const topLimit = workTop();
  const bottom = (document.querySelector('.dock')?.getBoundingClientRect().top || innerHeight) - 8;
  const width = Math.min(bounds.width, innerWidth - 2 * margin);
  const maxLeft = innerWidth - width - margin;
  // A long article needs the available height even when the parent folder sits low.
  const preferredHeight = panel.matches('.reader:has(.case-document)')
    ? bounds.height : Math.min(bounds.height, (bottom - topLimit) * .68);
  const maxTop = Math.max(topLimit, bottom - preferredHeight);
  let left = clamp(parent.left + step, margin, maxLeft);
  let top = clamp(parent.top + step, topLimit, maxTop);
  // Returning to the same Finder brings it to front. Its other children still occupy their slots.
  const visible = document.querySelectorAll('body > .os-window:not([hidden],[inert]),body > .image-preview[open]:not([inert])');
  const occupied = [...visible].filter(other => other !== panel).map(restingBounds);
  for (let i = 0; i < occupied.length; i++) {
    if (!occupied.some(rect => Math.abs(rect.left-left) < step-1 && Math.abs(rect.top-top) < step-1)) break;
    left = left + step <= maxLeft ? left + step : margin;
    top = top + step <= maxTop ? top + step : topLimit;
  }
  place(panel, left, top, width, Math.min(bounds.height, bottom - top));
}

export function fitWindows() {
  if (compact.matches) return; // Compact CSS owns the frame; retain the last floating geometry.
  for (const panel of document.querySelectorAll('body.desktop > :is(.os-window, .image-preview).positioned')) {
    const stored = key => parseFloat(panel.style.getPropertyValue(key));
    const width = Math.min(stored('--window-width'), innerWidth);
    const height = Math.min(stored('--window-height'), innerHeight - workTop());
    if (!Number.isFinite(width) || !Number.isFinite(height)) continue;
    place(panel, clamp(stored('--left'), 0, innerWidth - width),
      clamp(stored('--top'), workTop(), innerHeight - height), width, height);
  }
}

export function enableWindowGestures(panel, bar) {
  function start(event, edge = '') {
    if (compact.matches) return;
    if (event.button !== 0 || !event.isPrimary || panel.inert || panel.classList.contains('maximized')) return;
    if (!edge && event.target.closest('button, input, a, label, select, textarea')) return;
    // Keep WebKit from starting a text selection in the title during capture.
    event.preventDefault();
    const handle = event.currentTarget;
    const id = event.pointerId;
    const x = event.clientX, y = event.clientY;
    const topLimit = workTop();
    // Move the modal as one layer. Commit its layout only on release.
    const slide = !edge && panel.matches('.avora-chooser');
    let bounds, destination, frame=0, pending;
    function draw(pointer) {
      const dx = pointer.clientX - x, dy = pointer.clientY - y;
      if (!bounds) {
        if (Math.abs(dx) + Math.abs(dy) < 2) return;
        const interrupted=interrupt(panel);
        bounds = panel.getBoundingClientRect();
        if (interrupted && !edge && interrupted.rect.width && interrupted.rect.height) {
          const fx=(x-interrupted.rect.left)/interrupted.rect.width;
          const fy=(y-interrupted.rect.top)/interrupted.rect.height;
          bounds=new DOMRect(x-fx*bounds.width,y-fy*bounds.height,bounds.width,bounds.height);
        }
        if (slide) place(panel, bounds.left, bounds.top, bounds.width, bounds.height);
        panel.classList.add('window-gesture');
      }
      let {left, top, right, bottom, width, height} = bounds;
      if (edge) {
        const minWidth = Math.min(innerWidth, bounds.width, innerWidth <= 680 ? 280 : panel.id === 'reader' ? 560 : 360);
        const minHeight = Math.min(innerHeight - topLimit, bounds.height, 240);
        if (edge.includes('w')) left = clamp(left + dx, 0, right - minWidth);
        if (edge.includes('e')) right = clamp(right + dx, left + minWidth, innerWidth);
        if (edge.includes('n')) top = clamp(top + dy, topLimit, bottom - minHeight);
        if (edge.includes('s')) bottom = clamp(bottom + dy, top + minHeight, innerHeight);
        width = right - left;
        height = bottom - top;
      } else {
        left = clamp(left + dx, 0, innerWidth - width);
        top = clamp(top + dy, topLimit, innerHeight - height);
      }
      if (slide) {
        destination = {left, top};
        panel.style.transform = `translate3d(${left - bounds.left}px, ${top - bounds.top}px, 0)`;
      } else place(panel, left, top, width, height);
    }
    function move(pointer) {
      if (pointer.pointerId !== id) return;
      if (slide) return draw(pointer);
      pending=pointer;
      if (!frame) frame=requestAnimationFrame(()=>{
        frame=0;
        draw(pending);
      });
    }
    function end(pointer) {
      if (pointer.pointerId !== id) return;
      if (frame) { cancelAnimationFrame(frame); draw(pending); }
      if (destination) {
        place(panel, destination.left, destination.top, bounds.width, bounds.height);
        panel.style.removeProperty('transform');
      }
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('lostpointercapture', end);
      panel.classList.remove('window-gesture');
    }
    handle.addEventListener('pointermove', move);
    handle.addEventListener('lostpointercapture', end);
    handle.setPointerCapture(id);
  }
  bar.addEventListener('pointerdown', event => start(event));
  for (const edge of ['n','e','s','w','nw','ne','se','sw']) {
    const handle = document.createElement('span');
    handle.className = 'window-edge';
    handle.dataset.edge = edge;
    handle.setAttribute('aria-hidden', 'true');
    handle.addEventListener('pointerdown', event => start(event, edge));
    panel.append(handle);
  }
}
