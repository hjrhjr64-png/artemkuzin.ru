import {toolbarIcon} from '../toolbar-icons.js';

export const touchLayout=matchMedia('(pointer:coarse), (max-width:680px)');
const reduce=matchMedia('(prefers-reduced-motion:reduce)');

// Retire floating desktop panels immediately for keyboard and pointer input.
export function dismissPopover(panel){
  if (reduce.matches || !panel.isConnected) {panel.remove();return}
  panel.inert=true;
  panel.setAttribute('aria-hidden','true');
  panel.style.pointerEvents='none';
  const style=getComputedStyle(panel);
  const exit=panel.animate([
    {opacity:style.opacity,transform:style.transform},
    {opacity:0,transform:'translateY(-3px) scale(.99)'}
  ],{duration:130,easing:'ease-out'});
  exit.onfinish=exit.oncancel=()=>panel.remove();
}

// Keep each sheet in its app's DOM for delegated events and inherited tokens.
// The native top layer escapes window clipping and makes lower layers inert.
function fitSheet(sheet){
  const view=window.visualViewport;
  const height=view?.height || innerHeight;
  sheet.style.setProperty('--sheet-height',height+'px');
  sheet.style.setProperty('--sheet-bottom',Math.max(0,innerHeight-height-(view?.offsetTop||0))+'px');
  sheet.toggleAttribute('data-short',height<440);
  sheet.toggleAttribute('data-low',height<255);
}
function fitSheets(){
  document.querySelectorAll('dialog.st-sheet[open]').forEach(fitSheet);
}
window.visualViewport?.addEventListener('resize',fitSheets);
window.visualViewport?.addEventListener('scroll',fitSheets);

export function studioSheet(parent,title,content,dismiss){
  if(!touchLayout.matches)return null;
  const sheet=document.createElement('dialog');
  sheet.className='mobile-sheet st-sheet';
  // The dialog top layer handles overlap. Leave the underlying sheet at its natural size.
  if(parent.closest('.st-app').querySelector('.st-sheet[open]'))sheet.classList.add('sheet-child');
  sheet.setAttribute('aria-label',title);
  sheet.innerHTML='<header class="st-head"><h3></h3><button type="button" class="sheet-close" aria-label="Закрыть"></button></header>';
  const header=sheet.firstElementChild, close=header.querySelector('button');
  header.firstElementChild.textContent=title;
  close.append(toolbarIcon('close'));
  let motion;
  const hidden='translateY(100%)';
  function slide(from,to,duration){
    motion?.cancel();
    motion=sheet.animate([{transform:from},{transform:to}],{
      duration,easing:'cubic-bezier(.22,.72,.22,1)'
    });
    return motion;
  }
  // Direct commands still run in the original tap (clipboard, file picker).
  // Only a request to dismiss waits for the sheet to finish sliding out.
  function leave(){
    if(sheet.hasAttribute('data-leaving'))return;
    if(reduce.matches)return dismiss();
    sheet.dataset.leaving='';
    const exit=slide(getComputedStyle(sheet).transform,hidden,190);
    exit.onfinish=()=>{if(sheet.open && sheet.isConnected)dismiss()};
  }
  close.onclick=leave;
  sheet.oncancel=event=>{event.preventDefault();leave()};
  sheet.onkeydown=event=>{
    event.stopPropagation();
    if(event.defaultPrevented || event.isComposing)return;
    if(sheet.hasAttribute('data-leaving')){event.preventDefault();return}
    if(event.key==='Tab')cycleFocus(event);
    if(event.key==='Escape'){event.preventDefault();leave()}
  };
  let outside=false,start;
  sheet.onpointerdown=e=>{outside=e.target===sheet};
  sheet.onclick=e=>{
    if(!outside || e.target!==sheet)return;
    const r=sheet.getBoundingClientRect();
    if(e.clientY<r.top || e.clientY>r.bottom || e.clientX<r.left || e.clientX>r.right)leave();
  };
  // Only the handle and title drag. Inputs and long lists keep native scrolling.
  header.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0 || e.target.closest('button'))return;
    header.setPointerCapture(e.pointerId);
    start=e.clientY;
  };
  header.onpointermove=e=>{
    if(start===undefined || !header.hasPointerCapture(e.pointerId))return;
    sheet.style.transform='translateY('+Math.max(0,e.clientY-start)+'px)';
  };
  header.onpointerup=header.onpointercancel=e=>{
    if(start===undefined)return;
    const distance=e.clientY-start;
    start=undefined;
    if(e.type==='pointerup' && distance>Math.min(95,sheet.clientHeight*.32)){
      leave();
    }else if(!reduce.matches && distance>0){
      slide(getComputedStyle(sheet).transform,'translateY(0)',165);
    }
    sheet.style.removeProperty('transform');
  };
  sheet.append(content);
  // Only the scrollable body changes height when the keyboard appears.
  const end=content.querySelector(':scope > .ft-end');
  if(end){
    end.classList.add('st-sheet-actions');
    sheet.append(end);
  }
  const actions=content.querySelector(':scope > :is(.pal-photo-actions,.pal-collage-actions) > .pal-dialog-actions');
  if(actions)content.append(actions);
  parent.append(sheet);
  fitSheet(sheet);
  sheet.showModal();
  if(!reduce.matches)slide(hidden,'translateY(0)',255);
  return sheet;
}

// These controls belong to an app, not the desktop. In particular, do not set
// data-action here: those actions are routed to the enclosing desktop window.
function light(color, label, action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = color;
  button.title = label;
  button.setAttribute('aria-label', label);
  button.onclick = action;
  return button;
}

function cycleFocus(event) {
  const fields = [...event.currentTarget.querySelectorAll(
    'button,input,textarea,select,summary,a[href],[tabindex],[contenteditable=true]'
  )].filter(el=>el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert]') && el.getClientRects().length);
  // Mobile WebKit can skip every button in an action-only sheet.
  if(event.currentTarget.matches('.st-sheet')){
    const visible=fields.filter(el=>getComputedStyle(el).visibility==='visible');
    const index=visible.indexOf(event.target);
    if(!visible.length)return;
    const target=event.shiftKey ? visible[index-1] || visible.at(-1) : visible[index+1] || visible[0];
    event.preventDefault();
    target.focus();
    return;
  }
  const first = fields[0], last = fields.at(-1);
  if (event.target === event.currentTarget || event.target === (event.shiftKey ? first : last)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}

export function studioWindow(shade, main, title, content, wide, dismiss) {
  const typing = shade.classList.contains('ty-shade');
  const inside = document.createElement('div');
  inside.className = typing?'ty-inside':'st-content';
  inside.innerHTML = content;
  if(!shade.querySelector('.st-sheet[open]'))shade.replaceChildren();
  shade.hidden = false;
  main.inert = true;
  const sheet = studioSheet(shade,title,inside,dismiss);
  if(sheet)return sheet;
  const dialog = document.createElement('section');
  dialog.className = 'st-modal'+(wide?' st-wide':'');
  // A click on a non-interactive area must keep Escape inside this panel.
  dialog.tabIndex = -1;
  dialog.setAttribute('role','dialog');
  dialog.setAttribute('aria-label',title);
  dialog.innerHTML = '<div class="st-head'+(typing?' ty-heading':'')+'">'+
    '<div class="lights"></div><h3></h3></div>';
  dialog.append(inside);
  const bar = dialog.firstElementChild;
  bar.querySelector('h3').textContent = title;
  const zoom = light('green','Развернуть',()=>{
    const full = dialog.classList.toggle('st-zoomed');
    zoom.setAttribute('aria-pressed',String(full));
    zoom.title = full?'Вернуть обычный размер':'Развернуть';
    zoom.setAttribute('aria-label',zoom.title);
  });
  zoom.setAttribute('aria-pressed','false');
  bar.ondblclick = e=>{if(!e.target.closest('button'))zoom.click()};
  const minimize = light('yellow','Свернуть',()=>{
    // Keep the original DOM, including input, selection, scroll and zoom.
    const restore = light('st-return','Восстановить «'+title+'»',()=>{
      main.inert = true;
      restore.remove();
      shade.hidden = false;
      (dialog.querySelector('[data-start]') || minimize).focus({preventScroll:true});
    });
    restore.textContent = title;
    shade.hidden = true;
    main.inert = false;
    shade.after(restore);
    restore.focus({preventScroll:true});
  });
  bar.querySelector('.lights').append(light('red','Закрыть',dismiss), minimize, zoom);
  dialog.onkeydown = event=>{
    if(event.defaultPrevented || event.isComposing)return;
    if(event.key==='Tab')cycleFocus(event);
    if(event.key==='Escape'){
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    }
  };
  shade.append(dialog);
  return dialog;
}
