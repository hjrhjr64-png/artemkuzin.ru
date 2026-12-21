import {hsb,cie,lch} from './spaces.js';
export {colorName} from './names.js';
export {methods,generate} from './harmony.js';
export const clamp=(n,max=1)=>Math.max(0,Math.min(max,n));
export const hex=rgb=>'#'+rgb.map(c=>Math.round(clamp(c,255)).toString(16).padStart(2,'0')).join('').toUpperCase();
export const rgb=color=>color.slice(1).match(/../g).map(v=>parseInt(v,16));
export const mix=(a,b,t)=>hex(rgb(a).map((v,i)=>v*(1-t)+rgb(b)[i]*t));
export function hsl(color){
  const [r,g,b]=rgb(color).map(c=>c/255),hi=Math.max(r,g,b),lo=Math.min(r,g,b);
  const l=(hi+lo)/2,d=hi-lo;
  const h=!d?0:hi===r?(g-b)/d:hi===g?(b-r)/d+2:(r-g)/d+4;
  return [(h*60+360)%360,d?100*d/(1-Math.abs(2*l-1)):0,l*100];
}
export function fromHSL(h,s,l){
  s=clamp(s,100)/100;l=clamp(l,100)/100;
  const a=s*Math.min(l,1-l);
  return hex([0,8,4].map(n=>{
    const k=(n+((h%360)+360)%360/30)%12;
    return 255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)));
  }));
}
export function cmyk(color){
  const values=rgb(color),max=Math.max(...values);
  return [...values.map(v=>max?1-v/max:0),1-max/255].map(n=>Math.round(n*100));
}
export function format(color,kind){
  if(kind==='HSB')return 'hsb('+hsb(color).map((v,i)=>Math.round(v)+(i?'%':'')).join(', ')+')';
  if(kind==='LAB')return 'Lab D65 '+cie(color).map(v=>v.toFixed(1)).join(' ');
  if(kind==='OKLCH'){
    const [l,c,h]=lch(color);
    return 'oklch('+(100*l).toFixed(1)+'% '+c.toFixed(3)+' '+h.toFixed(1)+')';
  }
  if(kind==='RGB')return 'rgb('+rgb(color).join(', ')+')';
  if(kind==='HSL')return 'hsl('+hsl(color).map((c,i)=>Math.round(c)+(i?'%':'')).join(', ')+')';
  if(kind==='CMYK')return 'cmyk('+cmyk(color).join('%, ')+'%)';
  return color;
}
export function normalize(value){
  const s=value.trim().replace(/^#/,'');
  if(/^[a-f0-9]{3}$/i.test(s))return '#'+[...s].map(c=>c+c).join('').toUpperCase();
  if(/^[a-f0-9]{6}$/i.test(s))return '#'+s.toUpperCase();
}
export const valid=colors=>Array.isArray(colors)&&colors.length>=2&&colors.length<=10&&colors.every(c=>typeof c==='string'&&/^#[a-fA-F0-9]{6}$/.test(c));
export const initial=['#19253B','#3864F6','#96C7FF','#FFF2D9','#FF6344'];
export function read(key,fallback){
  try{return JSON.parse(localStorage.getItem('ak.studio.'+key))??fallback;}catch{return fallback;}
}
export function write(key,value){
  try{localStorage.setItem('ak.studio.'+key,JSON.stringify(value));return true;}catch{return false;}
}
export function current(){
  const colors=read('colors',initial);
  return valid(colors)?colors:initial;
}
function luminance(c){
  const [r,g,b]=rgb(c).map(n=>n/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return .2126*r+.7152*g+.0722*b;
}
export function contrast(a,b){
  const x=luminance(a)+.05,y=luminance(b)+.05;
  return Math.max(x,y)/Math.min(x,y);
}
export const ink=c=>contrast(c,'#FFFFFF')>=contrast(c,'#000000')?'#FFFFFF':'#000000';
export function fixContrast(color,bg){
  for(let n=0;n<=100;n++){
    const c=mix(color,ink(bg),n/100);
    if(contrast(c,bg)>=4.5)return c;
  }
}
// Small sampled image, weighted k-means with distant seeds. Ignore transparent regions.
export function extract(pixels,count){
  const points=[];
  for(let i=0;i<pixels.length;i+=16)if(pixels[i+3]>100)points.push([pixels[i],pixels[i+1],pixels[i+2]]);
  if(!points.length)return [];
  const dist=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
  let centers=[points[Math.floor(points.length/2)]];
  for(let n=1;n<count;n++){
    let best=-1,next;
    for(const p of points){
      let d=Infinity;
      for(const q of centers)d=Math.min(d,dist(p,q));
      if(d>best){best=d;next=p;}
    }
    if(!best)break;
    centers.push(next);
  }
  for(let step=0;step<9;step++){
    const sums=centers.map(()=>[0,0,0,0]);
    for(const p of points){
      let best=Infinity,index=0;
      centers.forEach((q,i)=>{const d=dist(q,p);if(d<best){best=d;index=i;}});
      const a=sums[index];a[0]+=p[0];a[1]+=p[1];a[2]+=p[2];a[3]++;
    }
    centers=sums.map(([r,g,b,k],i)=>k?[r/k,g/k,b/k]:centers[i]);
  }
  return centers.map(hex).sort((a,b)=>luminance(a)-luminance(b));
}
// Linear RGB simulations at full severity (Machado, Oliveira & Fernandes).
const matrices=[
  [.152286,1.052583,-.204868,.114503,.786281,.099216,-.003882,-.048116,1.051998],
  [.367322,.860646,-.227968,.280085,.672501,.047413,-.01182,.04294,.968881],
  [1.255528,-.076749,-.178779,-.078411,.930809,.147602,.004733,.691367,.3039]
];
export function simulate(color,type){
  const m=matrices[type],v=rgb(color).map(n=>n/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
  if(!m)return hex(Array(3).fill(255*luminance(color)**(1/2.2)));
  return hex([0,3,6].map(i=>{
    const n=clamp(m[i]*v[0]+m[i+1]*v[1]+m[i+2]*v[2]);
    return 255*(n<=.0031308?12.92*n:1.055*n**(1/2.4)-.055);
  }));
}
