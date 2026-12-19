const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const spring=getComputedStyle(document.body).getPropertyValue('--desk-spring').trim();
const key=node=>node.dataset.file || node.dataset.folder;

export function iconPositions(stage){
  if(reduced.matches)return new Map();
  return new Map([...stage.children].map(node=>[key(node),node.getBoundingClientRect()]));
}
export function revealIcons(stage,old){
  if(reduced.matches)return;
  const icons=[...stage.children];
  const rects=icons.map(node=>node.getBoundingClientRect());
  icons.forEach((node,index)=>{
    const start=old.get(key(node));
    if(start){
      const x=start.left-rects[index].left,y=start.top-rects[index].top;
      if(x || y)node.animate([{transform:'translate('+x+'px,'+y+'px)'},{transform:'none'}],
        {duration:360,easing:spring,composite:'add'});
    }else{
      const delay=old.size?0:Math.min(index*14,140);
      node.animate([{translate:'0 8px',opacity:0},{translate:'0 0',opacity:1}],
        {duration:250,delay,easing:spring,fill:'backwards'});
      node.firstElementChild.animate([{scale:'.9'},{scale:'1'}],{duration:280,delay,easing:spring,fill:'backwards'});
    }
  });
}

const dock=document.querySelector('.dock');
let pulse;
let lastX=null,frame=0;
function renderDock(){
  frame=0;
  const icons=[...dock.querySelectorAll('button:not([hidden]),a')];
  const centers=icons.map(node=>{
    const box=node.getBoundingClientRect();
    return box.left+box.width/2;
  });
  icons.forEach((node,i)=>{
    const weight=lastX===null?0:Math.max(0,1-Math.abs(lastX-centers[i])/94);
    const icon=node.firstElementChild;
    icon.style.transform=weight?'translateY('+(-4*weight)+'px) scale('+(1+.10*weight)+')':'';
    node.style.zIndex=weight?String(Math.ceil(weight*20)):'';
  });
}
function track(x){
  lastX=x;
  if(!frame)frame=requestAnimationFrame(renderDock);
}
dock.addEventListener('pointermove',event=>{
  if(event.pointerType==='mouse' && !reduced.matches)track(event.clientX);
});
dock.addEventListener('pointerleave',()=>track(null));
dock.addEventListener('focusout',event=>{if(!dock.contains(event.relatedTarget))track(null);});
dock.addEventListener('focusin',event=>{
  if(reduced.matches || document.body.dataset.inputMode==='pointer' || !event.target.matches(':focus-visible'))return;
  const rect=event.target.getBoundingClientRect();track(rect.left+rect.width/2);
});
dock.addEventListener('click',event=>{
  const node=event.target.closest('button,a');
  if(!node || reduced.matches || node.dataset.restore)return;
  pulse?.cancel();
  pulse=node.animate([{scale:'1'}, {scale:'.91',offset:.28}, {scale:'1'}],
    {duration:210,easing:spring});
});
reduced.addEventListener('change',()=>{
  if(!reduced.matches)return;
  pulse?.cancel();
  document.querySelectorAll('.objects .object').forEach(icon=>{
    icon.getAnimations({subtree:true}).forEach(effect=>effect.cancel());
  });
  track(null);
});
