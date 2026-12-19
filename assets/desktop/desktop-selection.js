const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const centre = rect => ({x:rect.left + rect.width / 2, y:rect.top + rect.height / 2});
const translate = (x,y) => 'translate3d('+x+'px,'+y+'px,0)';
const keyOf = icon => icon.dataset.file || icon.dataset.folder;

// Render only the artwork in a pointer-transparent plane above window stacks.
// Originals stay at their saved positions until a legitimate desktop drop.
function lift(items, boxes, start, touch) {
  const root = document.createElement('div');
  root.className = 'shortcut-flight';
  root.setAttribute('aria-hidden','true');
  const pieces = items.map((icon,index)=>{
    const part = document.createElement('span');
    const art = icon.firstElementChild.cloneNode(true);
    const anchor = centre(boxes.get(icon));
    const dx = anchor.x - start.x, dy = anchor.y - start.y - (touch ? 47 : 9);
    part.className = 'shortcut-cargo';
    part.style.setProperty('--spread',translate(dx,dy));
    part.style.setProperty('--fold',translate(index * 9,-53-index * 5)+' rotate('+(index*10-7)+'deg) scale(.74)');
    part.style.zIndex = String(items.length-index);
    art.classList.add('carried-art');
    part.append(art);
    const label = document.createElement('span');
    label.className = 'shortcut-caption';
    label.textContent = icon.querySelector('.filename').textContent;
    part.append(label);
    if(index===0 && items.length>1){
      const count = document.createElement('span');
      count.className = 'shortcut-count';
      count.textContent = String(items.length);
      part.append(count);
    }
    root.append(part);
    return part;
  });
  document.body.append(root);
  document.body.setAttribute('data-shortcut-carry','');
  items.forEach(el=>el.classList.add('moving'));
  return {
    move(x,y,armed){
      root.style.transform = translate(x,y);
      root.toggleAttribute('data-armed',armed);
    },
    finish(bin,landed,returnHome){
      const binRect = bin.getBoundingClientRect();
      document.body.removeAttribute('data-shortcut-carry');
      bin.removeAttribute('data-drop-target');
      items.forEach(el=>el.classList.remove('moving'));
      if(reducedMotion.matches || (!landed && !returnHome)){
        root.remove();
        return;
      }
      const target = centre(binRect), origin = root.getBoundingClientRect();
      const poses = pieces.map(el=>getComputedStyle(el).transform);
      root.setAttribute('data-settling','');
      const animated = landed ? pieces.slice(0,3) : pieces;
      const animations = animated.map((el,i)=>{
        const home = centre(boxes.get(items[i]));
        const x = (landed ? target.x : home.x)-origin.x;
        const y = (landed ? target.y : home.y-9)-origin.y;
        const frames = landed ? [
          {transform:poses[i],opacity:1},
          {transform:translate(x-6+i*5,y-42)+' rotate(-16deg) scale(.68)',opacity:1,offset:.36},
          {transform:translate(x+3,y-17)+' rotate(9deg) scale(.41)',opacity:1,offset:.72},
          {transform:translate(x,y+3)+' scale(.08)',opacity:0}
        ] : [{transform:poses[i],opacity:1},{transform:translate(x,y),opacity:0}];
        return el.animate(frames,{
          duration:landed?285:190,delay:landed?Math.min(i*46,100):0,
          easing:'cubic-bezier(.3,.02,.22,1)',fill:'both'
        }).finished;
      });
      if(landed){
        bin.querySelector('.bin-art').animate([
          {transform:'scale(1.13)'},
          {transform:'scale(1.13,.82) translateY(3px)',offset:.42},
          {transform:'scale(.96,1.08) translateY(-2px)',offset:.68},
          {transform:'scale(1)'}
        ],{duration:380,easing:'ease-out'});
      }
      Promise.allSettled(animations).then(()=>root.remove());
    }
  };
}

// A captured pointer can emit its click after Escape, or after the target
// shortcut was replaced. Do not consume a later tap or a keyboard click.
function suppressClick() {
  const guard = new AbortController();
  const options = {capture:true,signal:guard.signal};
  window.addEventListener('pointerdown',()=>guard.abort(),options);
  window.addEventListener('click',e=>{
    guard.abort();
    if(e.detail){e.preventDefault();e.stopImmediatePropagation();}
  },options);
  setTimeout(()=>guard.abort(),1000);
}

export function enableDesktopSelection(stage, onDrop) {
  const workspace = stage.closest('.workspace');
  const bin = document.querySelector('.dock .trash-button');
  const feedback = document.querySelector('#feedback');
  const select = (el,selected)=>el.classList.toggle('selected',selected);
  const icons = ()=>[...stage.querySelectorAll('.object')];
  let gesture;
  function discard(chosen,event,keyboard=false){
    const first = keyOf(chosen[0]);
    const undo = onDrop(chosen,event,true);
    if(typeof undo!=='function')return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'shortcut-undo';
    button.textContent = 'Отменить';
    button.addEventListener('click',()=>{
      button.remove();
      undo();
      const returned = icons().find(el=>keyOf(el)===first);
      if(returned && (keyboard || !document.body.hasAttribute('data-pointer-input'))){
        returned.focus({preventScroll:true});
      }
    });
    feedback.append(button);
    if(keyboard)button.focus({preventScroll:true});
    setTimeout(()=>{
      if(button.isConnected && !button.matches(':focus,:hover')){
        button.remove();
      }else if(button.isConnected){
        const dismiss=()=>{if(!button.matches(':focus,:hover'))button.remove();};
        button.addEventListener('blur',dismiss);
        button.addEventListener('mouseleave',dismiss);
      }
    },6500);
  }
  window.addEventListener('keydown',e=>{
    if(e.isComposing || e.defaultPrevented)return;
    const icon = e.target.closest?.('.objects .object');
    if(gesture && e.key==='Escape'){
      e.preventDefault();e.stopPropagation();
      gesture.cancel();
      return;
    }
    if(gesture || e.altKey || e.repeat)return;
    const command=e.ctrlKey || e.metaKey;
    if(command && !e.shiftKey && e.code==='KeyZ' &&
       (icon || e.target===document.body || feedback.contains(e.target) || bin.contains(e.target))){
      const undo=feedback.querySelector('.shortcut-undo');
      if(undo){e.preventDefault();undo.click();}
    }
    if(!icon)return;
    if(command && e.code==='KeyA'){
      e.preventDefault();icons().forEach(el=>select(el,true));
    }else if((command || e.shiftKey) && e.code==='Space'){
      e.preventDefault();select(icon,!icon.classList.contains('selected'));
    }else if(e.key==='Delete' || (command && e.key==='Backspace')){
      e.preventDefault();
      const selected=icons().filter(el=>el.classList.contains('selected'));
      discard(selected.includes(icon)?selected:[icon],e,true);
    }
  },true);
  // Touch starts as a normal tap or scroll. Holding briefly before moving
  // enables a drag. A stationary long press still belongs to the action menu.
  workspace.addEventListener('touchmove',event=>{
    if(gesture?.touch && gesture.ready && event.touches.length===1 && event.cancelable)event.preventDefault();
  },{passive:false});
  workspace.addEventListener('pointerdown',event=>{
    if(gesture || event.button!==0 || !event.isPrimary)return;
    const node=event.target.closest('.object');
    const touch=event.pointerType==='touch';
    if(!node && (touch || event.target!==stage && event.target!==workspace))return;
    if(node && !stage.contains(node))return;
    const nodes=icons(), initial=new Set(nodes.filter(el=>el.classList.contains('selected')));
    const additive=event.shiftKey || event.metaKey || event.ctrlKey;
    const items=node?[node,...(initial.has(node)||additive?[...initial].filter(el=>el!==node):[])]:[];
    const canPosition=node && getComputedStyle(node).position==='absolute';
    const boxes=new Map(nodes.map(el=>[el,el.getBoundingClientRect()]));
    const bounds=stage.getBoundingClientRect();
    const start={x:event.clientX,y:event.clientY};
    const handle=node || workspace;
    const source=event.pointerId;
    const listeners=new AbortController();
    const bind=(el,type,fn)=>el.addEventListener(type,fn,{capture:true,signal:listeners.signal});
    let flight,frame,hold,moved=false;
    const owns=e=>source===e.pointerId;
    const targetAt=(x,y)=>{
      if(x<0||y<0||x>innerWidth||y>innerHeight)return false;
      const r=bin.getBoundingClientRect();
      // The mouth lifts above the Dock. Do not steal the adjacent mail button.
      return r.width>0 && x>=r.left-3 && x<=r.right+12 && y>=r.top-22 && y<=r.bottom+10 &&
        getComputedStyle(bin).visibility==='visible';
    };
    function cleanup(){
      listeners.abort();clearTimeout(hold);
      gesture=null;
      node?.classList.remove('shortcut-ready');
      frame?.remove();
      if(handle.hasPointerCapture(source))handle.releasePointerCapture(source);
    }
    function cancel(){
      if(moved){
        flight?.finish(bin,false,true);
        nodes.forEach(el=>select(el,initial.has(el)));
        suppressClick();
      }
      cleanup();
    }
    function move(e){
      if(!owns(e))return;
      const x=e.clientX,y=e.clientY;
      const dx=x-start.x,dy=y-start.y;
      if(!moved && Math.hypot(dx,dy)<(touch?9:5))return;
      if(touch && document.querySelector('.mobile-sheet[open]'))return;
      if(!gesture.ready){cancel();return;}
      if(!moved){
        moved=true;
        if(node){
          node.classList.remove('shortcut-ready');
          flight=lift(items,boxes,start,touch);
        }else{
          frame=document.createElement('div');
          frame.className='selection-rect';
          frame.setAttribute('aria-hidden','true');
          workspace.append(frame);
        }
      }
      if(frame){
        const left=Math.min(start.x,x),top=Math.min(start.y,y);
        Object.assign(frame.style,{left:left+'px',top:top+'px',width:Math.abs(dx)+'px',height:Math.abs(dy)+'px'});
        for(const [icon,rect] of boxes){
          const hit=rect.right>=left && rect.left<=left+Math.abs(dx) &&
            rect.bottom>=top && rect.top<=top+Math.abs(dy);
          select(icon,hit || (additive && initial.has(icon)));
        }
      }else{
        const armed=targetAt(x,y);
        bin.toggleAttribute('data-drop-target',armed);
        flight.move(x,y,armed);
      }
    }
    function place(x,y){
      const rects=items.map(icon=>boxes.get(icon));
      const dx=Math.max(bounds.left-Math.min(...rects.map(r=>r.left)),
        Math.min(x-start.x,bounds.right-Math.max(...rects.map(r=>r.right))));
      const dy=Math.max(bounds.top-Math.min(...rects.map(r=>r.top)),
        Math.min(y-start.y,bounds.bottom-Math.max(...rects.map(r=>r.bottom))));
      for(const icon of items){
        const p=centre(boxes.get(icon));
        icon.style.setProperty('--x',(p.x-bounds.left+dx)/bounds.width*100+'%');
        icon.style.setProperty('--y',(p.y-bounds.top+dy)/bounds.height*100+'%');
      }
    }
    function drop(e){
      if(!owns(e))return;
      // A held shortcut opens its action sheet before touchend. Without this
      // guard the generated click lands on the backdrop and closes it again.
      if(moved || (node && additive) || (touch && document.querySelector('.mobile-sheet[open]')))suppressClick();
      if(!moved && node && additive)select(node,!initial.has(node));
      if(!flight){cleanup();return;}
      const x=e.clientX,y=e.clientY;
      const inBin=targetAt(x,y);
      const hit=document.elementFromPoint(x,y);
      const onDesktop=canPosition && !inBin && workspace.contains(hit);
      flight.finish(bin,inBin,!onDesktop);
      cleanup();
      if(inBin)discard(items,e);
      else if(onDesktop){
        place(x,y);
        onDrop(items,e,false);
      }
    }
    if(!additive && !initial.has(node))nodes.forEach(icon=>select(icon,false));
    gesture={cancel,touch,ready:!touch};
    if(touch)hold=setTimeout(()=>{
      gesture.ready=true;
      node.classList.add('shortcut-ready');
    },210);
    bind(window,'pointermove',move);
    bind(window,'pointerup',drop);
    bind(window,'pointercancel',e=>{if(owns(e))cancel();});
    bind(window,'lostpointercapture',e=>{if(owns(e))cancel();});
    bind(window,'blur',e=>{if(e.target===window)cancel();});
    bind(window,'resize',cancel);
    bind(window,'pagehide',cancel);
    bind(document,'visibilitychange',()=>{if(document.hidden)cancel();});
    bind(window,'pointerdown',e=>{if(!owns(e))cancel();});
    bind(window,'contextmenu',e=>{
      if(moved){e.preventDefault();e.stopPropagation();}
      else cancel();
    });
    handle.setPointerCapture(source);
  });
}
