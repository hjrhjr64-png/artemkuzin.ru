import {grain,paintRows} from './photo-utils.js';

const period=1024, tau=2*Math.PI;
const profiles=new Map();

// Sample the cross section once. The arrays store horizontal displacement,
// spectral separation and surface light in local coordinates.
function profile(prism) {
  if(profiles.has(prism))return profiles.get(prism);
  const shift=new Float32Array(period),split=new Float32Array(period),shine=new Float32Array(period);
  for(let i=0;i<period;i++){
    const u=i/period*2-1, edge=Math.abs(u);
    if(prism){
      const facet=u<0?-1:1;
      shift[i]=.46*facet-.35*u;
      split[i]=(.11+.17*edge)*facet;
      shine[i]=facet*11+45*edge**22+30*(1-edge)**24;
    }else{
      shift[i]=u*(.13+.61*edge**3);
      split[i]=u*(.009+.043*edge**3);
      shine[i]=5-11*u+42*Math.exp(-((u+.7)**2)*60)-30*edge**10+64*edge**55;
    }
  }
  const result={shift,split,shine};
  profiles.set(prism,result);
  return result;
}

// Cache only the geometry. A fresh photo, light level or angle never bakes
// pixels into these maps. All frequencies are in units of the long edge.
const maps=new Map();
function pattern(mode){
  if(maps.has(mode))return maps.get(mode);
  const n=mode==='ice'||mode==='rain'?512:256;
  const data=new Float32Array(n*n*3);
  const span={wave:4,lenses:2.1,blocks:2.35,ice:8,rain:10}[mode];
  if(mode==='rain')drops(data,n);
  else for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=(i-n/2)/n,y=(j-n/2)/n,k=3*(j*n+i);
    let dx=0,dy=0,light=0;
    if(mode==='wave'){
      const phase=tau*(4*x+.39*Math.sin(y*tau));
      dx=.55*Math.sin(phase);
      dy=.23*Math.cos(y*tau)*dx;
      light=10*Math.cos(phase)+51*Math.max(0,Math.sin(phase+.7))**12;
    }else if(mode==='lenses'){
      const r=4*(x*x+y*y);
      if(r<1){
        const z=Math.sqrt(1-r);
        dx=-x*(.6+1.6*z);
        dy=-y*(.6+1.6*z);
        const gleam=Math.max(0,.82*z-.72*x-.88*y);
        light=120*gleam**32+45*r**7-21*r-48*(x+y);
      }else light=-9;
    }else if(mode==='blocks'){
      const edge=2*Math.max(Math.abs(x),Math.abs(y));
      const bevel=Math.max(0,(edge-.69)/.31);
      const side=Math.abs(x)>Math.abs(y)?x:y;
      const slope=Math.sin(bevel*Math.PI);
      dx=-x*.55+(side===x?Math.sign(x)*slope*.54:0);
      dy=-y*.55+(side===y?Math.sign(y)*slope*.54:0);
      light=-Math.sign(side)*slope*72-55*edge**65+42*edge**10;
    }else{
      // A periodic, ridged height field with smaller faults in the surface.
      const a=tau*x,b=tau*y;
      const u=4*a+2*b+1.5*Math.sin(3*b-a)+.55*Math.cos(9*a+7*b);
      const v=5*b-2*a+1.1*Math.cos(4*a+b)+.4*Math.sin(11*b-7*a);
      const ridge=Math.sin(u)+.83*Math.cos(v)+.15*Math.sin(19*a+24*b);
      const normal=Math.tanh(6*ridge);
      dx=normal*Math.cos(u)*.99+.27*Math.sin(7*a-10*b);
      dy=-normal*Math.sin(v)*.84+.23*Math.cos(10*a+9*b);
      light=57*(1-normal*normal)-16*(dx+dy)+18*Math.cos(2*u-v);
    }
    data[k]=dx;data[k+1]=dy;data[k+2]=light;
  }
  const map={data,n,span};
  maps.set(mode,map);
  return map;
}

// Stable, differently sized droplets. Draw wrapped copies at the tile edges.
function drops(data,n){
  const cells=[];
  for(let i=0;i<560;i++){
    const cx=grain(i,1)*n,cy=grain(i,2)*n,r=4+31*grain(i,3)**4;
    if(cells.some(([x,y,d])=>{
      const a=Math.abs(cx-x),b=Math.abs(cy-y);
      return Math.min(a,n-a)**2+Math.min(b,n-b)**2<(r+d+2)**2;
    }))continue;
    cells.push([cx,cy,r]);
    const stretch=.92+.3*grain(i,4);
    for(let j=Math.floor(cy-1.3*r);j<=cy+1.35*r;j++)for(let l=Math.floor(cx-r);l<=cx+r;l++){
      const x=(l-cx)/r,y=(j-cy)/(r*stretch),d=x*x+y*y;
      if(d>1)continue;
      const k=3*((j&(n-1))*n+(l&(n-1))),z=Math.sqrt(1-d);
      const focus=-r/n*10*(1.15+.93*z);
      data[k]=x*focus;data[k+1]=y*focus;
      data[k+2]=235*Math.exp(-((x+.38)**2+(y+.47)**2)*23)
        +95*Math.exp(-((x-.27)**2+(y-.7)**2)*14)-47*d+55*d**9-14*y;
    }
  }
}

// Interpolate the displacement as well as the highlights when one map
// sample covers several pixels in a large export. Wrap across repeat seams.
function interpolate(data,offset,i,j,k,l,a,b){
  const upper=data[i+offset]*(1-a)+data[j+offset]*a;
  const lower=data[k+offset]*(1-a)+data[l+offset]*a;
  return upper*(1-b)+lower*b;
}

function reflect(v,limit){
  if(v>=0 && v<limit)return Math.floor(v);
  v=Math.abs(v)%(2*limit);
  return Math.floor(v<limit?v:2*limit-v-.000001);
}

// Downsample then interpolate in premultiplied colour. This also works in
// browsers without canvas filters and avoids bright rims on transparent PNGs.
function diffuse(source,radius){
  if(radius<=1)return source;
  const small=document.createElement('canvas'),soft=document.createElement('canvas');
  small.width=Math.max(1,Math.round(source.width/radius));
  small.height=Math.max(1,Math.round(source.height/radius));
  soft.width=source.width;soft.height=source.height;
  const a=small.getContext('2d'),b=soft.getContext('2d',{willReadFrequently:true});
  a.imageSmoothingQuality=b.imageSmoothingQuality='high';
  a.drawImage(source,0,0,small.width,small.height);
  b.drawImage(small,0,0,soft.width,soft.height);
  small.width=small.height=0;
  return soft;
}

export function render(canvas,source,settings) {
  const {mode,size,angle,amount,shine=62,dispersion=24,blur=0,mix=100,saturation=100,contrast=100}=settings;
  const {width,height}=canvas;
  if(mix===0 || (amount===0 && blur===0 && contrast===100 && saturation===100)){
    const ctx=canvas.getContext('2d');
    ctx.clearRect(0,0,width,height);
    ctx.drawImage(source,0,0);
    return;
  }
  const strength=amount/100, radians=angle*Math.PI/180;
  const nx=Math.cos(radians),ny=Math.sin(radians),axis=Math.max(width,height);
  const pitch=axis*(.009+.118*(size/100)**1.75),scale=pitch*strength;
  const frost=mode==='frost',rings=mode==='rings';
  const rib=mode==='prism'||mode==='fluted'||rings?profile(mode==='prism'):null;
  const map=rib||frost?null:pattern(mode);
  const smooth=map && pitch*map.span>map.n;
  const radius=1+axis*.033*(blur/100)**1.7+(frost?scale*.19:0);
  const soft=diffuse(source,radius);
  const data=soft.getContext('2d').getImageData(0,0,width,height).data;
  const original=mix===100?null:soft===source?data:source.getContext('2d').getImageData(0,0,width,height).data;
  if(soft!==source)soft.width=soft.height=0;
  const index=(x,y)=>(reflect(y,height)*width+reflect(x,width))*4;
  const spectral=dispersion/24,light=shine*strength/62,opacity=mix/100;
  const sat=saturation/100,contrastGain=contrast/100;
  paintRows(canvas,(pixels,y,out)=>{
    const row=y+.5-height/2;
    for(let x=0;x<width;x++,out+=4){
      const col=x+.5-width/2;
      const u=(nx*col+ny*row)/pitch,v=(nx*row-ny*col)/pitch;
      let dx,dy,highlight,separation;
      if(rib){
        const radius=rings?Math.sqrt(u*u+v*v):0;
        const phase=rings?radius/1.26:u;
        const t=Math.floor((phase+.5)*period)&(period-1);
        const a=rings?u/(radius||1):1,b=rings?v/(radius||1):0;
        dx=rib.shift[t]*a;dy=rib.shift[t]*b;
        highlight=rib.shine[t]*(rings?1-.48*(a+b):1);
        separation=rib.split[t]/(rib.shift[t]||1);
      }else if(frost){
        const a=grain(x,y)-.5,b=grain(y,-x-1)-.5;
        dx=(a+b)*.59;dy=(a-b)*.24;
        highlight=23+a*58;
        separation=.075;
      }else{
        const {n,span}=map;
        const ax=(u/span+.5)*n,ay=(v/span+.5)*n;
        const i=Math.floor(ax)&(n-1),j=Math.floor(ay)&(n-1),k=(j*n+i)*3;
        if(smooth){
          const right=((i+1)&(n-1))-i,down=(((j+1)&(n-1))-j)*n;
          const b=k+right*3,c=k+down*3,d=c+right*3;
          const fx=ax-Math.floor(ax),fy=ay-Math.floor(ay);
          dx=interpolate(map.data,0,k,b,c,d,fx,fy);
          dy=interpolate(map.data,1,k,b,c,d,fx,fy);
          highlight=interpolate(map.data,2,k,b,c,d,fx,fy);
        }else{
          dx=map.data[k];dy=map.data[k+1];highlight=map.data[k+2];
        }
        separation=.095;
      }
      const ox=(nx*dx-ny*dy)*scale,oy=(nx*dy+ny*dx)*scale;
      const cx=x+.5+ox,cy=y+.5+oy,amountRGB=separation*spectral;
      const center=index(cx,cy);
      const red=amountRGB?index(cx-ox*amountRGB,cy-oy*amountRGB):center;
      const blue=amountRGB?index(cx+ox*amountRGB,cy+oy*amountRGB):center;
      // Use the centre colour when the separated channel would be empty.
      let r=data[data[red+3]?red:center],g=data[center+1],b=data[(data[blue+3]?blue:center)+2];
      let alpha=data[center+3];
      const luma=.2126*r+.7152*g+.0722*b;
      const base=128+contrastGain*(luma-128)+highlight*light;
      r=base+(r-luma)*sat*contrastGain;
      g=base+(g-luma)*sat*contrastGain;
      b=base+(b-luma)*sat*contrastGain;
      if(original){
        const p=(y*width+x)*4;
        const front=alpha*opacity,back=original[p+3]*(1-opacity);
        alpha=front+back;
        const weight=alpha?front/alpha:0;
        r=original[p]+(r-original[p])*weight;
        g=original[p+1]+(g-original[p+1])*weight;
        b=original[p+2]+(b-original[p+2])*weight;
      }
      pixels[out]=r;pixels[out+1]=g;pixels[out+2]=b;pixels[out+3]=alpha;
    }
  });
}
