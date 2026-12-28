// Planar, model-space ASCII DXF subset. Nothing from a string group is emitted
// into the SVG. In particular, names, block references and URLs stay inert.
const TAU=2*Math.PI;
const mod=a=>((a%TAU)+TAU)%TAU;
const limit='Для одного чертежа допустимо до 20 000 объектов и 100 000 вершин.';
function check(ok,text='Не удалось прочитать чертёж. Проверьте формат ASCII DXF.') {
  if (!ok) throw new Error(text);
}
function number(raw) {
  check(raw && raw.length<=48 && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw));
  const n=Number(raw);
  check(Number.isFinite(n) && Math.abs(n)<=1e10 && (!n || Math.abs(n)>=1e-100));
  return n;
}
function color(rgb,index) {
  if (Number.isInteger(rgb) && rgb>=0 && rgb<=0xffffff) return '#'+rgb.toString(16).padStart(6,'0');
  return ['#161616','#ff0000','#ffff00','#00ff00','#00ffff','#0000ff','#ff00ff','#161616','#808080','#c0c0c0'][index] || '#161616';
}

function drawing() {
  let left=Infinity, right=-Infinity, bottom=Infinity, top=-Infinity;
  const objects=[];
  // SVG engines may round large georeferenced coordinates to 32-bit floats.
  // Subtract a shared origin before serializing to preserve local detail.
  let origin;
  function local(x,y) {
    check(Number.isFinite(x) && Number.isFinite(y));
    origin??={x,y};
    return [x-origin.x,y-origin.y];
  }
  function include(x,y) {
    check(Number.isFinite(x) && Number.isFinite(y));
    left=Math.min(left,x);right=Math.max(right,x);
    bottom=Math.min(bottom,y);top=Math.max(top,y);
  }
  // An arc may span the zero-degree line. Only include its actual extrema.
  function arc(x,y,r,start,sweep,ex,ey) {
    check(r>0 && Number.isFinite(r));
    const direction=Math.sign(sweep);
    for (let i=0;i<4;i++) {
      const t=i*Math.PI/2;
      if (mod((t-start)*direction)<=Math.abs(sweep)) include(x+r*Math.cos(t),y+r*Math.sin(t));
    }
    include(ex,ey);
    return 'A'+r+' '+r+' 0 '+(Math.abs(sweep)>Math.PI?1:0)+' '+(sweep>0?1:0)+' '+ex+' '+ey;
  }
  function polyline(points,closed,stroke) {
    if (points.length<2) return;
    for (const p of points) {
      [p.x,p.y]=local(p.x,p.y);
      include(p.x,p.y);
    }
    let path='M'+points[0].x+' '+points[0].y;
    for (let i=1;i<points.length+Number(closed);i++) {
      const a=points[i-1], b=points[i%points.length];
      const dx=b.x-a.x,dy=b.y-a.y,bulge=a.bulge;
      if (!dx&&!dy) continue;
      if (!bulge || Math.abs(bulge)<1e-8) {
        if (i<points.length) path+='L'+b.x+' '+b.y;
      } else {
        // Bulge is tan(signed included angle / 4) at the segment's start.
        const k=(1/bulge-bulge)/4;
        const x=(a.x+b.x)/2-k*dy,y=(a.y+b.y)/2+k*dx;
        path+=arc(x,y,Math.hypot(a.x-x,a.y-y),Math.atan2(a.y-y,a.x-x),4*Math.atan(bulge),b.x,b.y);
      }
    }
    objects.push('<path stroke="'+stroke+'" d="'+path+(closed?'Z':'')+'"/>');
  }
  function round(x,y,r,a,b,stroke) {
    check(r>0);
    [x,y]=local(x,y);
    if (a===undefined || (a!==b && (b-a)%360===0)) {
      include(x-r,y-r);include(x+r,y+r);
      objects.push('<circle stroke="'+stroke+'" cx="'+x+'" cy="'+y+'" r="'+r+'"/>');
      return;
    }
    const start=(a%360)*Math.PI/180,end=(b%360)*Math.PI/180;
    const sweep=mod(end-start);
    if (!sweep) return;
    const sx=x+r*Math.cos(start),sy=y+r*Math.sin(start);
    include(sx,sy);
    const d=arc(x,y,r,start,sweep,x+r*Math.cos(end),y+r*Math.sin(end));
    objects.push('<path stroke="'+stroke+'" d="M'+sx+' '+sy+d+'"/>');
  }
  function finish() {
    const span=Math.max(right-left,top-bottom);
    check(objects.length && span>1e-10,'В чертеже нет поддерживаемых плоских контуров. Выберите DXF с линиями, дугами или окружностями.');
    const pad=span*.012, width=right-left+2*pad,height=top-bottom+2*pad;
    const scale=2048/Math.max(width,height);
    const view=[left-pad,-top-pad,width,height].join(' ');
    const result='<svg xmlns="http://www.w3.org/2000/svg" width="'+Math.round(width*scale)+'" height="'+Math.round(height*scale)+
      '" viewBox="'+view+'"><g transform="scale(1 -1)" fill="none" stroke-width="'+(span/1250)+
      '" stroke-linecap="round" stroke-linejoin="round">'+objects.join('')+'</g></svg>';
    check(result.length<=16*1024*1024,'Чертёж слишком сложный. Выберите меньше объектов.');
    return new Blob([result],{type:'image/svg+xml'});
  }
  return {polyline,round,finish};
}

const shapes=new Set(['LWPOLYLINE','POLYLINE','VERTEX','SEQEND','LINE','CIRCLE','ARC']);
const fields=new Set([10,11,20,21,40,42,50,51,60,62,67,70,90,210,220,230,420]);
export async function svg(file,signal=new AbortController().signal) {
  signal.throwIfAborted();
  check(file.size>0 && file.size<=16*1024*1024,'Выберите непустой ASCII DXF до 16 МБ.');
  const text=(await file.text()).replace(/\r\n?/g,'\n');
  signal.throwIfAborted();
  check(!text.includes('\0') && !text.startsWith('AutoCAD Binary DXF'),'Нужен текстовый DXF. Сохраните чертёж в варианте ASCII.');
  const result=drawing();
  let section='',entity='',values,points,classic=null;
  let pairs=0,count=0,vertices=0,offset=0,eof=false;
  function line() {
    check(offset<text.length);
    const end=text.indexOf('\n',offset);
    const part=text.slice(offset,end<0?text.length:end);
    offset=end<0?text.length:end+1;
    return part.trim();
  }
  function vertex(x,y,bulge) {
    check(++vertices<=100000,limit);
    return {x,y,bulge};
  }
  function emit() {
    if (section!=='ENTITIES' || !shapes.has(entity)) return;
    const v=values;
    const hidden=v[60]===1 || v[67]===1 || v[62]<0;
    const stroke=color(v[420],v[62]),closed=!!(v[70]&1);
    if (entity==='SEQEND') {
      if (classic && !classic.skip) result.polyline(classic.points,classic.closed,classic.stroke);
      classic=null;
      return;
    }
    if (entity==='POLYLINE') {
      check(!classic);
      classic={points:[],stroke,closed,skip:hidden || !!(v[70]&(8|16|64))};
      if (classic.skip) return;
    }
    if (hidden || entity==='VERTEX'&&(!classic||classic.skip)) return;
    check(!v[210]&&!v[220]&&(v[230]===undefined || v[230]===1),'Поддерживаются только плоские контуры DXF в плоскости XY.');
    if (entity==='LWPOLYLINE') {
      check(v[90]===undefined || v[90]===points.length);
      result.polyline(points,closed,stroke);
    } else if (entity==='VERTEX') classic.points.push(vertex(v[10],v[20],v[42]));
    else if (entity==='LINE') result.polyline([vertex(v[10],v[20]),vertex(v[11],v[21])],false,stroke);
    else if (entity==='CIRCLE'||entity==='ARC') {
      const arc=entity==='ARC';
      if (arc) check(v[50]!==undefined&&v[51]!==undefined);
      result.round(v[10],v[20],v[40],arc?v[50]:undefined,arc?v[51]:undefined,stroke);
    }
  }
  while (offset<text.length) {
    check(++pairs<=500000,'Слишком много данных в чертеже. Выберите более простой DXF.');
    if (!(pairs%32768)) {
      await new Promise(resolve=>setTimeout(resolve,0));
      signal.throwIfAborted();
    }
    const code=line();
    check(/^\d{1,4}$/.test(code));
    const n=Number(code),raw=line();
    if (n===0) {
      emit();
      check(raw.length<=128);
      entity=raw.toUpperCase();
      if (entity==='EOF') { eof=true;break; }
      if (entity==='ENDSEC') { section='';continue; }
      if (section==='ENTITIES') {
        if (entity!=='VERTEX'&&entity!=='SEQEND') check(++count<=20000,limit);
        values=Object.create(null);
        points=[];
      }
    } else if (entity==='SECTION'&&n===2) {
      section=raw.toUpperCase();
      entity='';
    } else if (section==='ENTITIES' && shapes.has(entity) && fields.has(n)) {
      const value=number(raw);
      if (entity==='LWPOLYLINE' && (n===10 || n===20 || n===42)) {
        if (n===10) points.push(vertex(value));
        else {
          check(points.length);
          if (n===20) points.at(-1).y=value;
          else points.at(-1).bulge=value;
        }
      } else values[n]=value;
    }
  }
  check(eof && !classic);
  signal.throwIfAborted();
  return result.finish();
}
