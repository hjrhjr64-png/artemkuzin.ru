// One camera for the processed image and the clipped original. The divider
// stays in viewport coordinates, including during a two-finger gesture.
const levels = [100,125,150,200,250,300,400];
const clamp = n => Math.max(0,Math.min(100,n));

export function photoZoom(root,frame,divider,signal) {
  const view = frame.parentElement, image = frame.querySelector('.gx-result');
  const button = cmd => root.querySelector('[data-cmd="'+cmd+'"]');
  const minus = button('zoom-out'), plus = button('zoom-in'), fit = button('fit');
  const contacts = new Map();
  let zoom = 100, panX = 50, panY = 50, split = 50;
  let stroke, pinch, gesture;

  function divide(value) {
    split = Math.round(clamp(value));
    frame.style.setProperty('--split',split+'%');
    divider.setAttribute('aria-valuenow',String(split));
    divider.setAttribute('aria-valuetext',split+'% оригинала');
  }
  function disable(disabled) {
    minus.disabled = disabled || zoom <= 100;
    plus.disabled = disabled || zoom >= 400;
    fit.disabled = disabled;
  }
  function pan(x,y) {
    panX = clamp(x);
    panY = clamp(y);
    frame.style.setProperty('--pan-x',panX+'%');
    frame.style.setProperty('--pan-y',panY+'%');
  }
  function anchor(x,y) {
    const rect = image.getBoundingClientRect();
    return {zoom, rect, area:view.getBoundingClientRect(),
      u:(x-rect.left)/rect.width, v:(y-rect.top)/rect.height};
  }
  function magnify(value, start, x, y) {
    zoom = Math.max(100, Math.min(400,value));
    if (zoom === 100) pan(50,50);
    else if (start) {
      // CSS centres each axis until its bitmap exceeds the available space.
      const {rect,area,u,v} = start;
      const w = rect.width*zoom/start.zoom, h = rect.height*zoom/start.zoom;
      pan(w > area.width ? 100*(u*w-x+area.left)/(w-area.width) : 50,
          h > area.height ? 100*(v*h-y+area.top)/(h-area.height) : 50);
    }
    const label = Math.round(zoom)+'%';
    frame.classList.toggle('gx-enlarged',zoom>100);
    frame.style.setProperty('--factor',zoom/100);
    fit.querySelector('span').textContent = label;
    fit.setAttribute('aria-label','Масштаб '+label+'. Вписать в окно');
    disable(fit.disabled);
    if (zoom>100) {
      image.tabIndex = 0;
      image.setAttribute('aria-description','Перемещайте изображение стрелками или перетаскиванием.');
    } else {
      image.removeAttribute('tabindex');
      image.removeAttribute('aria-description');
    }
  }
  minus.onclick = () => magnify(levels.findLast(n=>n<zoom) ?? 100);
  plus.onclick = () => magnify(levels.find(n=>n>zoom) ?? 400);
  fit.onclick = () => magnify(100);

  const listen = (type,fn) => view.addEventListener(type,fn,{signal,passive:false});
  listen('wheel',e=>{
    if (fit.disabled || (!e.ctrlKey && !e.metaKey)) return;
    e.preventDefault();
    if (gesture || contacts.size) return;
    const pixels = e.deltaY*(e.deltaMode===1 ? 16 : e.deltaMode===2 ? view.clientHeight : 1);
    magnify(zoom*Math.exp(-pixels*.009),anchor(e.clientX,e.clientY),e.clientX,e.clientY);
  });
  // WebKit exposes a separate gesture stream on a Mac trackpad.
  listen('gesturestart',e=>{
    if (fit.disabled) return;
    e.preventDefault();
    if (contacts.size) return;
    const box = view.getBoundingClientRect();
    const x = e.clientX || box.left+box.width/2, y = e.clientY || box.top+box.height/2;
    gesture = {...anchor(x,y),x,y};
  });
  listen('gesturechange',e=>{
    if (fit.disabled) return;
    e.preventDefault();
    if (gesture && !contacts.size && e.scale>0)
      magnify(gesture.zoom*e.scale,gesture,gesture.x,gesture.y);
  });
  listen('gestureend',e=>{ if (gesture) e.preventDefault(); gesture = null; });

  function fingers() {
    const [a,b] = contacts.values();
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,span:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  function startStroke(point,sliding) {
    const rect = frame.getBoundingClientRect();
    stroke = {...point,sliding,rect,panX,panY,
      dx:Math.max(1,image.clientWidth-rect.width),dy:Math.max(1,image.clientHeight-rect.height)};
    frame.classList.toggle('gx-panning',zoom>100 && !sliding);
  }
  listen('pointerdown',e=>{
    if (fit.disabled || e.button!==0 || contacts.size>=2) return;
    if (e.pointerType!=='touch' && !frame.contains(e.target)) return;
    const point = {x:e.clientX,y:e.clientY};
    if (e.isTrusted) view.setPointerCapture(e.pointerId);
    contacts.set(e.pointerId,point);
    if (contacts.size===2) {
      const {x,y,span} = fingers();
      pinch = {...anchor(x,y),span};
      gesture = stroke = null;
      frame.classList.remove('gx-panning');
    } else {
      const sliding = !divider.hidden && (divider.contains(e.target) || (zoom===100 && frame.contains(e.target)));
      startStroke(point,sliding);
    }
  });
  listen('pointermove',e=>{
    if (!contacts.has(e.pointerId)) return;
    contacts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if (pinch) {
      const {x,y,span} = fingers();
      magnify(pinch.zoom*span/pinch.span,pinch,x,y);
    } else if (stroke.sliding) divide((e.clientX-stroke.rect.left)*100/stroke.rect.width);
    else if (zoom>100) pan(stroke.panX-(e.clientX-stroke.x)*100/stroke.dx,
                          stroke.panY-(e.clientY-stroke.y)*100/stroke.dy);
  });
  function release(e) {
    if (!contacts.delete(e.pointerId)) return;
    if (e.type==='pointerup' && stroke?.sliding) divide((e.clientX-stroke.rect.left)*100/stroke.rect.width);
    pinch = stroke = null;
    frame.classList.remove('gx-panning');
    if (contacts.size) startStroke(contacts.values().next().value,false);
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) listen(type,release);
  function cancel() {
    contacts.clear();
    gesture = pinch = stroke = null;
    frame.classList.remove('gx-panning');
  }
  window.addEventListener('blur',cancel,{signal});
  frame.onkeydown = e => {
    const step = e.shiftKey ? 20 : 5;
    if (e.target===divider) {
      const value = {ArrowLeft:split-step,ArrowRight:split+step,ArrowDown:split-step,ArrowUp:split+step,Home:0,End:100}[e.key];
      if (value===undefined) return;
      divide(value);
    } else if (zoom>100) {
      const delta = {ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step],Home:[50-panX,50-panY]}[e.key];
      if (!delta) return;
      pan(panX+delta[0],panY+delta[1]);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return {divide,disable,reset(){cancel();magnify(100)}};
}
