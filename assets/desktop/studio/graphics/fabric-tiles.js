import {grain} from './photo-utils.js';

// One repeat in material space. Offsets refer to the nearest stitch rather
// than the underlying rectangular cell (half-columns for staggered rows).
export const resolution=96;
const tau=Math.PI*2;
const sq=x=>x*x;
const clamp=x=>Math.max(0,Math.min(1,x));
const falloff=x=>1/(1+x*x);
const centered=x=>x-Math.floor(x+.5);
const root3=Math.sqrt(.75);

// Scatter curled loops into a periodic height field. Each successive
// layer flattens the pile beneath it. The normals are reused across lights.
let pile;
function pileField(){
  if(pile)return pile;
  const n=resolution;
  pile=new Float32Array(n*n);
  for(let i=0;i<330;i++){
    const cx=n*grain(i,1), cy=n*grain(i,2);
    const angle=tau*grain(i,3), c=Math.cos(angle), s=Math.sin(angle);
    const length=3+grain(i,4)*5, radius=.8+grain(i,5)*1.1;
    const elevation=.3+grain(i,6);
    for(let j=0;j<=32;j++){
      const t=(j/32-.5)*4.7;
      const x=Math.cos(t)*length, y=Math.sin(t)*length*.43;
      const u=cx+x*c-y*s, v=cy+y*c+x*s;
      const h=elevation*(1+.35*Math.cos(t));
      for(let b=Math.floor(v)-1;b<=v+2;b++)for(let a=Math.floor(u)-1;a<=u+2;a++){
        const d=(sq(a-u)+sq(b-v))/sq(radius);
        if(d>1)continue;
        const k=((b+n)%n)*n+(a+n)%n;
        pile[k]=Math.max(pile[k],h*Math.sqrt(1-d));
      }
    }
  }
  return pile;
}

// A two-ply yarn lit across its rounded cross-section, with smaller fibres
// winding around each ply. 'u' is transverse, 'v' is along the thread.
function yarn(u,v,lateral){
  const arc=Math.asin(Math.max(-1,Math.min(1,u)));
  const normal=Math.sqrt(Math.max(0,1-u*u));
  const twist=arc*5.2+v*13;
  const spin=.116*Math.cos(twist)+.046*Math.sin(2*twist);
  const fibre=.057*Math.sin(arc*23+v*46)+.069*Math.cos(arc*38+v*89);
  return .34+.85*normal+.39*lateral*u+spin+fibre;
}

export function makeTile(mode,angle){
  const n=resolution;
  const gain=new Float32Array(n*n), add=new Float32Array(n*n);
  const shiftX=new Int8Array(n*n), shiftY=new Int8Array(n*n);
  const glint=new Float32Array(n*n);
  const lx=Math.sin(angle*Math.PI/180), ly=-Math.cos(angle*Math.PI/180);
  const pile=mode==='terry'?pileField():null;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=j*n+i;
    let x=(i+.5)/n-.5,y=(j+.5)/n-.5;
    const grainy=grain(i,j)-.5;
    let g=1,a=0;
    if(mode==='knit'){
      // The legs of adjacent stitches tuck in behind one another.
      const side=x<0?-1:1;
      let nearest=0;
      g=.24;
      for(let row=-1;row<=1;row++){
        const v=(y-row)/.79;
        const u=(Math.abs(x)-(.242-.219*v+.024*Math.cos(3.2*v)))/.242;
        const depth=1-u*u-v*v;
        if(depth<=nearest)continue;
        nearest=depth;
        shiftY[k]=row;
        const light=side*.92*lx+.38*ly;
        g=yarn(u/Math.sqrt(1-v*v),v,light)*Math.min(1,.48+depth*2.35);
      }
      a=28*Math.max(0,g-.67)+grainy*23;
    }else if(mode==='cross'){
      const u=x-y,v=x+y;
      const over=Math.abs(u)<.248, under=Math.abs(v)<.248;
      if(over||under){
        const light=(lx+(over?-ly:ly))*Math.SQRT1_2;
        g=yarn((over?u:v)/.248,over?v:u,light);
        if(!over)g*=clamp(.24+Math.abs(u)*1.9);
        g*=1-.32*sq(over?v:u);
        a=27*Math.max(0,g-.7)+grainy*23;
      }else{
        // A little woven ground remains visible between the cross stitches.
        const edge=Math.min(Math.abs(u),Math.abs(v))-.248;
        g=.15;
        a=(157+15*Math.cos(x*6*tau)+14*Math.sin(y*6*tau)+grainy*22)*(.46+.54*clamp(edge*13));
      }
    }else if(mode==='weave'){
      const vertical=x*y<0;
      const across=2*centered((vertical?x:y)*2+.5);
      const along=2*centered((vertical?y:x)*2+.5);
      const bevel=vertical?lx:ly, turn=vertical?ly:lx;
      const thread=.087*Math.sin(3*tau*across)+.073*Math.cos(8*tau*across+along);
      const face=1.19-.11*across*across+.24*across*bevel+thread;
      const fold=1.08-.55*along*along+.57*along*turn;
      const edge=clamp((1-Math.abs(across))*12);
      g=(.18+.82*edge)*face*Math.max(.28,fold);
      if(!vertical)g*=.81;
      a=(vertical?4:23)+14*Math.max(0,g-.84)+grainy*11;
    }else if(mode==='denim'){
      // Three warp threads over a lighter weft create a diagonal twill.
      const col=Math.floor((x+.5)*4), u=2*centered(x*4+.5);
      const v=2*centered(y+(col+.5)/4);
      const rib=Math.sin(tau*(x+y+.1));
      if(Math.abs(v)<.753){
        g=yarn(u,v,lx)*(.96-.32*v*v)+.14*rib+.14*ly*v;
        a=12*Math.max(0,g-.72)+grainy*38;
      }else{
        const t=2*centered(y*4+.5);
        g=.58-.13*t*t+.17*ly*t;
        a=89+22*Math.cos(t*11)+grainy*42;
      }
    }else if(mode==='terry'){
      const h=pile[k];
      const dx=pile[j*n+(i+n-1)%n]-pile[j*n+(i+1)%n];
      const dy=pile[((j+n-1)%n)*n+i]-pile[((j+1)%n)*n+i];
      g=.73+.34*h+.40*(dx*lx+dy*ly)/Math.sqrt(.35+dx*dx+dy*dy);
      a=18*Math.max(0,g-.91)+grainy*21;
    }else if(mode==='mosaic'){
      const dx=.5-Math.abs(x),dy=.5-Math.abs(y);
      const d=Math.min(dx,dy), light=dx<dy?Math.sign(x)*lx:Math.sign(y)*ly;
      if(d<.032){
        g=.08;
        a=161+grainy*42-37*light;
      }else{
        const edge=sq(clamp(1-(d-.032)*10));
        g=.99+edge*(.9*light-.18)+.035*(x*lx+y*ly);
        a=52*edge*Math.max(0,light)+grainy*9;
      }
    }else{
      // Staggering alternate rows by half a cell packs circles and hexagons
      // without stretching them. Sequins lap over the row underneath.
      const disc=mode==='sequin', pitch=disc ? .736 :root3;
      y*=pitch;
      const dx=Math.abs(x)-.5, dy=disc?y+pitch:Math.abs(y)-pitch;
      if(dx*dx+dy*dy<(disc ? .25 :x*x+y*y)){
        shiftX[k]=Math.sign(x);
        shiftY[k]=disc?-1:Math.sign(y);
        x-=shiftX[k]*.5;
        y-=shiftY[k]*pitch;
      }
      const dot=x*lx+y*ly;
      if(mode==='honeycomb'){
        const flat=Math.abs(x), slant=.5*flat+root3*Math.abs(y);
        const d=.5-Math.max(flat,slant);
        const nx=Math.sign(x)*(.5+(flat>slant ? .5 :0));
        const ny=flat>slant?0:Math.sign(y)*root3;
        const light=nx*lx+ny*ly;
        const edge=clamp(1-(d-.026)*7);
        g=d<.026 ? .17 :1.04+edge*(light*.89-.29)+dot*.13;
        a=28*edge*Math.max(0,light)+grainy*10;
      }else if(mode==='beads'){
        const r2=(x*x+y*y)*4.65;
        if(r2>=1)g=.22;
        else{
          const z=Math.sqrt(1-r2);
          const spec=sq(x-.24*lx)+sq(y-.24*ly);
          const key=sq(falloff(Math.sqrt(spec)/.099));
          const rim=sq(1-z);
          const hole=clamp((.025-r2)*88);
          g=(.46+.68*z+.62*dot+.18*rim)*(1-.83*hole);
          const rimLight=falloff((r2-.035)*134)*(32-296*dot);
          a=(225*key+45*rim+47*falloff((dot+.34)*27)+rimLight)*(1-hole);
        }
      }else{
        const r=Math.sqrt(x*x+y*y);
        if(r>.5)g=.27;
        else{
          const step=tau/12;
          const facet=Math.round(Math.atan2(y,x)/step)*step;
          const reflection=Math.cos(facet)*lx+Math.sin(facet)*ly;
          const edge=clamp((r-.456)/.035);
          const ridge=clamp((r-.205)*42);
          const hole=clamp((.064-r)*110);
          g=(.94+.5*reflection*(ridge*1.65-.65)-.3*edge)*(1-.85*hole);
          a=8+edge*38+32*falloff((r-.21)*91)+49*sq(reflection);
          a*=1-hole;
          glint[k]=ridge*(1-edge)*Math.sin(2*facet+reflection);
        }
      }
    }
    gain[k]=g;
    add[k]=a;
  }
  return {gain,add,glint,shiftX,shiftY};
}
