import {grain,paintRows,sampleGrid} from './photo-utils.js';
import {rgb} from '../color.js';

// The 2×2 seed is expanded in the same orientation at each order.
function bayerMatrix(n){
  const table=new Float32Array(n*n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    let rank=0;
    for(let bit=1;bit<n;bit*=2){
      rank=rank*4+((x^y)&bit?2:0)+(y&bit?1:0);
    }
    table[y*n+x]=(rank+.5)/(n*n);
  }
  return table;
}
const matrices={2:bayerMatrix(2),4:bayerMatrix(4),8:bayerMatrix(8)};
export const screens=['dots','lines','diamond','wave','cross'];
const clamp=n=>Math.min(1,Math.max(0,n));
const triangle=x=>2*Math.abs(x-Math.floor(x)-.5);

// The screen is continuous across the image, including cell boundaries.
// Return a threshold from zero to one so the same masks work for RGB and inks.
function screen(mode,x,y){
  if(mode==='lines')return triangle(y);
  if(mode==='wave')return triangle(y+.42*Math.sin(x*Math.PI/2));
  if(mode==='dots')return .5+.25*(Math.cos(x*2*Math.PI)+Math.cos(y*2*Math.PI));
  const a=triangle(x),b=triangle(y);
  if(mode==='cross')return Math.max(a,b)**2;
  const sum=a+b;
  return sum<1 ? .5*sum*sum : 1-.5*(2-sum)**2;
}

const floyd=[[1,0,7],[-1,1,3],[0,1,5],[1,1,1]];
const atkinson=[[1,0,1],[2,0,1],[-1,1,1],[0,1,1],[1,1,1],[0,2,1]];

// Alternate scan directions and stop at transparent cells. Atkinson
// distributes six eighths of the residual, retaining its higher contrast.
function diffuse(values,cols,rows,alpha,steps,strength,mode){
  const kernel=mode==='atkinson'?atkinson:floyd;
  const gain=strength/(255*(mode==='atkinson'?8:16));
  for(let y=0;y<rows;y++){
    const step=y%2?-1:1;
    for(let i=0;i<cols;i++){
      const x=step===1?i:cols-i-1,idx=y*cols+x;
      const old=values[idx],level=Math.max(0,Math.min(steps,Math.round(old)));
      values[idx]=level;
      const error=(old-level)*alpha[idx*4+3]*gain;
      if(!error)continue;
      for(let k=0;k<kernel.length;k++){
        const [dx,dy,weight]=kernel[k],next=x+dx*step;
        if(next>=0 && next<cols && y+dy<rows)values[(y+dy)*cols+next]+=error*weight;
      }
    }
  }
}

function quantize(level,threshold){
  const whole=Math.floor(level);
  return whole+(level-whole>threshold?1:0);
}

export function render(canvas,source,settings){
  const {mode,size,ink,paper,threshold,contrast,gamma,strength,angle,matrix,colors,levels}=settings;
  const {width,height}=canvas,axis=Math.max(width,height);
  const isRGB=colors==='rgb',isScreen=screens.includes(mode);
  const palette=isRGB?null:(colors==='quad'
    ?[settings.shadow,settings.low,settings.high,settings.light]
    :[ink,paper]).map(rgb);
  const steps=isRGB?Number(levels)-1:palette.length-1;
  const transparent=colors==='duo' && settings.transparent;
  // Preview and export sample the same source grid. Even a 4K file needs
  // at most 1000 cells on the long edge, independent of the display zoom.
  const limit=Math.min(1000,Math.max(source.width,source.height));
  const count=settings.sampleColumns ?? 1/(1/limit+.013*(size/100)**2);
  const {data,cols,rows}=sampleGrid(source,count);
  const channels=Array.from({length:isRGB?3:1},()=>new Float32Array(cols*rows));
  const power=100/gamma,gain=contrast/100,offset=1-threshold/100;
  const tone=value=>clamp(((value/255)**power-.5)*gain+offset)*steps;
  const amount=strength/100,table=matrices[matrix];
  for(let i=0;i<cols*rows;i++){
    const k=i*4;
    if(isRGB){
      for(let c=0;c<3;c++)channels[c][i]=tone(data[k+c]);
    }else channels[0][i]=tone(.2126*data[k]+.7152*data[k+1]+.0722*data[k+2]);
    if(mode==='noise'||mode==='bayer'){
      const x=i%cols,y=Math.floor(i/cols);
      const mask=mode==='noise'?grain(x,y):table[(y%matrix)*matrix+x%matrix];
      for(const values of channels)values[i]=quantize(values[i],.5+amount*(mask-.5));
    }
  }
  if(mode==='floyd'||mode==='atkinson'){
    for(const values of channels)diffuse(values,cols,rows,data,steps,amount,mode);
  }

  const pitch=Math.max(3,3.8*axis/count);
  const radians=angle*Math.PI/180,nx=Math.cos(radians)/pitch,ny=Math.sin(radians)/pitch;
  paintRows(canvas,(pixels,y,out)=>{
    const row=Math.floor((y+.5)*rows/height)*cols,v=y+.5-height/2;
    for(let x=0;x<width;x++,out+=4){
      const idx=row+Math.floor((x+.5)*cols/width);
      let mask;
      if(isScreen){
        const u=x+.5-width/2;
        mask=.5+amount*(screen(mode,nx*u+ny*v,nx*v-ny*u)-.5);
      }
      if(isRGB){
        for(let c=0;c<3;c++){
          const value=channels[c][idx];
          pixels[out+c]=(isScreen?quantize(value,mask):value)*255/steps;
        }
      }else{
        const value=channels[0][idx],i=isScreen?quantize(value,mask):value;
        const color=palette[i];
        pixels[out]=color[0]; pixels[out+1]=color[1]; pixels[out+2]=color[2];
        if(transparent && i===1){pixels[out+3]=0;continue}
      }
      pixels[out+3]=data[idx*4+3];
    }
  });
}
