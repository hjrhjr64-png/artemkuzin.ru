import {sets} from './collections.js';
import {lab,lch,dist,gamut,blend} from './spaces.js';

export const methods=['Авто','Соседние','Монохром','Комплементарные','Триада','Тетрада','Раздельный контраст','Пастель','Яркие','Случайные','Тёплые','Холодные','Природные','Ретро','Приглушённые','Светлая тема','Тёмная тема','Акцент','Дуотон','Градиент','Земляные','У моря','Неон','Чёрно-белые','Закат','Скандинавские','Конфетные','Ночные','Из библиотеки'];
export const families=[['Подбор',0,28,17,15,16],['Цветовой круг',1,2,3,6,4,5,18,19,23],['Настроение',7,8,10,11,12,13,14,20,21,22,24,25,26,27,9]];
const {abs,sin,PI}=Math,random=()=>Math.random();
const pick=list=>list[Math.floor(random()*list.length)];
const jitter=n=>(random()*2-1)*n;
const wrap=a=>(a%360+360)%360;
const gap=(a,b)=>abs(wrap(a-b+180)-180);
const ramps=[1,2,19,23];
const schemes={
  1:[-36,-18,0,18,36],2:[0],3:[0,180],4:[0,120,240],5:[0,90,180,270],6:[0,150,210],
  7:[0,27,72,160,197],8:[0,55,194,225],10:[14,30,44,65,87],11:[166,197,222,247,273],
  12:[153,134,102,77,43],13:[197,183,82,57,29],14:[0,18,44,156,182],
  15:[0,0,8,0,162],16:[0,0,-12,0,168],17:[0,8,13,0,176],
  18:[0,166],20:[31,43,50,68,85],21:[262,240,207,181,99],22:[276,310,351,168,113],
  24:[280,321,2,31,66],25:[245,214,177,91,57],26:[342,18,82,169,275],27:[275,258,263,301,47]
};
// Perceptual lightness and chroma per role. Arrays can be resampled to any length.
const roles={
  7:[[.74,.81,.9,.95,.84],[.11,.1,.07,.045,.095]],
  8:[[.43,.57,.72,.83,.9],[.22,.25,.23,.22,.21]],
  12:[[.27,.45,.64,.86,.74],[.052,.075,.09,.05,.12]],
  13:[[.31,.59,.9,.8,.64],[.055,.091,.052,.13,.16]],
  14:[[.34,.49,.63,.79,.91],[.036,.05,.067,.055,.034]],
  15:[[.976,.91,.28,.54,.67],[.009,.026,.051,.205,.152]],
  16:[[.17,.264,.93,.72,.8],[.026,.038,.018,.167,.112]],
  17:[[.23,.42,.71,.937,.67],[.021,.031,.023,.013,.21]],
  20:[[.28,.45,.63,.79,.922],[.047,.091,.12,.08,.04]],
  21:[[.27,.45,.63,.8,.93],[.097,.13,.12,.093,.052]],
  22:[[.163,.43,.64,.84,.93],[.043,.31,.267,.218,.2]],
  24:[[.29,.49,.66,.745,.91],[.128,.168,.201,.157,.111]],
  25:[[.31,.61,.8,.955,.73],[.039,.052,.045,.019,.095]],
  26:[[.67,.76,.899,.833,.692],[.193,.18,.143,.122,.178]],
  27:[[.175,.295,.46,.697,.854],[.043,.085,.131,.115,.16]]
};
const sample=(values,u)=>{
  const t=u*(values.length-1),k=Math.floor(t);
  return values[k]+((values[k+1]??values[k])-values[k])*(t-k);
};
const auto=[1,3,6,12,13,13,14,15,16,17,17,18,20,21,24,25,26,27];
const angle=(a,b,t)=>a+(wrap(b-a+180)-180)*t;
const limit=(v,min,max)=>Math.max(min,Math.min(max,v));

function candidate(items,mode,anchors){
  const n=items.length;
  const chromatic=anchors.filter(a=>a.C>.025);
  const ref=chromatic.length?pick(chromatic):null;
  const base=ref?ref.h:random()*360;
  const hues=schemes[mode],absolute=mode>=10&&![14,15,16,17,18,19].includes(mode);
  const spin=absolute?jitter(mode===22?21:10):base;
  const reverse=mode!==15&&mode!==16&&(anchors.length>1&&ramps.includes(mode)?
    anchors[0].L>anchors.at(-1).L:random()<.44);
  const slope=.19+random()*.08,end=.9+random()*.066;
  const shift=jitter(.038),vivid=.84+random()*.29,spread=pick([1,-1]);
  const seed=pick([25,58,87,135,176,208,252,297,350]);
  const accents=roles[mode]||[[.26,.49,.7,.93,.69],[.073,.143,.117,.037,.178]];
  const start=anchors[0],last=anchors.at(-1);
  const scale=mode===2&&ref?limit(ref.C*1.35,.065,.222):.08+random()*.102;
  const gradientStart=start?.i===0?start.c:gamut(slope,.16,base-38);
  const gradientEnd=last?.i===n-1?last.c:gamut(end,.1,base+56);
  return items.map(({c,lock},i)=>{
    if(lock)return c;
    const j=reverse?n-1-i:i,u=j/(n-1);
    const prev=anchors.findLast(v=>v.i<i),next=anchors.find(v=>v.i>i);
    if(mode===19){
      const a=prev?.i??0,b=next?.i??n-1;
      return blend(prev?.c||gradientStart,next?.c||gradientEnd,(i-a)/(b-a));
    }
    if(mode===9)return gamut(.23+.71*random(),.035+.19*random(),360*random());
    if(ramps.includes(mode)){
      let L=slope+u*(end-slope);
      if(anchors.length){
        const left=prev?.L??(reverse?.98:.105),right=next?.L??(reverse?.105:.98);
        const t=(i-(prev?.i??-1))/((next?.i??n)-(prev?.i??-1));
        if(abs(left-right)>.15)L=left+(right-left)*t;
      }
      const chroma=mode===23?0:scale*(.48+.52*sin(PI*u));
      const hue=mode===1?base+spread*(u-.5)*79:base;
      return gamut(L+jitter(.009),chroma,hue);
    }
    let h;
    if(absolute)h=sample(hues,u)+spin;
    else if(mode===18)h=base+(u<.5?0:166)+jitter(6);
    else if([15,16,17].includes(mode))h=base+(j===n-1?spread*(145+jitter(38)):jitter(8));
    else h=spin+spread*hues[(j+(ref?1:0))%hues.length]+jitter(5);
    let L=sample(accents[0],u)+shift+jitter(.019);
    let C=sample(accents[1],u)*vivid;
    if(n===2&&!roles[mode]){L=j?.79:.385;C=.16;}
    if(mode===18){L=.255+.685*u+shift;C=.06+.145*sin(u*PI);}
    if(mode===17&&ref&&j===n-1)h=base+pick([30,60,158,195]);
    if(chromatic.length){
      // Adapt to every fixed hue. Favor a close hue or its counterpoint.
      const options=chromatic.flatMap(v=>[v.h,v.h+180]);
      const near=options.reduce((v,k)=>gap(k,h)<gap(v,h)?k:v);
      if(absolute||chromatic.length>1)h=angle(h,near,.24);
      if(prev&&next&&prev.C>.025&&next.C>.025&&chromatic.length>1){
        const t=(i-prev.i)/(next.i-prev.i);
        h=angle(h,angle(prev.h,next.h,t),.28);
      }
    }else if(!absolute&&C<.04)h=angle(h,seed,.1);
    return gamut(limit(L,.12,.982),C,h);
  });
}
function score(colors,items,mode){
  const points=colors.map(lab),l=points.map(v=>v[0]);
  let value=0;
  for(let i=0;i<points.length;i++){
    for(let j=0;j<i;j++){
      if(items[i].lock&&items[j].lock)continue;
      const d=dist(points[i],points[j]),target=mode===7?.073:.109;
      value-=Math.max(0,target-d)*38;
      if(d<.04)value-=6;
    }
  }
  if(mode!==7&&mode!==9)value+=Math.min(.635,Math.max(...l)-Math.min(...l))*3;
  return value;
}
// Match locked swatches to the closest free positions in curated palettes.
// Resample only if the requested length differs from the original.
function fromCollection(items,anchors,palettes){
  const pool=palettes?.length?palettes:sets.map(s=>s.colors);
  const target=anchors.map(a=>({...a,point:lab(a.c)}));
  let best,high=-Infinity;
  const start=Math.floor(random()*pool.length);
  for(let k=0;k<Math.min(pool.length,target.length?168:32);k++){
    const source=pool[(start+k)%pool.length];
    const colors=items.map((_,i)=>{
      const t=i*(source.length-1)/(items.length-1),j=Math.floor(t);
      return t===j?source[j]:blend(source[j],source[j+1],t-j);
    });
    let deviation=0;
    const occupied=new Set();
    for(const a of target){
      const distances=colors.map((c,i)=>occupied.has(i)?Infinity:dist(a.point,lab(c)));
      const closest=distances.indexOf(Math.min(...distances));
      deviation+=distances[closest];
      colors[closest]=colors[a.i];colors[a.i]=a.c;occupied.add(a.i);
    }
    if(colors.every((c,i)=>c===items[i].c))continue;
    const value=score(colors,items,28)-deviation*9+random()*1.25;
    if(value>high){high=value;best=colors;}
  }
  return best||items.map(x=>x.c);
}
export function generate(items,method=0,palettes){
  const anchors=items.flatMap(({c,lock},i)=>{
    if(!lock)return [];
    const [L,C,h]=lch(c);
    return [{i,L,C,h,c}];
  });
  if(method===28)return fromCollection(items,anchors,palettes);
  const mode=method||pick(auto);
  let best,high=-Infinity;
  for(let k=0;k<14;k++){
    const colors=candidate(items,mode,anchors);
    const cost=score(colors,items,mode)+random()*.12;
    if(cost>high){high=cost;best=colors;}
  }
  return best;
}
