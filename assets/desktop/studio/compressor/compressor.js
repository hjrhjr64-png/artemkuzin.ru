import {colorPanels} from '../color-panel.js';
import {pickers} from '../controls.js';
import {studioSheet, touchLayout} from '../studio-windows.js';
import {button,rangeProgress} from '../ui.js';
import {markup} from './layout.js';
import {viewer} from './viewer.js';
import {hints} from './hints.js';
import {formats, parameters, defaults, select, settings, quality, recall} from './settings.js';
import {job, release, loadImage, rasterize, save, fileSize} from './files.js';
import {checkSize} from './limits.js';

export function mount(stage) {
  const controller = new AbortController(), {signal} = controller;
  const panel = stage.closest('.os-window');
  stage.innerHTML = markup;
  const root = stage.firstElementChild, q = selector => root.querySelector(selector);
  const menus = pickers(root, signal), camera = viewer(root, signal);
  const tips=hints(root,signal);
  const colors=colorPanels(root,signal);
  const editor=q('.cm-editor'), home=q('.cm-home'), input=q('[type=file]'), notice=q('.st-toast');
  const inspector=q('.cm-inspector'), options=document.createElement('div');
  options.className='cm-options';
  const listen = (target,type,fn) => target.addEventListener(type,fn,{signal});
  // A software keyboard may resize the sheet after the field has already
  // received focus. Scroll only this body and leave nested pickers in place.
  const keepFieldVisible = new ResizeObserver(()=>{
    const field=document.activeElement;
    if (!options.contains(field) || !field.matches('input[type=number]')) return;
    const rect=field.getBoundingClientRect(), box=options.getBoundingClientRect();
    if (rect.bottom>box.bottom-8) options.scrollTop+=rect.bottom-box.bottom+8;
    else if (rect.top<box.top+8) options.scrollTop-=box.top+8-rect.top;
  });
  keepFieldVisible.observe(options);
  signal.addEventListener('abort',()=>keepFieldVisible.disconnect());
  const extra=q('.cm-extra'), more=q('[data-cmd=more]');
  let actions;
  function extraMenu(open) {
    extra.hidden=!open;
    more.setAttribute('aria-expanded',open);
    if (open) {
      menus.close();
      extra.scrollTop=0;
      actions=studioSheet(root,'Действия',extra,()=>extraMenu(false));
      if (!actions) extra.querySelector('button').focus({preventScroll:true});
    } else if (actions) {
      actions.close();actions.remove();actions=null;
      more.after(extra);
      more.focus({preventScroll:true});
    }
  }
  extraMenu(false);
  function dismissOutside(e) {
    // WebKit can focus the window itself between pointerdown and click on a button.
    if (touchLayout.matches || extra.hidden || (e.type==='focusin' && e.target===panel)) return;
    if (!extra.contains(e.target) && !more.contains(e.target)) extraMenu(false);
  }
  listen(document,'pointerdown',dismissOutside);
  listen(document,'focusin',dismissOutside);
  listen(panel,'windowfrontchange',()=>extraMenu(false));
  listen(extra,'keydown',e=>{
    if (actions) return;
    const items=[...extra.querySelectorAll('button')], i=items.indexOf(e.target);
    const step={ArrowDown:(i+1)%items.length,ArrowUp:(i+items.length-1)%items.length,Home:0,End:items.length-1};
    if (Object.hasOwn(step,e.key)) {
      e.preventDefault();e.stopPropagation();
      items[step[e.key]].focus();
    } else if (e.key==='Tab' && e.shiftKey && i===0) {
      e.preventDefault();extraMenu(false);focus(more);
    }
  });
  listen(more,'keydown',e=>{
    if (e.key==='ArrowDown' && extra.hidden) {
      e.preventDefault();e.stopPropagation();extraMenu(true);
    }
  });
  const sides = [...root.querySelectorAll('.cm-side')].map((node,i) => ({
    node, i, badge:q('.cm-badges').children[i], edit:node.querySelector('[data-cmd=edit]'),
    info:node.querySelector('.cm-info'), dim:node.querySelector('.cm-dim'), download:node.querySelector('[data-cmd=download]'),
    format:node.querySelector('.cm-format'), slider:node.querySelector('.cm-quality')
  }));
  let source, file, vector, rotation=0, width, height, active, sheet, timer, loading;
  const focus = el => el?.focus({preventScroll:true});
  const dims = (w,h) => w+' × '+h;
  function message(text, duration=4000) {
    clearTimeout(timer);
    (editor.hidden?home:q('.cm-view')).append(notice);
    notice.textContent=text;
    notice.hidden=!text;
    if (duration) timer=setTimeout(()=>notice.hidden=true,duration);
  }

  function closeOptions(restore=true) {
    tips.hide();
    menus.close();
    if (!active) return;
    if (sheet) { sheet.close(); sheet.remove(); sheet=null; }
    inspector.hidden=true;
    options.remove();
    active.edit.setAttribute('aria-expanded','false');
    if (restore) focus(active.edit);
    active=null;
  }
  function markScale(state) {
    for (const preset of options.querySelectorAll('[data-scale]')) {
      const match=n=>Math.max(1,Math.round(n*preset.dataset.scale/100));
      const selected=match(width)===state.width && match(height)===state.height;
      preset.setAttribute('aria-pressed',selected);
    }
  }
  function paintOptions() {
    const scroll=options.scrollTop;
    const expanded=[...options.querySelectorAll('details[open]')].map(el=>el.dataset.section);
    const field=options.contains(document.activeElement)?document.activeElement.name:null;
    options.innerHTML=settings(active.state,vector,active.i);
    options.dataset.side=active.i;
    markScale(active.state);
    try { options.querySelector('[data-cmd=recall]').disabled=!localStorage.getItem('desktop.compressor.'+active.i); } catch {}
    const heading=sheet?.querySelector('h3')||inspector.querySelector('strong');
    if (heading) {
      heading.textContent=formats[active.state.format][0]+(active.i?' справа':' слева');
      sheet?.setAttribute('aria-label',heading.textContent);
    }
    menus.enhance(options);
    options.querySelectorAll('input[type=range]').forEach(rangeProgress);
    colors(options);
    tips.settings(options);
    for (const el of options.querySelectorAll('details')) el.open=expanded.includes(el.dataset.section);
    options.scrollTop=scroll;
    if (field) focus(options.querySelector('[name="'+field+'"]'));
    options.querySelector('[data-cmd=lock]')?.setAttribute('aria-pressed',active.state.locked);
  }
  function openOptions(side) {
    if (side===active) { closeOptions(); return; }
    closeOptions(false);
    active=side;
    options.replaceChildren();
    side.edit.setAttribute('aria-expanded','true');
    const title=formats[side.state.format][0]+(side.i?' справа':' слева');
    paintOptions();
    sheet=studioSheet(root,title,options,()=>closeOptions());
    if (!sheet) {
      inspector.hidden=false;
      inspector.innerHTML='<header><strong></strong>'+button('done','Закрыть настройки','close')+'</header>';
      inspector.querySelector('strong').textContent=title;
      inspector.append(options);
      focus(inspector.querySelector('button'));
    }
    options.scrollTop=0;
  }
  listen(touchLayout,'change',()=>{ extraMenu(false);closeOptions(false); });
  function shortName(format) {
    return formats[format][0].split(' · ')[0];
  }
  function paint(side) {
    const {state,node,i}=side, original=state.format==='original';
    const picker=side.format.querySelector('select');
    if (!picker) {
      side.format.innerHTML='<span class="cm-format-label">Формат</span>'+select('format',i?'Формат справа':'Формат слева',formats,state.format);
      menus.enhance(side.format);
    } else {
      picker.value=state.format;
      menus.sync(picker);
    }
    // The full codec stays in the picker and its accessible label.
    queueMicrotask(()=>{
      const trigger=side.format.querySelector('.pal-select');
      trigger.classList.toggle('cm-native',state.format.startsWith('browser-'));
      trigger.querySelector('span').textContent=shortName(state.format);
    });
    node.classList.toggle('is-original',original);
    side.edit.hidden=original;
    side.edit.setAttribute('aria-expanded',active===side);
    side.download.classList.toggle('st-primary',!original);
    const location=i?' справа':' слева', type=original?'оригинал':shortName(state.format);
    side.download.title='Скачать '+type+location;
    side.download.setAttribute('aria-label',side.download.title);
    side.edit.title='Настройки '+type+location;
    side.edit.setAttribute('aria-label',side.edit.title);
    side.slider.innerHTML=original?'':quality(state);
    side.slider.querySelectorAll('input[type=range]').forEach(rangeProgress);
    tips.footer(side);
    if (active===side) paintOptions();
  }
  function stop(side) {
    clearTimeout(side.delay);
    side.task?.cancel();
    side.task=null;
  }
  function fail(side,error) {
    side.node.removeAttribute('aria-busy');
    side.info.textContent='';
    side.info.append(Object.assign(document.createElement('button'),{textContent:'Повторить',title:error.message}));
    side.info.firstChild.dataset.cmd='retry';
    side.badge.textContent='Ошибка';
    message(error.message || 'Не удалось обработать файл.');
  }
  function ready(side,blob,w,h) {
    side.blob=blob;
    side.node.removeAttribute('aria-busy');
    side.download.disabled=false;
    side.info.textContent=fileSize(blob.size);
    side.info.title = blob.size.toLocaleString('ru-RU')+' байт';
    if (side.state.format!=='original') {
      const percent=(blob.size/file.size-1)*100;
      const change=document.createElement('small');
      change.textContent=(percent<0?'−':percent>0?'+':'')+Math.abs(percent).toLocaleString('ru-RU',{maximumFractionDigits:1})+'%';
      change.className=percent<=0?'cm-less':'cm-more';
      side.info.append(change);
    }
    side.dim.textContent=dims(w,h);
    side.badge.textContent=shortName(side.state.format)+' · '+side.dim.textContent;
  }
  async function compress(side) {
    let task;
    try {
      const params=parameters(side.state,rotation);
      if (params.resize) checkSize(params.width,params.height);
      let pixels=source;
      if (params.resize && params.kernel==='vector' && vector) {
        const {width:w,height:h}=params;
        pixels=rotation%180 ? rasterize(vector,h,w,params.fit) : rasterize(vector,w,h,params.fit);
        params.resize=false;
      }
      task=side.task=job({source:pixels,options:params},side);
      const {blob,image}=await task.result;
      if (task!==side.task || signal.aborted) return;
      camera.draw(side.i,image);
      ready(side,blob,image.width,image.height);
    } catch (error) {
      if (error.name!=='AbortError' && !signal.aborted) fail(side,error);
    } finally { if (task===side.task) side.task=null; }
  }
  function update(side, delay=0, redraw=false) {
    stop(side);
    if (side.workerFormat!==side.state.format) release(side);
    side.workerFormat=side.state.format;
    side.blob=null;
    side.download.disabled=true;
    side.dim.textContent='';
    if (redraw || side.state.format==='original') camera.draw(side.i,source,rotation);
    if (side.state.format==='original') {
      ready(side,file,width,height);
      return;
    }
    side.node.setAttribute('aria-busy','true');
    side.info.textContent='Сжимаю…';
    side.info.removeAttribute('title');
    side.badge.textContent=shortName(side.state.format)+'…';
    side.delay=setTimeout(()=>compress(side),delay);
  }
  function refresh() {
    camera.reset(width,height);
    for (const side of sides) { paint(side); update(side,0,true); }
  }
  function dropSource() {
    closeOptions(false);
    extraMenu(false);
    sides.forEach(side=>{stop(side);release(side);side.blob=null;});
    source=file=vector=null;
    camera.clear();
  }
  async function load(item) {
    if (!item) return;
    loading?.abort();
    const ticket=loading=new AbortController();
    message('Открываю…',0);
    try {
      const next = await item;
      if (ticket.signal.aborted) return;
      let svg;
      const image=await loadImage(next,ticket.signal,img=>{svg=img;});
      if (ticket.signal.aborted) return;
      dropSource();
      file=next; source=image; vector=svg; rotation=0;
      width=image.width; height=image.height;
      home.hidden=true; editor.hidden=false;
      q('.cm-name').textContent=file.name;
      q('.cm-name').title=file.name;
      sides[0].state=defaults(width,height,'original');
      sides[1].state=defaults(width,height,'webp');
      if (vector) for (const side of sides) side.state.kernel='vector';
      refresh();
      focus(q('.cm-handle'));
      message(/gif|apng/i.test(file.type)?'Сжатие сохранит один кадр.':'');
    } catch (error) {
      if (!ticket.signal.aborted) message(error.message || 'Не удалось прочитать изображение.');
    }
  }
  function dimensions(state,name,value) {
    state[name]=value;
    if (state.locked) {
      if (name==='width') state.height=Math.max(1,Math.round(value*height/width));
      else state.width=Math.max(1,Math.round(value*width/height));
    }
  }
  function change(e) {
    const field=e.target;
    if (!field.matches('select,input:not([type=file])')) return;
    const side=sides[field.closest('[data-side]')?.dataset.side];
    if (!side) return;
    const {state}=side, {name,type}=field;
    if (name==='format') {
      if (active===side) closeOptions(false);
      state.format=field.value;
      paint(side);
      update(side);
      return;
    }
    const codec=state.codecs[state.format];
    const target=Object.hasOwn(codec,name)?codec:state;
    let value=field.value;
    if (type==='checkbox') value=field.checked;
    else if (typeof target[name]==='number') {
      if (type==='number' && !field.validity.valid || field.value==='') {
        if (e.type==='change') field.value=target[name];
        return;
      }
      value=Number(value);
    }
    if (target[name]===value) return;
    if (name==='width'||name==='height') {
      dimensions(state,name,value);
      markScale(state);
      for (const n of ['width','height']) options.querySelector('[name="'+n+'"]').value=state[n];
    } else target[name]=value;
    if (['resize','quantize','zx','lossless','auto_subsample','separate_chroma_quality','autofilter','kernel','subsample'].includes(name)) {
      paint(side);
      const control=options.querySelector('[name="'+name+'"]');
      focus(type==='select-one'?control?.nextElementSibling:control);
    } else {
      for (const scope of active===side?[side.node,options]:[side.node]) {
        for (const el of scope.querySelectorAll('input[name="'+name+'"]')) {
          if (el!==field) el.value=value;
          if (el.type==='range') rangeProgress(el);
        }
      }
    }
    update(side,type==='range'||type==='number'||type==='color'?220:0);
  }
  listen(root,'input',e=>{if(e.target.matches('input:not([type=checkbox])')) change(e);});
  listen(root,'change',change);
  listen(input,'change',()=>{load(input.files[0]);input.value='';});
  listen(root,'click',e=>{
    const button=e.target.closest('button');
    if (!button) {
      if (e.target.closest('.cm-drop')) input.click();
      return;
    }
    const {cmd,scale}=button.dataset;
    const side=sides[button.closest('[data-side]')?.dataset.side];
    if (scale) {
      const s=side.state;
      s.width=Math.max(1,Math.round(width*scale/100)); s.height=Math.max(1,Math.round(height*scale/100));
      paintOptions(); update(side); focus(options.querySelector('[data-scale="'+scale+'"]'));
      return;
    }
    if (!cmd) return;
    if (cmd==='more') { extraMenu(extra.hidden); return; }
    if (!extra.hidden) { extraMenu(false); focus(more); }
    if (cmd==='open') input.click();
    else if (cmd==='back') {
      loading?.abort();dropSource();message('');home.hidden=false;editor.hidden=true;
      focus(home.querySelector('button'));
    } else if (cmd==='edit') openOptions(side);
    else if (cmd==='done') closeOptions();
    else if (cmd==='retry') update(side);
    else if (cmd==='lock') {
      const state=side.state;
      state.locked=!state.locked;
      if (state.locked) dimensions(state,'width',state.width);
      paintOptions(); update(side); focus(options.querySelector('[data-cmd=lock]'));
    } else if (cmd==='store' || cmd==='recall') {
      const key='desktop.compressor.'+side.i;
      let feedback;
      try {
        if (cmd==='store') {
          localStorage.setItem(key,JSON.stringify(side.state));
          options.querySelector('[data-cmd=recall]').disabled=false;
          feedback='Настройки сохранены в этом браузере.';
        } else {
          side.state=recall(localStorage.getItem(key),width,height,vector);
          paint(side);update(side);
          focus(options.querySelector('[data-cmd=recall]'));
          feedback='Настройки загружены.';
        }
      } catch { feedback='Настройки недоступны. Проверьте хранилище браузера.'; }
      options.querySelector('.cm-feedback').textContent=feedback;
      options.querySelector('.cm-feedback').scrollIntoView({block:'nearest'});
    } else if (cmd==='copy') {
      const other=sides[1-side.i];
      other.state=structuredClone(side.state);
      paint(other); update(other);
      closeOptions();message('Настройки скопированы',1800);
    } else if (cmd==='reset') {
      side.state=defaults(width,height,side.state.format);
      if (vector) side.state.kernel='vector';
      paint(side);update(side);focus(options.querySelector('[data-cmd=reset]'));
    } else if (cmd==='rotate') {
      rotation=(rotation+90)%360;
      [width,height]=[height,width];
      for (const {state:s} of sides) [s.width,s.height]=[s.height,s.width];
      refresh();
    } else if (cmd==='swap') {
      closeOptions(false);
      [sides[0].state,sides[1].state]=[sides[1].state,sides[0].state];
      for (const item of sides) { paint(item);update(item,0,true); }
    } else if (cmd==='download' && side.blob) {
      const ext=formats[side.state.format][1];
      save(side.blob,ext ? file.name.replace(/\.[^.]*$/,'')+'-compressed.'+ext : file.name);
    } else {
      camera.command(cmd);
      if (['background','pixels'].includes(cmd)) toggle(cmd,button.getAttribute('aria-pressed')!=='true');
    }
  });
  function toggle(cmd,value) {
    for (const el of root.querySelectorAll('[data-cmd="'+cmd+'"]')) el.setAttribute('aria-pressed',value);
  }
  toggle('background',true);toggle('pixels',false);
  listen(root,'keydown',e=>{
    if (e.key==='Escape' && !extra.hidden) {
      e.preventDefault();e.stopPropagation();extraMenu(false);focus(more);
    } else if (e.key==='Escape' && active && !sheet) {
      e.preventDefault();e.stopPropagation();closeOptions();
    }
  });
  listen(document,'paste',e=>{
    if (e.defaultPrevented || !panel.classList.contains('front') || !panel.getClientRects().length ||
        e.target.closest?.('textarea,input:not([type=range]),[contenteditable=true]')) return;
    const image=[...(e.clipboardData?.files||[])].find(f=>f.type.startsWith('image/'));
    if (image) { e.preventDefault();load(image); }
  });
  listen(root,'dragover',e=>{
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='copy';
    root.classList.add('cm-drag');
  });
  listen(root,'dragleave',e=>{if (!root.contains(e.relatedTarget)) root.classList.remove('cm-drag');});
  listen(root,'drop',e=>{
    e.preventDefault();e.stopPropagation();root.classList.remove('cm-drag');
    load(e.dataTransfer.files[0]);
  });
  return {destroy() {
    loading?.abort(); clearTimeout(timer);
    dropSource();controller.abort();stage.replaceChildren();
  }};
}
