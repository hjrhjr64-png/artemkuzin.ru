const check=x=>{if (!x) throw new Error();};
const colors=['161d31','c74443','2364bc','338c52','daa417','8a56b5','018487','913159'];
function sheet(flip=false) {
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,path='',out='',n=0,color=colors[0],lines=0;
  function point(x,y) {
    check(++n<=500000 && Number.isFinite(x) && Number.isFinite(y) && Math.abs(x)+Math.abs(y)<1e10);
    x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);
    return x+' '+y;
  }
  const move=(x,y)=>{path+='M'+point(x,y);};
  const line=(x,y)=>{check(path.length);path+='L'+point(x,y);lines++;};
  const curve=(x,y,a,b,c,d)=>{check(path.length);path+='C'+point(x,y)+' '+point(a,b)+' '+point(c,d);lines++;};
  function ellipse(x,y,rx,ry=rx) {
    rx=Math.abs(rx);ry=Math.abs(ry);
    point(x-rx,y-ry);point(x+rx,y+ry);
    const arc='A'+rx+' '+ry+' 0 1 1 ';
    move(x-rx,y);path+=arc+point(x+rx,y)+arc+point(x-rx,y);lines++;
  }
  function poly(p,closed) {
    check(p.length>=4 && !(p.length%2));
    move(p[0],p[1]);for(let i=2;i<p.length;i+=2)line(p[i],p[i+1]);
    if (closed) path+='Z';
  }
  function pen(c) {
    if (path) out+='<path stroke="#'+color+'" d="'+path+'"/>';
    path='';
    color=c;
  }
  return {move,line,curve,ellipse,poly,pen,close:()=>{if(path)path+='Z';},finish(){
    const span=Math.max(x1-x0,y1-y0);
    check(lines && span>0);
    pen();
    const pad=span*.015,w=x1-x0+2*pad,h=y1-y0+2*pad;
    const k=2048/Math.max(w,h);
    return '<svg xmlns="http://www.w3.org/2000/svg" width="'+Math.round(w*k)+'" height="'+Math.round(h*k)+
      '" viewBox="'+[x0-pad,(flip?-y1:y0)-pad,w,h].join(' ')+'"><g fill="none" stroke-width="'+(span/900)+
      '" stroke-linecap="round" stroke-linejoin="round"'+(flip?' transform="scale(1 -1)"':'')+'>'+out+'</g></svg>';
  }};
}

export function stitches(bytes,source,getReader) {
  const magic=String.fromCharCode(...bytes.slice(0,8));
  if (source==='dst') check(magic.startsWith('LA:') && bytes.length>=515);
  if (source==='pes'||source==='pec') check(magic.startsWith('#'+source.toUpperCase()));
  if (source==='exp') check(bytes.length>=4 && !(bytes.length%2));
  if (source==='pcs') check(bytes.length>=15 && bytes[0]===0x32);
  const {stitches,threads}=getReader(source)(bytes);
  check(stitches.length>1 && stitches.length<=300000);
  const s=sheet();
  let c=0,x=0,y=0;
  function color(){
    const rgb=threads[c]?.rgb;
    s.pen(Number.isInteger(rgb)?(rgb&0xffffff).toString(16).padStart(6,'0'):colors[c%colors.length]);
    s.move(x,y);
  }
  color();
  for (const p of stitches) {
    if(p.command==='END') break;
    x=+p.x.toFixed(3);y=+p.y.toFixed(3);
    if(p.command==='COLOR_CHANGE') {c++;color();}
    else if(p.command==='STITCH') s.line(x,y);
    else s.move(x,y);
  }
  return s.finish();
}

const numbers=text=>(text.match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g)||[]).map(Number);
function plt(text,s) {
  let px=0,py=0,down=false,relative=false;
  s.move(0,0);
  for (const raw of text.split(/[;\r\n]/)) {
    if (/^\s*(LB|CO)/i.test(raw)) continue;
    for (const [,code,args] of raw.toUpperCase().matchAll(/([A-Z]{2})([^A-Z]*)/g)) {
      const p=numbers(args);
      if (code==='IN') {down=relative=false;px=py=0;s.move(0,0);}
      else if(code==='SP') {s.pen(colors[Math.abs((p[0]||1)-1)%colors.length|0]);s.move(px,py);}
      else if (['PA','PR','PU','PD'].includes(code)) {
        if(code==='PU'||code==='PD')down=code==='PD';else relative=code==='PR';
        check(p.length%2===0);
        for(let i=0;i<p.length;i+=2) {
          px=p[i]+(relative?px:0);py=p[i+1]+(relative?py:0);
          (down?s.line:s.move)(px,py);
        }
      } else if (code==='CI') {s.ellipse(px,py,p[0]);s.move(px,py);}
      else if (['EA','ER','RA','RR'].includes(code)) {
        const a=p[0]+(code[1]==='R'?px:0),b=p[1]+(code[1]==='R'?py:0);
        s.poly([px,py,a,py,a,b,px,b],true);s.move(px,py);
      } else if(code==='AA'||code==='AR'){
        const x=p[0]+(code==='AR'?px:0),y=p[1]+(code==='AR'?py:0),a=Math.atan2(py-y,px-x),r=Math.hypot(py-y,px-x);
        const steps=Math.ceil(Math.abs(p[2])/2);
        check(steps<=3600);
        for(let j=1;j<=steps;j++){const t=a+p[2]*j*Math.PI/(steps*180);px=x+r*Math.cos(t);py=y+r*Math.sin(t);(down?s.line:s.move)(px,py);}
      }
    }
  }
}

function fig(text,s) {
  check(text.startsWith('#FIG 3.'));
  const rows=text.split(/\r?\n/).filter(r=>r.trim()&&!r.startsWith('#'));
  for(let i=0;i<rows.length;i++){
    const p=numbers(rows[i]);
    if(p[0]===1 && p.length>=20) s.ellipse(p[12],p[13],p[14],p[15]);
    if((p[0]===2||p[0]===3) && p.length>=14){
      const size=p.at(-1),q=[];
      check(Number.isInteger(size)&&size>0&&size<=200000);
      i+=(p.at(-2)?1:0)+(p.at(-3)?1:0)+(p[0]===2&&p[1]===5?1:0);
      while(q.length<2*size && i+1<rows.length) for(const n of numbers(rows[++i])) q.push(n);
      check(q.length===2*size);s.poly(q,p[0]===2?p[1]!==1:p[1]%2!==0);
      if(p[0]===3) while (i+1<rows.length&&/^\s/.test(rows[i+1])) i++;
    }
  }
}

// Parse the plain drawing commands as data, never evaluate a Sketch script.
function sketch(text,s) {
  check(/^##(?:Sketch|sK1)/i.test(text));
  for (const row of text.split(/\r?\n/)) {
    const m=/^\s*(b[s cC]|r|e)\s*\(([^()]*)\)/.exec(row);
    if(!m)continue;
    const p=numbers(m[2]);
    if(m[1]==='bs') s.move(p[0],p[1]);
    if(m[1]==='bc') s.curve(...p.slice(0,6));
    if(m[1]==='bC') s.close();
    if(m[1]==='r'||m[1]==='e') {
      const [a,b,c,d,x,y]=p.length>=6?p:[p[0],0,0,p[1],p[2],p[3]];
      if(m[1]==='r') s.poly([x,y,x+a,y+b,x+a+c,y+b+d,x+c,y+d],true);
      else for(let j=0;j<=96;j++){
        const t=j*Math.PI/48,u=Math.cos(t),v=Math.sin(t);
        (j?s.line:s.move)(x+a*u+c*v,y+b*u+d*v);
      }
    }
  }
}

function aff(v,s){
  check(v.getUint32(0)===0x44726177);
  const n=i=>v.getInt32(i,true);
  function objects(i,end,depth) {
    check(depth<=32);
    while(i<end) {
      const code=n(i),size=n(i+4),next=i+size;
      check(size>=8 && next<=end);
      if(code===6)objects(i+36,next,depth+1);
      if(code===2) {
        let p=i+40;
        if(n(i+36)&128){const len=n(p+4);check(len>=0);p+=8+4*len;}
        while(p<next) {
          const op=n(p)&255;p+=4;
          if(!op) break;
          if(op===5){s.close();continue;}
          check(op===2||op===8||op===6);
          if(op===6){s.curve(n(p),n(p+4),n(p+8),n(p+12),n(p+16),n(p+20));p+=24;}
          else {(op===2?s.move:s.line)(n(p),n(p+4));p+=8;}
          check(p<=next);
        }
      }
      i=next;
    }
  }
  objects(40,v.byteLength,0);
}

function cgm(v,s) {
  check(v.getUint16(0)>>>5===1);
  let width=2;
  for(let i=0;i+2<=v.byteLength;) {
    const h=v.getUint16(i),code=h>>>5;
    i+=2;
    let size=h&31;
    if(size===31){size=v.getUint16(i);i+=2;check(!(size&32768));}
    check(i+size<=v.byteLength);
    if(code===2)break;
    if(code===385){width=v.getUint16(i)/8;check(width===2||width===4);}
    if([513,514,519,523,524,529].includes(code)){
      const p=[];
      for(let j=i;j<i+size;j+=width)p.push(width===2?v.getInt16(j):v.getInt32(j));
      const [x,y,a,b]=p;
      if(code===524)s.ellipse(x,y,a);
      else if(code===523)s.poly([x,y,a,y,a,b,x,b],true);
      else if(code===529)s.ellipse(x,y,Math.hypot(a-x,p[4]-x),Math.hypot(b-y,p[5]-y));
      else if(code===514)for(let k=0;k<p.length;k+=4)s.poly(p.slice(k,k+4));
      else s.poly(p,code===519);
    }
    i+=size+(size&1);
  }
}

export function draw(bytes,source) {
  const s=sheet(source!=='fig');
  if (source==='aff'||source==='cgm') (source==='aff'?aff:cgm)(new DataView(bytes.buffer),s);
  else {
    const text=new TextDecoder().decode(bytes);
    check(!text.includes('\0') && (text.match(/\n/g)?.length||0)<=300000);
    (source==='plt'?plt:source==='fig'?fig:sketch)(text,s);
  }
  return s.finish();
}
