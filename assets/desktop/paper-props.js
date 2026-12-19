// The workshop is lit from the upper left. Static edges and paper folds are
// painted on transparent stamps once; eyes and stretched rubber stay live.
const TAU=Math.PI*2;
const ink='#341736';
const stamps=new Map();
function stamp(c,key,w,h,paint) {
  let image=stamps.get(key);
  if(!image){
    if(stamps.size>=64)stamps.delete(stamps.keys().next().value);
    image=document.createElement('canvas');
    image.width=Math.ceil(w*3);
    image.height=Math.ceil(h*3);
    const pen=image.getContext('2d');
    pen.scale(image.width/w,image.height/h);
    pen.translate(w/2,h/2);
    pen.lineCap=pen.lineJoin='round';
    paint(pen);
    stamps.set(key,image);
  }
  c.imageSmoothingQuality='medium';
  c.drawImage(image,-w/2,-h/2,w,h);
}

function gradient(c,x,y,u,v,...colors) {
  const g=c.createLinearGradient(x,y,u,v);
  colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s));
  return g;
}
function paint(c,color,edge,size){
  if(color){c.fillStyle=color;c.fill()}
  if(edge){c.strokeStyle=edge;c.lineWidth=size;c.stroke()}
}
function box(c,x,y,w,h,r,color,edge,size=1){
  c.beginPath();c.roundRect(x,y,w,h,r);paint(c,color,edge,size);
}
function oval(c,x,y,w,h,color,edge,size=1){
  c.beginPath();c.ellipse(x,y,w,h,0,0,TAU);paint(c,color,edge,size);
}
function shape(c,points,color,edge,size=1){
  c.beginPath();
  for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
  if(color)c.closePath();
  paint(c,color,edge,size);
}
function line(c,a,b,x,y,color,width=1){
  shape(c,[a,b,x,y],null,color,width);
}
function bow(c,x,y,u,v,a,b,color,width=1){
  c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(u,v,a,b);paint(c,null,color,width);
}

function ruler(c,w,h){
  box(c,0,0,w,h,2.4,gradient(c,0,0,0,h,'#ffecac','#ffbd5b','#df7936','#794141'),'#652a2e');
  box(c,1,1,w-2,h-5,1.8,gradient(c,0,h,w,-h,'#ffce70','#ffb74e','#efa141','#ffca62'));
  for(let i=0;i<4;i++){
    const y=h*(.37+.14*i);
    bow(c,4,y,w*.55,y+(i%2?3:-2),w-4,y-1,i%2?'#9b410b26':'#fff3b144',.9);
  }
  line(c,2,1.5,w-2,1.5,'#fff6b8',1.8);
  line(c,2,h-4,w-2,h-4,'#ffdf8699');
  for(let x=6,i=0;x<w-5;x+=4,i++){
    const long=i%5===0;
    line(c,x,2.5,x,Math.min(h*(long?.51:.27),long?14:7),'#663031',long?1.8:1);
  }
  const r=Math.min(h*.11,3.8);
  oval(c,w-8,h*.64,r,r,'#562d3f','#ffe597',1.3);
  bow(c,w-8-r,h*.64,w-8,h*.64-r*1.9,w-8+r,h*.64,'#702e21',1.5);
}
function glass(c,w,h){
  box(c,0,0,w,h,3,gradient(c,0,0,w*.26,h,'#9bffffc7','#43f4e5cf','#16c4d8a8','#177dcae0'),'#183665');
  c.save();
  c.clip();
  box(c,1.3,1.3,w-2.6,h-2.6,2.5,null,gradient(c,0,0,4,h,'#f1ffff','#52f5ff','#13b9d1'),2.1);
  if(h>12){
    box(c,4,4,w-8,h-8,1.4,null,'#094e9369',1.5);
    line(c,5,h-3,w-5,h-3,'#9affffb9',1);
  }
  const a=w*.22;
  for(const [x,width] of [[a,.32],[a+h*.5,.1],[w*.84,.23]]){
    shape(c,[x,0,x+h*width,0,x+h*width-h*.6,h,x-h*.6,h],'#e9ffff50');
  }
  c.restore();
  line(c,3,1,w-6,1,'#e2ffff',1.8);
  line(c,1.5,2,1.5,h*.6,'#efffff',2.1);
  line(c,w-1.6,h*.5,w-1.6,h-2,'#62f9ff',1.5);
}
function book(c,w,h){
  const left=Math.min(9,h*.32);
  box(c,0,0,w,h,3.5,gradient(c,0,0,0,h,'#e2c0ff','#9861f8','#572da4','#5628a4'),'#372262');
  box(c,left,4,w-left-3,h-8,1.6,gradient(c,0,4,0,h-4,'#a585c7','#fff6ec','#f2dcbc','#b598d8'));
  for(let y=7;y<h-5;y+=3)line(c,left+4,y,w-5,y,'#75497f40',.85);
  box(c,.7,.7,left+3,h-1.4,3.5,gradient(c,0,0,left+4,0,'#7148bb','#d8a6ff','#a476ec','#6735b6','#52257f'));
  line(c,4,1.1,w-3,1.1,'#e5c4ff',1.5);
  line(c,left+3,h-3,w-2,h-3,'#bb82ff',1.3);
  const x=w*.72;
  shape(c,[x,3,x+8,3,x+8,h*.78,x+4,h*.58,x,h*.78],gradient(c,x,3,x,h,'#ba3959','#ff785a','#f95b41'),'#9c384a',.6);
  line(c,x+1,5,x+1,h*.55,'#ffb286',1.2);
}

function paper(c){
  shape(c,[-22,-4,-16,-15,-9,-17,-5,-22,7,-20,12,-16,18,-15,21,-4,19,4,21,9,13,17,6,18,0,22,-12,18,-14,14,-20,11],
    gradient(c,-9,-21,9,21,'#fffbd1','#ffe969','#ffba26','#e97818'),'#782e31',1.6);
  shape(c,[-22,-4,-16,-15,-9,-17,-5,-22,7,-20,-6,-13,-2,-9,-13,-10,-17,0],'#fff9c1');
  shape(c,[-10,-16,-5,-21,-6,-13,-13,-10],'#ffce3e');
  shape(c,[-22,-4,-17,0,-12,15,-20,11],'#e28c0e');
  shape(c,[-5,-21,7,-20,12,-16,4,-18,-2,-11],'#ffda48');
  shape(c,[7,-20,12,-16,18,-15,11,-11,-1,-11,5,-14],'#fff7a4');
  shape(c,[18,-15,21,-4,19,4,14,9,16,-4,11,-11],'#f48b18');
  shape(c,[-20,11,-12,11,-6,9,1,19,-12,18,-14,14],'#ffe05c');
  shape(c,[-14,14,-6,9,-11,18],'#fff5a4');
  shape(c,[-6,9,4,13,13,8,7,17,0,22],'#f2891f');
  shape(c,[13,8,19,4,21,9,13,17,6,18],'#e37023');
  shape(c,[13,8,17,8,6,18,4,13],'#ffd943');
  shape(c,[-21,-4,-16,-15,-9,-17,-5,-21,7,-20,12,-16],null,'#fffad1',1.7);
  shape(c,[-20,11,-15,13,-12,18,0,21],null,'#ffba29',1.2);
}
function note(c){
  box(c,-26,-26,52,52,4,gradient(c,0,-26,8,26,'#ff945d','#d13a67','#8a2056'),'#592047',1.2);
  c.beginPath();c.moveTo(-26,20);c.lineTo(-26,-22);c.quadraticCurveTo(-26,-26,-22,-26);
  c.lineTo(22,-26);c.quadraticCurveTo(26,-26,26,-22);c.lineTo(26,9);
  c.lineTo(12,24);c.lineTo(-22,24);c.quadraticCurveTo(-26,24,-26,20);
  paint(c,gradient(c,-12,-25,0,24,'#ffb489','#ff7473','#ff5378','#ff3766'));
  box(c,-25,-25,50,5,2.8,'#ffbc8f72');
  line(c,-21,-25,21,-25,'#ffebc3',1.9);
  line(c,-25,-21,-25,18,'#ffcb94',1.5);
  shape(c,[7,24,11,7,26,8,11,24],'#9c205297');
  c.beginPath();c.moveTo(11,24);c.quadraticCurveTo(15,18,12,10);
  c.quadraticCurveTo(19,12,26,8);c.quadraticCurveTo(23,16,11,24);
  paint(c,gradient(c,14,11,21,19,'#fff3c9','#ffbe97','#ff8e7c'),'#fff1c4',.9);
}
function face(c,id,t,hero){
  // An arch followed by one sticker repeats every four body ids.
  const mood=hero?0:(id+Math.floor(id/4))%4;
  const phase=t+id*1.51+.16;
  const pulse=t?Math.sin(phase*3.1):0;
  const blink=t&&(phase%3.8)<.105;
  const tilt=mood===2?-.15:.12;
  c.save();
  c.translate(hero?1:-1,(hero?-.8:-1.6)+pulse*.7);
  c.rotate(pulse*.04);
  const glance=(hero?1:-1)*(2.2+(t?Math.sin(phase*1.78):0));
  for(const s of [-1,1]){
    const x=s*8;
    const raised=!hero&&(mood===1&&s===1||mood===2&&s===-1);
    oval(c,s*15,5,3.3,1.8,hero?'#ff8a36':'#d82c61');
    const y=raised?-2:0;
    if(blink){
      bow(c,x-4,y,x,y+2,x+4,y,ink,2.4);
    }else{
      oval(c,x,y,6.35,6.7,'#fffaf1',ink,1.15);
      oval(c,x+glance,y+.1,3.45,4.7,ink);
      oval(c,x+glance-1,y-1.9,1.28,1.28,'#fffdf3');
    }
    const b=y-(hero?9.8:8.8);
    bow(c,x-s*5,b+tilt*7,x,b-1-pulse,x+s*5,b-(raised?-.4:2.9),ink,hero?2.45:3.2);
  }
  if(hero||mood===1){
    bow(c,-4,9,1,11,5,6.9,ink,2.3);
  }else if(mood===2){
    oval(c,0,10,3.7,4.5,ink);
    oval(c,0,12,2.3,1.5,'#ff8590');
  }else{
    c.beginPath();c.moveTo(-8,8);c.quadraticCurveTo(0,10,8,7);
    c.bezierCurveTo(5,16,-5,18,-8,8);paint(c,ink,ink,1.9);
    shape(c,[-5,9,4,8,-3,12],'#fffdf5');
    if(mood===3)oval(c,1,14,3.4,2.6,'#ff799d',ink,.85);
  }
  c.restore();
}
export function drawBody(c,b,time){
  c.save();
  c.translate(b.x,b.y);c.rotate(b.angle||0);c.lineCap=c.lineJoin='round';
  if(b.kind==='block'){
    const w=Math.max(b.w,b.h),h=Math.min(b.w,b.h);
    if(b.h>b.w)c.rotate(-Math.PI/2);
    stamp(c,b.material+':'+w+':'+h,w+8,h+8,p=>{
      p.translate(-w/2,-h/2);
      box(p,1.7,1.6,w,h,3,'#160d392f');
      (b.material==='glass'?glass:b.material==='book'?book:ruler)(p,w,h);
    });
  }else{
    const hero=b.kind==='ball',size=hero?44:54;
    c.scale(b.w/size,b.h/size);
    stamp(c,b.kind,size+6,size+6,hero?paper:note);
    face(c,b.id||0,time,hero);
  }
  c.restore();
}

function pencil(c,side){
  c.save();
  c.translate(side*42,0);c.rotate(side*.36);
  const gold=side===1;
  box(c,-10,-10,20,115,2,gradient(c,-10,0,10,0,...(gold?
    ['#ef762a','#fff387','#ffcf38','#ef7914','#aa3a20']:
    ['#1772a5','#71fff5','#21d6ce','#1195ac','#154a88'])),'#302149',1.8);
  shape(c,[-10,-10,0,-34,10,-10,5,-12,1,-9,-5,-12],
    gradient(c,-9,0,10,0,'#e68c54','#fff4ba','#ffc17e','#c4724c'),'#733641',1);
  shape(c,[-3.4,-26,0,-34,3.4,-26,0,-24],gradient(c,-3,0,4,0,'#101930','#5a557e','#181631'),ink,.85);
  line(c,-5,9,-5,91,'#ffffcb91',2);
  line(c,5,11,5,96,'#692b4d45',1.3);
  const metal=gradient(c,-11,0,11,0,'#805e86','#fff5d5','#e7c894','#9f6b6a','#fcda92');
  box(c,-11,-7,22,14,2.1,metal,'#56364a',1.2);
  for(const y of [-5,4])line(c,-10,y,10,y,'#754055ac',1);
  for(const y of [-1.6,1.9]){
    bow(c,-11,y,0,y+3,11,y-1,'#792044',5);
    bow(c,-11,y,0,y+3,11,y-1,'#ff5770',3);
    bow(c,-10,y-1,-5,y,1,y,'#ffce99',1);
  }
  c.restore();
}
function footing(c){
  oval(c,0,117,54,4,'#0e0b26bc');
  shape(c,[-48,108,-30,87,28,87,48,108],gradient(c,-30,81,39,106,'#fff6bc','#b892ec','#5a4fba','#332254'),'#31224b',1.5);
  box(c,-27,80,54,20,5,gradient(c,-27,0,27,0,'#794382','#ffa559','#ffea97','#ae5150','#ffc676'),'#532454',2);
  line(c,-23,82,22,82,'#fff9c9',1.6);
  line(c,-26,90,26,90,'#823653',2);
  box(c,-50,98,100,21,6,gradient(c,0,98,0,118,'#ac89fb','#6349b1','#2c215b','#171735'),'#140e34',1.8);
  box(c,-46,101,92,13,4,gradient(c,-45,0,46,0,'#8773cf','#463175','#312955','#201945'),'#ae9aeb',1);
  line(c,-44,99,41,99,'#fbd8ff',1.6);
  for(const x of [-36,36]){
    oval(c,x,107.5,4.2,4.2,gradient(c,x,103,x,112,'#ffe9b2','#ed975b','#97465c'),ink,1.2);
    line(c,x-1.6,109.1,x+1.6,105.9,'#7e4850',1.4);
  }
  for(const x of [-11,0,11])shape(c,[x-4,103,x+2,107,x-4,111],null,'#ffcf55',2.4);
}
function band(c,x,y,u,v,a,b){
  bow(c,x,y,u,v,a,b,'#4e143e',7.4);
  bow(c,x,y,u,v,a,b,'#ee3f5a',5.1);
  bow(c,x,y-1.3,u,v-1.3,a,b-1.3,'#ffad7d',1.5);
}
export function drawSling(c,ball,time,front){
  c.save();
  c.translate(170,350);c.lineCap=c.lineJoin='round';
  const x=ball?ball.x-170:0,y=ball?ball.y-350:4+(time?Math.sin(4*time)*1.3:0);
  if(!front){
    c.translate(0,43);
    stamp(c,'rear',130,164,p=>{p.translate(0,-43);pencil(p,-1)});
    c.translate(0,-43);
    band(c,-42,0,(x-42)*.5,y*.5+4,x,y+7);
    band(c,42,0,(x+42)*.5,y*.5+4,x,y+7);
  }
  // At steep pulls the pouch passes below the fork, in front of the plinth.
  const forkInFront=y<=48;
  if(front===forkInFront){
    c.translate(0,43);
    stamp(c,'front',130,164,p=>{p.translate(0,-43);pencil(p,1);footing(p)});
    c.translate(0,-43);
  }
  if(front){
    if(ball){
      bow(c,x-17,y+11,x,y+34,x+17,y+11,'#582142',5.6);
      bow(c,x-17,y+11,x,y+34,x+17,y+11,'#f34554',3.3);
      bow(c,x-16,y+10,x,y+32,x+16,y+10,'#ffc075',1.2);
    }else{
      box(c,-12,y+2,24,10,4,gradient(c,0,y+2,0,y+12,'#ffc085','#bf454e','#722743'),'#5c1741',1.3);
      for(const p of [-7,7])oval(c,p,y+6.6,1.7,1.7,'#ffc26c');
    }
  }
  c.restore();
}

function bin(c){
  oval(c,0,44,38,5,'#100d3199');
  const paintMetal=gradient(c,-41,0,41,0,'#9b69e6','#ffe1fa','#ad99fb','#8365e6','#5746ad','#b593ff');
  c.beginPath();c.moveTo(-44,-28);c.lineTo(-34,36);
  c.bezierCurveTo(-31,49,31,49,34,36);c.lineTo(44,-28);c.closePath();
  paint(c,paintMetal,'#c7afff',2);
  bow(c,-34,34,0,50,34,34,'#38226896',3.1);
  bow(c,-34,33,0,49,34,33,'#f4e3ffb0',1.7);
  for(const i of [-2,-1,0,1,2]){
    const x=i*14,y=Math.abs(i)*2.1;
    const u=i*11.7;
    line(c,x,-5-y,u,30-y,'#e0cfff',7.6);
    line(c,x,-6-y,u,29-y,'#573292',7.6);
    line(c,x,-6-y,u,29-y,'#3e2d79',4.6);
  }
  oval(c,0,-26,45,17,'#4b398a');
  oval(c,0,-29,45,17,gradient(c,0,-46,0,-11,'#f9eeff','#c6bdff','#8371dc'),'#e9d8ff',2.2);
  oval(c,0,-29,38,11.4,gradient(c,-12,-39,0,-15,'#20153e','#493481','#6a57b9'),'#f7eeff',1.8);
  bow(c,-38,-34,-29,-43,-5,-43,'#fffde3',2.6);
}
export function drawBin(c,x,y,size){
  c.save();c.translate(x,y);c.scale(size/100,size/100);
  stamp(c,'bin',100,100,bin);
  c.restore();
}
