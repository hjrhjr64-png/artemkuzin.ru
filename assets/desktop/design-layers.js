// Fixed coordinates in a 320 × 220 artboard. Each row specifies centre,
// width, height, rotation, and optionally an ellipse (o) or a frame (f).
const plates=[
 ['Лесенка',[[77,58,128,92],[160,110,128,92],[243,162,128,92]]],
 ['Бусы',[[72,105,124,124,0,'o'],[160,105,124,124,0,'o'],[248,105,124,124,0,'o']]],
 ['Угол',[[104,140,126,126],[104,68,126,104],[214,66,154,100]]],
 ['Восход',[[66,145,106,108,0,'o'],[160,112,151,151,0,'o'],[255,65,112,110,0,'o']]],
 ['Закладки',[[75,95,84,135,-14],[154,113,139,92],[239,117,91,157,24]]],
 ['Компасы',[[78,110,95,95,45],[158,112,130,130,45],[241,110,95,95,45]]],

 ['Две пары',[[81,63,131,95],[90,127,99,131,0,'o'],[234,84,110,114,0,'o'],[235,158,130,95]]],
 ['Лопасти',[[81,73,137,78,-16],[101,137,72,132,22],[220,66,79,86,-20],[236,139,105,108,31]]],
 ['Вилка',[[160,140,280,70],[69,82,60,130],[160,80,74,128],[252,72,64,126]]],
 ['Пропеллер',[[160,106,129,129,0,'o'],[66,69,101,70,25],[250,60,107,69,-32],[160,168,91,84,0,'o']]],
 ['Север и юг',[[84,95,132,147],[162,63,111,118,0,'o'],[160,154,119,107,0,'o'],[249,117,121,164]]],
 ['Перекрёсток',[[92,116,75,180],[230,102,73,175],[162,64,268,62],[160,153,295,54]]],

 ['Веер',[[79,125,72,127,-54],[111,108,61,159,-27],[160,100,64,180],[209,108,61,159,27],[241,125,72,127,54]]],
 ['Клевер',[[111,70,114,114,0,'o'],[209,70,114,114,0,'o'],[111,150,114,114,0,'o'],[209,150,114,114,0,'o'],[160,110,124,109,0,'o']]],
 ['Гармошка',[[61,96,62,151,-14],[110,119,62,146,12],[162,87,68,124,-9],[212,125,66,140,16],[261,97,57,153,-11]]],
 ['Эстафета',[[72,63,129,95],[125,101,98,118,0,'o'],[158,165,141,86],[213,110,110,110,0,'o'],[255,58,98,98]]],
 ['Спутники',[[70,111,118,111,0,'o'],[136,62,104,104,0,'o'],[160,154,106,106,0,'o'],[212,78,101,101,0,'o'],[248,148,118,113,0,'o']]],
 ['Изгородь',[[82,120,56,177,37],[154,116,65,174,-34],[224,101,61,161,33],[166,169,283,48],[163,56,222,58]]],

 ['Окна',[[95,108,153,172,0,'f'],[222,110,158,159,0,'f'],[152,112,152,140,0,'o'],[82,65,84,93],[233,153,78,90],[160,113,276,40]]],
 ['Решётка',[[76,110,56,192],[160,110,56,192],[244,110,56,192],[160,50,290,43],[160,110,290,43],[160,170,290,43]]],
 ['Петли',[[86,109,128,156,0,'f'],[160,123,136,157,0,'f'],[237,103,126,157,0,'f'],[101,72,106,110,0,'o'],[208,133,117,134,0,'o'],[170,109,251,41,12]]],
 ['Лоскуты',[[76,67,128,114],[160,77,122,107,0,'f'],[245,79,108,107],[85,153,123,101,0,'o'],[163,150,110,108],[246,142,107,118,0,'f']]],
 ['Плетение',[[75,99,54,170,19],[161,120,54,170,19],[246,99,54,170,19],[155,60,245,40,-9],[159,110,284,42,-9],[163,161,247,40,-9]]],
 ['Мишень',[[113,110,185,158,0,'f'],[210,103,168,161,0,'f'],[157,105,122,122,0,'o'],[84,126,98,98,0,'o'],[236,95,107,107,0,'o'],[151,108,42,198]]],

 ['Мегаполис',[[63,76,80,108],[87,151,108,107],[157,72,96,110,0,'o'],[235,85,101,119],[252,150,112,100],[158,145,116,101,0,'f'],[159,126,272,39],[107,94,44,155]]],
 ['Калейдоскоп',[[65,62,111,108,0,'o'],[65,156,111,108,0,'o'],[255,62,111,108,0,'o'],[255,156,111,108,0,'o'],[160,110,152,150,0,'f'],[160,67,117,103],[160,157,115,100],[160,110,267,44]]],
 ['Лабиринт',[[84,71,134,114,0,'f'],[230,143,134,124,0,'f'],[230,67,115,110],[82,147,115,100],[162,55,136,46],[162,159,136,48],[113,119,47,179],[205,98,44,176]]],
 ['Мозаика',[[71,78,86,86,45],[74,158,96,96,0,'o'],[159,68,102,102,0,'o'],[244,68,84,84,45],[250,150,112,112,0,'o'],[161,155,100,100,0,'o'],[118,119,92,85],[202,115,82,88]]],
 ['Призма',[[58,101,54,155,16],[127,108,54,161,-11],[198,101,54,155,16],[260,108,54,161,-11],[160,65,237,43,-12],[158,143,251,46,10],[80,137,123,96,0,'f'],[226,92,133,111,0,'f']]],
 ['Палитра',[[66,93,105,104,0,'o'],[109,63,91,95,0,'o'],[201,61,111,99,0,'o'],[253,113,108,111,0,'o'],[211,155,108,100,0,'o'],[101,155,115,104,0,'o'],[160,114,144,135,0,'f'],[156,114,249,42,-22]]]
];

const width=160,height=110;
// The render path and hit masks share the same formula, including frame cutouts.
function compose(shapes){
  const grid=new Uint8Array(width*height);
  const counts=new Map();
  shapes.forEach(([cx,cy,w,h,deg=0,kind],i)=>{
    const a=deg*Math.PI/180,cos=Math.cos(a),sin=Math.sin(a);
    for(let k=0;k<grid.length;k++){
      const tx=2*(k%width)+1-cx,ty=2*Math.floor(k/width)+1-cy;
      const x=Math.abs(tx*cos+ty*sin),y=Math.abs(ty*cos-tx*sin);
      const inside=kind==='o'?(2*x/w)**2+(2*y/h)**2<=1:
        x<=w/2&&y<=h/2&&(kind!=='f'||x>w/2-24||y>h/2-24);
      if(inside)grid[k]|=1<<i;
    }
  });
  for(const mask of grid)counts.set(mask,(counts.get(mask)||0)+1);
  const joints=[...counts].filter(([mask,area])=>(mask&(mask-1))&&area>=10).map(([mask])=>mask);
  return {grid,counts,joints};
}
const topShape=(mask,order)=>order.find(i=>mask&(1<<i));
// Front-to-back orders. Verified against equivalent solutions by permutation.
const orders=[
  ["ABC","BCA"],
  ["BAC","CBA"],
  ["CBA","BCA"],
  ["CBA","ABC"],
  ["ABC","CBA"],
  ["CBA","ABC"],
  ["CBDA","BDCA"],
  ["CABD","CBDA"],
  ["CBDA","BACD"],
  ["CDAB","BDAC"],
  ["DBCA","ABCD"],
  ["DBAC","CABD"],
  ["BEDCA","ADBEC"],
  ["BEDAC","CEDAB"],
  ["EDCBA","CDBAE"],
  ["EDBCA","CBDEA"],
  ["EDBCA","ABCDE"],
  ["ECABD","DABCE"],
  ["CFEDBA","EDBAFC"],
  ["DCBAFE","FEACBD"],
  ["EFDBCA","BDFECA"],
  ["ABEFCD","CBFDEA"],
  ["EADCBF","FBCDAE"],
  ["DCFBEA","EABFCD"],
  ["BHFCAGED","HDFGAECB"],
  ["CHFAEBGD","GEHFCADB"],
  ["DGEFHCBA","BHFECAGD"],
  ["CGHADFEB","EFHDAGBC"],
  ["FABGHEDC","CGDEHABF"],
  ["CEGHFDBA","BDFGHACE"]
];
const alphabet='ABCDEFGH',paints=['#7852db','#ee7b37','#16a198','#d3477c','#4085da','#e5b636','#967058','#475474'];
const parse=s=>Array.from(s,k=>alphabet.indexOf(k));
function silhouette(g,[cx,cy,w,h,angle=0,kind]){
  g.save();
  g.translate(cx,cy);g.rotate(angle*Math.PI/180);
  g.beginPath();
  if(kind==='o')g.ellipse(0,0,w/2,h/2,0,0,Math.PI*2);
  else{
    g.rect(-w/2,-h/2,w,h);
    if(kind==='f')g.rect(24-w/2,24-h/2,w-48,h-48);
  }
  g.restore();
}

// Place each label on the largest unblocked patch of its own shape. The two
// passes measure distance to the nearest visible edge, including the frame.
function labelSpots(grid,order){
  const n=grid.length,depth=new Uint16Array(n),labels=new Int8Array(n);
  const owners=Array.from({length:256},(_,mask)=>topShape(mask,order)??-1);
  const best=order.map(()=>-1);
  for(let k=0;k<n;k++){
    const i=labels[k]=owners[grid[k]];
    if(i===-1)continue;
    depth[k]=1;
    if(k>width&&k%width&&labels[k-1]===i&&labels[k-width]===i)depth[k]+=Math.min(depth[k-1],depth[k-width]);
  }
  for(let k=n-1;k>=0;k--){
    const i=labels[k];
    if(i===-1)continue;
    depth[k]=Math.min(depth[k],k%width===width-1||labels[k+1]!==i?1:depth[k+1]+1,
      labels[k+width]!==i?1:depth[k+width]+1);
    if(best[i]<0||depth[k]>depth[best[i]])best[i]=k;
  }
  return best;
}
const drawLabel=(g,k,i)=>{
  if(k<0)return;
  const x=k%width*2+1,y=Math.floor(k/width)*2+1;
  g.beginPath();g.arc(x,y,14,0,Math.PI*2);
  g.fillStyle='#24203ad9';g.fill();
  g.font='bold 20px Arial, sans-serif';g.textAlign='center';g.textBaseline='middle';
  g.fillStyle='white';g.fillText(alphabet[i],x,y+1);
};

export function layers({board,heading,detail,round,info,submit,finish,listen,hint}){
  const [name,shapes]=plates[round];
  const [start,goal]=orders[round].map(parse);
  const {grid,counts,joints}=compose(shapes);
  let order=start.slice(),chosen=order[0],drag=null;
  const mismatch=q=>joints.filter(mask=>topShape(mask,q)!==topShape(mask,goal));
  const hardest=q=>mismatch(q).sort((a,b)=>counts.get(b)-counts.get(a))[0];
  const first=hardest(order);
  const advice=mask=>'Помести '+alphabet[topShape(mask,goal)]+' поверх '+alphabet[topShape(mask,order)];
  heading.textContent=name;
  detail.textContent='Повтори образец. Первый слева — верхний слой';
  info.textContent=matchMedia('(pointer:coarse)').matches?'Перетаскивай буквы':'↑ ↓ выбор · ← → перенос';
  hint?.(advice(first)+'. Сравни участок, где они пересекаются. Порядок непересекающихся фигур не важен.');
  function add(parent,tag,style,text=''){
    const el=document.createElement(tag);el.className='dly-'+style;
    if(tag==='button')el.type='button';
    el.textContent=text;parent.append(el);return el;
  }
  const stage=add(board,'div','stage'),pair=add(stage,'div','pair');
  function art(label){
    const panel=add(pair,'div','panel');
    add(panel,'span','title',label);
    const canvas=add(panel,'canvas','art');
    canvas.width=640;canvas.height=440;
    canvas.setAttribute('aria-label',label);
    const g=canvas.getContext('2d');g.scale(2,2);
    return g;
  }
  const model=art('Образец'),live=art('Твои слои');
  const paint=i=>paints[(i+round)%paints.length];
  function draw(g,q,highlight=-1,mistake){
    g.clearRect(0,0,320,220);
    for(let j=q.length-1;j>=0;j--){
      const i=q[j];
      silhouette(g,shapes[i]);
      g.fillStyle=paint(i);g.fill('evenodd');
      g.save();g.clip('evenodd');
      g.strokeStyle='#ffffff32';g.lineWidth=2;
      g.beginPath();
      const slope=[1,-1,0,.5,-.5,.25,1.5,-1.5][i];
      for(let y=-470;y<=700;y+=14+i*.7){
        g.moveTo(0,y-slope*160);g.lineTo(320,y+slope*160);
      }
      g.stroke();g.restore();
    }
    if(highlight>=0){
      silhouette(g,shapes[highlight]);
      g.lineWidth=3.6;g.strokeStyle='#32274d';g.stroke();
      g.setLineDash([6,6]);g.strokeStyle='white';g.stroke();g.setLineDash([]);
    }
    const spots=labelSpots(grid,q);
    spots.forEach((k,i)=>drawLabel(g,k,i));
    if(mistake){
      const k=labelSpots(grid.map(m=>Number(m===mistake)),[0])[0];
      if(k<0)return;
      g.beginPath();g.arc(k%width*2+1,Math.floor(k/width)*2+1,16,0,Math.PI*2);
      g.strokeStyle='#292435';g.lineWidth=7;g.stroke();
      g.strokeStyle='white';g.lineWidth=3;g.stroke();
    }
  }
  draw(model,goal);
  const row=add(stage,'div','row'),bar=add(stage,'div','bar');
  const front=add(bar,'button','front','← Вперёд'),undo=add(bar,'button','undo','Отменить'),back=add(bar,'button','back','Назад →');
  const status=add(stage,'div','announce');status.setAttribute('role','status');
  row.setAttribute('role','group');row.setAttribute('aria-label','Слои от верхнего к нижнему');
  const history=[];
  function render(){
    draw(live,order,chosen);
    buttons.forEach((el,i)=>{
      el.style.order=String(order.indexOf(i));
      el.tabIndex=i===chosen?0:-1;
      el.setAttribute('aria-pressed',String(i===chosen));
      el.setAttribute('aria-label','Слой '+alphabet[i]+', место '+(order.indexOf(i)+1)+' из '+order.length);
    });
    status.textContent=buttons[chosen].getAttribute('aria-label');
    front.disabled=order[0]===chosen;back.disabled=order.at(-1)===chosen;undo.disabled=!history.length;
  }
  function move(to,remember=true){
    const from=order.indexOf(chosen);
    if(from===to||to<0||to>=order.length)return;
    if(remember)history.push({order:order.slice(),chosen});
    order.splice(from,1);order.splice(to,0,chosen);
    render();
  }
  const buttons=shapes.map((_,i)=>{
    const el=add(row,'button','layer',alphabet[i]);
    el.style.setProperty('--swatch',paint(i));
    listen(el,'pointerdown',e=>{
      if(!e.isPrimary||e.button!==0)return;
      e.preventDefault();chosen=i;
      el.focus({preventScroll:true});el.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.clientX,from:order.indexOf(i),start:order.slice(),step:buttons[0].offsetWidth+parseFloat(getComputedStyle(row).columnGap)};
      render();
    });
    listen(el,'pointermove',e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const slot=drag.from+Math.round((e.clientX-drag.x)/drag.step);
      move(Math.max(0,Math.min(order.length-1,slot)),false);
    });
    listen(el,'pointercancel',()=>{
      if(drag){order=drag.start;drag=null;render();}
    });
    listen(el,'lostpointercapture',()=>{
      if(!drag)return;
      if(drag.from!==order.indexOf(i))history.push({order:drag.start,chosen:i});
      drag=null;render();
    });
    listen(el,'click',()=>{if(chosen!==i){chosen=i;render();}});
    listen(el,'keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
      const index=order.indexOf(chosen);
      if(e.key==='ArrowLeft'||e.key==='ArrowRight')move(index+(e.key==='ArrowLeft'?-1:1));
      else if(e.key==='ArrowUp'||e.key==='ArrowDown'){
        chosen=order[(index+(e.key==='ArrowUp'?-1:1)+order.length)%order.length];
        render();buttons[chosen].focus({preventScroll:true});
      }else if(e.key==='Home'||e.key==='End')move(e.key==='Home'?0:order.length-1);
      else if(e.key==='Enter'&&!e.repeat)check();
      else return;
      e.preventDefault();
    });
    return el;
  });
  listen(front,'click',()=>move(order.indexOf(chosen)-1));
  listen(back,'click',()=>move(order.indexOf(chosen)+1));
  listen(undo,'click',()=>{
    if(!history.length)return;
    ({order,chosen}=history.pop());render();
  });
  function check(){
    const errors=mismatch(order),bad=hardest(order);
    [front,back,undo,...buttons].forEach(el=>el.disabled=true);
    draw(model,goal,-1,bad);draw(live,order,-1,bad);
    if(bad)detail.textContent=advice(bad)+'. Сравни выделенный участок';
    const weight=rows=>rows.reduce((s,j)=>s+Math.sqrt(counts.get(j)),0);
    const progress=Math.max(0,1-weight(errors)/weight(mismatch(start)));
    finish(!errors.length?100:Math.min(99,Math.round(progress*100)),errors.length?'Совпало '+(joints.length-errors.length)+' из '+joints.length+' областей':'Все слои на месте');
  }
  render();
  submit(check);return buttons[chosen];
}
