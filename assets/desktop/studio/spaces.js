// sRGB D65 ↔ OKLab. Reduce chroma along a constant hue ray for out-of-gamut colors.
const lin=n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4;
const gamma=n=>n<=.0031308?n*12.92:1.055*n**(1/2.4)-.055;
const decode=c=>[1,3,5].map(i=>lin(parseInt(c.slice(i,i+2),16)/255));
const encode=values=>'#'+values.map(v=>Math.max(0,Math.min(255,Math.round(255*gamma(v)))).toString(16).padStart(2,'0')).join('').toUpperCase();
export function lab(color){
  const [r,g,b]=decode(color);
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
  const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];
}
export function lch(color){
  const [L,a,b]=lab(color),C=Math.hypot(a,b);
  return [L,C,C<.00001?0:(Math.atan2(b,a)*180/Math.PI+360)%360];
}
function linear(L,a,b){
  const l=(L+.3963377774*a+.2158037573*b)**3;
  const m=(L-.1055613458*a-.0638541728*b)**3;
  const s=(L-.0894841775*a-1.291485548*b)**3;
  return [4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s];
}
export function gamut(L,C,h){
  const a=Math.cos(h*Math.PI/180),b=Math.sin(h*Math.PI/180);
  const at=c=>linear(L,c*a,c*b);
  let min=0,max=C,v=at(C);
  if(v.some(x=>x<-.00001||x>1.00001)){
    for(let i=0;i<11;i++){
      const c=(min+max)/2;
      if(at(c).every(x=>x>=0&&x<=1))min=c;else max=c;
    }
    v=at(min);
  }
  return encode(v);
}
export function cie(color){
  const [r,g,b]=decode(color),f=t=>t>(6/29)**3?Math.cbrt(t):t*841/108+4/29;
  const x=f((.4124564*r+.3575761*g+.1804375*b)/.95047);
  const y=f(.2126729*r+.7151522*g+.072175*b);
  const z=f((.0193339*r+.119192*g+.9503041*b)/1.08883);
  return [116*y-16,500*(x-y),200*(y-z)];
}
export function fromCie(L,a,b){
  const f=t=>t>6/29?t**3:(t-4/29)*108/841;
  const v=(L+16)/116,x=.95047*f(v+a/500),y=f(v),z=1.08883*f(v-b/200);
  return encode([3.2404542*x-1.5371385*y-.4985314*z,-.969266*x+1.8760108*y+.041556*z,.0556434*x-.2040259*y+1.0572252*z]);
}
export const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
export function blend(c,d,t){
  const x=lab(c),y=lab(d);
  return encode(linear(...x.map((v,i)=>v+(y[i]-v)*t)));
}
export function hsb(c){
  const [r,g,b]=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255),max=Math.max(r,g,b),d=max-Math.min(r,g,b);
  const h=!d?0:max===r?(g-b)/d:max===g?(b-r)/d+2:(r-g)/d+4;
  return [(h*60+360)%360,max?d/max*100:0,max*100];
}
export function fromHSB(h,s,v){
  return encode([5,3,1].map(n=>{
    const k=(n+h/60)%6;
    return lin(v/100*(1-s/100*Math.max(0,Math.min(k,4-k,1))));
  }));
}
