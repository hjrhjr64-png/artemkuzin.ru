// The studio is painted once per resize. Only the toys and effects move.
export function paintRoom(ctx, width, height, floor, scale, level){
  let seed=217+level;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const W=width/scale, H=height/scale, y=floor/scale, center=W/2;
  const gradient=(top,bottom,...colors)=>{
    const g=ctx.createLinearGradient(0,top,0,bottom);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
    return g;
  };
  function rect(x,y,w,h,fill,r=0){
    ctx.fillStyle=fill;
    if(!r){ctx.fillRect(x,y,w,h);return}
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
  }
  function dot(x,y,r,fill,ry=r){
    ctx.fillStyle=fill;ctx.beginPath();ctx.ellipse(x,y,r,ry,0,0,Math.PI*2);ctx.fill();
  }
  function glow(x,y,r,color){
    const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent');
    dot(x,y,r,g);
  }
  function poly(points,fill){
    ctx.beginPath();
    for(let i=0;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
    ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  }
  function stroke(points,color,w){
    ctx.beginPath();
    for(let i=0;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
    ctx.strokeStyle=color;ctx.lineWidth=w;ctx.lineCap='round';ctx.stroke();
  }
  ctx.save();
  ctx.scale(scale,scale);
  const chapter=Math.floor(level/6);
  const sky=[
    ['#101037','#302263','#704394','#ee849e','#ffc592'],
    ['#091637','#133568','#376bb4','#40babf','#efcd9d'],
    ['#190f3c','#562363','#b34d85','#ff9664','#ffd184']
  ][chapter];
  rect(0,0,W,H,gradient(0,y-53,...sky));
  const moonX=center+110+chapter*42, moonY=Math.max(110,y*.30);
  glow(moonX,moonY,198,'#ffb6955a');
  for(let i=0;i<W*y/2650;i++){
    const x=rand()*W,b=rand()*y*.69;
    const r=rand()**3*1.25+.4;
    dot(x,b,r,'#fff2e4a6');
    if(i%13===3){
      const size=r*5;
      poly([x-size,b,x-1,b-1,x,b-size*1.5,x+1,b-1,x+size,b,x+1,b+1,x,b+size*1.5,x-1,b+1],'#ffefe9bb');
    }
  }
  const m=Math.min(68,Math.max(37,y*.084));
  glow(moonX,moonY,2.1*m,'#ffda9d8c');
  dot(moonX,moonY,m,gradient(moonY-m,moonY+m,'#fffdf1','#ffd797'));
  for(const [x,b,r] of [[-.5,.2,.17],[-.28,.53,.08],[.43,-.23,.22],[.25,-.53,.1]])dot(moonX+x*m,moonY+b*m,m*r,'#efac803a');
  for(let i=0;i<12;i++){
    const x=W*rand(), b=.24*y+rand()*y*.38;
    dot(x,b,50+rand()*85,'#fdb1ba1a',2+rand()*5);
    dot(x-64,b+12,68,'#ffc6aa17',2.4);
  }
  for(const [z,color] of ['#74458770','#473569bb','#24214df0','#171939'].entries()){
    const bottom=y-35;
    for(let x=-32;x<W;){
      const w=20+rand()*(26+z*11);
      const h=65+(3-z)*26+rand()*(130-z*17);
      const top=bottom-h;
      rect(x,top,w+1,h,color);
      if(rand()>.36){
        rect(x+w*.16,top-10,w*.48,11,color);
        if(w>41){
          rect(x+w*.28,top-44,2,38,color);
          dot(x+w*.28+1,top-44,1.8,'#ffab92');
        }
      }
      for(let j=top+9;j<bottom;j+=10){
        for(let l=x+6;l<x+w-5;l+=9){
          const c=rand();
          if(c>.77)rect(l,j,4,5,c>.92?'#ffd7908c':c>.82?'#ed9bb05c':'#bcbaff52',.8);
        }
      }
      x+=w+rand()*6;
    }
  }
  // Lit windows and reflections behind the play area.
  rect(0,y-260,W,260,gradient(y-260,y,'#13143000','#16143182','#12132ad6'));
  for(let i=0;i<95;i++){
    const x=W*rand(),b=y-54-rand()*64;
    glow(x,b,rand()*12+5,rand()>.5?'#ff8c5640':'#b796fc44');
  }
  for(const x of [center-441,center+452]){
    rect(x,0,16,y-46,'#1415339c');
    rect(x+15,0,1.6,y-46,'#dd9bdb45');
  }
  rect(0,y-56,W,29,gradient(y-56,y-28,'#865978','#26203e','#191531'));
  rect(0,y-55,W,2,'#daa09566');
  // Articulated drawing lamp. Its light falls on the pencils.
  ctx.save();
  ctx.translate(Math.min(0,center-500),0);
  const ly=y>650?y*.46:Math.max(114,y*.27),lx=107;
  const arm=[-21,ly+120,16,ly+36,80,ly-24,111,ly+10];
  stroke(arm,'#110f2b',18);stroke(arm,'#47406b',11);stroke(arm,'#a69ac9',2);
  for(const [x,b] of [[16,ly+36],[80,ly-24]]){
    dot(x,b,15,'#2a2340');dot(x,b,10,'#4e4875');dot(x,b,6,'#ce8665');
  }
  const beam=gradient(ly+24,y,'#ffe9a386','#ffc47723','#ffc96300');
  poly([lx-24,ly+63,lx+79,ly+17,lx+296,y,0,y],beam);
  glow(lx+23,ly+52,115,'#ffd47a83');
  ctx.translate(lx+10,ly+17);ctx.rotate(-.43);
  rect(-19,-24,38,33,gradient(-25,7,'#ef9352','#ac4253'),7);
  poly([-22,-9,22,-9,58,27,-58,27],gradient(-12,33,'#fa955b','#ffca62','#c45c45'));
  stroke([-55,25,55,25],'#ffbf68',8);
  dot(0,27,57,'#fff6b8',8);
  dot(1,28,21,'#fff9ec',13);
  ctx.restore();
  // The desk edge sits below the physics floor so the props have contact shadows.
  const desk=gradient(y-38,y+24,'#674359','#ae6854','#a9573f','#673346');
  rect(0,y-38,W,62,desk);
  const light=ctx.createLinearGradient(0,y,Math.min(W,950),y);
  ['#ffd286a1','#fbac5033','#37144740','#45245280'].forEach((v,i)=>light.addColorStop(i/3,v));
  rect(0,y-38,W,62,light);
  for(let i=0;i<80;i++){
    const b=y-36+rand()*57,x=rand()*W;
    stroke([x,b,x+rand()*130,b],i%2?'#ffd35b24':'#49172b2b',rand()*2);
  }
  rect(0,y+19,W,6,gradient(y+19,y+25,'#f8a863','#9b4f4f','#452343'));
  rect(0,y+25,W,H-y,gradient(y+25,H,'#382039','#21172f','#151327'));
  for(let i=0;i<24;i++)rect(rand()*W,y+29+rand()*120,36+rand()*155,1,'#ff968211');
  // Sketchbooks and a succulent on the window sill, always behind the blocks.
  const edge=W;
  for(let i=0;i<3;i++){
    const b=y-48-i*20, x=edge-95+rand()*22;
    rect(x,b,108,19,['#403763','#744168','#27606c'][i],5);
    rect(x+6,b+3,101,12,'#ba9b9e',2);
    rect(x+12,b+7,96,1,'#50396480');
  }
  const px=edge-26,py=y-155;
  for(let i=-3;i<=3;i++){
    ctx.save();ctx.translate(px,py+5);ctx.rotate(i*.39);ctx.fillStyle=i%2?'#287179':'#419595';
    ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(-26,-23,0,-80+Math.abs(i)*10);ctx.quadraticCurveTo(22,-30,0,0);ctx.fill();
    stroke([0,-4,0,-46],'#8cf1cf33',2);ctx.restore();
  }
  poly([px-37,py,px+37,py,px+26,py+67,px-27,py+67],gradient(py,py+68,'#ba5465','#874054','#382c4b'));
  rect(px-41,py-4,82,12,'#d16d70',4);
  rect(0,0,W,Math.min(126,H*.36),gradient(0,Math.min(126,H*.36),'#0c0b27bc','#0c0b2700'));
  ctx.restore();
}
