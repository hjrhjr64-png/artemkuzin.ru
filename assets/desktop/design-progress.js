// Five six-task workshops in each game. A zero is an attempt, null means unplayed.
export const stages={
  focus:['Симметрия','Повороты','Лопасти','Разрывы','Иллюзии'],
  space:['Один ритм','Разная ширина','Фиксаторы','Пропорции','Сложный ритм'],
  tint:['Светлота','Насыщенность','Цветовой тон','Две цели','Три цели'],
  bezier:['Одна ручка','Две ручки','Плавный стык','Изломы','Силуэты'],
  kern:['Латиница','Кириллица','Три буквы','Ритм слова','Регистр'],
  shape:['Вершины','Углы','Пропорции','Зеркало','Симметрия'],
  boolean:['Пара','Три слоя','Четыре слоя','Две группы','Разность'],
  triangle:['Вес','Кегль','Интерлиньяж','Трекинг','Сочетания'],
  color:['Спектр','Свет','Оттенки','Колорист','По памяти'],
  colorfle:['Капли','Доли','Пропорции','Формула','Замена'],
  kolor:['Вспышка','Полутона','Помехи','Фотоплёнка','Фотопамять'],
  unsee:['Края','Интервалы','Акценты','Детали','Сетка'],
  centred:['По оси','Пропорции','Диагонали','Ловушки','Баланс'],
  flex:['Направление','Главная ось','Две оси','Интервалы','Перестановки'],
  grid:['Точный повтор','Отражения','Повороты','Два правила','Три правила'],
  stack:['Лесенка','Развилки','Веер','Переплетения','Композиция'],
  select:['Основы','Группы','Связи','Исключения','Условия'],
  css:['Облик','Отступы','Flexbox','Поворот и сдвиг','Сравнение']
};
export const groupSize=6, count=30;
const floors=[60,70,80,90,95];
export const threshold=index=>floors[Math.floor(index/groupSize)];
export const passed=(score,index)=>score!==null && score>=threshold(index);
// Zero-based, disjoint bands. No level is repeated within the five questions.
const bands=[[12,14],[15,17],[18,21],[22,24],[25,29]];
export const examSize=bands.length,examMinimum=90;
export function examLevels(){
  return bands.map(([a,b])=>a+Math.floor(Math.random()*(b-a+1)));
}
const memory=new Map();
const valid=(value,max)=>Number.isInteger(value)&&value>=0&&value<=max;

// Exam scores never touch the training save. Rank complete runs above
// unsuccessful attempts, even if a strong start gave the latter more points.
export function examProgress(id){
  const key='ak:design:exam:v1:'+id;
  const state={solved:0,points:0,attempts:0,clears:0};
  let durable=true;
  function merge(other){
    if(!other)return;
    for(const field of ['attempts','clears']){
      if(valid(other[field],Number.MAX_SAFE_INTEGER))state[field]=Math.max(state[field],other[field]);
    }
    if(valid(other.solved,examSize)&&valid(other.points,examSize*100) &&
       (other.solved>state.solved || (other.solved===state.solved && other.points>state.points))){
      state.solved=other.solved;
      state.points=other.points;
    }
  }
  function sync(){
    merge(memory.get(key));
    try{merge(JSON.parse(localStorage.getItem(key)));}
    catch{durable=false;}
  }
  sync();
  function record(scores){
    sync();
    const solved=scores.filter(n=>n>=examMinimum).length;
    const points=scores.reduce((a,b)=>a+b,0);
    state.attempts++;
    if(solved===examSize)state.clears++;
    merge({solved,points});
    memory.set(key,state);
    try{localStorage.setItem(key,JSON.stringify(state));durable=true;}
    catch{durable=false;}
  }
  return {state,record,get durable(){return durable;}};
}
export function progress(id){
  const key='ak:design:v1:'+id;
  let durable=true;
  function read(){
    try{return JSON.parse(localStorage.getItem(key)) || {};}
    catch{return {};}
  }
  const old=memory.get(key) || read();
  const best=Array.from({length:count},(_,i)=>valid(old.best?.[i],100)?old.best[i]:null);
  const state={best,
    current:valid(old.current,count-1)?old.current:0,
    attempts:valid(old.attempts,Number.MAX_SAFE_INTEGER)?old.attempts:0,
    streak:valid(old.streak,count)?old.streak:0,
    longest:valid(old.longest,count)?old.longest:0,
    previous:valid(old.previous,count-1)?old.previous:-1
  };
  function save(){
    memory.set(key,state);
    try{localStorage.setItem(key,JSON.stringify(state));durable=true;}
    catch{durable=false;}
  }
  function merge(){
    // A second tab may have improved a different level since this window opened.
    const newer=read();
    best.forEach((score,i)=>{
      const other=newer.best?.[i];
      if(valid(other,100)&&(score===null||other>score))best[i]=other;
    });
    if(valid(newer.attempts,Number.MAX_SAFE_INTEGER))state.attempts=Math.max(state.attempts,newer.attempts);
    if(valid(newer.longest,count))state.longest=Math.max(state.longest,newer.longest);
  }
  const total=()=>best.reduce((sum,n)=>sum+(n||0),0);
  const played=()=>best.filter(passed).length;
  const pending=()=>best.findIndex((score,i)=>!passed(score,i));
  function record(round,points){
    merge();
    const previousScore=best[round];
    best[round]=Math.max(previousScore||0,points);
    state.attempts++;
    // A streak counts consecutive levels, never repeated submissions.
    if(points<90 || !passed(points,round))state.streak=0;
    else if(state.previous+1===round)state.streak=Math.min(count,state.streak+1);
    else if(state.previous!==round||!state.streak)state.streak=1;
    state.longest=Math.max(state.longest,state.streak);
    state.previous=round;
    const next=best.findIndex((score,i)=>i>round && !passed(score,i));
    const first=pending();
    state.current=!passed(points,round)?round
      : first===-1?(round+1)%count:next===-1?first:next;
    save();
    return previousScore;
  }
  function select(index){
    merge();
    state.current=index;
    save();
  }
  return {state,record,select,total,played,pending,get durable(){return durable;}};
}
