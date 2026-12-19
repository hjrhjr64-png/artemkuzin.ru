// Cell coordinates are row-major. Transform each token independently.
const labels=['Ластик','Круг','Треугольник','Квадрат'];
const signs=['','●','▲','■'];
const ruleNames={x:'↔',y:'↕',r:'↻ 90°',h:'180°',l:'↺ 90°',z:'↔ затем ↻ 90°'};
const instructions={
  i:'Повтори узор на пустом поле.',
  x:'Отрази слева направо.',y:'Отрази сверху вниз.',
  r:'Поверни на 90° по часовой стрелке.',h:'Поверни на 180°.',l:'Поверни на 90° против часовой стрелки.'
};
function transform(index,size,rule){
  const y=Math.floor(index/size),x=index%size,r=size-1;
  switch(rule){
    case 'x':return y*size+r-x;
    case 'y':return (r-y)*size+x;
    case 'r':return x*size+r-y;
    case 'h':return (r-y)*size+r-x;
    case 'l':return (r-x)*size+y;
    case 'z':return (r-x)*size+r-y;
    default:return index;
  }
}
function pattern(round){
  const stage=Math.floor(round/6),n=round%6;
  const size=[3,4,5,5,6][stage],count=2+2*stage+n;
  const rules=['i',n%2?'yy':'xx',['rr','hh','ll'][n%3],
    ['xr','rx','xz','zx','rz','zr'][n],['xrz','xzr','rxz','rzx','zxr','zrx'][n]][stage];
  const sample=Array(size*size).fill(0),goal=sample.slice();
  // Reserve the first token of each shape as an asymmetric example of its movement.
  const reserved=[];
  function place(turn){
    if(turn===count)return true;
    const token=turn%rules.length+1,rule=rules[token-1];
    const candidates=[];
    for(let i=0;i<sample.length;i++){
      const target=transform(i,size,rule);
      if(sample[i]||goal[target])continue;
      if(rule!=='i'&&(target===i||reserved[token]===i))continue;
      candidates.push(i);
    }
    while(candidates.length){
      const choice=Math.floor(Math.random()*candidates.length);
      const source=candidates.splice(choice,1)[0],dest=transform(source,size,rule);
      if(turn<rules.length)reserved[token]=dest;
      sample[source]=token;goal[dest]=token;
      if(place(turn+1))return true;
      sample[source]=goal[dest]=0;
      if(turn<rules.length)reserved[token]=null;
    }
    return false;
  }
  place(0);
  return {stage,size,count,rules,sample,goal};
}
function add(parent,type,name,text=''){
  const node=document.createElement(type);
  node.className='dg-'+name;
  if(type==='button')node.type='button';
  node.textContent=text;
  parent.append(node);
  return node;
}
const symbol=d=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>';

export function mosaic({board,heading,detail,round,info,submit,finish,listen,hint}){
  const {stage,size,count,rules,sample,goal}=pattern(round);
  const position=i=>(1+Math.floor(i/size))+' · '+(1+i%size);
  heading.textContent=['Повтори узор','Отрази узор','Поверни узор','Два правила','Три правила'][stage];
  detail.textContent=stage<3?instructions[rules[0]]:
    Array.from(rules,(rule,i)=>signs[i+1]+' '+ruleNames[rule]).join('   /   ');
  const example=sample.indexOf(1);
  hint?.('Порядок координат — строка и столбец. Круг '+position(example)+' → '+position(transform(example,size,rules[0]))+
    (stage>=3?'. ↔ меняет левую и правую стороны. ↻ поворачивает по часовой стрелке.':'. Рисуй пальцем или пробелом. Стрелки перемещают курсор.'));
  const host=add(board,'div','studio');
  host.style.setProperty('--dg-size',size);
  const original=add(host,'div','sample');
  original.setAttribute('role','img');
  original.setAttribute('aria-label','Образец. '+sample.map((token,i)=>token?labels[token]+' '+position(i):'').filter(Boolean).join(', '));
  sample.forEach(token=>{add(original,'span','slot').dataset.chip=token});
  const field=add(host,'div','field');
  field.setAttribute('role','group');
  field.setAttribute('aria-label','Твой узор. Стрелки перемещают курсор, пробел рисует, ноль стирает.');
  const controls=add(host,'div','tools');
  const paint=sample.map(()=>0),history=[];
  let current=1,selected=0,stroke=null;
  const brushes=Array.from(rules,(_,i)=>i+1).concat(0).map(token=>{
    const button=add(controls,'button','tool');
    button.title=labels[token]+' ('+token+')';
    button.setAttribute('aria-label',button.title);
    button.dataset.chip=token;
    if(!token)button.innerHTML=symbol('m5 17 10-13 6 5-10 12H9Zm5-7 6 5M9 21h12');
    listen(button,'click',()=>select(token));
    return button;
  });
  const undo=add(controls,'button','undo');
  undo.innerHTML=symbol('M9 5 4 10l5 5M4 10h10a6 6 0 0 1 6 6v3');
  undo.title='Отменить штрих (Ctrl или ⌘ + Z)';
  undo.setAttribute('aria-label',undo.title);
  const cells=paint.map((_,i)=>{
    const cell=add(field,'button','slot');
    cell.tabIndex=i===0?0:-1;
    return cell;
  });
  function focus(index){
    cells[selected].tabIndex=-1;
    selected=index;
    cells[index].tabIndex=0;
    cells[index].focus({preventScroll:true});
  }
  function select(token){
    current=token;
    for(const button of brushes)button.setAttribute('aria-pressed',String(+button.dataset.chip===token));
  }
  function redraw(){
    cells.forEach((cell,i)=>{
      cell.dataset.chip=paint[i];
      cell.setAttribute('aria-label',position(i)+'. '+(paint[i]?labels[paint[i]]:'Свободно'));
    });
    undo.disabled=!history.length;
    info.textContent='Фишки '+paint.filter(Boolean).length+' / '+count;
  }
  function commit(start){
    if(start.some((v,i)=>paint[i]!==v)){
      history.push(start);
      if(history.length>80)history.shift();
    }
    redraw();
  }
  function revert(){
    if(!history.length||stroke)return;
    const prev=history.pop();
    paint.forEach((_,i)=>paint[i]=prev[i]);
    if(!history.length&&document.activeElement===undo)focus(selected);
    redraw();
  }
  listen(undo,'click',revert);
  function stop(){
    if(!stroke)return;
    const {id,before}=stroke;
    stroke=null;
    if(field.hasPointerCapture(id))field.releasePointerCapture(id);
    commit(before);
  }
  function at(event){
    const box=field.getBoundingClientRect();
    const x=Math.floor((event.clientX-box.left)*size/box.width);
    const y=Math.floor((event.clientY-box.top)*size/box.height);
    return x<0||y<0||x>=size||y>=size?-1:y*size+x;
  }
  listen(field,'pointerdown',e=>{
    if(stroke||e.button!==0||!e.isPrimary)return;
    const i=at(e);
    if(i<0)return;
    e.preventDefault();
    focus(i);
    field.setPointerCapture(e.pointerId);
    stroke={id:e.pointerId,before:paint.slice(),last:i,token:current};
    paint[i]=current;
    redraw();
  });
  listen(field,'pointermove',e=>{
    if(!stroke||stroke.id!==e.pointerId)return;
    const i=at(e);
    if(i<0){stop();return}
    if(i===stroke.last)return;
    const x=stroke.last%size,y=Math.floor(stroke.last/size);
    const dx=i%size-x,dy=Math.floor(i/size)-y,steps=Math.max(Math.abs(dx),Math.abs(dy));
    for(let step=1;step<=steps;step++)
      paint[Math.round(y+step*dy/steps)*size+Math.round(x+step*dx/steps)]=stroke.token;
    stroke.last=i;
    redraw();
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])
    listen(field,type,e=>{if(stroke?.id===e.pointerId)stop()});
  listen(field,'click',e=>{
    if(e.detail||stroke)return;
    const i=cells.indexOf(e.target);
    if(i<0)return;
    const start=paint.slice();
    paint[i]=current;
    commit(start);
  });
  listen(host,'keydown',e=>{
    if(e.altKey||stroke)return;
    if(e.metaKey||e.ctrlKey){
      if(e.code==='KeyZ'){e.preventDefault();revert()}
      return;
    }
    if(/^[0-3]$/.test(e.key)&&Number(e.key)<=rules.length){
      e.preventDefault();select(+e.key);focus(selected);return;
    }
    if(!field.contains(e.target))return;
    if(e.key==='Enter'){e.preventDefault();if(!e.repeat)check();return}
    const dir={ArrowUp:-size,ArrowDown:size,ArrowLeft:-1,ArrowRight:1}[e.key];
    if(!dir)return;
    e.preventDefault();
    const i=selected+dir;
    if(i<0||i>=paint.length||Math.abs(dir)===1&&Math.floor(i/size)!==Math.floor(selected/size))return;
    focus(i);
  });
  function check(){
    stop();
    let errors=0,missing=0;
    cells.forEach((cell,i)=>{
      cell.disabled=true;
      if(paint[i]===goal[i])return;
      errors++;
      if(!paint[i])missing++;
      cell.classList.add('dg-error');
      cell.dataset.chip=goal[i];
      cell.setAttribute('aria-label',position(i)+'. Нужно — '+(labels[goal[i]]||'пусто'));
      if(!goal[i])cell.textContent='×';
    });
    for(const tool of [...brushes,undo])tool.disabled=true;
    if(errors)detail.textContent='Красным отмечены исправления. × — лишняя фишка.';
    finish(Math.max(0,100-Math.ceil(errors*100/count)),errors?'Ошибок '+errors+' · пропусков '+missing:'Узор совпал!');
  }
  select(1);
  redraw();
  submit(check);
  return cells[0];
}
