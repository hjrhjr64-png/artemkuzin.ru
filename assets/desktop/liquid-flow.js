const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const solid = matchMedia('(prefers-reduced-transparency:reduce), (prefers-contrast:more), (forced-colors:active)');
const mix = (a,b,t) => a + (b-a)*t;

// The Dashboard selection first reaches the far edge, then the trailing edge
// catches up and settles. Each keyframe describes the two edges independently.
const tabTravel = [
  [0,0,0], [45,.016,0], [90,.125,0], [135,.422,0], [180,1,0],
  [208,1,.42], [240,1,.80], [275,1,1.05], [320,1,1.15],
  [350,1,1.135], [390,1,1.08], [445,1,1], [505,1,.981], [565,1,.990], [640,1,1]
];
export function connectTabs(host, target='[role=tab][aria-selected=true]') {
  const thumb=document.createElement('span');
  thumb.className='dashboard-thumb';
  thumb.setAttribute('aria-hidden','true');
  host.prepend(thumb);
  let flight=null, destination='', visible=false;
  function place(immediate=false) {
    const tab=host.querySelector(target);
    if (!tab || host.hidden || !tab.offsetWidth || solid.matches) {
      flight?.cancel(); flight=null; visible=false; destination=''; if(!thumb.hidden)thumb.hidden=true;
      delete host.dataset.dashboardReady;
      return;
    }
    if(thumb.parentNode!==host)host.prepend(thumb);
    const left=tab.offsetLeft, width=tab.offsetWidth, right=left+width;
    const key=left+'/'+width;
    if (key===destination && !immediate) return;
    const current=getComputedStyle(thumb);
    const origin=current.transform==='none'?left:new DOMMatrixReadOnly(current.transform).m41;
    const end=origin+(parseFloat(current.width)||width);
    flight?.cancel(); flight=null;
    if(thumb.hidden)thumb.hidden=false; host.dataset.dashboardReady='';
    thumb.style.width=width+'px'; thumb.style.transform='translateX('+left+'px)';
    if (visible && !immediate && !reduced.matches && key!==destination) {
      const forward=left>=origin;
      const frames=tabTravel.map(([ms,lead,tail])=>{
        const x=mix(origin,left,forward?tail:lead), edge=mix(end,right,forward?lead:tail);
        return {offset:ms/640,transform:'translateX('+x+'px)',width:Math.max(width*.72,edge-x)+'px'};
      });
      flight=thumb.animate(frames,{duration:640,easing:'linear'});
    }
    destination=key; visible=true;
  }
  const changes=new MutationObserver(()=>place());
  changes.observe(host,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-selected','hidden']});
  const refresh=()=>place(true);
  const sizes=new ResizeObserver(refresh);
  sizes.observe(host);
  reduced.addEventListener('change',refresh); solid.addEventListener('change',refresh);
  place(true);
  return () => {
    flight?.cancel();
    sizes.disconnect(); changes.disconnect();
    reduced.removeEventListener('change',refresh); solid.removeEventListener('change',refresh);
  };
}

// Shared by the Works folder and tabbed examples in the case reader.
export function connectCaseTabs(tabs, select) {
  const events=new AbortController();
  const disconnect=connectTabs(tabs);
  tabs.addEventListener('click',event=>{
    const tab=event.target.closest('[role=tab]');
    if (!tab) return;
    select(tab);
    tab.focus({preventScroll:true});
  },{signal:events.signal});
  tabs.addEventListener('keydown',event=>{
    const buttons=[...tabs.querySelectorAll('[role=tab]')],i=buttons.indexOf(event.target);
    const at={ArrowLeft:(i+buttons.length-1)%buttons.length,ArrowRight:(i+1)%buttons.length,Home:0,End:buttons.length-1}[event.key];
    if(at!==undefined){event.preventDefault();buttons[at].click();}
  },{signal:events.signal});
  return ()=>{ events.abort(); disconnect(); };
}
