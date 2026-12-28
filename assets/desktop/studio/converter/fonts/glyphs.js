import { Path } from './outline/opentype.js';

const check=ok=>{if(!ok)throw new Error('Unsupported glyph');};
function measure(bounds) {
  return bounds.map(n=>{
    check(Number.isFinite(n) && Math.abs(n)<=1000000);
    return Math.round(n*1000)/1000;
  });
}

// Read literal operands followed by known drawing operations only. No
// dictionaries, evaluation, aliases, strings, loops, file access or calls.
function procedure(body) {
  check(body.length<=262144);
  let mode=false,width,box,bounds,x=0,y=0,startX=0,startY=0,pen=1,cap=0,join=0,path=new Path(),drawing='';
  const stack=[];
  const pop=count=>{check(stack.length===count);return stack.splice(0);};
  function move(a,b){x=startX=a;y=startY=b;path.moveTo(x,y);}
  function line(a,b){check(path.commands.length);x=a;y=b;path.lineTo(x,y);}
  function paint(op) {
    if (!path.commands.length) return;
    check(mode);
    if(!box){
      const b=path.getBoundingBox();
      const d=op==='stroke'?pen/2:0;
      bounds=bounds?[Math.min(bounds[0],b.x1-d),Math.min(bounds[1],b.y1-d),
        Math.max(bounds[2],b.x2+d),Math.max(bounds[3],b.y2+d)]:[b.x1-d,b.y1-d,b.x2+d,b.y2+d];
    }
    const attr=op==='stroke'?' fill="none" stroke="#151515" stroke-width="'+pen+'" stroke-linecap="'+
      ['butt','round','square'][cap]+'" stroke-linejoin="'+['miter','round','bevel'][join]+'"':
      op==='eofill'?' fill-rule="evenodd"':'';
    drawing+='<path d="'+path.toPathData({flipY:false,decimalPlaces:3})+'"'+attr+'/>';
    path=new Path();
  }
  for(const token of body.trim().split(/\s+/)) {
    if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(token)) {
      check(stack.length<6 && Math.abs(Number(token))<=100000);
      stack.push(Number(token));
      continue;
    }
    if(token==='setcachedevice'||token==='setcharwidth'){
      check(!mode);
      const p=pop(token==='setcachedevice'?6:2);
      width=p[0];mode=true;
      if(p.length===6) box=p.slice(2);
    } else if(token==='moveto'||token==='rmoveto'||token==='lineto'||token==='rlineto'){
      const [a,b]=pop(2),relative=token.startsWith('r');
      (token.endsWith('moveto')?move:line)(relative?x+a:a,relative?y+b:b);
    } else if(token==='curveto'||token==='rcurveto'){
      const p=pop(6);
      check(path.commands.length);
      if(token[0]==='r')for(let i=0;i<6;i++)p[i]+=i%2?y:x;
      path.curveTo(...p);x=p[4];y=p[5];
    } else if(token==='closepath'){
      check(path.commands.length);path.close();x=startX;y=startY;
    } else if(token==='newpath')path=new Path();
    else if(token==='setlinewidth'){pen=pop(1)[0];check(pen>=0);}
    else if(token==='setlinecap'||token==='setlinejoin'){
      const i=pop(1)[0];check([0,1,2].includes(i));
      if(token==='setlinecap')cap=i;else join=i;
    } else if(token==='rectfill'||token==='rectstroke'){
      const [a,b,w,h]=pop(4);
      check(!path.commands.length);
      move(a,b);line(a+w,b);line(a+w,b+h);line(a,b+h);path.close();paint(token.slice(4));
    } else if(['fill','eofill','stroke'].includes(token))paint(token);
    else throw new Error('Unsupported operation');
  }
  check(mode && !stack.length && !path.commands.length);
  const [left,bottom,right,top]=measure(box||bounds||[0,0,0,0]);
  check(right>=left && top>=bottom);
  return {width,left,bottom,right,top,drawing};
}

function type3(bytes) {
  const src=new TextDecoder('latin1').decode(bytes).replace(/%[^\r\n]*/g,' ');
  check(/\/FontType\s+3\b/.test(src));
  const index=src.search(/\/CharProcs\b/);
  check(index>=0);
  const codes=new Map();
  for(const [,n,name] of src.matchAll(/\bdup\s+(\d{1,5})\s+\/([\w.-]{1,128})\s+put\b/g)){
    check(codes.size<=4096);
    codes.set(name,Number(n));
  }
  const glyphs=[],seen=new Set();
  const end=src.slice(index).search(/\/(?:BuildGlyph|BuildChar)\b/);
  const block=src.slice(index,end<0?undefined:index+end);
  // Nested procedures cannot be represented by this literal subset.
  // Never omit such glyphs while returning the rest as a complete font.
  let braces=0;
  for(const c of block) {
    if(c==='{') check(++braces===1);
    else if(c==='}') check(--braces===0);
  }
  check(!braces);
  for(const [,name,body] of block.matchAll(/\/([\w.][\w.-]{0,127})\s*\{([^{}]*)\}/g)){
    if (name==='.notdef') continue;
    check(glyphs.length<4096 && !seen.has(name));
    seen.add(name);
    glyphs.push({name,code:codes.get(name)??-1,...procedure(body)});
  }
  return glyphs;
}

function sheet(rows) {
  const visible=rows.filter(g=>g.drawing);
  check(visible.length && visible.length<=4096);
  const cols=Math.ceil(Math.sqrt(visible.length)),lines=Math.ceil(visible.length/cols);
  const w=cols*144,h=lines*164,k=Math.min(3,3072/Math.max(w,h));
  const data=visible.map((g,i)=>{
    const x=(i%cols)*144,y=Math.floor(i/cols)*164;
    const dx=Math.max(1,g.right-g.left),dy=Math.max(1,g.top-g.bottom),scale=112/Math.max(dx,dy);
    const tx=x+72-scale*(g.left+dx/2),ty=y+69+scale*(g.bottom+dy/2);
    return '<g transform="translate('+tx+' '+ty+') scale('+scale+' '+(-scale)+')">'+g.drawing+
      '</g><text x="'+(x+72)+'" y="'+(y+151)+'" text-anchor="middle" fill="#505767" font-size="12" font-family="sans-serif">'+
      g.name.slice(0,17)+'</text>';
  });
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+Math.round(w*k)+'" height="'+Math.round(h*k)+
    '" viewBox="0 0 '+w+' '+h+'"><rect width="100%" height="100%" fill="white"/>'+data.join('')+'</svg>';
}

export async function glyphs(bytes,source,target){
  check(bytes.length && bytes.length<=8*1048576);
  const rows=source==='pt3'?type3(bytes):await (await import('./outline/index.js')).outline(bytes,true);
  check(rows.length>0 && rows.every(g=>/^[\w.][\w.-]{0,127}$/.test(g.name)));
  if(target==='svg')return new Blob([sheet(rows)],{type:'image/svg+xml'});
  const metrics=rows.map(({name,code,width,left,bottom,right,top})=>{
    const p=measure([width,left,bottom,right,top]);
    return {name,code,width:p[0],left:p[1],bottom:p[2],right:p[3],top:p[4]};
  });
  if(target==='json')return new Blob([JSON.stringify(metrics,null,2)],{type:'application/json'});
  check(target==='csv');
  return new Blob(['\ufeffname,code,width,left,bottom,right,top\r\n',metrics.map(row=>Object.values(row).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
}
