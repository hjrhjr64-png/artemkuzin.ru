// hidden and inert describe the requested state immediately. Only paint survives an exit.
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const active = new Map();
const panelFrames = [
  {opacity:0, transform:'translateY(-4px) scale(.98)'},
  {opacity:1, transform:'none'}
];

export function showSurface(node, open, anchor) {
  if (node.hidden === !open) return;
  const running = active.get(node);
  const animate = !reduced.matches && typeof node.animate === 'function';
  if (!open && animate) node.style.setProperty('display', getComputedStyle(node).display, 'important');
  node.toggleAttribute('data-closing', !open && animate);
  node.hidden = !open;
  node.inert = !open;
  if (open) node.style.removeProperty('display');
  if (running) {
    running.reverse();
    if (!animate) running.finish();
    return;
  }
  if (!animate) return;

  let frames = panelFrames;
  if (anchor) {
    const full = node.getBoundingClientRect(), small = anchor.getBoundingClientRect();
    frames = [
      {width:small.width+'px', transform:'translateX('+(small.right-full.right)+'px)', opacity:.4},
      {width:full.width+'px', transform:'translateX(0)', opacity:1}
    ];
  }
  const duration = anchor ? 245 : 180;
  const flight = node.animate(frames, {duration, easing:'cubic-bezier(.22,.68,.28,1)', fill:'both'});
  active.set(node, flight);
  if (!open) { flight.currentTime=duration; flight.reverse(); }
  flight.onfinish = () => {
    if (active.get(node) !== flight) return;
    active.delete(node);
    node.removeAttribute('data-closing');
    node.style.removeProperty('display');
    flight.cancel();
  };
}
reduced.addEventListener('change', () => {
  if (reduced.matches) for (const flight of active.values()) flight.finish();
});
