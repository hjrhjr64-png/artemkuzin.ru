import {rangeProgress} from '../ui.js';
import {pickers} from '../controls.js';
import {fileSize, save} from '../compressor/files.js';
import {accept, groups, hint, inspect, label, limitFor, settings, targets} from './formats.js';
import {layout, choices, item, optionPanel} from './layout.js';
import {mountCatalog,formatGroup} from './catalog.js';
import {run,makePDF,makeLayers} from './convert.js';

const formatError=error=>/[а-яё]/i.test(error?.message) ? error.message :
  'Не удалось обработать файл. Проверьте формат или выберите другой файл.';

export function mount(stage) {
  stage.innerHTML=layout;
  const root=stage.firstElementChild, panel=stage.closest('.os-window');
  const controller=new AbortController();
  const on=(el,event,handler)=>el.addEventListener(event,handler,{signal:controller.signal});
  const q=selector=>root.querySelector(selector);
  const cmd=name=>q('[data-cmd="'+name+'"]');
  const input=q('input[type=file]'), list=q('.cv-list'), toast=q('.st-toast');
  const from=q('[name=from]'), to=q('[name=to]'), preset=q('.cv-preset');
  const all=q('[name=all]'),scroll=q('.cv-scroll');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const menus=pickers(root,controller.signal);
  // Keep the selects as the source for choices, validation and change events.
  function caption(select,title=select.getAttribute('aria-label')) {
    const field=document.createElement('div');
    field.className='cv-field';
    const name=document.createElement('span');
    name.textContent=title;
    select.before(field);
    field.append(name,select);
    return field;
  }
  caption(from,'Из формата');
  caption(to,'В формат');
  const master=q('[name=select-all]');
  const resetSearch=mountCatalog(root,on,menus);
  menus.enhance(root);
  const rows=[];
  let shortcut, category, timer, task, combined, merge=false, embed=false;

  function message(text) {
    clearTimeout(timer);
    toast.textContent=text;
    toast.hidden=!text;
    if (text) timer=setTimeout(()=>toast.hidden=true,5000);
  }
  function selectFormat(group,source,target) {
    menus.close();
    shortcut=null;
    category=group;
    q('.cv-default').hidden=!!group;
    preset.hidden=!group;
    if (!group) { input.accept=accept;syncPreset();return; }
    q('.cv-home').scrollTop=0;
    from.innerHTML=choices(groups[group].inputs);
    if (source) from.value=source;
    updateFormat();
    if (target) {to.value=target;menus.sync(to);}
    syncPreset();
  }
  function syncPreset(){
    for(const b of root.querySelectorAll('.cv-group[data-source]')){
      b.setAttribute('aria-pressed',!!category&&b.dataset.source===from.value&&b.dataset.target===to.value);
    }
  }
  function updateFormat() {
    input.accept=({tgz:'.tgz,.gz',tbz2:'.tbz2,.bz2',txz:'.txz,.xz',jpg:'.jpg,.jpeg,.jpe,.jfif,.jfi,.jif',fbz:'.fbz,.fb2.zip',ufo:'.ufo,.ufo.zip',tiff:'.tiff,.tif'})[from.value]||'.'+from.value;
    to.innerHTML=choices(targets(from.value));
    menus.sync(from);
    menus.sync(to);
    const limit=limitFor(from.value);
    preset.querySelector('p').textContent='Выберите '+label(from.value)+(Number.isFinite(limit)?' до '+limit.toLocaleString('ru')+' МБ':'');
  }
  selectFormat(null);
  on(from,'change',()=>{updateFormat();syncPreset()});
  on(to,'change',syncPreset);
  on(q('[name=search]'),'input',syncPreset);
  on(q('[name=category]'),'change',syncPreset);

  const asShown=row=>merge&&row.selected?{...row,target:merge,embed}:row;
  const valid=()=>rows.filter(r=>!r.invalid);
  const selected=()=>valid().filter(r=>r.selected);
  const ready=()=>selected().filter(r=>r.result);
  const pending=()=>selected().filter(r=>!r.result);
  const findRow=el=>rows[Number(el.closest('.cv-item')?.dataset.index)];
  function updateBar() {
    const total=q('.cv-total'),items=selected(),done=ready().length,remaining=pending();
    const available=valid().length;
    master.indeterminate=!!items.length&&items.length<available;
    master.checked=!!items.length&&items.length===available;
    master.disabled=!available||!!task;
    const choicesByFormat=!merge && !task && items.length>1 ? [...new Set(items.map(r=>r.source))].map(s=>new Set(targets(s))) : [];
    const common=choicesByFormat.length ? [...choicesByFormat[0]].filter(t=>choicesByFormat.every(set=>set.has(t))) : [];
    const canMerge=!merge&&items.length>1&&items.every(r=>r.source==='pdf'||r.group==='image');
    const canLayer=canMerge&&items.every(r=>r.group==='image');
    all.disabled=!!task;
    all.innerHTML='<option value="" hidden disabled selected></option>'+
      (common.length?formatGroup(common,items.every(r=>r.target===items[0].target)?items[0].target:null):'')+
      (available?'<option value="selection">'+(master.checked?'Снять выделение':'Выбрать все')+'</option>':'')+
      (canMerge?'<option value="merge">Собрать PDF</option>':'')+
      (canLayer&&items.some(r=>['psd','psb'].includes(r.source))?'<option value="embed">PSD со смарт-объектами</option>':'')+
      (canLayer?'<option value="compose">Собрать PSD</option>':'')+
      (!merge&&done>1?'<option value="ready">Скачать готовые в ZIP</option>':'')+
      (items.length&&items.length<rows.length?'<option value="remove" data-danger>Убрать выбранные</option>':'')+
      '<option value="clear" data-danger>Очистить список</option>';
    menus.sync(all);
    const size=fileSize(items.reduce((n,r)=>n+r.file.size,0));
    const summary=task?task.status:merge?
      combined?label(merge)+' готов · '+fileSize(combined.size):merge==='pdf'?'Порядок страниц как в списке':'Первый слой внизу':
      available?'Выбрано '+items.length+' из '+available:'Нет доступных файлов';
    total.textContent=summary;
    if (!task&&!merge&&items.length) {
      const details=document.createElement('small');
      details.textContent=(done?'Готово '+done+' · ':'')+size;
      total.append(details);
    }
    const show=(key,condition)=>cmd(key).hidden=!condition;
    const title=(key,value)=>{
      const b=cmd(key);
      b.querySelector('span').textContent=value;
      b.setAttribute('aria-label',value);b.title=value;
    };
    show('convert',!task&&!combined&&(merge||remaining.length||!items.length));
    cmd('convert').disabled=!items.length;
    title('convert',merge?'Создать '+label(merge):
      remaining.length&&remaining.every(r=>r.target==='compress')?'Сжать PDF':
      remaining.length&&remaining.every(r=>settings(r).lang&&r.ocr!=='off'&&(r.group==='image'||r.target==='searchable'))?'Распознать':'Конвертировать');
    show('cancel',!!task);
    show('combined',!!combined&&!task);
    if (combined) title('combined','Скачать '+label(merge));
    show('zip',!merge&&!task&&done>0&&!remaining.length);
    title('zip',done===1?'Скачать':'Скачать ZIP');
    show('separate',!!merge&&!task);
    cmd('add').disabled=cmd('append').disabled=!!task;
  }

  function enhance(scope) {
    for (const el of scope.querySelectorAll('[name=ocr]')) if (el.value==='off') el.closest('.cv-opts').querySelector('[name=lang]').disabled=true;
    if (task) for (const field of scope.querySelectorAll('input,button,select')) field.disabled=true;
    for (const select of scope.querySelectorAll('[name=target]')) caption(select,'На выходе');
    for (const select of scope.querySelectorAll('.cv-opts select')) {
      select.setAttribute('aria-label',select.closest('label').firstChild.textContent.trim());
    }
    menus.enhance(scope);
    scope.querySelectorAll('input[type=range]').forEach(rangeProgress);
  }
  function paint() {
    menus.close();
    q('.cv-home').hidden=!!rows.length;
    q('.cv-queue').hidden=!rows.length;
    const items=selected(),order=new Map(items.map((r,i)=>[r,i]));
    list.innerHTML=rows.map((r,i)=>item(asShown(r),i,merge,order.get(r),items.length)).join('');
    enhance(list);
    updateBar();
  }
  // Progress does not rebuild the queue or disturb the current scroll position.
  function paintProgress(row) {
    const i=rows.indexOf(row);
    list.children[i].outerHTML=item(row,i,false);
    enhance(list.children[i]);
  }
  function toggleSettings(row,button,keyboard) {
    const card=button.closest('.cv-item'),i=Number(card.dataset.index);
    const invalid=card.querySelector('input:invalid');
    if (invalid) {invalid.reportValidity();return}
    const opening=!row.expanded;
    row.expanded=opening;
    button.setAttribute('aria-expanded',opening);
    if (opening) button.setAttribute('aria-controls','cv-options-'+i);
    else button.removeAttribute('aria-controls');
    let box=card.querySelector('.cv-disclosure');
    if (!box) {
      card.insertAdjacentHTML('beforeend',optionPanel(asShown(row),i));
      box=card.lastElementChild;
      enhance(box);
    }
    box.inert=!opening;
    if (!opening) button.focus({preventScroll:true});
    const options=box.firstElementChild;
    const finish=()=>{
      if (!box.isConnected || opening!==row.expanded) return;
      if (!opening) {box.remove();return}
      if (keyboard && document.activeElement===button) {
        options.querySelector('input:enabled,.pal-select:enabled')?.focus({preventScroll:true});
      }
    };
    if (reduce.matches) finish();
    else {
      // Only this disclosure changes height. Reverse the same timeline on fast taps.
      let move=box.getAnimations()[0];
      if (move) {
        move.reverse();
        options.getAnimations()[0]?.reverse();
      } else {
        const timing={duration:200,easing:'cubic-bezier(.22,.72,.22,1)',direction:opening?'normal':'reverse'};
        move=box.animate([{height:'0px'},{height:box.scrollHeight+'px'}],timing);
        options.animate([{opacity:0,transform:'translateY(-5px)'},{opacity:1,transform:'none'}],timing);
      }
      move.onfinish=finish;
    }
    if (!opening) return;
    // Leave the trigger visible. Scroll after expansion so the last card can move too.
    const reveal=()=>{
      if (!box.isConnected || box.inert) return;
      const bounds=scroll.getBoundingClientRect();
      const extra=Math.min(box.getBoundingClientRect().bottom-bounds.bottom+12,
        button.getBoundingClientRect().top-bounds.top-12);
      if (extra>0) scroll.scrollBy({top:extra,behavior:reduce.matches?'instant':'smooth'});
    };
    const animation=box.getAnimations()[0];
    if (animation) animation.addEventListener('finish',reveal,{once:true});
    else reveal();
  }
  function focusRow(row,selector='.cv-output .pal-select:enabled') {
    const node=list.children[rows.indexOf(row)];
    (node?.querySelector(selector) || node?.querySelector('[data-cmd=remove]') ||
      (rows.length?cmd('add'):cmd('pick')))?.focus();
  }
  function clearResult(row) {
    combined=null;
    if (row && !row.invalid) {
      row.error='';
      row.result=null;
    }
  }
  function release(row) { if (row.url) URL.revokeObjectURL(row.url); }
  function add(files) {
    if (task || !files.length) return;
    let first;
    merge=false;
    message('');
    for (const file of files) {
      const row=inspect(file);
      if (!row.invalid && category && input.accept.split(',').includes('.'+row.source) && targets(row.source).includes(to.value)) row.target=to.value;
      if (!row.invalid && shortcut) {
        if (shortcut==='compress' && row.source==='pdf') row.target='compress';
        else if (shortcut==='scan' && (row.source==='pdf' || row.group==='image')) row.target='docx';
        else { row.error=shortcut==='scan'?'Выберите PDF или изображение.':'Выберите файл PDF.'; row.invalid=true; row.selected=false; }
      }
      if (shortcut==='scan') row.layout='text';
      row.expanded=!row.invalid&&(!!shortcut||settings(row).inputSize||files.length===1&&settings(row).layout||['compress','searchable'].includes(row.target));
      if (!row.invalid && row.group==='image' && /^(png|jpe?g|webp|avif)$/.test(row.source) &&
          file.size<8*1024*1024) row.url=URL.createObjectURL(file);
      if (row.invalid || (row.group!=='image' && row.source!=='pdf')) merge=false;
      first??=row;
      rows.push(row);
    }
    combined=null;
    selectFormat(null);
    paint();
    if (first===rows[0]) {
      scroll.scrollTop=0;
      const card=list.firstElementChild;
      // Do not scroll the file name out of view when the landscape window is short.
      const target=card.querySelector('.cv-output .pal-select')||card.querySelector('[data-cmd=remove]');
      const visible=target.getBoundingClientRect().bottom<=scroll.getBoundingClientRect().bottom;
      (visible?target:master).focus({preventScroll:true});
    } else focusRow(first);
  }

  function progress(row,percent) {
    const node=list.children[rows.indexOf(row)]?.querySelector('.cv-message');
    if (!node || !task || task.signal.aborted) return;
    const bar=node.querySelector('progress');
    if (bar && Number.isFinite(percent)) bar.value=percent;
  }
  async function process(mode) {
    if (task) return;
    const invalid=Array.from(list.querySelectorAll('input:invalid')).find(el=>findRow(el)?.selected);
    if (invalid && mode!=='zip') { invalid.reportValidity(); return; }
    const queue=mode==='zip'?ready():merge?selected():pending();
    if (!queue.length) return;
    const active=new AbortController(), {signal}=active;
    task=active;
    message('');
    active.status=mode==='zip'?'Сборка ZIP…':merge?'Создание '+label(merge)+'…':'Подготовка…';
    paint();
    cmd('cancel').focus({preventScroll:true});
    if (mode!=='zip') scroll.scrollTop=0;
    try {
      if (mode==='zip') {
        const {zip}=await import('./zip.js');
        const archive=await zip(queue.map(r=>r.result),signal);
        signal.throwIfAborted();
        save(archive,'Конвертер.zip');
      } else if (merge) {
        const blob=await (merge==='psd'?makeLayers:makePDF)(queue,signal,n=>{
          if (!signal.aborted) q('.cv-total').textContent='Создание '+label(merge)+' · '+Math.round(n*100)+'%';
        },embed);
        signal.throwIfAborted();
        combined=blob;
      } else {
        for (const [index,row] of queue.entries()) {
          signal.throwIfAborted();
          row.error='';
          row.busy=true;
          active.status='Обработка '+(index+1)+' из '+queue.length;
          q('.cv-total').textContent=active.status;
          if (index) paintProgress(queue[index-1]);
          paintProgress(row);
          try {
            const result=await run(row,signal,n=>progress(row,n));
            signal.throwIfAborted();
            row.result=result;
          } catch (error) {
            if (signal.aborted) throw error;
            row.error=formatError(error);
          } finally { row.busy=false; }
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) message(signal.aborted?'Обработка отменена':formatError(error));
    } finally {
      if (!controller.signal.aborted) {
        task=null;
        paint();
        const failed=queue.find(r=>r.error);
        if (failed) focusRow(failed);
        else if (!merge && ready().length===1 && !signal.aborted) focusRow(ready()[0],'[data-cmd=download]');
        else (mode==='zip'?cmd('zip'):combined?cmd('combined'):pending().length||merge?cmd('convert'):cmd('zip')).focus({preventScroll:true});
      }
    }
  }

  on(input,'cancel',()=>{
    if (!shortcut) return;
    shortcut=null;
    if (category) selectFormat(category,from.value,to.value);
    else input.accept=accept;
  });
  on(input,'change',()=>{add([...input.files]);input.value='';});
  function editOption(field) {
    const row=findRow(field);
    if (!row || task || !field.name || field.name==='target'||field.name==='selected') return;
    row[field.name]=['pages','ocr','lang','layout','sound'].includes(field.name)?field.value:Number(field.value);
    if (field.type==='range') {
      rangeProgress(field);
      field.parentNode.querySelector('output').textContent=field.value+'%';
    }
    clearResult(row);
    if (field.name==='layout') {
      paint();focusRow(row,'[name=layout] + button');return;
    }
    const node=field.closest('.cv-item');
    node.dataset.state=row.selected?'selected':'idle';
    if (field.name==='ocr') {
      const language=node.querySelector('[name=lang]');
      language.disabled=row.ocr==='off';
      menus.sync(language);
    }
    node.querySelector('[data-cmd=download]')?.remove();
    node.querySelector('.cv-message').textContent=hint(asShown(row));
    updateBar();
  }
  on(root,'input',e=>editOption(e.target));
  function setTarget(row, target) {
    if (target===row.target) return;
    row.target=target;
    if (row.layout==='positioned'&&target!=='docx'||row.group==='sheets'&&['jpg','png'].includes(target)) row.layout='fixed';
    if (row.width>settings(row).width) row.width=0;
    if (target==='searchable' && row.ocr==='off') row.ocr='auto';
    row.expanded=settings(row).inputSize||(row.expanded&&settings(row).any)||settings(row).layout||['compress','searchable'].includes(target)||
      (row.group==='image'&&settings(row).lang);
    clearResult(row);
  }
  function resetMerge() {merge=false;combined=null;}
  on(master,'change',()=>{
    if (task) return;
    for (const row of valid()) row.selected=master.checked;
    resetMerge();paint();master.focus({preventScroll:true});
  });
  on(all,'change',()=>{
    if (task) return;
    const action=all.value,items=selected();
    if (action==='selection') {master.click();return;}
    if (action==='ready') {process('zip');return;}
    if (action==='merge'||action==='compose'||action==='embed') {
      const field=Array.from(list.querySelectorAll('[name=inputWidth]:invalid,[name=inputHeight]:invalid')).find(el=>findRow(el)?.selected);
      if (field) { all.value='';menus.sync(all);field.reportValidity();return; }
      embed=action==='embed';
      merge=action==='merge'?'pdf':'psd';combined=null;
    } else if (action==='remove'||action==='clear') {
      message('');
      if (action==='clear') rows.splice(0).forEach(release);
      else for (const r of items) {release(r);rows.splice(rows.indexOf(r),1);}
      resetMerge();
    } else for (const row of items) setTarget(row,action);
    paint();
    (merge?cmd('convert'):!rows.length?cmd('pick'):all.nextElementSibling).focus();
  });
  on(root,'change',e=>{
    if (e.target.matches('.cv-opts select')) return editOption(e.target);
    const row=findRow(e.target);
    if (!row || task) return;
    if (e.target.name==='selected') {
      row.selected=e.target.checked;resetMerge();paint();focusRow(row,'[name=selected]');return;
    }
    if (e.target.name!=='target') return;
    setTarget(row,e.target.value);
    paint();focusRow(row);
  });
  on(root,'click',e=>{
    const b=e.target.closest('button');
    if (!b && e.target.closest('.cv-drop') && !e.target.closest('.cv-preset')) return input.click();
    if (!b) return;
    const key=b.dataset.cmd, row=findRow(b), i=rows.indexOf(row);
    if (key==='cancel') { task?.abort();return; }
    if (task) return;
    if (key==='scan'||key==='compress') {
      shortcut=key;
      input.accept=key==='compress'?'.pdf':['pdf',...groups.image.inputs,...groups.vector.inputs].map(t=>'.'+t).join(',');
      input.click();
      return;
    }
    if (key==='reset-search') {resetSearch();menus.sync(q('[name=category]'));syncPreset();return;}
    if (key==='preset' || key==='reset') {
      if (key==='preset') selectFormat(b.dataset.group,b.dataset.source,b.dataset.target);
      else selectFormat(null);
      (category?from.nextElementSibling:cmd('pick')).focus();
    } else if (key==='pick' || key==='add' || key==='append') input.click();
    else if (key==='remove') {
      release(rows.splice(i,1)[0]);
      resetMerge();
      message('');paint();focusRow(rows[i]||rows.at(-1));
    } else if (key==='settings') {
      toggleSettings(row,b,e.detail===0);
    } else if (key==='separate') {
      resetMerge();paint();all.nextElementSibling.focus();
    } else if (key==='up'||key==='down') {
      const items=selected();
      const neighbor=items[items.indexOf(row)+(key==='up'?-1:1)];
      if (!neighbor) return;
      const next=rows.indexOf(neighbor);
      [rows[i],rows[next]]=[rows[next],rows[i]];
      combined=null;
      paint();focusRow(row,'.cv-status button:enabled');
    } else if (key==='zip'&&ready().length===1) {
      const {blob,name}=ready()[0].result;save(blob,name);
    } else if (key==='convert'||key==='zip') process(key);
    else if (key==='download') save(row.result.blob,row.result.name);
    else if (key==='combined') save(combined,merge==='pdf'?'Объединённый.pdf':'Слои.psd');
  });
  on(root,'keydown',e=>{
    if (e.key!=='Escape'||e.defaultPrevented) return;
    const row=findRow(e.target);
    if (task) task.abort();
    else if (category) { selectFormat(null);cmd('pick').focus(); }
    else if (row?.expanded) {
      const button=e.target.closest('.cv-item').querySelector('[data-cmd=settings]');
      if (!button) return;
      toggleSettings(row,button,false);
    }
    else return;
    e.preventDefault();e.stopPropagation();
  });
  on(document,'paste',e=>{
    if (e.defaultPrevented || !panel.classList.contains('front') || !panel.getClientRects().length ||
        e.target.closest?.('input,textarea,[contenteditable=true]')) return;
    if (e.clipboardData?.files.length) {e.preventDefault();add(e.clipboardData.files);}
  });
  on(root,'dragover',e=>{
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();e.stopPropagation();
    e.dataTransfer.dropEffect=task?'none':'copy';
    if (!task) root.classList.add('cv-drag');
  });
  on(root,'dragleave',e=>{if (!root.contains(e.relatedTarget)) root.classList.remove('cv-drag');});
  on(root,'drop',e=>{
    e.preventDefault();e.stopPropagation();root.classList.remove('cv-drag');
    add(e.dataTransfer.files);
  });
  return {destroy() {
    controller.abort();task?.abort();clearTimeout(timer);
    rows.forEach(release);stage.replaceChildren();
  }};
}
