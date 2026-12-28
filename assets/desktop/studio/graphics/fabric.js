import {grain,sampleGrid} from './photo-utils.js';
import {makeTile,resolution} from './fabric-tiles.js';

// Prefilter the repeating texture in stitch space. Without this, a fine
// thread can alias into bands when there are just a few pixels per stitch.
const cache=new Map();
function material(mode,angle,pixels,stagger){
  const n=resolution;
  const radius=Math.min(16,Math.floor((mode==='terry' ? .66 :.45)*n/pixels));
  const last=cache.get(mode);
  if(last?.angle===angle && last.radius===radius)return last;
  const tile=makeTile(mode,angle);
  if(radius){
    const temp=new Float32Array(n*n);
    const step=1/(radius*2+1);
    function index(x,y){
      if(stagger && (y<0 || y>=n))x=(x+n/2)%n;
      return ((y+n)%n)*n+x;
    }
    for(const channel of [tile.gain,tile.add,tile.glint]){
      for(let y=0;y<n;y++){
        let sum=0;
        for(let x=-radius;x<n+radius;x++){
          sum+=channel[y*n+(x+n)%n];
          if(x>radius)sum-=channel[y*n+(x-radius*2-1+n)%n];
          if(x>=radius)temp[y*n+x-radius]=sum*step;
        }
      }
      for(let x=0;x<n;x++){
        let sum=0;
        for(let y=-radius;y<n+radius;y++){
          sum+=temp[index(x,y)];
          if(y>radius)sum-=temp[index(x,y-radius*2-1)];
          if(y>=radius)channel[(y-radius)*n+x]=sum*step;
        }
      }
    }
  }
  cache.set(mode,{...tile,angle,radius});
  return tile;
}

// The extra border lets overlapping yarn and staggered rows read their
// neighbours at the edge of the photo without sampling outside it.
function colors(source,count,aspect,mode,relief){
  const {data,cols,rows}=sampleGrid(source,count,aspect);
  const stride=cols*2+4, table=new Float32Array(stride*(rows+2)*4);
  for(let row=-1;row<=rows;row++){
    const y=Math.min(rows-1,Math.max(0,row));
    for(let i=0;i<stride;i++){
      const col=(i-2)/2;
      const left=Math.max(0,Math.min(cols-1,Math.floor(col)));
      const right=Math.max(0,Math.min(cols-1,Math.ceil(col)));
      const j=((row+1)*stride+i)*4;
      const u=(y*cols+left)*4, v=(y*cols+right)*4;
      const ratio=data[v+3]/(data[u+3]+data[v+3]||1);
      const variance=grain(i,y)-.5;
      const strength=1+relief*variance*(mode==='sequin' ? .40 :mode==='mosaic' ? .15 :.07);
      for(let c=0;c<3;c++)table[j+c]=strength*(data[u+c]+ratio*(data[v+c]-data[u+c]));
      table[j+3]=variance;
    }
  }
  return {table,stride,cols,rows};
}

// Resolve both phases of the horizontal grid once per scan, not per pixel.
function columns(width,cols,shift,terry){
  const indices=new Int32Array(width), samples=new Int32Array(width);
  const lift=terry?new Int32Array(width):null;
  for(let x=0;x<width;x++){
    const px=(x+.5)*cols/width+shift;
    const col=Math.floor(px);
    indices[x]=col*2+2-shift*2;
    samples[x]=Math.floor((px-col)*resolution);
    if(terry)lift[x]=Math.round(9*Math.cos(px*1.81)+5*Math.sin(px*2.39-4));
  }
  return {indices,samples,lift};
}

export function render(canvas,source,settings){
  const {mode='knit',size=48,relief=72,light=-35,saturation=100,contrast=100,mix=100,tileCount}=settings;
  const {width,height}=canvas;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const input=source.getContext('2d',{willReadFrequently:true});
  if(mix===0){
    for(let top=0;top<height;top+=128){
      ctx.putImageData(input.getImageData(0,top,width,Math.min(128,height-top)),0,top);
    }
    return;
  }
  const stagger=mode==='honeycomb'||mode==='beads'||mode==='sequin';
  const aspect=mode==='knit' ? .77 :mode==='sequin' ? .736 :stagger?Math.sqrt(.75):1;
  const repeats=tileCount||1/(.005+.041*(size/100)**1.56);
  const count=repeats*(mode==='terry' ? .37 :mode==='denim' ? .76 :1);
  const amount=relief/100,blend=mix/100;
  const {table,stride,cols,rows}=colors(source,count,aspect,mode,amount);
  const {gain,add,glint,shiftX,shiftY}=material(mode,light,Math.min(width/cols,height/rows),stagger);
  const terry=mode==='terry';
  const even=columns(width,cols,0,terry), odd=stagger?columns(width,cols,.5):even;
  const detail=({weave:.45,denim:.72,terry:.87})[mode]||.085;
  const sat=saturation/100, ct=contrast/100;
  // Read only a strip at a time, keeping unquantized source alpha at
  // silhouettes. Source and output have matching dimensions in the editor.
  for(let top=0;top<height;top+=128){
    const strip=input.getImageData(0,top,width,Math.min(128,height-top));
    const pixels=strip.data;
    let out=0;
    for(let y=top;y<top+strip.height;y++){
      const py=(y+.5)*rows/height, row=Math.floor(py);
      const v=Math.floor((py-row)*resolution), line=v*resolution;
      const drift=terry?Math.round(10*Math.sin(py*3.2)+9*Math.sin(py*2.61-1)):0;
      const {indices,samples,lift}=(row&1)?odd:even;
      const start=(row+1)*stride;
      for(let x=0;x<width;x++,out+=4){
        if(!pixels[out+3])continue;
        // The soft pile drifts in both directions. Its colour grid stays
        // fixed, so the original image itself is never warped.
        const t=terry?((v+lift[x]+resolution)%resolution)*resolution+
          (samples[x]+drift+resolution)%resolution:line+samples[x];
        const j=(start+indices[x]+shiftX[t]+shiftY[t]*stride)*4;
        const red=pixels[out],green=pixels[out+1],blue=pixels[out+2];
        const f=1-amount*(1-gain[t]);
        const shine=amount*add[t];
        const spec=glint[t]*amount*table[j+3]*sat;
        const r=table[j]+detail*(red-table[j]);
        const g=table[j+1]+detail*(green-table[j+1]);
        const b=table[j+2]+detail*(blue-table[j+2]);
        const luma=.2126*r+.7152*g+.0722*b;
        const base=(1-sat)*luma*ct+127.5*(1-ct);
        pixels[out]=red+blend*((r*sat*ct+base)*f+shine+spec*116-red);
        pixels[out+1]=green+blend*((g*sat*ct+base)*f+shine+spec*53-green);
        pixels[out+2]=blue+blend*((b*sat*ct+base)*f+shine-spec*77-blue);
      }
    }
    ctx.putImageData(strip,0,top);
  }
}
