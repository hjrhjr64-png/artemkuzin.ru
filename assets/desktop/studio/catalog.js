import {valid,read,write,hsl} from './color.js';
import {lab,dist,lch} from './spaces.js';
import {namesFor} from './names.js';

const sources=[
  'https://cdn.jsdelivr.net/npm/nice-color-palettes@3.0.0/1000.json',
  'https://raw.githubusercontent.com/Experience-Monks/nice-color-palettes/master/1000.json'
];
export const sourceLink='<a href="https://github.com/Experience-Monks/nice-color-palettes" target="_blank" rel="noopener noreferrer">COLOURlovers · Jam3</a> · <a href="https://cdn.jsdelivr.net/npm/nice-color-palettes@3.0.0/LICENSE.md" target="_blank" rel="noopener noreferrer">MIT</a>';
const cacheKey='online-v1';
function clean(data){
  if(!Array.isArray(data))return [];
  return data.slice(0,1200).filter(valid).map(row=>row.map(c=>c.toUpperCase()));
}
let memory;
export async function fetchPalettes(signal,force=false){
  if(!force&&memory&&navigator.onLine)return memory;
  if(navigator.onLine){
    for(const url of sources){
      if(signal.aborted)return;
      const attempt=new AbortController(),cancel=()=>attempt.abort();
      const timer=setTimeout(cancel,6000);
      signal.addEventListener('abort',cancel,{once:true});
      try{
        const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',cache:force?'reload':'default',signal:attempt.signal});
        if(!response.ok||Number(response.headers.get('content-length'))>200000)continue;
        const text=await response.text();
        if(text.length>200000)continue;
        const colors=clean(JSON.parse(text));
        if(colors.length){
          write(cacheKey,colors);memory={colors,offline:false};return memory;
        }
      }catch{ /* Try the second public mirror, then the last verified snapshot. */ }
      finally{clearTimeout(timer);signal.removeEventListener('abort',cancel);}
    }
  }
  return {colors:memory?.colors||clean(read(cacheKey,[])),offline:true};
}
export function family(c){
  const [h,s,l]=hsl(c);
  if(l<8||l>96||s<12)return 'Нейтральные';
  if(h<12||h>=345)return 'Красные';
  if(h<43)return l<48?'Коричневые':'Оранжевые';
  if(h<68)return 'Жёлтые';
  if(h<162)return 'Зелёные';
  if(h<195)return 'Бирюзовые';
  if(h<253)return 'Синие';
  return h<300?'Фиолетовые':'Розовые';
}
export const filters=['Все цвета','Нейтральные','Красные','Оранжевые','Коричневые','Жёлтые','Зелёные','Бирюзовые','Синие','Фиолетовые','Розовые'];
export function describe(row){
  const a=row.colors,points=a.map(lab),l=points.map(v=>v[0]);
  const chroma=points.map(([,a,b])=>Math.hypot(a,b)),families=a.map(family);
  const average=l.reduce((x,y)=>x+y,0)/l.length;
  const styles=[];
  if(average>.7)styles.push('Светлые');
  if(average<.55)styles.push('Тёмные');
  if(Math.max(...l)-Math.min(...l)>.55)styles.push('Контрастные');
  if(Math.max(...chroma)>.19)styles.push('Яркие');
  if(average>.7&&Math.max(...chroma)<.17)styles.push('Пастель');
  if(Math.max(...chroma)<.105)styles.push('Приглушённые');
  const name=row.name||[...new Set(namesFor([a[0],a.at(-1)]))].join(' и ').toLowerCase().replace(/^./,c=>c.toUpperCase());
  return {...row,name,families,styles,points,average,query:[name,row.tags,row.project,row.collection,...families,...styles,...a].join(' ').toLowerCase()};
}
export const styles=['Любой стиль','Светлые','Тёмные','Контрастные','Яркие','Пастель','Приглушённые'];
export function similar(list,colors){
  const target=colors.map(lab);
  const distance=points=>target.reduce((s,p)=>s+Math.min(...points.map(v=>dist(v,p))),0);
  return list.map(row=>({row,d:distance(row.points)})).sort((a,b)=>a.d-b.d).map(v=>v.row);
}
