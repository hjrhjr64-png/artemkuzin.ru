// WebKit snapshots can omit native backdrop blur. Diffuse the actual lower layer
// only inside the part of the glass that covers it. Text in the front stays sharp.
export function connectDiffusion(defs, svg, solid, {sceneGlass}) {
  // AVORA already has a full-screen native backdrop. Moving it should
  // not regenerate the WebKit diffusion masks for the desktop underneath.
  const windows = '.os-window:not(.avora-chooser),.image-preview[open]';
  const floats = '.menubar .popover,#commands';
  const scene = sceneGlass ? [...document.querySelectorAll('.wallpaper,.workspace')] : [];
  const workspace = document.querySelector('.workspace');
  const toc = document.querySelector('.case-toc-panel');
  const filters = new Map();
  const settling = new WeakSet();
  let counter = 0, frame = 0;

  function attach(node) {
    const id = 'portfolio-diffuse-' + counter++;
    // WebKit includes a window's outer shadow when mapping objectBoundingBox.
    // Resolve window masks in local CSS pixels, aligned with the visible border box.
    const pixelUnits = node.matches(windows);
    const primitiveUnits = pixelUnits ? 'userSpaceOnUse' : 'objectBoundingBox';
    const filter = svg('filter', {id, primitiveUnits, 'color-interpolation-filters':'sRGB'});
    const blur = svg('feGaussianBlur', {in:'SourceGraphic', result:'diffuse'});
    const masks = svg('feMerge', {result:'coverage'});
    const outside = svg('feComposite', {in:'SourceGraphic', in2:'coverage', operator:'out', result:'outside'});
    const inside = svg('feComposite', {in:'diffuse', in2:'coverage', operator:'in', result:'inside'});
    const combine = svg('feMerge', {});
    combine.append(svg('feMergeNode', {in:'outside'}), svg('feMergeNode', {in:'inside'}));
    filter.append(blur,masks,outside,inside,combine);
    defs.append(filter);
    node.style.setProperty('--under-glass', 'url("#' + id + '")');
    node.setAttribute('data-under-glass','');
    const state = {filter,blur,masks,pixelUnits,shapes:new Map()};
    filters.set(node,state);
    return state;
  }

  function detach(node, state) {
    node.removeAttribute('data-under-glass');
    node.style.removeProperty('--under-glass');
    state.filter.remove();
    filters.delete(node);
  }

  function cover(state, lens, source, unitX, unitY) {
    const {node,box,radius} = lens;
    const x = (box.left-source.left)*unitX, y = (box.top-source.top)*unitY;
    const w = Math.max(1,node.offsetWidth), h = Math.max(1,node.offsetHeight);
    let shape = state.shapes.get(node);
    if (!shape) {
      const result = 'mask-' + counter++;
      const image = svg('feImage', {result, preserveAspectRatio:'none'});
      const input = svg('feMergeNode', {in:result});
      state.filter.insertBefore(image,state.masks);
      state.masks.append(input);
      shape = {image,input};
      state.shapes.set(node,shape);
    }
    const size = [w,h,radius].join('/');
    if (shape.size !== size) {
      const rect = '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><rect width="100%" height="100%" rx="'+radius+'" fill="white"/></svg>';
      shape.image.setAttribute('href','data:image/svg+xml,'+encodeURIComponent(rect));
      shape.size = size;
    }
    const width=box.width*unitX, height=box.height*unitY;
    if (shape.width !== width) { shape.image.setAttribute('width',width); shape.width=width; }
    if (shape.height !== height) { shape.image.setAttribute('height',height); shape.height=height; }
    if (shape.x !== x) { shape.image.setAttribute('x',x); shape.x=x; }
    if (shape.y !== y) { shape.image.setAttribute('y',y); shape.y=y; }
  }

  function paint() {
    frame = 0;
    if (solid.matches) {
      filters.forEach((state,node) => detach(node,state));
      return;
    }
    // In compact mode the workspace is inert under a single full-size window.
    const maskedScene = sceneGlass && !workspace?.inert;
    const layers = Array.from(maskedScene ? document.querySelectorAll(windows+','+floats) : [], node => {
      const box = node.getBoundingClientRect(), style = getComputedStyle(node);
      const z = node.matches(floats) ? 1e8 : Number(style.zIndex);
      // Native transmission continues in flight. Apply additional diffusion at rest
      // so a changing SVG region never makes a whole-screen repaint per flight frame.
      let flying = node.classList.contains('in-flight');
      if (node.matches(floats)) for (const flight of node.getAnimations()) {
        if (flight.playState !== 'running') continue;
        flying = true;
        if (!settling.has(flight)) {
          settling.add(flight);
          flight.finished.then(schedule,schedule);
        }
      }
      return {node,box,z,flying,radius:Math.min(box.height/2,parseFloat(style.borderTopLeftRadius)||0)};
    }).filter(layer => layer.box.width && layer.box.height);
    const below = maskedScene ? [...scene.map(node => ({node,box:node.getBoundingClientRect(),z:-Infinity})),
      ...layers.filter(({node}) => node.matches(windows))] : [];
    const used = new Set();
    function diffuse(node,box,covers) {
      if (!covers.length || !box.width || !box.height) return;
      used.add(node);
      const state = filters.get(node) || attach(node);
      const unitX = (state.pixelUnits ? node.offsetWidth : 1)/box.width;
      const unitY = (state.pixelUnits ? node.offsetHeight : 1)/box.height;
      const deviation = (10*unitX)+' '+(10*unitY);
      if (state.deviation !== deviation) { state.blur.setAttribute('stdDeviation',deviation); state.deviation=deviation; }
      for (const lens of covers) cover(state,lens,box,unitX,unitY);
      for (const [owner,shape] of state.shapes) if (!covers.some(lens => lens.node===owner)) {
        shape.image.remove(); shape.input.remove(); state.shapes.delete(owner);
      }
    }
    for (const {node,box,z} of below) {
      diffuse(node,box,layers.filter(lens => !lens.flying && lens.z>z && lens.box.left<box.right && lens.box.right>box.left &&
        lens.box.top<box.bottom && lens.box.bottom>box.top));
    }
    // A nested popover samples its own window. Mask the reading sheet, never its controls.
    if (toc && !toc.hidden && toc.parentElement.dataset.state !== 'pinned') {
      const paper=toc.closest('.reader-body').querySelector('.paper.case-document');
      const box=toc.getBoundingClientRect();
      const flight=toc.getAnimations().find(animation => animation.playState==='running');
      if (flight && !settling.has(flight)) {
        settling.add(flight);
        flight.finished.then(schedule,schedule);
      }
      if (!flight && paper && box.width && box.height) {
        diffuse(paper,paper.getBoundingClientRect(),[{node:toc,box,radius:parseFloat(getComputedStyle(toc).borderRadius)||0}]);
      }
    }
    for (const [node,state] of filters) if (!used.has(node)) detach(node,state);
  }

  function schedule() { if (!frame) frame=requestAnimationFrame(paint); }
  // Resize and pointer gestures change geometry. Scrolling changes the live input directly.
  const observed = new WeakSet();
  const sizes = new ResizeObserver(schedule);
  const changes = new MutationObserver(schedule);
  if (sceneGlass && workspace) changes.observe(workspace,{attributes:true,attributeFilter:['inert']});
  function watch(node) {
    if (observed.has(node) || node.matches('.avora-chooser')) return;
    observed.add(node);
    sizes.observe(node);
    changes.observe(node, {attributes:true, attributeFilter:['class','style','hidden','open']});
  }
  if (toc) {
    watch(toc);
    sizes.observe(toc.closest('.reader-body'));
    changes.observe(toc.parentElement,{attributes:true,attributeFilter:['data-state','hidden']});
  }
  if (sceneGlass) document.querySelectorAll('.os-window,.image-preview,'+floats).forEach(watch);
  new MutationObserver(entries => {
    for (const entry of entries) for (const node of entry.addedNodes) {
      if (sceneGlass && node.nodeType===1 && node.matches('.os-window,.image-preview')) watch(node);
    }
    schedule();
  }).observe(document.body,{childList:true});
  window.addEventListener('resize',schedule);
  solid.addEventListener('change',schedule);
  schedule();
}
