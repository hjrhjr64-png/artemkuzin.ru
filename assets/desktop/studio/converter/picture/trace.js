import tracer from './vendor/trace.js';
import {quantize} from './vendor/gif.js';

function svg(data) {
  const options = tracer.checkoptions({roundcoords:2,strokewidth:0.5});
  const paths = [];
  data.layers.forEach((layer,i)=>{
    if (!data.palette[i].a) return;
    layer.forEach((path,j)=>{
      if (!path.isholepath && path.segments.length) paths.push(tracer.svgpathstring(data,i,j,options));
    });
  });
  const w = data.width, h = data.height;
  return new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">',
    ...paths,'</svg>'],{type:'image/svg+xml'});
}

// Approximate each quadratic with line segments at subpixel tolerance.
// DXF's Y axis points up, so reflect the points around the horizontal axis.
function vertices(path,height) {
  const points = [];
  for (const {x1,y1,x2,y2,x3,y3} of path.segments) {
    points.push([x1,height-y1]);
    if (x3==null) continue;
    const steps = Math.ceil(Math.sqrt(Math.hypot(x1-2*x2+x3,y1-2*y2+y3)));
    for(let i=1;i<steps;i++){
      const t=i/steps,u=1-t;
      points.push([u*u*x1+2*u*t*x2+t*t*x3,height-(u*u*y1+2*u*t*y2+t*t*y3)]);
    }
  }
  return points;
}

function dxf(data) {
  const lines = ['0','SECTION','2','HEADER','9','$ACADVER','1','AC1018','0','ENDSEC','0','SECTION','2','ENTITIES'];
  let id = 256;
  data.layers.forEach((layer,i)=>{
    const {r,g,b,a} = data.palette[i];
    if (!a) return;
    for (const path of layer) {
      const points = vertices(path,data.height);
      if (points.length<3) continue;
      lines.push('0','LWPOLYLINE','5',(id++).toString(16).toUpperCase(),'100','AcDbEntity','8','0',
        '420',(r<<16)|(g<<8)|b,'100','AcDbPolyline','90',points.length,'70','1');
      for (const [x,y] of points) lines.push('10',x.toFixed(3),'20',y.toFixed(3));
    }
  });
  if (id===256) throw new Error('Контуры не найдены. Проверьте изображение.');
  lines.push('0','ENDSEC','0','EOF','');
  return new Blob([lines.join('\r\n')],{type:'image/vnd.dxf'});
}

function eps(data) {
  const lines=['%!PS-Adobe-3.0 EPSF-3.0','%%BoundingBox: 0 0 '+data.width+' '+data.height,
    '%%LanguageLevel: 2','%%EndComments','gsave'];
  data.layers.forEach((layer,i)=>{
    const {r,g,b,a}=data.palette[i];
    if (!a) return;
    lines.push([r,g,b].map(n=>(n/255).toFixed(4)).join(' ')+' setrgbcolor');
    for (const path of layer) {
      if (path.isholepath) continue;
      lines.push('newpath');
      for (const edge of [path,...path.holechildren.map(n=>layer[n])]) {
        const points=vertices(edge,data.height);
        points.forEach(([x,y],j)=>lines.push(x.toFixed(3)+' '+y.toFixed(3)+(j?' lineto':' moveto')));
        lines.push('closepath');
      }
      lines.push('eofill');
    }
  });
  lines.push('grestore','showpage','%%EOF','');
  return new Blob([lines.join('\n')],{type:'application/postscript'});
}

export async function trace(image,target,colors) {
  // Seed with a deterministic palette, including transparency. Sampling a
  // regular grid alone can miss all the ink in a thin logo.
  const pal = quantize(image.data,colors,{format:'rgba4444',oneBitAlpha:true})
    .map(([r,g,b,a])=>({r,g,b,a}));
  const paths = tracer.imagedataToTracedata(image,tracer.checkoptions({
    pal, colorquantcycles:1, pathomit:Math.min(image.width,image.height)<96 ? 4 : 8
  }));
  self.postMessage({progress:0.88});
  if (!paths.layers.some((layer,i)=>layer.length && paths.palette[i].a)) {
    throw new Error('Контуры не найдены. Проверьте изображение.');
  }
  if (target==='dxf') return dxf(paths);
  if (target==='eps') return eps(paths);
  const drawing=svg(paths);
  if (target==='svg') return drawing;
  const zipped=drawing.stream().pipeThrough(new CompressionStream('gzip'));
  return new Blob([await new Response(zipped).arrayBuffer()],{type:'application/gzip'});
}
