const clamp = (x, min, max) => Math.max(min, Math.min(max, x));

// Both rasters share a camera. Clipping is relative to the window, not the
// bitmap, so the divider stays in place while zooming and panning.
export function viewer(root, signal) {
  const stage = root.querySelector('.cm-view');
  const split = stage.querySelector('.cm-handle');
  const zoomLabel = root.querySelector('.cm-zoom input');
  const layers = [...stage.querySelectorAll('canvas')];
  let scale = 1, fit = true, x = 0, y = 0, width = 1, height = 1, cut = 50;
  let dragging = false;
  const fingers = new Map();
  function divide(value) {
    cut = clamp(value, 0, 100);
    stage.style.setProperty('--cut', cut+'%');
    split.setAttribute('aria-valuenow', Math.round(cut));
    split.setAttribute('aria-valuetext', Math.round(cut)+'% слева');
  }
  function fitScale() {
    return Math.max(.001, Math.min(stage.clientWidth/width, stage.clientHeight/height));
  }
  function render() {
    if (!stage.clientWidth || !stage.clientHeight) return;
    if (fit) { x = y = 0; scale = fitScale(); }
    const w = width*scale, h = height*scale;
    const dx = Math.max(0, (w-stage.clientWidth)/2), dy = Math.max(0, (h-stage.clientHeight)/2);
    x = clamp(x,-dx,dx);
    y = clamp(y,-dy,dy);
    stage.classList.toggle('can-pan', dx+dy > 0);
    for (const canvas of layers) {
      const turn = Number(canvas.dataset.angle || 0);
      const swap = turn % 180 !== 0;
      // Preserve the actual aspect ratio for independent crops.
      const k = Math.min((swap?h:w)/canvas.width,(swap?w:h)/canvas.height);
      canvas.style.width = canvas.width*k+'px';
      canvas.style.height = canvas.height*k+'px';
      canvas.style.transform = 'translate(-50%, -50%) translate('+x+'px,'+y+'px) rotate('+turn+'deg)';
    }
    if (document.activeElement!==zoomLabel) {
      zoomLabel.value = Math.max(.1, Math.round(scale*1000)/10).toLocaleString('ru-RU',{useGrouping:false});
      zoomLabel.style.width = (zoomLabel.value.length+.5)+'ch';
    }
  }
  function zoom(value, dx=0, dy=0) {
    fit = value === 'fit';
    if (!fit) {
      const next = clamp(value, Math.min(.01, fitScale()), Math.max(32,fitScale()));
      x = dx+(x-dx)*next/scale;
      y = dy+(y-dy)*next/scale;
      scale = next;
    }
    render();
  }
  function point(e) {
    const rect = stage.getBoundingClientRect();
    return [e.clientX-rect.left-rect.width/2, e.clientY-rect.top-rect.height/2];
  }
  function pinch() {
    const [[a,b],[c,d]] = fingers.values();
    return [(a+c)/2, (b+d)/2, Math.hypot(a-c,b-d)||1];
  }
  function command(cmd) {
    if (cmd==='fit') zoom('fit');
    if (cmd==='actual') zoom(1);
    if (cmd==='zoom-in') zoom(scale*1.25);
    if (cmd==='zoom-out') zoom(scale/1.25);
    if (cmd==='background') stage.classList.toggle('cm-grid');
    if (cmd==='pixels') stage.classList.toggle('cm-pixels');
  }
  zoomLabel.addEventListener('focus',()=>zoomLabel.select(),{signal});
  zoomLabel.addEventListener('keydown',e=>{
    if (e.key==='Enter'||e.key==='Escape') {
      e.stopPropagation();
      if (e.key==='Escape') zoomLabel.value='';
      zoomLabel.blur();
    }
  },{signal});
  zoomLabel.addEventListener('blur',()=>{
    const value=Number(zoomLabel.value.replace(',','.'));
    if (value>0 && Number.isFinite(value)) zoom(value/100);
    else render();
  },{signal});
  const listen = (event,fn) => stage.addEventListener(event,fn,{signal});
  listen('keydown', e => {
    const step = e.shiftKey?10:1;
    const positions = {ArrowLeft:cut-step,ArrowRight:cut+step,Home:0,End:100};
    if (e.key in positions) divide(positions[e.key]);
    else if (['+','='].includes(e.key)) command('zoom-in');
    else if (e.key==='-') command('zoom-out');
    else if (e.key==='0') zoom('fit');
    else if (e.key==='1') zoom(1);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  listen('wheel', e => {
    e.preventDefault();
    zoom(scale*Math.exp(clamp(-e.deltaY*.003,-.6,.6)),...point(e));
  });
  listen('dblclick',e => {
    if (split.contains(e.target)) divide(50);
    else zoom(fit ? Math.max(1,scale*2) : 'fit', ...point(e));
  });
  listen('pointerdown', e => {
    if (e.button!==0) return;
    if (!fingers.size) dragging = split.contains(e.target);
    else dragging = false;
    stage.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, point(e));
    if (dragging) split.focus({preventScroll:true});
  });
  listen('pointermove', e => {
    const start = fingers.get(e.pointerId);
    if (!start) return;
    const previous = fingers.size===2 && pinch();
    const [u,v] = point(e);
    fingers.set(e.pointerId,[u,v]);
    if (previous) {
      const [a,b,d] = pinch();
      x += a-previous[0]; y += b-previous[1];
      zoom(scale*d/previous[2],a,b);
    } else if (dragging) divide(50+100*u/stage.clientWidth);
    else if (fit || !stage.classList.contains('can-pan')) divide(50+100*u/stage.clientWidth);
    else { x+=u-start[0]; y+=v-start[1]; render(); }
  });
  for (const event of ['pointerup','pointercancel','lostpointercapture']) {
    listen(event, e => fingers.delete(e.pointerId));
  }
  const observer = new ResizeObserver(render);
  observer.observe(stage);
  function clear() {
    for (const canvas of layers) canvas.width = canvas.height = 1;
    fingers.clear();
  }
  signal.addEventListener('abort', () => { observer.disconnect(); clear(); });
  return {
    clear, command,
    reset(w,h) { width=w; height=h; divide(50); zoom('fit'); },
    draw(side, image, angle=0) {
      const canvas = layers[side];
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.dataset.angle = angle;
      canvas.getContext('2d').putImageData(image, 0, 0);
      render();
    }
  };
}
