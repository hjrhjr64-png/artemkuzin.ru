/* SVG smoothing at 60%, using figma-squircle 1.1.0 (MIT, bundled locally).
   Radius values come from CSS; ResizeObserver keeps contours aligned on resize.
   Circles/pills remain circles. Existing custom clip paths are never replaced. */
import { getSvgPath } from './vendor/figma-squircle.js';
const observed = new WeakSet();
const owned = new WeakSet();
const surfaceBackgrounds = new WeakMap();
const dirty = new Set();
let frame;
function enqueue(el) { dirty.add(el); if (!frame) frame = requestAnimationFrame(flush); }
function flush() {
  frame = 0;
  for (const el of dirty) {
    if (!el.isConnected || el.closest('[data-ui-smoothing="off"]')) continue;
    const w = el.offsetWidth, h = el.offsetHeight;
    if (!w || !h) continue;
    const s = getComputedStyle(el);
    if (s.clipPath !== 'none' && !owned.has(el)) continue;
    const values = [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius];
    const r = values.map(v => v.includes('%') ? Math.min(w,h)*parseFloat(v)/100 : parseFloat(v));
    // Only closed surfaces may clip descendants. Overflow compositions keep native radii.
    const safe = el.matches('.ui-card, .ui-button, .ui-field, .kit-corner-sample, .button, .problem-card, .principle-card, .context-card, .persona-card, .reason-card, .comparison-box, .metric-card, .stat-card, .comp-col');
    const closed = ['hidden', 'clip'].includes(s.overflowX) && ['hidden', 'clip'].includes(s.overflowY);
    if (!safe && !closed && !el.matches('.sectrion__contacts')) {
      if (owned.has(el)) { el.style.removeProperty('clip-path'); delete el.dataset.uiSmooth; }
      continue;
    }
    if (!r.some(v => v > 0)) { if (owned.has(el)) el.style.removeProperty('clip-path'); continue; }
    if (!observed.has(el)) { observed.add(el); resize.observe(el); }
    // True circles and capsules have no straight-to-corner transition to smooth.
    if (r.every(v => v >= Math.min(w,h)/2)) { el.dataset.uiSmooth='round'; continue; }
    const d = getSvgPath({width:w,height:h,topLeftCornerRadius:r[0],topRightCornerRadius:r[1],bottomRightCornerRadius:r[2],bottomLeftCornerRadius:r[3],cornerSmoothing:parseFloat(s.getPropertyValue('--ui-smoothing'))||0.6});
    // Contact artwork intentionally protrudes beyond the rounded panel.
    // Smooth its background layer, preserving the existing overflowing children.
    if (el.matches('.sectrion__contacts')) {
      if (!surfaceBackgrounds.has(el)) surfaceBackgrounds.set(el, s.background);
      el.style.setProperty('--ui-smooth-background', surfaceBackgrounds.get(el));
      el.style.setProperty('--ui-smooth-path', `path('${d}')`);
      el.dataset.uiSmoothSurface = '';
      el.style.removeProperty('clip-path');
    } else el.style.clipPath = `path('${d}')`;
    el.dataset.uiSmooth = '0.6';
    owned.add(el);
  }
  dirty.clear();
}
const resize = new ResizeObserver(entries => entries.forEach(({target})=>enqueue(target)));
function scan(root) {
  if (root.nodeType !== 1) return;
  enqueue(root);
  root.querySelectorAll('*').forEach(enqueue);
}
scan(document.body);
new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(scan))).observe(document.body,{childList:true,subtree:true});
// Radius tokens may change at a media breakpoint even for a fixed-size control.
addEventListener('resize',()=>scan(document.body),{passive:true});
document.fonts.ready.then(()=>scan(document.body));
