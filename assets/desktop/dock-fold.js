// Coordinates are in the window's original border box. The outline and the
// pixel map share one curve, sampled in reverse when restoring from the Dock.
const ease = t => t<=0 ? 0 : t>=1 ? 1 : t*t*(3-2*t);
const mix = (a,b,t) => a+(b-a)*t;

function shape(box, target, t) {
  const {width:w, height:h} = box;
  const upward = target.top+target.height/2 < box.top+h/2;
  // First stretch the near edge into the slot. Then feed the far edge
  // through the same stationary funnel, accelerating towards the Dock.
  const pinch = ease(t/.48);
  const travel = Math.max(0,(t-.28)/.72);
  const pull = travel*travel*(1.9-.9*travel);
  const top = (target.top-box.top)*(upward ? pinch : pull);
  const bottom = h+(target.bottom-box.bottom)*(upward ? pull : pinch);
  const bend = v => pinch*ease((mix(pull,1,upward ? 1-v : v)-.06)/.88);
  const leftAt = v => (target.left-box.left)*bend(v);
  const rightAt = v => w+(target.right-box.right)*bend(v);
  const left = Math.min(leftAt(0),leftAt(1));
  const width = Math.max(rightAt(0),rightAt(1))-left;
  return {
    x:left+(width-w)/2, y:(top+bottom-h)/2, sx:width/w, sy:(bottom-top)/h,
    start:v => (leftAt(v)-left)/width, end:v => (rightAt(v)-left)/width
  };
}

export function dockFrames(box, target, prefix, restore) {
  const frames = [];
  for (let n=0; n<=36; n++) {
    const t = n/36;
    const {x,y,sx,sy,start,end} = shape(box,target,t);
    const lhs = [], rhs = [];
    for (let i=0; i<=32; i++) {
      const v = i/32;
      lhs.push((100*start(v)).toFixed(3)+'% '+100*v+'%');
      rhs.push((100*end(v)).toFixed(3)+'% '+100*v+'%');
    }
    frames.push({
      transform:prefix+'translate('+x+'px,'+y+'px) scale('+sx+','+sy+')',
      clipPath:'polygon('+lhs.concat(rhs.reverse()).join(',')+')',
      opacity:1-ease((t-.92)/.08)
    });
  }
  return restore ? frames.reverse() : frames;
}

let serial = 0;
const svg = tag => document.createElementNS('http://www.w3.org/2000/svg',tag);

// Warp the browser's live SourceGraphic, including scrolled text, video and
// frames. The small canvas holds only the displacement vectors, never pixels
// from a document. The animated outline also works without SVG filters.
export function bendContent(panel, box, target, flight, restore) {
  if (!window.SVGFEDisplacementMapElement) return;
  const canvas = document.createElement('canvas');
  const cols = canvas.width = 128, rows = canvas.height = 64;
  const ctx = canvas.getContext('2d',{willReadFrequently:true});
  if (!ctx) return;
  const pixels = ctx.createImageData(cols,rows);
  const defs = svg('svg'), filter = svg('filter'), map = svg('feImage'), warp = svg('feDisplacementMap');
  defs.setAttribute('aria-hidden','true');
  defs.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
  filter.id = 'dock-fold-'+serial++;
  filter.setAttribute('color-interpolation-filters','sRGB');
  for (const element of [filter,map]) {
    element.setAttribute('x','0');
    element.setAttribute('y','0');
    element.setAttribute('width','100%');
    element.setAttribute('height','100%');
  }
  map.setAttribute('preserveAspectRatio','none');
  map.setAttribute('result','curve');
  warp.setAttribute('in','SourceGraphic');
  warp.setAttribute('in2','curve');
  warp.setAttribute('xChannelSelector','R');
  warp.setAttribute('yChannelSelector','G');
  filter.append(map,warp);
  defs.append(filter);
  document.body.append(defs);
  const previous = panel.style.filter;
  const activeFilter = 'url("#'+filter.id+'")';
  const duration = flight.effect.getTiming().duration;
  let frame, last;
  function draw() {
    frame = requestAnimationFrame(draw);
    const progress = Math.min(1, flight.currentTime/duration);
    if (last === progress) return;
    last = progress;
    const {start,end} = shape(box,target,restore ? 1-progress : progress);
    const distance = Math.max(start(0),start(1),1-end(0),1-end(1));
    if (distance < .001) {
      panel.style.filter = previous;
      return;
    }
    // Inverse mapping: each narrowing scanline still samples the full window.
    const gain = 127.5/distance;
    for (let j=0; j<rows; j++) {
      const v = (j+.5)/rows;
      const left = start(v), width = end(v)-left;
      const step = gain*(1/width-1)/cols;
      let red = 127.5-gain*left/width+step/2;
      for (let i=j*cols*4; i<(j+1)*cols*4; i+=4) {
        pixels.data[i] = red;
        pixels.data[i+1] = 128;
        pixels.data[i+3] = 255;
        red += step;
      }
    }
    ctx.putImageData(pixels,0,0);
    map.setAttribute('href',canvas.toDataURL());
    warp.setAttribute('scale',2*distance*box.width);
    if (panel.style.filter !== activeFilter) panel.style.filter = activeFilter;
  }
  draw();
  return () => {
    cancelAnimationFrame(frame);
    panel.style.filter = previous;
    defs.remove();
  };
}
