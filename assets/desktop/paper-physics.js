// The physics uses pixel coordinates, positive y down, angles in radians internally.
// Level helpers place parts by the height of their lower edge above the desk.
const FLOOR=470, GRAVITY=980, RADIUS=22;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const wood='wood',glass='glass',book='book';
const block=(material,x,base,w,h)=>({kind:'block',material,x,y:FLOOR-base-h/2,w,h});
const note=(x,base)=>({kind:'target',material:wood,x,y:FLOOR-base-28,w:56,h:56});
function arch(x,base,span,height,legs=wood,lintel=wood){
  const offset=(span-20)/2;
  return [
    block(legs,x-offset,base,20,height-20),block(legs,x+offset,base,20,height-20),
    block(lintel,x,base+height-20,span+22,20)
  ];
}
function level(name,shots,par,wind,...pieces){
  const parts=pieces.flat();
  return {name,shots,par,wind,parts,targets:parts.filter(p=>p.kind==='target').length};
}
export const levels=[
  level('Первый бросок',3,1,0,
    block(book,732,0,180,24),arch(732,24,128,110,glass),note(732,134)),
  level('Хрупкий этаж',3,1,0,
    arch(708,0,156,104,glass,book),note(708,0),
    arch(708,104,104,102,wood,glass),note(708,206)),
  level('Два берега',2,1,0,
    arch(566,0,118,86,wood,glass),note(566,86),
    block(book,825,0,182,32),arch(825,32,144,152,glass),note(825,184)),
  level('Под мостом',2,1,0,
    block(book,565,0,120,62),block(book,842,0,120,62),
    block(wood,595,62,24,50),block(glass,810,62,24,50),
    block(wood,703,112,278,20),note(701,0),
    block(glass,776,132,34,72),block(book,770,204,112,26),note(770,230)),
  level('Длинная полка',2,1,0,
    arch(591,0,154,111,glass),note(591,0),
    arch(813,0,154,111,wood),note(813,0),
    block(book,702,111,348,30),note(702,141)),
  level('На весу',2,1,0,
    block(book,627,0,188,28),block(wood,642,28,34,112),
    block(wood,651,140,246,20),note(568,160),note(737,160),
    block(book,807,0,56,124),
    block(wood,900,0,40,73),block(book,900,73,91,24),note(900,97)),
  level('Три окна',2,1,0,
    block(book,558,0,90,93),
    arch(726,0,196,94,wood,book),note(726,0),
    arch(726,94,158,92,glass),note(726,94),
    arch(726,186,118,94,glass,book),note(726,280)),
  level('Пирамида',2,1,0,
    arch(590,0,145,103,glass),note(590,0),
    arch(816,0,160,103,wood),note(816,0),
    block(book,700,0,36,103),
    block(wood,705,103,334,20),
    arch(705,123,159,106,glass,book),note(705,229)),
  level('За ширмой',2,1,0,
    block(wood,511,0,20,190),
    arch(633,0,138,106,glass,book),note(633,106),
    block(book,735,0,38,172),
    arch(850,0,138,99,wood),note(850,0),
    arch(850,99,98,137,glass),note(850,236)),
  level('Верхний ярус',3,2,0,
    arch(575,0,129,130,wood,glass),note(575,0),
    arch(825,0,177,99,glass),note(825,0),
    block(book,825,99,156,31),block(book,687,0,56,122),
    block(wood,699,130,350,20),note(602,150),
    arch(787,150,119,124,glass,book),note(787,274)),
  level('Книжный лабиринт',3,2,0,
    block(book,592,0,174,28),
    arch(592,28,121,101,glass),note(592,28),
    arch(592,129,104,97,wood,book),note(592,226),
    block(book,706,0,48,152),
    arch(841,0,180,108,glass,book),note(841,0),
    block(wood,847,108,34,125),block(wood,847,233,163,20),note(839,253)),
  level('Ночная смена',3,2,0,
    arch(579,0,143,98,wood),note(579,0),
    arch(837,0,164,98,glass),note(837,0),
    block(wood,705,0,32,98),block(book,708,98,359,30),
    arch(600,128,125,94,glass),note(600,222),
    arch(821,128,125,94,wood),note(821,222),
    block(glass,710,128,24,152),block(wood,710,280,140,20),note(710,300)),
  level('Сквозняк',3,2,75,
    arch(562,0,138,116,glass,book),note(562,0),note(562,116),
    block(book,688,0,80,209),
    arch(833,0,174,112,wood,glass),note(833,0),
    arch(833,112,117,129,wood,book),note(833,241)),
  level('Под парусом',3,2,-90,
    block(book,559,0,130,54),
    arch(559,54,116,128,glass),note(559,54),note(559,182),
    block(book,657,0,54,165),
    block(wood,723,0,28,117),block(wood,723,117,72,20),note(723,137),
    block(book,783,0,40,245),
    arch(879,0,123,117,wood),note(879,0),note(879,117)),
  level('Архив',3,2,105,
    arch(570,0,128,103,wood,glass),note(570,0),
    arch(570,103,111,125,glass,book),note(570,228),
    block(book,680,0,54,105),block(book,680,105,54,105),note(680,210),
    arch(832,0,192,109,glass,book),note(832,0),
    block(wood,833,109,40,157),block(wood,833,266,205,20),note(766,286),note(900,286)),
  level('Переплёт',3,2,-120,
    block(book,520,0,62,136),block(wood,660,0,38,136),note(594,0),
    block(wood,594,136,195,20),note(545,156),note(644,156),
    block(book,738,0,68,227),
    arch(862,0,143,112,wood,book),note(862,0),
    arch(862,112,119,98,glass),note(862,112),note(862,210)),
  level('Разворот',3,3,140,
    block(book,571,0,158,32),arch(571,32,144,106,glass),note(571,32),
    block(wood,571,138,30,134),block(wood,571,272,156,20),note(571,292),
    block(book,686,0,57,152),note(686,152),
    block(book,746,0,39,92),block(wood,916,0,22,92),note(845,0),
    block(wood,835,92,212,20),arch(843,112,137,91,glass,book),note(843,112),note(843,203)),
  level('Чистовой вариант',3,3,-155,
    arch(556,0,126,113,glass,book),note(556,0),note(556,113),
    block(book,652,0,42,183),block(wood,750,0,22,183),note(706,0),
    block(book,702,183,148,30),arch(702,213,119,99,glass),note(702,213),note(702,312),
    block(book,797,0,40,145),
    arch(890,0,108,96,wood,glass),note(890,0),
    arch(890,96,106,117,glass,book),note(890,213))
];

function velocity(angle,power){
  const a=clamp(angle,0,78)*Math.PI/180;
  const speed=1040*clamp(power,0,1);
  return [speed*Math.cos(a),-speed*Math.sin(a)];
}
export function trajectory(angle,power,t,wind=0){
  const [vx,vy]=velocity(angle,power);
  return {x:170+vx*t+wind*t*t/2,y:350+vy*t+GRAVITY*t*t/2};
}

// Mass per area, sliding friction, coefficient of restitution, fracture threshold.
const materials={
  wood:  {rho:.00120,mu:.62,bounce:.10,strength:560},
  glass: {rho:.00088,mu:.38,bounce:.17,strength:170},
  book:  {rho:.00250,mu:.83,bounce:.035,strength:1050},
  target:{rho:.00070,mu:.75,bounce:.06,strength:116},
  ball:  {rho:0,mu:.40,bounce:.33,strength:Infinity}
};
function shape(part,id){
  const properties=materials[part.kind==='block'?part.material:part.kind];
  const ball=part.kind==='ball',mass=ball?4.8:part.w*part.h*properties.rho;
  const inertia=ball?mass*RADIUS*RADIUS/2:mass*(part.w*part.w+part.h*part.h)/12;
  const body={
    ...part,id,angle:0,vx:0,vy:0,omega:0,
    im:1/mass,ii:1/inertia,properties,ball,originalY:part.y,
    hw:part.w/2,hh:part.h/2,dead:false
  };
  bounds(body);
  return body;
}
const floor={
  x:0,y:FLOOR,vx:0,vy:0,omega:0,im:0,ii:0,properties:{mu:.78,bounce:.075}
};
function bounds(b){
  const c=Math.cos(b.angle),s=Math.sin(b.angle);
  b.c=c;b.s=s;
  b.rx=b.ball?RADIUS:Math.abs(c)*b.hw+Math.abs(s)*b.hh;
  b.ry=b.ball?RADIUS:Math.abs(s)*b.hw+Math.abs(c)*b.hh;
}
function vertex(set,nx,ny,x,y,depth){
  if(depth<-.025)return;
  set.push({nx,ny,x,y,depth});
}
function onDesk(b,contacts){
  if(b.y+b.ry<FLOOR-.025)return;
  if(b.ball){
    vertex(contacts,0,1,b.x,FLOOR,b.y+RADIUS-FLOOR);
    return;
  }
  for(const a of [-b.hw,b.hw])for(const d of [-b.hh,b.hh]){
    const y=b.y+a*b.s+d*b.c;
    vertex(contacts,0,1,b.x+a*b.c-d*b.s,FLOOR,y-FLOOR);
  }
}
// Sphere centre in the rectangle's local frame, then closest point in world space.
function hitCircle(box,ball,contacts,flip){
  const dx=ball.x-box.x,dy=ball.y-box.y;
  const u=box.c*dx+box.s*dy,v=-box.s*dx+box.c*dy;
  const x=clamp(u,-box.hw,box.hw),y=clamp(v,-box.hh,box.hh);
  let nx=u-x,ny=v-y;
  const dist=Math.hypot(nx,ny);
  if(dist>RADIUS)return;
  if(dist>1e-8){nx/=dist;ny/=dist}
  else if(box.hw-Math.abs(u)<box.hh-Math.abs(v)){nx=u<0?-1:1;ny=0}
  else{nx=0;ny=v<0?-1:1}
  vertex(contacts,flip*(box.c*nx-box.s*ny),flip*(box.s*nx+box.c*ny),
    box.x+box.c*x-box.s*y,box.y+box.s*x+box.c*y,RADIUS-dist);
}

// SAT on the four face axes. Clip the incident edge against both sides of the
// reference edge so that a balanced stack has two separated points of support.
function hitBoxes(a,b,contacts){
  const dx=b.x-a.x,dy=b.y-a.y;
  let min=Infinity,ref,nx,ny,extent,side;
  for(let i=0;i<4;i++){
    const r=i<2?a:b,other=r===a?b:a;
    let x=i%2?-r.s:r.c,y=i%2?r.c:r.s;
    const dist=x*dx+y*dy;
    const len=i%2?r.hh:r.hw;
    const overlap=len+Math.abs(x*other.c+y*other.s)*other.hw+
      Math.abs(y*other.c-x*other.s)*other.hh-Math.abs(dist);
    if(overlap<-.025)return;
    if(overlap<min-.001){
      if((dist<0)===(r===a)){x=-x;y=-y}
      nx=x;ny=y;ref=r;min=overlap;
      extent=len;side=i%2?r.hw:r.hh;
    }
  }
  const other=ref===a?b:a;
  const cosine=nx*other.c+ny*other.s,sine=ny*other.c-nx*other.s;
  const vertical=Math.abs(cosine)>Math.abs(sine);
  const sign=(vertical?cosine:sine)>0?-1:1;
  const ix=sign*(vertical?other.c:-other.s),iy=sign*(vertical?other.s:other.c);
  const length=vertical?other.hw:other.hh,span=vertical?other.hh:other.hw;
  const x=other.x+ix*length,y=other.y+iy*length;
  const offset=-(x-ref.x)*ny+(y-ref.y)*nx;
  const slope=ix*nx+iy*ny;
  const s1=(-side-offset)/slope,s2=(side-offset)/slope;
  const lo=Math.max(-span,Math.min(s1,s2)),hi=Math.min(span,Math.max(s1,s2));
  if(lo>hi)return;
  const direction=ref===a?1:-1;
  function place(t){
    const u=x-iy*t,v=y+ix*t;
    const depth=extent-(u-ref.x)*nx-(v-ref.y)*ny;
    vertex(contacts,direction*nx,direction*ny,u+nx*depth*.5,v+ny*depth*.5,depth);
  }
  place(lo);
  if(hi-lo>.1)place(hi);
}
function contact(a,b,p,dt){
  const ax=p.x-a.x,ay=p.y-a.y,bx=p.x-b.x,by=p.y-b.y;
  const nx=p.nx,ny=p.ny;
  const an=ax*ny-ay*nx,bn=bx*ny-by*nx;
  const at=ax*nx+ay*ny,bt=bx*nx+by*ny;
  const speed=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny+a.omega*an-b.omega*bn;
  const inv=a.im+b.im;
  const bounce=Math.max(a.properties.bounce,b.properties.bounce);
  return {a,b,nx,ny,an,bn,at,bt,speed,
    massN:1/(inv+a.ii*an*an+b.ii*bn*bn),massT:1/(inv+a.ii*at*at+b.ii*bt*bt),
    normal:0,tangent:0,friction:Math.sqrt(a.properties.mu*b.properties.mu),
    bias:Math.max(0,p.depth-.12)*.17/dt+(speed>67?speed*bounce:0)};
}
// Accumulated impulses keep friction bounded by the contact force. Angular
// terms transfer momentum to the corners rather than through part centres.
function solve(p){
  const {a,b,nx,ny,an,bn,at,bt}=p;
  const closing=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny+a.omega*an-b.omega*bn;
  const next=Math.max(0,p.normal+(closing+p.bias)*p.massN);
  const j=next-p.normal;
  p.normal=next;
  a.vx-=nx*j*a.im;a.vy-=ny*j*a.im;a.omega-=an*j*a.ii;
  b.vx+=nx*j*b.im;b.vy+=ny*j*b.im;b.omega+=bn*j*b.ii;
  const slip=(a.vy-b.vy)*nx-(a.vx-b.vx)*ny+a.omega*at-b.omega*bt;
  const limit=p.normal*p.friction;
  const tangent=clamp(p.tangent+slip*p.massT,-limit,limit),t=tangent-p.tangent;
  p.tangent=tangent;
  a.vx+=ny*t*a.im;a.vy-=nx*t*a.im;a.omega-=at*t*a.ii;
  b.vx-=ny*t*b.im;b.vy+=nx*t*b.im;b.omega+=bt*t*b.ii;
}

export function createWorld(levelIndex){
  const level=levels[levelIndex];
  if(!level)throw new RangeError('Неизвестный уровень');
  let serial=0,elapsed=0,quiet=0,lastSound=-1,awake=false;
  const bodies=level.parts.map(part=>shape(part,++serial));
  const world={bodies,settled:true,launch,step};
  function launch(angle,power){
    if(!world.settled||!Number.isFinite(angle)||!Number.isFinite(power))return false;
    const ball=shape({kind:'ball',x:170,y:350,w:RADIUS*2,h:RADIUS*2},++serial);
    [ball.vx,ball.vy]=velocity(angle,power);
    ball.omega=ball.vx/115;
    bodies.push(ball);
    elapsed=quiet=0;lastSound=-1;awake=false;
    world.settled=false;
    return true;
  }
  function step(dt){
    if(world.settled||!(dt>0))return [];
    elapsed+=dt;
    const events=[],pairs=[],points=[];
    function destroy(b,speed){
      if(b.dead||b===floor)return;
      b.dead=true;
      if(!b.ball)events.push({type:b.kind==='target'?'target':'break',
        id:b.id,x:b.x,y:b.y,material:b.material,speed});
    }
    function collide(a,b){
      if(a.dead||b.dead)return;
      points.length=0;
      if(b===floor)onDesk(a,points);
      else if(a.ball||b.ball){
        if(a.ball)hitCircle(b,a,points,-1);
        else hitCircle(a,b,points,1);
      }else hitBoxes(a,b,points);
      if(!points.length)return;
      if(b!==floor&&(a.ball||b.ball))awake=true;
      if(a.ball)a.landed=true;
      if(b.ball)b.landed=true;
      const base=pairs.length;
      let speed=0,point=points[0];
      for(const p of points){
        const c=contact(a,b,p,dt);
        if(c.speed>speed){speed=c.speed;point=p}
        pairs.push(c);
      }
      function fractures(part,other){
        if(part===floor||part.ball)return false;
        if(part.kind==='target')return other.ball||speed>part.properties.strength;
        // A lightweight flying fragment is less destructive than the desk or a direct shot.
        const factor=other===floor?1:other.ball?.97:Math.min(1,1.35*part.im/(part.im+other.im));
        return speed*factor>part.properties.strength;
      }
      const lossA=fractures(a,b),lossB=fractures(b,a);
      if(lossA||lossB){
        if(lossA)destroy(a,speed);
        if(lossB)destroy(b,speed);
        pairs.length=base;
        const fragment=lossA?a:b,other=lossA?b:a;
        if(other.ball){
          const retain=fragment.kind==='target'?.75:fragment.material===glass?.77:.51;
          other.vx*=retain;other.vy*=retain;other.omega*=retain;
        }
      }else if(speed>120&&elapsed-lastSound>.07){
        const part=a.ball?b:a;
        events.push({type:'hit',x:point.x,y:point.y,material:part.material,speed});
        lastSound=elapsed;
      }
      if(b===floor&&a.ball)a.vx*=Math.exp(-2.2*dt);
    }
    // No integration drift in an untouched structure, even after repeated misses.
    for(const b of bodies){
      if(!awake&&!b.ball)continue;
      // Wind acts on the airborne paper until its first impact.
      const wind=b.ball&&!b.landed?level.wind:0;
      b.x+=b.vx*dt+wind*dt*dt/2;
      b.y+=b.vy*dt+GRAVITY*dt*dt/2;
      b.vx+=wind*dt;b.vy+=GRAVITY*dt;
      b.angle+=b.omega*dt;
      b.omega*=1-dt*(b.ball?.45:1.04);
      bounds(b);
      if(b.x+b.rx<0||b.x-b.rx>1000||b.y-b.ry>540||
        (b.kind==='target'&&(b.y-b.originalY>33||Math.abs(b.angle)>.75))){
        destroy(b,Math.hypot(b.vx,b.vy));continue;
      }
      if(b.y+b.ry>=FLOOR-.025)collide(b,floor);
    }
    for(let i=0;i<bodies.length;i++){
      const a=bodies[i];
      if(a.dead)continue;
      for(let j=i+1;j<bodies.length;j++){
        const b=bodies[j];
        if((!awake&&!b.ball&&!a.ball)||b.dead||Math.abs(a.x-b.x)>a.rx+b.rx+.025||Math.abs(a.y-b.y)>a.ry+b.ry+.025)continue;
        collide(a,b);
        if(a.dead)break;
      }
    }
    for(let i=0;i<18;i++)for(const p of pairs)if(!p.a.dead&&!p.b.dead)solve(p);
    let resting=true;
    for(let i=bodies.length-1;i>=0;i--){
      const b=bodies[i];
      if(b.dead){bodies.splice(i,1);continue}
      const speed=Math.hypot(b.vx,b.vy);
      if(b.ball)b.idle=speed<16?(b.idle||0)+dt:0;
      if(b.ball&&(b.idle>.35||(b.y>FLOOR-RADIUS-.4&&speed<16))){
        bodies.splice(i,1);continue;
      }
      if(speed>12||Math.abs(b.omega)>.15||b.ball)resting=false;
    }
    quiet=resting?quiet+dt:0;
    if(quiet>=.32||elapsed>=5.85){
      for(let i=bodies.length-1;i>=0;i--){
        const body=bodies[i];
        if(body.ball)bodies.splice(i,1);
        else body.vx=body.vy=body.omega=0;
      }
      world.settled=true;
    }
    return events;
  }
  return world;
}
