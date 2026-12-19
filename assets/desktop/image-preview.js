import {element} from './library.js';
import {enableWindowGestures,cascadeWindow} from './window-geometry.js';
import {setDockSlot, windowOrigin, interrupt, transitionWindow} from './window-motion.js';
import {toolbarIcon} from './toolbar-icons.js';
import {actionSheet} from './mobile-shell.js';
import {reelViewer} from './reel-viewer.js';
import {imageZoom} from './preview-zoom.js';
import {registerWindowLayer, forgetWindow, raise, refreshFront, foremost, zoom as zoomWindow, inheritWindowSize, stackPreviews, focusAfterClose} from './windows.js';

const openPreviews = new Map();
let previewNumber = 0;
function control(name, label, tag = 'button') {
  const el = element(tag, 'preview-tool');
  if (tag === 'button') el.type = 'button';
  el.title = label;
  el.setAttribute('aria-label', label);
  el.append(toolbarIcon(name));
  return el;
}

export function showPreview(entries, index, origin, onDismiss, onDisplay) {
  const existing = openPreviews.get(entries[index].href);
  if (existing) { existing(); return; }
  const paper = origin?.closest('.paper');
  const scroll = paper?.scrollTop;
  const dialog = element('dialog', 'image-preview');
  const bar = element('div', 'window-bar preview-bar');
  const title = element('strong');
  title.id = 'image-preview-title-' + ++previewNumber;
  dialog.setAttribute('aria-labelledby',title.id);
  const lights=document.querySelector('#finder .lights').cloneNode(true);
  const [close,minimize,maximize]=lights.querySelectorAll('button');
  for(const light of lights.children)light.removeAttribute('data-action');
  close.classList.add('preview-close');close.setAttribute('aria-label','Закрыть Preview');
  const mark = element('img','preview-mark');
  mark.alt = '';
  const platform = element('a','preview-platform');
  platform.target = '_blank'; platform.rel = 'noopener';
  bar.append(lights,platform,title);
  const stage = element('div','media-stage');
  const toolbar = element('div','preview-toolbar');
  toolbar.setAttribute('role','group');
  toolbar.setAttribute('aria-label','Управление предпросмотром');
  const prev = control('previous','Предыдущее изображение'), next = control('next','Следующее изображение');
  const count = element('span','preview-count');
  count.setAttribute('aria-live','polite');
  count.hidden = entries.length < 2;
  prev.classList.add('preview-prev'); next.classList.add('preview-next');
  prev.hidden = next.hidden = count.hidden;
  const minus = control('minus','Уменьшить'), plus = control('plus','Увеличить');
  const fit = element('button','preview-fit','100%');
  fit.title = 'Вписать в окно'; fit.setAttribute('aria-label',fit.title);
  const zoomTools = element('div','preview-controls');
  zoomTools.append(minus,fit,plus);
  const print = control('print','Распечатать изображение'), download = control('download','Скачать оригинал','a');
  download.download = '';
  print.classList.add('preview-print');
  const copy=control('copy','Скопировать ссылку');
  const copyLabel=element('span','','Ссылка');
  copy.append(copyLabel); copy.classList.add('preview-copy');
  const message=element('span','preview-message');message.setAttribute('role','status');
  const barActions=element('div','preview-bar-actions');
  const more=control('more','Действия с файлом');
  more.classList.add('preview-more');
  more.setAttribute('aria-haspopup','dialog'); more.setAttribute('aria-expanded','false');
  barActions.append(count,copy,download,more);bar.append(barActions);
  let shareUrl, copyTimer;
  function report(text, icon) {
    message.replaceChildren(toolbarIcon(icon),text);
    clearTimeout(copyTimer);
    copyTimer=setTimeout(()=>message.replaceChildren(),1900);
  }
  download.addEventListener('click',()=>report('Файл готов к скачиванию','download'));
  copy.onclick=async()=>{
    const url=shareUrl;
    try{
      await navigator.clipboard.writeText(url);
      if(url!==shareUrl || !dialog.open)return;
      report('Ссылка скопирована','check');
    }catch{window.prompt('Скопируйте ссылку',url);}
  };
  more.onclick=()=>actionSheet('Действия с файлом',more,[
    ['Скопировать ссылку',()=>copy.click(),,,toolbarIcon('copy')],
    ['Скачать',()=>download.click(),,,toolbarIcon('download')],
    ['Распечатать',()=>print.click(),,,toolbarIcon('print')]
  ]);
  toolbar.append(zoomTools);
  const videoMode = entries[index].kind === 'video';
  const image = new Image();
  const video = videoMode ? element('video','preview-video') : null;
  let zoom, film, filmSize, loadTimer, player;
  dialog.append(bar,stage,message);
  if (video) {
    dialog.classList.add('video-preview');
    video.playsInline = true; video.preload = 'metadata';
    more.setAttribute('aria-label','Действия с видео');
    more.onclick=()=>actionSheet('Действия с видео',more,[
      [video.muted?'Включить звук':'Выключить звук',()=>{video.muted=!video.muted;}],
      ['Скопировать ссылку',()=>copy.click(),,,toolbarIcon('copy')],
      ['Скачать',()=>download.click(),,,toolbarIcon('download')]
    ]);
    count.hidden=true;
    player=reelViewer(dialog,video,entries,display);
    let resumeOnReturn = false;
    dialog.addEventListener('windowfrontchange', ({detail: front}) => {
      if (!front) {
        resumeOnReturn = !video.paused && !video.ended;
        video.pause();
      } else if (resumeOnReturn) {
        resumeOnReturn = false;
        // A gesture may be required to restart audible playback.
        video.play().catch(() => {});
      }
    });
    toolbar.hidden = true;
  } else {
    download.before(print);
    const viewport = element('div','preview-viewport');
    const surface = element('div','preview-surface');
    image.draggable = false;
    const status = element('div','preview-state');
    status.setAttribute('role','status');
    image.onload=()=>{
      clearTimeout(loadTimer);
      print.disabled=false;
      status.replaceChildren();
      delete stage.dataset.state;
      stage.style.setProperty('--preview-art', 'url('+JSON.stringify(image.src)+')');
    };
    image.onerror=()=>{
      clearTimeout(loadTimer);
      stage.dataset.state='failed';
      const retry=control('reload','Повторить');
      retry.append('Повторить');
      retry.onclick=()=>{dialog.focus({preventScroll:true});display(index,true);};
      status.replaceChildren(toolbarIcon('picture'),element('strong','','Не удалось открыть '+(dialog.classList.contains('certificate-preview')?'сертификат':'изображение')),
        element('span','','Проверьте подключение к интернету и повторите попытку.'),retry);
    };
    surface.append(image); viewport.append(surface); stage.append(viewport,prev,next,toolbar,status);
    if (entries.length>1) {
      film=element('nav','preview-film');
      film.setAttribute('aria-label','Миниатюры изображений');
      entries.forEach((entry,i)=>{
        const thumb=element('button');
        thumb.type='button';
        thumb.title=entry.title;
        thumb.setAttribute('aria-label',(i+1)+'. '+entry.title);
        const frame=element('img');
        frame.alt=''; frame.loading='lazy'; frame.decoding='async'; frame.draggable=false;
        frame.src=entry.image || entry.href;
        thumb.append(frame); film.append(thumb);
        thumb.onclick=()=>{if(i!==index)display(i);};
      });
      filmSize=new ResizeObserver(centerFilm);
      filmSize.observe(film);
    }
    zoom = imageZoom(viewport, image, scale => {
      fit.textContent = Math.round(scale*100)+'%';
      minus.disabled = scale <= .251; plus.disabled = scale >= 7.999;
    }, entries.length > 1 ? direction => {
      const at = index + direction;
      if (at >= 0 && at < entries.length) display(at);
    } : null);
    minus.onclick = () => zoom.step(-1);
    plus.onclick = () => zoom.step(1);
    fit.onclick = zoom.fit;
    print.onclick = () => window.print();
  }
  function centerFilm() {
    const active = film?.children[index];
    if (!active || !film.clientWidth) return;
    film.scrollLeft = active.offsetLeft + (active.offsetWidth - film.clientWidth) / 2;
  }
  function display(at, retry=false) {
    if (at<0 || at>=entries.length) return;
    const followFocus = film?.contains(document.activeElement);
    if (openPreviews.get(entries[index].href) === activate) openPreviews.delete(entries[index].href);
    index = at;
    const entry = entries[index];
    shareUrl=onDisplay?.(entry) || new URL(entry.href,location.href).href;
    if (onDisplay) dialog.dataset.previewUrl = shareUrl;
    clearTimeout(copyTimer);message.replaceChildren();
    title.textContent = title.title = entry.title;
    download.href = entry.href;
    const network = entry.externalHref && (new URL(entry.externalHref).hostname.endsWith('behance.net')?'Behance':'Dribbble');
    const certificate=entry.group==='certificates';
    dialog.classList.toggle('certificate-preview',certificate);
    const icon=network?.toLowerCase() || (certificate?'certificates':entry.albumPhoto?'team':video?entry.id:null);
    mark.src=icon?'/artemkuzin.ru/assets/desktop/icons/glass-'+icon+'.webp':'/artemkuzin.ru/assets/desktop/icons/folders/picture.png';
    restore.style.setProperty('--thumb-app','url("'+mark.src+'")');
    if(network){
      platform.href=entry.externalHref;
      platform.title='Открыть на '+network;
      platform.setAttribute('aria-label',platform.title);
      platform.append(mark); platform.hidden=false;
    }else{
      platform.hidden=true;
      title.before(mark);
    }
    const tile = restore.querySelector('.app-preview span');
    const thumbnail = video ? entry.image : entry.href;
    tile.style.background = thumbnail ? 'white url(' + JSON.stringify(thumbnail) + ') center / contain no-repeat' : '';
    restore.title = entry.title;
    restore.setAttribute('aria-label','Показать окно — '+entry.title);
    restore.querySelector('.hint').textContent = entry.title;
    openPreviews.set(entry.href, activate);
    count.textContent = (index+1)+' / '+entries.length;
    prev.disabled = index === 0; next.disabled = index === entries.length-1;
    if (video) {
      player.display(index);
    } else {
      zoom.reset();
      print.disabled=true;
      clearTimeout(loadTimer);
      stage.dataset.state='pending';
      stage.querySelector('.preview-state').replaceChildren();
      stage.style.removeProperty('--preview-art');
      loadTimer=setTimeout(()=>{
        stage.dataset.state='loading';
        stage.querySelector('.preview-state').replaceChildren(toolbarIcon('reload'),element('strong','','Загрузка…'));
      },300);
      if(film){
        for(const [i,tile] of [...film.children].entries()){
          tile.tabIndex=i===index?0:-1;
          if(i===index)tile.setAttribute('aria-current','true');
          else tile.removeAttribute('aria-current');
        }
        centerFilm();
        if(followFocus)film.children[index].focus({preventScroll:true});
      }
      const source=new URL(entry.href,location.href);
      // WebKit may retain a failed same-origin image while a thumbnail still references it.
      if(retry && source.origin===location.origin)source.searchParams.set('_retry',Date.now());
      image.alt = entry.alt || entry.title; image.src = source.href;
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        if(entry.id==='desktop-sketch'){
          image.animate([
            {transform:'perspective(700px) rotateX(28deg) rotate(-7deg) scale(.62)',opacity:.5},
            {transform:'perspective(700px) rotateX(0) rotate(0) scale(1)',opacity:1}
          ],{duration:430,easing:'cubic-bezier(.2,.75,.2,1)'});
        }else image.animate([{opacity:.45},{opacity:1}], {duration:180});
      }
    }
  }
  prev.onclick = () => display(index-1);
  next.onclick = () => display(index+1);
  if(film)dialog.append(film);
  document.body.append(dialog);
  const launch = windowOrigin(origin);
  let closing = false, minimized = false;
  const dockSlot = document.querySelector('#restore-preview');
  const restore = dockSlot.dataset.inUse ? dockSlot.cloneNode(true) : dockSlot;
  if (restore !== dockSlot) {
    restore.removeAttribute('id');
    dockSlot.after(restore);
  }
  restore.dataset.inUse = 'true';
  restore.hidden = true;
  registerWindowLayer(dialog);
  function present() {
    dialog.inert = false;
    if (!dialog.open) dialog.show();
    raise(dialog);
    dialog.focus({preventScroll:true});
  }
  function activate() {
    if (closing) return;
    const wasMinimized = minimized;
    const anchor = wasMinimized && setDockSlot(restore,false);
    minimized = false;
    delete dialog.dataset.minimized;
    if (wasMinimized) {
      const previous = interrupt(dialog);
      present();
      transitionWindow(dialog,'restore',anchor,previous);
    } else present();
  }
  restore.onclick = activate;
  dialog.addEventListener('activatepreview', activate);
  function dispose() {
    interrupt(dialog);
    window.removeEventListener('hashchange', addressChanged);
    if (openPreviews.get(entries[index].href) === activate) openPreviews.delete(entries[index].href);
    forgetWindow(dialog);
    if (restore === dockSlot) {
      restore.hidden = true; restore.onclick = null; delete restore.dataset.inUse;
    } else restore.remove();
    clearTimeout(copyTimer); clearTimeout(loadTimer); filmSize?.disconnect();
    image.onload=image.onerror=null; zoom?.destroy();player?.destroy();video?.pause();
    if(video){video.removeAttribute('src');video.load();}
    dialog.remove();
  }
  function finishClose() {
    if (!dialog.isConnected || minimized || dialog.open) return;
    dispose();
    if (document.activeElement === document.body) focusAfterClose(launch.element);
    if (paper && document.activeElement === origin) paper.scrollTop = scroll;
  }
  minimize.onclick=()=>{
    if(closing || minimized)return;
    minimized=true;
    dialog.dataset.minimized='true';
    const interrupted=interrupt(dialog);
    dialog.inert=true;
    refreshFront();
    const anchor=setDockSlot(restore,true);
    restore.focus({preventScroll:true});
    transitionWindow(dialog,'minimize',anchor,interrupted,()=>{
      dialog.close();
    });
  };
  maximize.onclick=()=>zoomWindow(dialog);
  bar.addEventListener('dblclick',e=>{if(!e.target.closest('button,a'))maximize.click();});
  const dismiss = (addressChanged = false) => {
    if (closing) return;
    closing = true;
    if (openPreviews.get(entries[index].href) === activate) openPreviews.delete(entries[index].href);
    minimized = false;
    const wasFront = foremost() === dialog;
    dialog.inert = true;
    if (wasFront) focusAfterClose(launch.element);
    refreshFront();
    video?.pause();
    dialog.classList.add('closing');
    const finish = () => {
      dialog.close();
      if (!addressChanged && !openPreviews.has(entries[index].href)) onDismiss?.();
      // Restore in this transaction. A queued close event may arrive after another Preview opens.
      finishClose();
    };
    if (!dialog.open) { interrupt(dialog); finish(); }
    else transitionWindow(dialog,'close',launch,interrupt(dialog),finish);
  };
  close.onclick = () => dismiss();
  const addressChanged = event => {
    // Forward reopens a child preview. Its parent stays in the window stack.
    if (history.state?.previewReturn === event.oldURL) return;
    if (onDisplay && event.oldURL === shareUrl && event.newURL !== shareUrl) dismiss(true);
  };
  window.addEventListener('hashchange', addressChanged);
  dialog.addEventListener('cancel', e => {e.preventDefault(); dismiss();});
  dialog.addEventListener('keydown', e => {
    if (video || e.metaKey || e.ctrlKey || e.altKey) return;
    const keys = {ArrowLeft:prev, ArrowRight:next, '+':plus, '=':plus, '-':minus, '0':fit};
    if (keys[e.key]) {e.preventDefault(); keys[e.key].click();}
  });
  dialog.addEventListener('close', finishClose);
  enableWindowGestures(dialog,bar);
  const previous = foremost();
  inheritWindowSize(dialog,previous);
  display(index);
  stackPreviews(dialog,origin);
  present();
  cascadeWindow(dialog,previous);
  transitionWindow(dialog,'open',launch);
}

export function connectImagePreviews(article) {
  const entries = [];
  for (const image of article.querySelectorAll('img:not([data-preview-ignore])')) {
    let trigger = image.closest('a');
    if (trigger && !trigger.matches('.work-cover-image, figure a')) continue; // Linked project cards navigate.
    const title = image.closest('figure')?.querySelector('figcaption')?.textContent || image.alt || 'Изображение';
    const href = trigger?.href || image.dataset.original || image.currentSrc || image.src;
    if (!trigger) {
      trigger = element('button','reader-image-button');
      trigger.type = 'button';
      image.replaceWith(trigger); trigger.append(image);
    }
    trigger.classList.add('preview-trigger');
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.setAttribute('aria-label','Открыть Preview — '+title);
    const index = entries.push({href,title})-1;
    trigger.addEventListener('click', e => {
      if (trigger.href && (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) return;
      e.preventDefault(); showPreview(entries,index,trigger);
    });
  }
}
