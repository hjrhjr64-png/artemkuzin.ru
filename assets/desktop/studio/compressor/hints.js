import {touchLayout} from '../studio-windows.js';
import {help} from './help-copy.js';

// Rows survive changes to the value. Rebuild descriptions only when the
// controls themselves are replaced, so every input has its own reading order.
export function hints(root, signal) {
  let current, timer, focusFrame, nextId=0;
  const records=new WeakMap();
  const on=(node,event,handler,capture=false)=>node.addEventListener(event,handler,{signal,capture});
  function hide() {
    clearTimeout(timer);
    if (!current) return;
    const {tip,label}=current;
    if (!tip.hidePopover) label.removeAttribute('title');
    else if (tip.matches(':popover-open')) tip.hidePopover();
    tip.hidden=true;
    current=null;
  }
  function show(item) {
    hide();
    const {row,tip,label}=item;
    if (touchLayout.matches || !row.isConnected || !row.offsetWidth || row.querySelector('[aria-haspopup][aria-expanded=true]')) return;
    current=item;
    if (!tip.showPopover) { label.title=tip.textContent;return; }
    tip.hidden=false;
    tip.showPopover();
    const anchor=row.getBoundingClientRect(), box=root.getBoundingClientRect();
    item.top=anchor.top;
    const w=tip.offsetWidth,h=tip.offsetHeight;
    const x=anchor.left-w-10, y=anchor.top-h-8;
    const beside=row.closest('.cm-inspector') && x>box.left;
    const left=beside ? x : anchor.left+(anchor.width-w)/2;
    const top=beside ? anchor.top+(anchor.height-h)/2 : y>=8 ? y : anchor.bottom+8;
    tip.style.left=Math.max(8,Math.min(innerWidth-w-8,left))+'px';
    tip.style.top=Math.max(8,Math.min(innerHeight-h-8,top))+'px';
  }
  function bind(scope,row,key) {
    if (!help[key]) return;
    const tip=document.createElement('span');
    tip.id='cm-tip-'+(++nextId);
    tip.className='cm-tooltip';
    tip.setAttribute('role','tooltip');
    tip.popover='manual';
    tip.hidden=true;
    tip.textContent=help[key];
    scope.append(tip);
    const targets=row.matches('button,input,summary')?[row]:row.querySelectorAll('input,button');
    for (const control of targets) {
      control.setAttribute('aria-describedby',tip.id);
      control.removeAttribute('title');
    }
    const label=row.matches('.cm-range,.cm-choice,.cm-toggle') ? row.querySelector(':scope > span')||row : row;
    row.dataset.cmHint=key;
    records.set(row,{row,tip,label});
  }
  function settings(scope) {
    hide();
    for (const row of scope.querySelectorAll('.cm-range,.cm-toggle,.cm-choice,.cm-other .st-btn,.cm-presets,.cm-dims,summary')) {
      const field=row.querySelector('input,select');
      const key=row.matches('summary')?row.parentElement.dataset.section:
        row.matches('.cm-presets')?'scale':row.matches('.cm-dims')?'dims':row.dataset.cmd||field.name;
      bind(scope,row,key);
      if (key==='dims') {
        for (const control of row.querySelectorAll('input,button')) bind(scope,control.closest('label')||control,control.name||'lock');
      }
    }
  }
  function footer(side) {
    const {format,slider}=side;
    // The enhanced select persists while the format and quality widgets change.
    if (!records.has(format)) bind(format,format,'format');
    if (records.has(format)) format.querySelector('button').removeAttribute('title');
    const range=slider.querySelector('.cm-range');
    if (range) bind(slider,range,range.querySelector('input').name);
  }
  const lookup=node=>records.get(node?.closest?.('[data-cm-hint]'));
  // The text triggers mouse help. Editing a slider or a number should stay unobstructed.
  function caption(node) {
    const item=lookup(node);
    if (item?.label.contains(node) && !node.matches('input,select')) return item;
  }
  let hovered, keyboard=false;
  on(root,'pointermove',e=>{
    if (touchLayout.matches || e.pointerType!=='mouse' || e.buttons) return;
    if (current?.tip.contains(e.target)) { clearTimeout(timer);return; }
    const item=caption(e.target);
    if (!item || hovered===item) return;
    hovered=item;
    hide();
    timer=setTimeout(()=>{ if (item.label.matches(':hover')) show(item); },350);
  });
  on(root,'pointerout',e=>{
    if (touchLayout.matches || e.pointerType!=='mouse') return;
    const item=caption(e.target);
    if (item ? item===caption(e.relatedTarget) : e.target!==current?.tip) return;
    hovered=null;
    clearTimeout(timer);
    if (current) timer=setTimeout(hide,160);
  });
  on(root,'focusin',e=>{
    const item=lookup(e.target);
    if (!touchLayout.matches && item && keyboard && e.target.matches(':focus-visible')) {
      // Let the browser finish scrolling to the focused control first.
      hide();
      focusFrame=requestAnimationFrame(()=>{
        focusFrame=requestAnimationFrame(()=>{
          if (document.activeElement===e.target) show(item);
        });
      });
    } else if (item!==current) hide();
  });
  on(root,'focusout',e=>{
    cancelAnimationFrame(focusFrame);
    if (lookup(e.target)===current) hide();
  });
  on(document,'pointerdown',e=>{
    cancelAnimationFrame(focusFrame);
    keyboard=false;
    if (!e.target.closest('.cm-tooltip')) hide();
  },true);
  on(root,'keydown',e=>{
    if (e.key==='Tab') keyboard=true;
    if (e.key==='Escape') cancelAnimationFrame(focusFrame);
    if (e.key==='Escape' && current) { e.preventDefault();e.stopPropagation();hide(); }
  },true);
  on(root,'scroll',()=>{
    // A scroll event can arrive after the pointer has reached the new label.
    if (current && current.row.getBoundingClientRect().top!==current.top) hide();
  },true);
  on(touchLayout,'change',hide);
  on(window,'resize',hide);
  on(root.closest('.os-window'),'windowfrontchange',hide);
  signal.addEventListener('abort',()=>{cancelAnimationFrame(focusFrame);hide();});
  return {settings,footer,hide};
}
