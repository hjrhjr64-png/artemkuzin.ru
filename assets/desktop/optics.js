import {connectDiffusion} from './backdrop-diffusion.js?v=2';
import {displacementMap} from './glass-edge.js?v=2';

const solid = matchMedia('(prefers-reduced-transparency:reduce), (prefers-contrast:more), (forced-colors:active)');
const hasBlur = CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)');
const surfaces = '.menubar, .dock, .popover, .case-page-header, .os-window, .image-preview';
function svg(tag, attrs) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key,value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function install() {
  document.body.toggleAttribute('data-studio-glass', !solid.matches);
  solid.addEventListener('change', () => document.body.toggleAttribute('data-studio-glass', !solid.matches));
  const defs = svg('svg', {width:0, height:0, 'aria-hidden':'true', focusable:'false'});
  defs.style.position = 'absolute';
  document.body.append(defs);
  const webkitGlass = CSS.supports('-webkit-backdrop-filter','blur(1px)');
  if (document.body.classList.contains('desktop')) connectDiffusion(defs,svg,solid,{sceneGlass:webkitGlass});
  if (webkitGlass) return;
  if (!CSS.supports('backdrop-filter','url("#lens")')) return;
  const maps = new Map();
  let nextId = 0;
  function update(node) {
    const entry = maps.get(node);
    if (!entry || solid.matches || node.matches('[hidden],.window-gesture,.in-flight') || !node.offsetWidth || !node.offsetHeight) return;
    const style = getComputedStyle(node);
    const w = node.offsetWidth, h = node.offsetHeight;
    const r = Math.min(w / 2, h / 2, parseFloat(style.borderTopLeftRadius) || 0);
    const family = node.matches('.os-window,.image-preview') ? 'window' : 'bar';
    const depth = parseFloat(style.getPropertyValue('--glass-' + family + '-depth'));
    const key = [w,h,r,depth].join('/');
    if (key === entry.key) return;
    const id = entry.id;
    const filter = svg('filter', {id, x:0, y:0, width:'100%', height:'100%', 'color-interpolation-filters':'sRGB'});
    const scale = parseFloat(style.getPropertyValue('--glass-' + family + '-thickness'));
    filter.append(svg('feImage', {href:displacementMap(w,h,r,depth), width:w, height:h, preserveAspectRatio:'none', result:'normal'}),
      svg('feDisplacementMap', {in:'SourceGraphic', in2:'normal', scale, xChannelSelector:'R', yChannelSelector:'G'}));
    if (entry.filter) entry.filter.replaceWith(filter); else defs.append(filter);
    entry.filter = filter; entry.key = key;
    node.style.setProperty('--desk-optical', 'url("#' + id + '")');
  }
  const sizes = new ResizeObserver(entries => { for (const {target} of entries) update(target); });
  // Keep native blur during motion. Resolve the lens once at the final size.
  const gestures = new MutationObserver(entries => {
    for (const {target} of entries) update(target);
  });
  function watch(node) {
    if (maps.has(node)) return;
    maps.set(node, {id:'portfolio-edge-' + nextId++});
    sizes.observe(node);
    if (node.matches('.os-window,.image-preview')) gestures.observe(node, {attributes:true, attributeFilter:['class']});
  }
  document.querySelectorAll(surfaces).forEach(watch);
  new MutationObserver(changes => {
    for (const {addedNodes} of changes) for (const node of addedNodes) {
      if (node.nodeType === 1 && node.matches(surfaces)) watch(node);
    }
    for (const [node,entry] of maps) if (!node.isConnected) {
      sizes.unobserve(node); entry.filter?.remove(); maps.delete(node);
    }
  }).observe(document.body, {childList:true});
  solid.addEventListener('change', () => maps.forEach((_,node) => update(node)));
}
if (hasBlur) install();
