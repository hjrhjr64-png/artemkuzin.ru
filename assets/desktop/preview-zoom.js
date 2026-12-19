// 100% fits the image. Zoom and pan are confined to this viewport.
export function imageZoom(viewport, image, onChange, onSwipe) {
  const surface = image.parentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let scale = 1, target = 1, animation = 0, gestureStart = 1;
  function layout(next = scale, point) {
    const width = viewport.clientWidth, height = viewport.clientHeight;
    if (!width || !height || !image.naturalWidth) return;
    const before = image.getBoundingClientRect();
    const area = viewport.getBoundingClientRect();
    const x = point?.clientX ?? area.left + width/2;
    const y = point?.clientY ?? area.top + height/2;
    const ratioX = before.width ? (x - before.left)/before.width : .5;
    const ratioY = before.height ? (y - before.top)/before.height : .5;
    const fit = Math.min(width/image.naturalWidth, height/image.naturalHeight);
    scale = next;
    image.style.width = (image.naturalWidth * fit * scale) + 'px';
    image.style.height = (image.naturalHeight * fit * scale) + 'px';
    const after = image.getBoundingClientRect();
    viewport.scrollLeft += after.left + ratioX * after.width - x;
    viewport.scrollTop += after.top + ratioY * after.height - y;
    surface.classList.toggle('zoomed',scale>1);
    if(scale<=1)releaseHand();
    onChange(scale);
  }
  function set(value, point, smooth = true) {
    cancelAnimationFrame(animation);
    target = Math.min(8, Math.max(.25, value));
    if (!smooth || reduced.matches) { layout(target, point); return; }
    const start = performance.now(), from = scale;
    function step(t) {
      const progress = Math.min(1, (t-start)/180);
      layout(from + (target-from) * (1 - (1-progress)**3), point);
      if (progress < 1) animation = requestAnimationFrame(step);
    }
    animation = requestAnimationFrame(step);
  }
  function wheel(e) {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const pixels = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? viewport.clientHeight : 1);
    set(target * Math.exp(-pixels*.009), e, false);
  }
  viewport.addEventListener('wheel', wheel, {passive:false});
  const listeners=new AbortController(), options={signal:listeners.signal};
  const contacts = new Map();
  let hand = false, stroke, pinch, skipClick = false;

  // Safari trackpads can send magnification without touch pointers.
  viewport.addEventListener('gesturestart', e => { e.preventDefault(); gestureStart = scale; }, {passive:false});
  viewport.addEventListener('gesturechange', e => {
    e.preventDefault();
    if (!contacts.size) set(gestureStart * e.scale,e,false);
  }, {passive:false});
  viewport.addEventListener('gestureend', e => e.preventDefault(), {passive:false});
  function releaseHand() {
    hand = false;
    delete viewport.dataset.hand;
  }
  function geometry() {
    const [a,b] = contacts.values();
    return {span:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)), x:(a.x+b.x)/2, y:(a.y+b.y)/2};
  }
  // The viewport is constructed before its dialog is mounted.
  window.addEventListener('keydown', e=>{
    if(e.code!=='Space' || e.metaKey || e.ctrlKey || e.altKey || scale<=1 ||
      !viewport.closest('dialog[open]')?.contains(document.activeElement))return;
    e.preventDefault();
    if(!hand){hand=true;viewport.dataset.hand='ready';}
  },options);
  window.addEventListener('keyup',e=>{if(e.code==='Space' && hand){e.preventDefault(); releaseHand();}},options);
  window.addEventListener('blur',releaseHand,options);
  viewport.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    contacts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if (e.isTrusted) e.target.setPointerCapture(e.pointerId);
    if (contacts.size === 1) {
      skipClick = false;
      stroke = {x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop,swipe:scale<=1.001 && !hand};
      if (hand) viewport.dataset.hand = 'drag';
    } else {
      stroke = null;
      skipClick = true;
      if (contacts.size === 2) pinch = {...geometry(),scale};
    }
  });
  viewport.addEventListener('pointermove', e => {
    if (!contacts.has(e.pointerId)) return;
    contacts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if (contacts.size === 2 && pinch) {
      const now = geometry();
      set(pinch.scale * now.span / pinch.span,{clientX:now.x,clientY:now.y},false);
    } else if (contacts.size === 1 && stroke) {
      const dx = e.clientX-stroke.x, dy = e.clientY-stroke.y;
      if (Math.hypot(dx,dy) > 6) skipClick = true;
      if (!stroke.swipe && skipClick) {
        viewport.scrollLeft = stroke.left-dx;
        viewport.scrollTop = stroke.top-dy;
      }
    }
  });
  function finishPointer(e) {
    if (!contacts.delete(e.pointerId)) return;
    const dx = stroke ? e.clientX-stroke.x : 0, dy = stroke ? e.clientY-stroke.y : 0;
    if (stroke?.swipe && e.type === 'pointerup' && Math.abs(dx)>=42 && Math.abs(dx)>Math.abs(dy)*1.35) {
      skipClick = true;
      onSwipe?.(dx<0 ? 1 : -1);
    }
    pinch = null;
    stroke = null;
    if (contacts.size === 1) {
      const [point] = contacts.values();
      stroke = {...point,left:viewport.scrollLeft,top:viewport.scrollTop,swipe:false};
    }
    if (hand) viewport.dataset.hand='ready';
  }
  for (const event of ['pointerup','pointercancel','lostpointercapture']) viewport.addEventListener(event,finishPointer);
  image.addEventListener('click', e => {
    if (!skipClick && !hand) set(scale > 1.01 ? 1 : 2,e);
  });
  const resize = new ResizeObserver(() => layout());
  resize.observe(viewport);
  image.addEventListener('load', () => layout());
  const steps=[.25,.5,.75,1,1.5,2,3,4,6,8];
  return {
    step(direction) {
      const next = direction>0 ? steps.find(x=>x>target+.001) : steps.findLast(x=>x<target-.001);
      if(next!==undefined)set(next);
    },
    fit: () => set(1),
    reset() {releaseHand();cancelAnimationFrame(animation); scale = target = 1; viewport.scrollTo(0,0); onChange(1);},
    destroy() {listeners.abort();releaseHand();resize.disconnect(); cancelAnimationFrame(animation);}
  };
}
