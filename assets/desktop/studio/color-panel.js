import {studioSheet,dismissPopover} from './studio-windows.js';
import {hsb,fromHSB} from './spaces.js';
import {hex,rgb,normalize} from './color.js';

function syncColor(field){
  const button=field.nextElementSibling;
  const color=field.value.toUpperCase();
  button.style.setProperty('--swatch',color);
  button.textContent=color;
  button.disabled=field.disabled;
  button.setAttribute('aria-label',field.getAttribute('aria-label')+' · '+color);
}

// Keep the source value on the form. Only the studio button can open a picker.
export function colorPanels(root,signal){
  let active;
  function open(field,trigger){
    if(active){const same=active.trigger===trigger;active.close(false);if(same)return}
    const title=field.getAttribute('aria-label'),initial=field.value;
    const body=document.createElement('div');
    body.className='st-color-panel';
    body.innerHTML='<div class="st-color-map" aria-hidden="true"><i></i></div>'+
      '<label class="st-color-hue">Тон<input type="range" min="0" max="360" step="1"></label>'+
      '<div class="st-color-values"><label>HEX<input type="text" maxlength="7" autocomplete="off" spellcheck="false"></label>'+
      ['R','G','B'].map(ch=>'<label>'+ch+'<input type="number" inputmode="numeric" min="0" max="255" required></label>').join('')+
      '</div><div class="st-color-actions"><span aria-hidden="true"></span>'+
      '<button class="st-btn" type="button">Отмена</button><button class="st-btn st-primary" type="button">Готово</button></div>';
    let [h,s,v]=hsb(initial),value=initial;
    const map=body.firstElementChild,marker=map.firstElementChild;
    const [hue,code,...channels]=body.querySelectorAll('input');
    const [cancel,apply]=body.querySelectorAll('button');
    const events=new AbortController();
    const sheet=studioSheet(root,title,body,()=>close(true));
    if(!sheet){
      root.append(body);
      body.setAttribute('role','dialog');
      body.setAttribute('aria-label',title);
      const position=()=>{
        const a=trigger.getBoundingClientRect(),box=root.getBoundingClientRect();
        const top=a.top-box.top-body.offsetHeight-8;
        body.style.top=Math.max(8,top>=8?top:Math.min(a.bottom-box.top+8,box.height-body.offsetHeight-8))+'px';
        body.style.left=Math.max(8,Math.min(a.left-box.left,box.width-body.offsetWidth-8))+'px';
      };
      position();
      const observer=new ResizeObserver(position);
      observer.observe(root);
      events.signal.addEventListener('abort',()=>observer.disconnect());
      document.addEventListener('pointerdown',e=>{
        if(!trigger.contains(e.target) && !body.contains(e.target))close(false);
      },{capture:true,signal:events.signal});
      // An earlier scroll that brought this field into view can arrive after click.
      const offset=()=>trigger.getBoundingClientRect().top-root.getBoundingClientRect().top;
      const anchor=offset();
      root.addEventListener('scroll',e=>{
        if(e.target.contains(trigger) && Math.abs(offset()-anchor)>1)close(false);
      },{capture:true,signal:events.signal});
    }
    active={trigger,close};
    trigger.setAttribute('aria-expanded','true');
    function preview(next){
      if(field.value===next.toLowerCase())return;
      field.value=next;
      syncColor(field);
      field.dispatchEvent(new Event('input',{bubbles:true}));
    }
    function close(focus,accept=false){
      if(events.signal.aborted)return;
      events.abort();
      active=null;
      if(sheet){sheet.close();sheet.remove()}
      dismissPopover(body);
      trigger.setAttribute('aria-expanded','false');
      if(!signal.aborted && field.isConnected){
        preview(accept?value:initial);
        if(accept)field.dispatchEvent(new Event('change',{bubbles:true}));
        if(focus)trigger.focus({preventScroll:true});
      }
    }
    function paint(source){
      code.removeAttribute('aria-invalid');
      apply.disabled=false;
      map.style.backgroundColor='hsl('+h+' 100% 50%)';
      marker.style.left=s+'%';
      marker.style.top=(100-v)+'%';
      hue.value=Math.round(h);
      if(source!==code)code.value=value.toUpperCase();
      rgb(value).forEach((n,i)=>{if(channels[i]!==source)channels[i].value=n});
      body.style.setProperty('--draft',value);
      if(source)preview(value);
    }
    function point(e){
      if(!map.hasPointerCapture(e.pointerId))return;
      const r=map.getBoundingClientRect();
      s=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*100;
      v=Math.max(0,Math.min(1,(r.bottom-e.clientY)/r.height))*100;
      value=fromHSB(h,s,v);
      paint(map);
    }
    map.onpointerdown=e=>{
      if(!e.isPrimary || e.button!==0)return;
      e.preventDefault();map.setPointerCapture(e.pointerId);point(e);
    };
    map.onpointermove=point;
    body.oninput=e=>{
      e.stopPropagation();
      const source=e.target;
      if(source===hue){
        h=hue.valueAsNumber;
        value=fromHSB(h,s,v);
      }else{
        const next=source===code?normalize(code.value):
          channels.every(c=>c.validity.valid)&&hex(channels.map(c=>c.valueAsNumber));
        if(!next){
          if(source===code)code.setAttribute('aria-invalid','true');
          apply.disabled=true;
          return;
        }
        value=next;
        const [angle,saturation,brightness]=hsb(value);
        if(saturation)h=angle;
        s=saturation;v=brightness;
      }
      paint(source);
    };
    body.onchange=e=>e.stopPropagation();
    body.onclick=e=>e.stopPropagation();
    cancel.onclick=()=>close(true);
    apply.onclick=()=>close(true,true);
    body.onkeydown=e=>{
      if(e.isComposing)return;
      if(!sheet && e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true)}
      if(e.key==='Enter' && e.target.matches('input')){e.preventDefault();apply.click()}
      if(!sheet && e.key==='Tab' && ((e.shiftKey && e.target===hue) || (!e.shiftKey && e.target===(apply.disabled?cancel:apply)))){
        e.preventDefault();close(true);
      }
    };
    body.style.setProperty('--before',initial);
    paint();
    if(!sheet)hue.focus({preventScroll:true});
  }
  signal.addEventListener('abort',()=>active?.close(false));
  root.closest('.os-window').addEventListener('windowfrontchange',e=>{if(!e.detail)active?.close(false)},{signal});
  return scope=>{
    for(const field of scope.querySelectorAll('input[type=color]')){
      if(!field.nextElementSibling?.matches('.st-color-trigger')){
        field.hidden=true;
        const button=document.createElement('button');
        button.type='button';
        button.className='st-color-trigger';
        button.setAttribute('aria-haspopup','dialog');
        button.setAttribute('aria-expanded','false');
        button.onclick=e=>{e.preventDefault();e.stopPropagation();open(field,button)};
        field.after(button);
      }
      syncColor(field);
    }
  };
}
