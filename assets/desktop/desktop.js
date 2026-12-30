import {compact, openSheet, actionSheet, closeSheet} from './mobile-shell.js';
import {openChannel} from './channel-widget.js';
import {showSurface} from './panel-motion.js';
import './optics.js?v=2';
import {connectCaseTabs} from './liquid-flow.js';
import {publicationPlatform,fileType,compareNames,orderedProjects,projectSections,projectSection,sorted,folderTable} from './finder.js';
import {enableDesktopSelection} from './desktop-selection.js';
import {iconPositions,revealIcons} from './shell-motion.js';
import {groups,caseCategories,children,inGroup,isProjectListed,element,loadLibrary} from './library.js';
import {browse,closeBrowser,configureBrowserMenus} from './browser.js?v=2';
import {showPreview} from './image-preview.js';
import {mountPetGame,gameStyles} from './game-loader.js';
import {spinBin,scatterBin} from './bin-vortex.js';
import {showAlbums,albumPhotos} from './team.js?v=2';
import {renderDocument} from './reader.js';
import {casePagePath} from './case-document.js';
import {connectCaseOutline} from './case-outline.js';
import {panels,foremost,present,dismiss,zoom,registerWindow,forgetWindow} from './windows.js';
import {populateIcons,toolbarIcon} from './toolbar-icons.js';
import {applyTypography} from '../ui/typography.js';
import {connectUpdates} from './updates.js';
import {watchPortrait} from './avatar-motion.js';
populateIcons(document);
// A scripted focus transfer after a click may inherit the previous keyboard ring.
document.addEventListener('pointerdown',()=>document.body.setAttribute('data-pointer-input',''),true);
document.addEventListener('keydown',()=>document.body.removeAttribute('data-pointer-input'),true);
const mainFinder=document.querySelector('#finder');
const finderTemplate=mainFinder.cloneNode(true);
finderTemplate.querySelectorAll('.window-edge,.dashboard-thumb').forEach(node=>node.remove());
const finders=new Map();
let finderNumber=0;
const reader=document.querySelector('#reader');
const caseOutline=connectCaseOutline(reader.querySelector('.case-toc'));
const stage=document.querySelector('.objects');
const menu=document.querySelector('#commands');
const feedback=document.querySelector('#feedback');
const casesTrigger=document.querySelector('[data-menu=cases]');
const caseSwitcher=document.querySelector('#case-switcher');
const caseQuery=caseSwitcher.querySelector('input');
const caseOptions=caseSwitcher.querySelector('.case-options');
const updates=connectUpdates(document.querySelector('.bar-updates'),()=>{
  hideMenu();closeBarSearch();closeCaseSwitcher();
});
let library=new Map(), current=null, sequence=[], generation=0;
let feedbackTimer, documentController, readerFromCaseSwitcher=false;
function notify(message){
  feedback.textContent=message;
  feedback.classList.add('visible');
  clearTimeout(feedbackTimer);
  feedbackTimer=setTimeout(()=>feedback.classList.remove('visible'),2600);
}
function uri(id){return '#file='+encodeURIComponent(id);}
function previewUri(item){
  if(item.albumPhoto>1)return uri(item.id)+'&photo='+item.albumPhoto;
  return uri(item.id)+(item.project && (item.kind==='image' || item.previewCover)?'&preview=1':'');
}

function previewSeries(item,series){
  if(item.kind==='video')return [...library.values()].filter(entry=>entry.kind==='video');
  const listed=series?.includes(item.id)?series.map(key=>library.get(key)).filter(Boolean):null;
  if(!item.project)return (listed || [...library.values()].filter(entry=>entry.group===item.group))
    .filter(entry=>entry.kind==='image');
  // Keep the order and filters of the originating folder. A cover in the strip
  // must never load the HTML article or the external site as an image.
  const source=listed || (caseProjects.includes(item)?caseProjects:[item]);
  return source.filter(entry=>entry.project && (entry===item || isProjectListed(entry.id))).map(entry=>{
    if(entry.kind==='image')return entry;
    return {...entry,previewCover:true,href:entry.original || entry.image,
      externalHref:publicationPlatform(entry)?entry.href:undefined};
  }).filter(entry=>entry.href);
}
const catalogTitle=item=>item.catalogTitle || item.title;
const searchText=value=>value.toLocaleLowerCase('ru').replaceAll('ё','е').replaceAll('‑','-').trim().replace(/\s+/g,' ');
function matchesSearch(item,query){
  return [item.title,catalogTitle(item),item.description].some(value=>value && searchText(value).includes(query));
}
// Full-size shortcuts share the Dock artwork. Small UI glyphs and project
// badges keep their own originals from the library.
const shortcutArt = new Map([
  ['design-games','design-games'], ['about','card'],
  ['cases','work'], ['profile','profile'], ['goodies','goodies'], ['tools','tools-open'], ['resources','resources'],
  ['certificates','certificates'], ['letters','letters'], ['thanks','thanks'], ['team','team'],
  ['archive-browser','browser'], ['cv','resume'], ['showreel-2025','showreel-2025'], ['showreel-2023','showreel-2023'],
  ['dribbble','dribbble'], ['behance','behance'], ['music','music'], ['channel','channel'],
  ['hh','hh'], ['linkedin','linkedin'], ['telegram','telegram'], ['email','mail']
]);
// The desktop art fits inside 64 CSS px. Finder and high-density screens keep the originals.
const smallShortcuts=new Set([
  'profile','goodies','design-games','showreel-2025','showreel-2023',
  'dribbble','behance','music','channel','hh','linkedin'
]);
// Load covered shortcuts eagerly, but let the visible lock screen finish first.
function shortcutImage(desktop,cls=''){
  const img=element('img',cls);
  if(desktop && document.querySelector('.desktop-lock[open]')) img.fetchPriority='low';
  return img;
}
function placeShortcutArt(slot,key,desktop=false) {
  const name=shortcutArt.get(key);
  if(!name)return false;
  const img=shortcutImage(desktop,'shortcut-art');
  const file='glass-'+name+(key==='tools'?'.svg':'.webp');
  const original='/assets/desktop/icons/'+file;
  if(desktop && smallShortcuts.has(key)){
    img.sizes='64px';
    img.srcset='/assets/desktop/icons/small/'+file+' 128w, '+original+(key==='design-games'?' 256w':' 192w');
  }
  img.src=original;
  img.alt='';img.draggable=false;
  slot.classList.add('has-art');
  slot.append(img);
  return true;
}
function art(src,cls=''){
  const image=element('img',cls);
  image.src='/assets/desktop/icons/'+src;
  image.alt='';image.draggable=false;
  return image;
}
function fileLink(item, desktop=false, huge=false, shelf=false){
  const link=element('a',desktop?'object shortcut':'file');
  if(item.project)link.classList.add('case-file');
  const title=catalogTitle(item);
  link.href=previewUri(item);
  link.dataset.file=item.id;
  link.title=item.description ? item.title+' — '+item.description : item.title;
  const platform=publicationPlatform(item);
  if(desktop && item.id==='avora'){
    link.setAttribute('aria-haspopup','dialog');
  }else if(item.kind==='link' || platform){
    link.href=item.href;
    if(item.id==='email')link.setAttribute('aria-haspopup','dialog');
    else if(item.id!=='channel'){link.target='_blank';link.rel='noopener';}
  }
  const icon=element('span','file-icon');
  icon.setAttribute('aria-hidden','true');
  const iconSrc=item.icon || ((desktop || shelf) && item.shortcutIcon);
  const src=(huge && item.preview) || iconSrc || item.thumbnail || item.image;
  const illustrated=item.kind==='pdf' && !huge
    ? placeShortcutArt(icon,'cv')
    : (desktop || shelf || item.kind==='link') && placeShortcutArt(icon,item.id,desktop);
  if(!illustrated && src){
    const photo=shortcutImage(desktop);
    if(huge && item.previewSources){photo.sizes='(max-width:560px) 85vw, 360px';photo.srcset=item.previewSources;}
    photo.src=huge && !item.previewSources && item.kind==='image'?item.href:src;photo.alt='';photo.draggable=false;photo.loading=desktop?'eager':'lazy';
    if(iconSrc){
      const tile=element('span','brand-tile');tile.append(photo);icon.append(tile);
    }else if(item.thumbnail){
      const frame=element('span','archive-cover');frame.append(photo);icon.append(frame);
    }else icon.append(photo);
  }else if(!illustrated)icon.append(element('span','resource-icon',item.mark || '•'));
  if (!desktop && ((item.project && !iconSrc) || (item.kind==='image' && item.id!=='desktop-sketch') || item.thumbnail)) {
    const type=fileType(item);
    const badge=element('span','type-badge');
    badge.dataset.type=platform || item.kind;
    const typeArt=platform ? 'glass-'+platform.toLowerCase()+'.webp'
      : item.thumbnail ? 'glass-browser.webp'
      : item.kind==='image' ? 'folders/picture.png' : 'folders/notes.png';
    badge.append(art(typeArt));
    icon.append(badge);
    const destination=platform?'Открыть на '+platform+' в новой вкладке':type;
    link.title += ' · '+destination;
    link.setAttribute('aria-label',title+' — '+destination);
  }
  icon.dataset.kind=item.id;
  const label=element('span','filename',item.project?title.replaceAll('-','‑'):title);
  if(item.thumbnail){
    label.replaceChildren();
    item.title.split('_').forEach((part,index)=>{
      if(index)label.append('_',document.createElement('wbr'));
      label.append(part);
    });
  }
  link.append(icon,label);
  return link;
}
const primaryFolders=['cases','profile','goodies','tools','design-games','resources'];
function folderArtwork(key,opened=true,desktop=false) {
  if(key==='svyaz-call')return art('cases/svyaz.png','folder-art');
  if(key==='trash')return art('glass-trash.webp','folder-art');
  if(key==='dribbble-folder' || key==='behance-folder')key='resources';
  if(caseCategories.includes(key) || key==='interface')key='cases';
  const icon=element('span','folder-art folder-icon '+key);
  icon.setAttribute('aria-hidden','true');
  placeShortcutArt(icon,key,desktop);
  if(primaryFolders.includes(key)){
    icon.classList.add('foldable');
    icon.toggleAttribute('data-open',opened);
  }
  return icon;
}
function folderButton(key, desktop = false) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.dataset.folder = key;
  btn.className = desktop ? 'object folder-object' : 'side-item';
  const icon=folderArtwork(key,false,desktop);
  icon.setAttribute('aria-hidden','true');
  const label = document.createElement('span');
  label.className = 'filename';
  label.textContent = groups.get(key);
  btn.append(icon, label);
  return btn;
}

// Keep the order stable because freePositions follows the same list.
const desktopItems = [
  ['cases',0,0], ['profile',0,1], ['archive-browser',0,2], ['cv',0,3],
  ['showreel-2025',2,'bottom'], ['showreel-2023',3,'bottom'],
  ['dribbble',2,0], ['behance',3,0], ['music',3,2], ['channel',0,4],
  ['hh',3,1], ['linkedin',2,1], ['goodies',3,'middle'],
  ['pet-game',4,'bottom'], ['design-games',0,'bottom'], ['paper-toss',1,'bottom'],
  ['tools',2,'middle'], ['avora',1,0]
];
const mobileGroups = [
  ['cases','profile','archive-browser'],
  ['cv','channel','music'],
  ['dribbble','behance','linkedin'],
  ['hh','showreel-2025','showreel-2023'],
  ['goodies','tools','avora'],
  ['design-games','paper-toss','pet-game']
].flat();
const mobileOrder = new Map(mobileGroups.map((key,index) => [key,index]));
const freePositions=[[12,12],[12,30],[12,48],[12,66],[28,47],[37,20],
  [73,12],[89,25],[68,35],[87,49],[70,63],[89,75],[55,47],[73,49],[12,84],[46,84],[58,18],[25,14]];
const defaultShortcuts = new Set(desktopItems.map(([key])=>key));
const shortcutKey = node => node.dataset.file || node.dataset.folder;
const shortcutStorage = 'desktop-shortcuts';
const layoutModes = ['grouped','free','name'];
let deskView = 'grouped';
let positions = new Map(), shortcuts = new Set(), trash = new Set();
let removedLegacyShortcut = false;
try {
  const saved = JSON.parse(localStorage.getItem(shortcutStorage));
  if (saved) {
    if (layoutModes.includes(saved.layout)) deskView = saved.layout;
    shortcuts = new Set(saved.shortcuts.filter(key=>typeof key==='string' && !defaultShortcuts.has(key)));
    positions = new Map(saved.positions.filter(([,point])=>Array.isArray(point) &&
      point.length===2 && point.every(value=>Number.isFinite(value) && value>=0 && value<=100)));
    if (saved.version !== 3 && deskView==='grouped') {
      for(const key of ['cases','profile','archive-browser','cv'])positions.delete(key);
      removedLegacyShortcut=true;
    }
    if (saved.version !== 3 && saved.version !== 2 && shortcuts.delete('mbank')) {
      positions.delete('mbank');
      removedLegacyShortcut = true;
    }
  }
} catch {}
try { trash = new Set(JSON.parse(sessionStorage.getItem('desktop-trash') || '[]')); } catch {}

// A built-in archive and its desktop shortcut share one tile. Keep the two
// visibility flags independent so a new shortcut can't revive a cleared archive.
let clearedTrash=new Set(),lastClear=[];
let clearedArchives=new Set(),lastArchives=[];
try {
  const saved=JSON.parse(sessionStorage.getItem('desktop-bin-cleared') || '{}');
  clearedTrash=new Set(saved.cleared);lastClear=saved.undo || [];
  clearedArchives=new Set(saved.archives ?? saved.cleared);
  lastArchives=saved.undoArchives ?? lastClear;
}catch{}
function binKeys(){
  const archived=[...library.values()].filter(item=>item.group==='trash' && !clearedArchives.has(item.id)).map(item=>item.id);
  const removed=[...trash].filter(key=>!clearedTrash.has(key) && (groups.has(key) || library.has(key)));
  return [...new Set([...archived,...removed])].filter(isProjectListed);
}
function refreshBins(){
  const count=binKeys().length;
  document.body.dataset.binFull=String(count>0);
  document.querySelector('.trash-button').setAttribute('aria-description',count?'Объектов в корзине: '+count:'Корзина пуста');
  for(const [panel,finder] of finders)if(panel.dataset.finderRoot==='trash')finder.renderFiles();
}
function emptyBin(origin){
  const keys=binKeys();
  if(!keys.length)return;
  const panel=origin.closest('.finder');
  const files=panel.querySelector('.files');
  spinBin(files);
  for(const finder of finders.keys()){
    if(finder.dataset.finderRoot==='trash')finder.querySelector('input').value='';
  }
  lastClear=keys;
  lastArchives=keys.filter(key=>library.get(key)?.group==='trash' && !clearedArchives.has(key));
  for(const key of lastArchives)clearedArchives.add(key);
  for(const key of lastClear)clearedTrash.add(key);
  saveDesktop();refreshBins();
  if(!document.body.hasAttribute('data-pointer-input'))files.querySelector('.bin-empty button')?.focus({preventScroll:true});
}
function undoEmptyBin(event){
  const panel=event.currentTarget.closest('.finder');
  scatterBin(panel.querySelector('.files'));
  panel.querySelector('input').value='';
  for(const key of lastArchives)clearedArchives.delete(key);
  for(const key of lastClear)clearedTrash.delete(key);
  lastClear=[];lastArchives=[];saveDesktop();refreshBins();
  panel.querySelector('.bin-command').focus({preventScroll:true});
}
const objectCount=new Intl.PluralRules('ru');
function countObjects(n){
  return n+' '+({one:'объект',few:'объекта'}[objectCount.select(n)] || 'объектов');
}
function confirmEmptyBin(origin){
  if(!compact.matches){
    // A search filters the list, but clearing applies to the whole bin.
    const pane=origin.closest('.finder');
    const total=binKeys().length;
    if(pane.querySelectorAll('.files .file').length===total){emptyBin(origin);return;}
    const rect=origin.getBoundingClientRect();
    showMenu(rect.left,rect.bottom+4,[
      ['Очистить всю корзину · '+countObjects(total),()=>emptyBin(origin),null,null,toolbarIcon('broom')],
      ['Отмена',()=>{}]
    ],origin,!document.body.hasAttribute('data-pointer-input'));
    return;
  }
  actionSheet('Очистить корзину?',origin,[
    ['Очистить корзину',()=>emptyBin(origin),null,null,toolbarIcon('broom')],
    ['Отмена',()=>{}]
  ],body=>{
    body.prepend(element('p','bin-confirm','После очистки можно вернуть '+countObjects(binKeys().length).replace(' ','\u00a0')+', пока открыта эта вкладка.'));
  });
}
function emptyBinState(){
  const state=element('div','bin-empty');
  state.append(art('glass-trash.webp'),element('strong','','Корзина пуста'));
  if(lastClear.length){
    const undo=element('button','','Вернуть '+countObjects(lastClear.length));
    undo.prepend(art('folders/archive.png'));
    undo.onclick=undoEmptyBin;
    state.append(element('p','','Последнюю очистку можно отменить.'),undo);
  }
  return state;
}
function saveDesktop() {
  try {
    localStorage.setItem(shortcutStorage,JSON.stringify({
      version:3,layout:deskView,shortcuts:[...shortcuts],positions:[...positions]
    }));
    sessionStorage.setItem('desktop-bin-cleared',JSON.stringify({
      cleared:[...clearedTrash],undo:lastClear,archives:[...clearedArchives],undoArchives:lastArchives
    }));
    sessionStorage.setItem('desktop-trash',JSON.stringify([...trash]));
  } catch {}
}
if (removedLegacyShortcut) saveDesktop();
function moveShortcuts(keys, restore) {
  for (const key of keys) {
    if (restore) trash.delete(key); else {trash.add(key);clearedTrash.delete(key);}
  }
  saveDesktop();
  arrangeDesktop();
  refreshBins();
  notify(restore?(keys.length===1?'Ярлык возвращён на стол':'Ярлыки возвращены на стол')
    :keys.length===1?'Ярлык в корзине':'Ярлыки в корзине');
}
function restoreShortcut(key){
  if(defaultShortcuts.has(key) || shortcuts.has(key))moveShortcuts([key],true);
  else placeShortcut(key);
}
// Start with enough room for every measured touch target, then move them off-grid.
function scatterMobileShortcuts() {
  if (!compact.matches || deskView !== 'free' || !stage.children.length) return;
  const width = stage.clientWidth;
  const floor = parseFloat(getComputedStyle(stage).paddingBottom);
  const items = [...stage.children].map(node => ({node,w:node.offsetWidth,h:node.offsetHeight}));
  const gap = 7;
  const columns = Math.max(1,Math.floor((width - gap) / (items[0].w + gap)));
  const rowHeight = Math.max(...items.map(item => item.h)) + gap;
  const height = Math.max(stage.parentElement.clientHeight - floor,Math.ceil(items.length / columns) * rowHeight + gap);
  for (const [i,item] of items.entries()) {
    item.x = gap + i % columns * (item.w + gap);
    item.y = gap + Math.floor(i / columns) * rowHeight;
  }
  // Same seed on resize and reopen keeps navigation predictable. Each trial
  // respects every other icon, including the second line of a long label.
  let seed = 137;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  for (let pass = 0; pass < 3; pass++) {
    for (const item of items) {
      for (let attempt = 0; attempt < 48; attempt++) {
        const x = Math.round(gap + random() * Math.max(0,width - item.w - 2 * gap));
        const y = Math.round(gap + random() * Math.max(0,height - item.h - 2 * gap));
        const overlap = items.some(other => other !== item &&
          x < other.x + other.w + gap && x + item.w + gap > other.x &&
          y < other.y + other.h + gap && y + item.h + gap > other.y);
        if (!overlap) { item.x = x; item.y = y; break; }
      }
    }
  }
  for (const {node,x,y} of items) {
    node.style.setProperty('--scatter-x',x + 'px');
    node.style.setProperty('--scatter-y',y + 'px');
  }
}
new ResizeObserver(scatterMobileShortcuts).observe(stage.parentElement);
document.fonts.ready.then(scatterMobileShortcuts);
function arrangeDesktop() {
  const previous = iconPositions(stage);
  const activeKey = stage.contains(document.activeElement) ? shortcutKey(document.activeElement) : null;
  const entries = [...desktopItems,...[...shortcuts].map(key=>[key])]
    .filter(([key])=>!trash.has(key) && isProjectListed(key) && (groups.has(key) || library.has(key)))
    .map(([key,column,row])=>{
      const node = groups.has(key)?folderButton(key,true):fileLink(library.get(key),true);
      node.draggable = false;
      return {node,column,row,key,name:groups.get(key) || catalogTitle(library.get(key))};
    });
  const byName = deskView==='name';
  if (byName) entries.sort((a,b)=>compareNames(a.name,b.name));
  if (compact.matches && deskView==='grouped') {
    entries.sort((a,b) => (mobileOrder.get(a.key) ?? mobileOrder.size) - (mobileOrder.get(b.key) ?? mobileOrder.size));
  }
  const rowsPerSide = Math.ceil(entries.length/4);
  stage.dataset.layout=deskView;
  stage.classList.toggle('many-shortcuts',byName && rowsPerSide>5);
  const columns = ['var(--edge)','calc(var(--edge) + var(--step))','calc(100% - var(--edge) - var(--step))','calc(100% - var(--edge))','calc(var(--edge) + 2 * var(--step))','calc(100% - var(--edge) - 2 * var(--step))'];
  for (const [index,{node,column,row,key}] of entries.entries()) {
    if(row!==undefined && deskView==='grouped')node.style.setProperty('--short-slot',key);
    const point = positions.get(key);
    if (byName) {
      const side = index < 2 * rowsPerSide ? 0 : 2;
      node.style.setProperty('--x',columns[side + index%2]);
      node.style.setProperty('--y','calc(var(--first-row) + '+Math.floor((index-side*rowsPerSide)/2)+' * var(--row-step))');
    } else if (point || deskView==='free' && defaultShortcuts.has(key)) {
      const [x,y] = point || freePositions[desktopItems.findIndex(([id])=>id===key)];
      node.style.setProperty('--x',x+'%');
      node.style.setProperty('--y',y+'%');
      if (!compact.matches || deskView!=='grouped') node.style.order = String(Math.round(y));
    } else {
      node.style.setProperty('--x',columns[column] || '50%');
      const top = row==='bottom' ? 'calc(100% - 44px)'
        : row==='middle' ? 'var(--utility-center)'
        : 'calc(var(--first-row) + '+(row ?? 3)+' * var(--row-step))';
      node.style.setProperty('--y',top);
    }
  }
  stage.replaceChildren(...entries.map(entry=>entry.node));
  scatterMobileShortcuts();
  if(activeKey) entries.find(entry=>entry.key===activeKey)?.node.focus({preventScroll:true});
  revealIcons(stage,previous);
}
function setDesktopLayout(mode) {
  deskView = mode;
  for (const key of defaultShortcuts) positions.delete(key);
  saveDesktop();
  arrangeDesktop();
}
function placeShortcut(key, pointer) {
  const bounds = stage.getBoundingClientRect();
  const limits = {x:Math.min(64,bounds.width/2),y:Math.min(50,bounds.height/2)};
  let x, y;
  if (pointer) {
    x = pointer.clientX - bounds.left;
    y = pointer.clientY - bounds.top;
  } else {
    const icons = [...stage.querySelectorAll('.object')].map(node=>node.getBoundingClientRect());
    const columns = Math.max(1,Math.floor(bounds.width/128)), rows = Math.max(1,Math.floor(bounds.height/100));
    const spots = Array.from({length:columns*rows},(_,i)=>[
      (i%columns+.5)*bounds.width/columns,(Math.floor(i/columns)+.5)*bounds.height/rows
    ]);
    const free = spots.find(([x,y])=>icons.every(box=>
      x+bounds.left+limits.x<=box.left || x+bounds.left-limits.x>=box.right ||
      y+bounds.top+limits.y<=box.top || y+bounds.top-limits.y>=box.bottom));
    [x,y] = free || [bounds.width/2,bounds.height/2];
  }
  const percent = (px,gutter,size)=>Math.max(gutter,Math.min(px,size-gutter))/size*100;
  positions.set(key,[percent(x,limits.x,bounds.width),percent(y,limits.y,bounds.height)]);
  if (!defaultShortcuts.has(key)) shortcuts.add(key);
  trash.delete(key);
  saveDesktop();
  arrangeDesktop();
  refreshBins();
  notify('Ярлык добавлен на стол');
}
enableDesktopSelection(stage,(nodes,event,inBin)=>{
  if (inBin) {
    const keys=nodes.map(shortcutKey);
    moveShortcuts(keys,false);
    return ()=>{
      const restorable=keys.filter(key=>trash.has(key) && !clearedTrash.has(key));
      if(restorable.length)moveShortcuts(restorable,true);
    };
  }
  if(deskView==='name'){
    const bounds=stage.getBoundingClientRect();
    for (const icon of stage.children) {
      const rect=icon.getBoundingClientRect();
      positions.set(shortcutKey(icon),[
        (rect.left-bounds.left+rect.width/2)/bounds.width*100,
        (rect.top-bounds.top+rect.height/2)/bounds.height*100
      ]);
    }
    deskView='free';
  }
  for (const node of nodes) {
    positions.set(shortcutKey(node),['--x','--y'].map(axis=>Number.parseFloat(node.style.getPropertyValue(axis))));
  }
  saveDesktop();
});
let finderDrag;
document.addEventListener('dragstart',event=>{
  const entry = event.target.closest('.files .file[draggable="true"]');
  if (!entry || !event.dataTransfer) return;
  finderDrag = shortcutKey(entry);
  event.dataTransfer.effectAllowed = 'copy';
  event.dataTransfer.clearData();
  event.dataTransfer.setData('application/x-portfolio-shortcut',finderDrag);
});
document.addEventListener('dragend',()=>{finderDrag=undefined;});
const workspace = stage.closest('.workspace');
const acceptsFinderDrop = event => finderDrag && (event.target===stage || event.target===workspace);
workspace.addEventListener('dragover',event=>{
  if (!acceptsFinderDrop(event)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
});
workspace.addEventListener('drop',event=>{
  if (!acceptsFinderDrop(event) || event.dataTransfer.getData('application/x-portfolio-shortcut')!==finderDrag) return;
  event.preventDefault();
  placeShortcut(finderDrag,event);
  finderDrag = undefined;
});

const choices={
  view:[['huge','Огромные значки'],['large','Крупные значки'],['small','Мелкие значки'],['table','Таблица']],
  sort:[['original','Исходный порядок'],['name','По имени'],['type','По типу']]
};
const searchClear=input=>input.parentElement.querySelector('.clear-search');
function connectSearch(input,render,scope,results,afterClear) {
  input.addEventListener('input',render);
  input.parentElement.addEventListener('click',event=>{
    if(!event.target.closest('input,button'))input.focus({preventScroll:true});
  });
  // Keep the caret in the field while activating its accessory, including on WebKit.
  const clear = searchClear(input);
  clear?.addEventListener('mousedown',event=>event.preventDefault());
  clear?.addEventListener('click',()=>{
    input.value='';
    input.focus({preventScroll:true});
    render();
    afterClear?.();
  });
  scope.addEventListener('keydown',event=>{
    if(event.isComposing)return;
    const options=[...results.querySelectorAll('a[href],button:not(:disabled)')];
    if(event.target===input){
      if(event.key==='Enter' && options.length){event.preventDefault();options[0].click();return;}
      moveOption(event,options,{edges:false});
    }else if(options.includes(event.target))moveOption(event,options);
  });
}
function emptyState(title = 'Ничего не найдено', icon = 'glass-search.svg') {
  const state = element('div','folder-empty');
  const heading = element('strong','',title);
  heading.setAttribute('role','status');
  state.append(art(icon),heading);
  return state;
}
function createFinder(){
  let dialog=mainFinder;
  if(finders.has(mainFinder)){
    dialog=finderTemplate.cloneNode(true);
    dialog.id='finder-'+(++finderNumber);
    for(const node of dialog.querySelectorAll('[id]'))node.id+='-'+finderNumber;
    dialog.setAttribute('aria-labelledby',dialog.querySelector('h2').id);
    const restore=document.querySelector('[data-restore="finder"]').cloneNode(true);
    restore.hidden=true;restore.dataset.restore=dialog.id;
    document.querySelector('[data-restore="finder"]').after(restore);
    mainFinder.after(dialog);registerWindow(dialog);
  }
  const search=dialog.querySelector('input');
  const files=dialog.querySelector('.files');
  const title=dialog.querySelector('.folder-title');
  const up=dialog.querySelector('.folder-up');
  const status=dialog.querySelector('.status');
  let folder;
  const binCommand=dialog.querySelector('.bin-command');
  binCommand.replaceChildren(toolbarIcon('broom'));
  binCommand.title='Очистить корзину';
  binCommand.setAttribute('aria-label',binCommand.title);
  binCommand.onclick=()=>confirmEmptyBin(binCommand);
  dialog.querySelector('.finder-settings').before(binCommand);
  const preferences={};
  // The profile can use a cover without changing the saved view of its subfolders.
  let showcase=true;
  try {
    const saved=localStorage.getItem('finder-profile-showcase');
    showcase=saved===null ? !localStorage.getItem('finder-profile-view') : saved==='true';
  } catch {}
  const profileView=()=>folder==='profile' && showcase;
  const albumView=()=>folder==='team';
  let stopPortrait,stopGame,backToAlbums;
  function setTitle(name,parent){
    title.textContent=name;
    if(parent)up.setAttribute('aria-label',name+' — вернуться в «'+groups.get(parent)+'»');
  }
  function syncPortrait(){
    stopPortrait?.();
    stopPortrait=dialog.classList.contains('front')
      ? watchPortrait(files.querySelector('.profile-about .file-icon')) : null;
  }
  dialog.addEventListener('windowfrontchange',syncPortrait);
  function readPreferences(section){
    for(const [option,fallback] of [['view','large'],['sort','original']]){
      const teamView=section==='team' && option==='view';
      preferences[option]=teamView?'albums':fallback;
      if(teamView)continue;
      try{
        const saved=localStorage.getItem('finder-'+section+'-'+option) ??
          (section==='trash' ? null : localStorage.getItem('finder-'+option));
        if(choices[option].some(([value])=>value===saved))preferences[option]=saved;
      }catch{}
    }
  }
  function itemsInFolder(){
    const query=searchText(search.value);
    const items=[...library.values()].filter(item=>inGroup(item,folder) && matchesSearch(item,query));
    // Keep the folder's own articles ahead of cross-listed shortcuts.
    if(folder==='goodies')items.sort((a,b)=>Number(b.group===folder)-Number(a.group===folder));
    return items;
  }
  function optionMenu(option){
    if(albumView() && option==='view')return [];
    const profileOptions=folder==='profile' && option==='view';
    const options=profileOptions ? [...choices.view,['showcase','Витрина']] : choices[option];
    const current=profileOptions && showcase ? 'showcase' : preferences[option];
    const icons={large:'grid',original:'grid',name:'sort',type:'table'};
    return options.map(([value,label])=>[label,()=>{
      if(profileOptions){
        showcase=value==='showcase';
        try{localStorage.setItem('finder-profile-showcase',String(showcase));}catch{}
      }
      if(value!=='showcase'){
        preferences[option]=value;
        const group=folder==='team'?'team':dialog.dataset.finderRoot;
        try{localStorage.setItem('finder-'+group+'-'+option,value);}catch{}
      }
      renderFiles();
    },null,current===value,toolbarIcon(icons[value] || value)]);
  }
  function showProfile(entries){
    const bio=entries.find(({node})=>node.dataset.file==='about')?.node;
    if(!bio)return false;
    const intro=element('div','profile-cover');
    const layout=element('div','profile-layout');
    const resume=fileLink(library.get('cv'),false,false,true);
    resume.className='profile-resume profile-tile';
    const portrait=element('div','profile-about');
    portrait.append(bio.querySelector('.file-icon'),bio);
    bio.classList.add('profile-bio','profile-tile');
    bio.prepend(art('glass-card.webp'));
    intro.append(portrait,resume);
    const grid=element('div','profile-folders');
    for(const {node} of entries){
      if(node===bio)continue;
      node.classList.add('profile-tile');
      grid.append(node);
    }
    layout.append(intro,grid);
    files.replaceChildren(layout);
    return true;
  }
  function emptyFolder(message) {
    if (!search.value) return emptyState(message,'glass-resources.webp');
    const state = emptyState();
    const reset = element('button','','Сбросить поиск');
    reset.onclick = () => searchClear(search).click();
    state.append(element('p','','По запросу «' + search.value + '» в этой папке нет совпадений.'),reset);
    return state;
  }
  function binEntry(key){
    const item=library.get(key);
    const isFolder=groups.has(key);
    const name=isFolder?groups.get(key):catalogTitle(item);
    const node=isFolder?folderButton(key):fileLink(item,false,false,true);
    if(isFolder){
      node.className='file';
      const art=node.firstElementChild;
      const icon=element('span','file-icon');
      icon.setAttribute('aria-hidden','true');
      art.replaceWith(icon);
      icon.append(art);
    }
    node.draggable=true;
    const type=isFolder?'Папка':fileType(item);
    const entry={node,name,type,group:'Архив'};
    if(!trash.has(key) || clearedTrash.has(key))return entry;
    entry.group='Рабочий стол';
    const button=element('button','bin-restore');
    button.type='button';
    button.title='Вернуть на стол: '+name;
    button.setAttribute('aria-label',button.title);
    button.append(toolbarIcon('monitor'),element('span','','На стол'));
    button.onclick=event=>{
      const index=[...files.querySelectorAll('.file')].indexOf(node);
      const top=files.scrollTop;
      restoreShortcut(key);
      files.scrollTop=top;
      if(event.detail===0){
        const nodes=files.querySelectorAll('.file');
        const next=nodes[Math.min(index,nodes.length-1)] || files.querySelector('button') || dialog;
        next.focus({preventScroll:true});
        next.scrollIntoView({block:'nearest'});
      }
    };
    entry.restore=button;
    return entry;
  }
  function renderBin(){
    const keys=binKeys();
    const query=searchText(search.value);
    const matches=keys.filter(key=>!query || (groups.has(key)
      ? searchText(groups.get(key)).includes(query) : matchesSearch(library.get(key),query)));
    const entries=sorted(matches.map(binEntry),preferences.sort);
    binCommand.hidden=!keys.length;
    binCommand.disabled=!entries.length;
    if(!entries.length){
      files.replaceChildren(keys.length?emptyFolder('Ничего не найдено'):emptyBinState());
    }else if(preferences.view==='table'){
      const table=folderTable(entries);
      if(entries.some(entry=>entry.restore)){
        const action=element('th','','Действие');
        action.scope='col';
        table.tHead.rows[0].append(action);
        entries.forEach(({restore},i)=>{
          const cell=table.tBodies[0].rows[i].insertCell();
          if(restore)cell.append(restore);
        });
      }
      files.replaceChildren(table);
    }else{
      files.replaceChildren(...entries.map(({node,restore})=>{
        const tile=element('div','bin-entry');
        tile.append(node);
        if(restore)tile.append(restore);
        return tile;
      }));
    }
    dialog.querySelector('.status').textContent=query && keys.length
      ? 'Найдено: '+entries.length+' из '+keys.length : countObjects(entries.length);
    files.scrollTop=0;
  }
  function renderFiles(){
    stopPortrait?.();
    stopPortrait=null;
    stopGame?.();
    stopGame=null;
    backToAlbums=null;
    if(albumView())setTitle(groups.get('team'),'profile');
    searchClear(search).hidden=!search.value && !(compact.matches && dialog.hasAttribute('data-searching'));
    const viewControl=dialog.querySelector('[data-finder-option=view]');
    viewControl.hidden=albumView();
    if(!viewControl.hidden)viewControl.firstElementChild.replaceWith(toolbarIcon(profileView()?'showcase':preferences.view==='large'?'grid':preferences.view));
    dialog.querySelector('.finder-settings').toggleAttribute('data-filtered', Boolean(search.value));
    files.dataset.view=preferences.view;
    binCommand.hidden=folder!=='trash';
    if(folder==='trash')return renderBin();
    const matches=itemsInFolder();
    const items=preferences.sort==='original' && caseCategories.includes(folder) ? orderedProjects(matches) : matches;
    const query=searchText(search.value);
    // The resource shelf opens service profiles directly. Their collections remain searchable.
    const subfolders = folder==='resources' ? [] : children[folder] || [];
    const folders=subfolders.filter(key=>searchText(groups.get(key)).includes(query));
    const nested=folders.map(key=>{
      const button=folderButton(key);
      button.className='file nested-folder';
      if(key==='letters' && (!profileView() || query) && ['large','small'].includes(preferences.view)){
        button.querySelector('.filename').textContent='Рекомендации';
        button.title=groups.get(key);
      }
      return button;
    });
    const useShowcase=profileView() && !query;
    const entries=sorted([
      ...nested.map(node=>({node,name:node.textContent,type:'Папка',group:groups.get(folder)})),
      ...items.map(item=>{
        const file=useShowcase && item.id==='about'
          ? {...item,image:'/assets/desktop/media/avatars/first-frame.webp'} : item;
        const useIcon=folder==='resources' || folder==='goodies' || folder==='tools' || (item.id==='about' && !useShowcase);
        const node=fileLink(file,false,preferences.view==='huge',useIcon);
        if(folder==='design-games'){
          node.title=item.title;
          node.setAttribute('aria-description',item.description);
        }
        return {node,name:catalogTitle(item),type:fileType(item),group:groups.get(item.group) || 'Видео'};
      })
    ],preferences.sort,caseCategories.includes(folder));
    for(const {node} of entries)node.draggable=true;
    if(albumView() && entries.length){
      const summary=(items.length===1?'1 альбом':items.length+' альбома')+' · '+items.reduce((sum,item)=>sum+item.gallery.length,0)+' фото';
      status.textContent=summary;
      stopGame=showAlbums(files,entries,library,(item,restoreCovers)=>{
        if(dialog.hasAttribute('data-searching'))finishSearch();
        setTitle(item.title,'team');
        status.textContent=item.gallery.length+' фото';
        up.focus({preventScroll:true});
        backToAlbums=()=>{
          backToAlbums=null;
          setTitle(groups.get('team'),'profile');
          status.textContent=summary;
          restoreCovers();
        };
      });
    }else if(useShowcase && showProfile(entries)){
      files.dataset.view='showcase';
      syncPortrait();
    }else{
      files.replaceChildren(...(preferences.view==='table' && entries.length ? [folderTable(entries)] : entries.map(e=>e.node)));
    }
    if(!files.childElementCount) files.append(emptyFolder('В папке пока нет файлов'));
    if(!albumView() || !items.length)status.textContent=folder==='design-games' && !query ? items.length+' игр' : 'Объектов: '+(items.length+folders.length);
    files.scrollTop=0;
  }
  function open(key,origin){
    const sameWindow=dialog.contains(document.activeElement);
    const focused=document.activeElement;
    const next=key==='cases'?'all':key==='interface'?'web':key;
    if(next===folder && (!dialog.hidden && !dialog.inert || dialog.dataset.minimized)){
      present(dialog,origin);return;
    }
    folder=next;
    delete dialog.dataset.searching;
    const isCases=caseCategories.includes(folder);
    tabs.hidden=!isCases;
    for(const tab of tabs.querySelectorAll('[role=tab]')){
      const active=tab.dataset.category===folder; tab.tabIndex=active?0:-1; tab.setAttribute('aria-selected',String(active));
      if(active)files.setAttribute('aria-labelledby',tab.id);
    }
    if(isCases)files.setAttribute('role','tabpanel');
    else {files.removeAttribute('role');files.removeAttribute('aria-labelledby');}
    search.value='';
    const parent=Object.keys(children).find(key=>children[key].includes(folder));
    setTitle(isCases?'Работы':groups.get(key),parent);
    dialog.toggleAttribute('data-subfolder',Boolean(parent));
    up.hidden=!parent;
    folders.hidden=Boolean(parent);
    if (parent) {
      up.append(title);
      up.onclick=()=>{
        if(backToAlbums)return backToAlbums();
        open(parent,up);
        const from=files.querySelector('[data-folder="'+key+'"]');
        (from || dialog).focus({preventScroll:true});
      };
    } else {
      up.after(title);
      up.onclick=null;
    }
    const section=isCases?'cases':parent || folder;
    if(folder==='team' || dialog.dataset.finderFolder==='team' || dialog.dataset.finderRoot!==section){
      readPreferences(folder==='team'?'team':section);
    }
    dialog.dataset.finderRoot=section;
    dialog.dataset.finderFolder=isCases?'cases':folder;
    for(const button of dialog.querySelectorAll('.sidebar [data-folder]')){
      button.setAttribute('aria-pressed',String(button.dataset.folder===section));
      button.firstElementChild.toggleAttribute('data-open',button.dataset.folder===section);
    }
    renderFiles();present(dialog,origin);
    if (compact.matches && isCases) {
      const active = tabs.querySelector('[aria-selected=true]');
      const left = active.offsetLeft, right = left + active.offsetWidth;
      if (left < tabs.scrollLeft) tabs.scrollLeft = left - 4;
      else if (right > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = right - tabs.clientWidth + 4;
    }
    if(sameWindow && focused.isConnected && focused.getClientRects().length) focused.focus({preventScroll:true});
  }
  const tabs=dialog.querySelector('.case-tabs');
  for(const key of caseCategories){
    const tab=element('button','',groups.get(key));
    tab.type='button';tab.dataset.category=key;tab.id=dialog.id+'-tab-'+key;
    tab.setAttribute('role','tab');tab.setAttribute('aria-controls',files.id);
    tabs.append(tab);
  }
  const disconnectTabs=connectCaseTabs(tabs,tab=>open(tab.dataset.category,tab));
  const sidebar=dialog.querySelector('.sidebar');
  for(const key of primaryFolders)sidebar.append(folderButton(key));
  const bin=folderButton('trash');
  const glyph=element('span','bin-art trash-glyph');glyph.setAttribute('aria-hidden','true');
  bin.firstElementChild.replaceWith(glyph);
  sidebar.append(element('hr','sidebar-divider'),bin);
  for (const button of dialog.querySelectorAll('[data-finder-option]')){
    const open=keyboard=>{
      const rect=button.getBoundingClientRect();
      showMenu(rect.left,rect.bottom+4,optionMenu(button.dataset.finderOption),button,keyboard);
    };
    button.onclick=e=>!menu.hidden && menuOrigin===button?hideMenu(true):open(e.detail===0);
    button.onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();e.stopPropagation();open(true);}};
  }
  const folders = dialog.querySelector('.folder-menu');
  folders.onclick=chooseFolder;
  function chooseFolder() {
    const entries=[...sidebar.querySelectorAll('[data-folder]')].map(button =>
      [groups.get(button.dataset.folder), () => open(button.dataset.folder, folders), null, button.getAttribute('aria-pressed') === 'true',
        folderArtwork(button.dataset.folder,button.getAttribute('aria-pressed')==='true')]);
    actionSheet('Папки',folders,entries);
  }
  const settings = dialog.querySelector('.finder-settings');
  function startSearch(){
    dialog.dataset.searching = '';
    searchClear(search).hidden = false;
    searchClear(search).setAttribute('aria-label','Закрыть и сбросить поиск');
    search.focus({preventScroll:true});
  }
  function finishSearch() {
    delete dialog.dataset.searching;
    searchClear(search).setAttribute('aria-label','Очистить поиск');
    searchClear(search).hidden = true;
    settings.focus({preventScroll:true});
  }
  search.addEventListener('keydown', event => {
    if (compact.matches && event.key === 'Escape') {
      event.stopPropagation();
      event.preventDefault();
      searchClear(search).click();
    }
  });
  settings.onclick = () => {
    const entries = [[folder==='trash'?'Поиск в корзине':'Поиск в папке',startSearch,null,null,toolbarIcon('search')]];
    if (search.value) entries.push(['Сбросить поиск', () => { search.value = ''; renderFiles(); },null,null,toolbarIcon('close')]);
    if(!albumView())entries.push(['Вид папки', {submenu:button => actionSheet('Вид папки', button, optionMenu('view'))},null,null,toolbarIcon('grid')]);
    entries.push(['Сортировка', {submenu:button => actionSheet('Сортировка', button, optionMenu('sort'))},null,null,toolbarIcon('sort')]);
    actionSheet('Действия с папкой', settings, entries);
  };
  connectSearch(search,renderFiles,dialog,files, () => {
    if (compact.matches && dialog.hasAttribute('data-searching')) finishSearch();
  });
  return {dialog,open,renderFiles,optionMenu,get backToAlbums(){return backToAlbums;},
    dispose(){stopGame?.();stopGame=null;backToAlbums=null;if(dialog!==mainFinder)disconnectTabs();}};
}

function openFolder(key,origin){
  let finder=finders.get(origin?.closest('.finder'));
  if(!finder){
    const shortcut=origin?.matches('.objects > .object') ? key : null;
    // A second click during the return trip reverses the existing flight.
    // Once the window has settled the same shortcut can open another copy.
    if(shortcut) for(const entry of finders.values()){
      const panel=entry.dialog;
      if(entry.shortcut===shortcut && panel.inert && !panel.dataset.minimized && panel.classList.contains('in-flight')){
        return present(panel,origin);
      }
    }
    if(mainFinder.hidden && !mainFinder.dataset.minimized)finder=finders.get(mainFinder);
    if(!finder){
      finder=createFinder();
      finders.set(finder.dialog,finder);
    }
    finder.shortcut=shortcut;
  }
  finder.open(key,origin);
}

function markSection(paper, requestedChapter){
  const offset=paper.getBoundingClientRect().top+32;
  const sections=[...paper.children];
  const scrollEnd=paper.scrollHeight-paper.clientHeight;
  let active=0;
  if(requestedChapter)active=sections.indexOf(requestedChapter);
  else if(paper.matches('.case-document,.profile-paper') && scrollEnd>2 && paper.scrollTop>=scrollEnd-2)active=sections.length-1;
  else sections.forEach((s,i)=>{if(s.getBoundingClientRect().top<=offset)active=i;});
  const isCase=paper.classList.contains('case-document');
  const toc=reader.querySelector(isCase?'.case-toc-links':'.outline .chapters');
  const buttons=toc.querySelectorAll('.chapter-link');
  const changed=buttons[active]?.getAttribute('aria-current')!=='location';
  buttons.forEach((b,i)=>b.setAttribute('aria-current',i===active?'location':'false'));
  if(isCase)caseOutline.mark(buttons.length,active);
  if(paper.classList.contains('pdf-paper') && buttons.length && changed){
    reader.querySelector('.pdf-position').textContent=(active+1)+' / '+buttons.length;
    const thumb=buttons[active], rail=reader.querySelector('.outline');
    if(rail.clientHeight){
      const rect=thumb.getBoundingClientRect(), view=rail.getBoundingClientRect();
      if(rect.bottom>view.bottom)rail.scrollTop+=rect.bottom-view.bottom+6;
      else if(rect.top<view.top+35)rail.scrollTop+=rect.top-view.top-35;
    }
  }
}
function setOutline(show){
  reader.classList.toggle('outline-open',show);
  reader.querySelector('.outline').inert=!show;
  reader.querySelector('[data-action=sidebar]').setAttribute('aria-expanded',String(show));
}
function setNext(){
  const index=sequence.indexOf(current.id);
  const next=library.get(sequence[(index+1)%sequence.length]);
  const button=reader.querySelector('[data-action=next]');
  button.hidden=current.kind==='pdf' || !next || next===current;
  button.dataset.next=next?.id || '';
  const label = current.project ? 'Следующий кейс' : 'Следующий документ';
  button.setAttribute('aria-label',label);
  button.title = label;
  button.querySelector('.next-title').textContent=next?.title || '';
}
const gameWindow=document.querySelector('#game-window');
let destroyArcade;
const exercises=new Map();
function openAppWindow(item,origin){
  const id=item.id+'-window';
  const existing=document.getElementById(id);
  if(existing){
    present(existing,origin);
    const instance=exercises.get(existing);
    instance?.readAddress?.(origin);
    return instance?.ready || instance;
  }
  const panel=document.querySelector('#practice-template').content.firstElementChild.cloneNode(true);
  panel.id=id;
  const tool=item.kind==='tool';
  if(tool)panel.classList.add('studio-window');
  panel.dataset.fileId=item.id;
  panel.setAttribute('aria-label',item.title);
  panel.querySelector('h2').append(item.title);
  panel.querySelector('.game-mark').src=item.icon;
  const slot=document.querySelector('[data-restore="game-window"]');
  const restore=slot.cloneNode(true);
  restore.hidden=true;
  restore.dataset.restore=id;
  slot.after(restore);
  gameWindow.after(panel);
  registerWindow(panel);
  present(panel,origin);
  const stage=panel.querySelector('.practice-stage');
  // Closing a window while the game is loading must also remove its Dock slot.
  exercises.set(panel,{destroy(){}});
  stage.setAttribute('aria-busy','true');
  const paper=item.id==='paper-toss';
  const typeTool=item.id==='typograph' || item.id==='fonts';
  const app=item.id==='typograph' ? import('./studio/typograph.js')
    : item.id==='fonts' ? import('./studio/fonts.js')
    : item.id==='compressor' ? import('./studio/compressor/compressor.js')
    : item.id==='converter' ? import('./studio/converter/converter.js')
    : item.effect ? import('./studio/graphics/graphics.js').then(module=>module.prepare(item.effect))
    : tool ? import('./studio/palette.js')
    : paper ? import('./paper-toss.js') : import('./design-practice.js');
  // Keep the shared studio rules before type.css even when the compressor opens first.
  const styles=gameStyles(typeTool ? 'type' : tool ? 'studio' : paper ? 'paper' : 'practice');
  const extraStyles=item.effect ? gameStyles('graphics')
    : ['compressor','converter'].includes(item.id) ? gameStyles(item.id) : null;
  const ready=Promise.all([app,styles,extraStyles]).then(([module])=>{
    if(!exercises.has(panel))return;
    const instance=tool ? module.mount(stage) : paper ? module.mountPaper(stage) : module.mountPractice(stage,item.id);
    exercises.set(panel,instance);
    if(paper && panel===document.activeElement)stage.querySelector('.pt-field')?.focus({preventScroll:true});
    return instance;
  }).catch(error=>{
    console.error(error);
    if(exercises.has(panel))stage.textContent='Не удалось открыть окно. Закройте его и попробуйте ещё раз.';
  }).finally(()=>stage.removeAttribute('aria-busy'));
  exercises.get(panel).ready=ready;
  return ready;
}
const parkedDocuments = new Map();
function parkDocument() {
  if (current) parkedDocuments.set(current.id, {item:current, scroll:reader.querySelector('.paper').scrollTop, maximized:reader.classList.contains('maximized'), sequence});
}
function openArchive(origin,selected){
  const pages=library.get('archive-browser').tabs.map(key=>library.get(key));
  browse(pages,origin,selected);
}
// The desktop shortcut offers both destinations. Folder entries are ordinary Behance links.
const avoraChooser=document.querySelector('.avora-chooser');
let avoraReturn;
function chooseAvora(item,push,origin){
  if(avoraChooser.open)return;
  if(push && location.hash!==uri(item.id)){
    history.pushState({avoraReturn:location.href},'',uri(item.id));
  }
  avoraReturn=history.state?.avoraReturn;
  avoraChooser.querySelector('.avora-behance').href=item.href;
  origin?.focus({preventScroll:true});
  avoraChooser.showModal();
  present(avoraChooser,origin);
  avoraChooser.querySelector('h2').focus({preventScroll:true});
}
avoraChooser.addEventListener('cancel',event=>{
  event.preventDefault();
  closeWindow(avoraChooser);
});
avoraChooser.addEventListener('click',event=>{
  if(event.target===avoraChooser)closeWindow(avoraChooser);
});
avoraChooser.addEventListener('keydown',event=>event.stopPropagation());
avoraChooser.addEventListener('contextmenu',event=>event.stopPropagation());
avoraChooser.addEventListener('close',()=>{
  if(avoraChooser.open || location.hash!==uri('avora'))return;
  if(avoraReturn)history.back();
  else history.replaceState(null,'',location.pathname+location.search);
});

async function openFile(id, series, push=true,origin,preview=false){
  const item=library.get(id);
  if(!item) {notify('Документ не найден');return;}
  if (!origin && (!push || document.activeElement === document.body)) {
    origin = document.querySelector('.finder.front .files [data-file="' + CSS.escape(id) + '"]') ||
      [...stage.children].find(node => node.dataset.file === id);
  }
  if(item.kind==='game' || item.kind==='tool'){
    if(push && location.hash!==uri(id))history.pushState(null,'',uri(id));
    if(item.id!=='pet-game')return openAppWindow(item,origin);
    present(gameWindow,origin);
    destroyArcade ??= mountPetGame(gameWindow.querySelector('.pet-arcade'),{arcade:true});
    return;
  }
  if(id==='avora' && !preview)return chooseAvora(item,push,origin);
  if(id==='channel'){openChannel(origin);return;}
  if(id==='email'){composeMail(item,origin);return;}
  if (item.kind==='link') {window.open(item.href,'_blank','noopener');return;}
  const album=item.kind==='album';
  if (album || item.kind==='video' || item.kind==='image' || item.kind==='publication' || (item.project && preview)) {
    const peers=album ? albumPhotos(item) : previewSeries(item,series);
    const photo=album ? Number(push ? origin?.dataset?.photo || 1 : new URLSearchParams(location.hash.slice(1)).get('photo')) : 1;
    const index=album ? (Number.isInteger(photo) && photo>=1 && photo<=peers.length ? photo-1 : 0)
      : peers.findIndex(entry=>entry.id===id);
    if(index<0){notify('Не удалось открыть изображение');return;}
    let address=previewUri(peers[index]);
    if(push && location.hash!==address)history.pushState({previewReturn:location.href},'',address);
    showPreview(peers,index,origin || document.activeElement,()=>{
      if(location.hash!==address)return;
      const next = foremost();
      const nextFile = next === reader ? current?.id : next?.dataset.fileId;
      const nextAddress = next?.dataset.previewUrl || location.pathname + location.search + (nextFile ? uri(nextFile) : '');
      // Go back only when the preceding history entry still describes the exposed window.
      if (next?.dataset.previewUrl && history.state?.previewReturn === nextAddress) history.back();
      else history.replaceState(null,'',nextAddress);
      if(item.kind!=='video' && !next && !document.querySelector('.finder:not([hidden],[inert])'))openFolder(item.project?'cases':item.group);
    },entry=>{
      address=previewUri(entry);
      history.replaceState(history.state,'',address);
      return location.href;
    });
    return;
  }
  if(item.kind==='browser'){
    if(push && location.hash!==uri(id))history.pushState(null,'',uri(id));
    openArchive(origin,item.tabs ? undefined : item.id);return;
  }
  const parked = parkedDocuments.get(id);
  parkedDocuments.delete(id);
  if (parked) series = parked.sequence;
  const previous = current && foremost() === reader && location.hash === uri(current.id) ? current.id : null;
  if (push && previous && previous !== id) {
    history.replaceState({...history.state, scroll: reader.querySelector('.paper').scrollTop}, '');
  }
  const serial=++generation;
  if(reader.hidden || reader.inert)readerFromCaseSwitcher=origin===casesTrigger;
  // The reader element is shared, but each parked document has its own window state.
  if (compact.matches && current?.id !== id) delete reader.dataset.minimized;
  current=item;
  syncParkedWindows();
  const siblings=item.project && inGroup(item,'all') ? caseProjects : [...library.values()].filter(i=>i.group===item.group);
  sequence=item.id==='about'?['about','cv']:(series?.includes(id)?series:siblings.map(i=>i.id))
    .filter(key=>key===id || isProjectListed(key) && (!item.project || library.get(key)?.kind==='article'));
  if(push && location.hash!==uri(id)) history.pushState({readerPrevious: previous, openedFromDesk: true},'',uri(id));
  const title=reader.querySelector('#document-title');
  title.textContent=item.id==='cv'?'Резюме.pdf':item.title;
  const openCasePage=reader.querySelector('.open-case-page');
  const fullscreen=item.project && !push && new URLSearchParams(location.hash.slice(1)).get('fullscreen')==='1';
  reader.toggleAttribute('data-case-tab',!!fullscreen);
  openCasePage.hidden=!item.project;
  if(item.project)openCasePage.href=casePagePath(item.id);
  else openCasePage.removeAttribute('href');
  const pdf=item.kind==='pdf';
  reader.classList.toggle('pdf-window',pdf);
  const back=reader.querySelector('.case-back');
  back.hidden=pdf;
  back.querySelector('span').textContent=item.project?item.title:'Назад';
  back.setAttribute('aria-label',item.project?'Назад · '+item.title:'Назад');
  reader.querySelector('[data-action=print-pdf]').hidden=!pdf;
  for(const action of reader.querySelectorAll('.download-document,.pdf-original')){
    action.hidden=!pdf;
    if(pdf)action.href=item.href;else action.removeAttribute('href');
  }
  if(pdf)reader.querySelector('.download-document').download=item.id==='cv'?'Артём Кузин — резюме.pdf':item.title+'.pdf';
  const sidebar=reader.querySelector('[data-action=sidebar]');
  sidebar.hidden=!!item.project;
  caseOutline.reset(!!item.project);
  sidebar.title=pdf?'Миниатюры страниц':'Оглавление';
  sidebar.setAttribute('aria-label',sidebar.title);
  const time=reader.querySelector('.reading-time');
  time.hidden=true;
  const mark=item.id==='about'
    ? Object.assign(element('img','document-mark'),{src:item.image,alt:''})
    : element('span','document-mark',item.mark || 'А');
  reader.querySelector('.outline-file').replaceChildren(mark,element('strong','',item.title),element('small','',groups.get(item.group)));
  if(pdf)reader.querySelector('.outline-file').replaceChildren(element('strong','','Страницы'),element('small','pdf-position'));
  setNext();
  reader.toggleAttribute('data-single-action',reader.querySelectorAll('.reader-tools > :not([hidden])').length === 1);
  setOutline(!item.project && matchMedia('(min-width: 681px)').matches);
  const article=element('article','paper');
  if(item.project)article.classList.add('case-document');
  article.tabIndex=0;article.setAttribute('aria-label','Содержание документа');
  const tocClass=item.project?'case-toc-links':'chapters';
  const toc=element('nav',tocClass);toc.setAttribute('aria-label','Оглавление документа');
  documentController?.abort();
  documentController = new AbortController();
  const {signal}=documentController;
  let chapterJump;
  function updateSection(requestedChapter){
    if(serial!==generation)return;
    if(requestedChapter)chapterJump={section:requestedChapter,top:article.scrollTop};
    else if(chapterJump && Math.abs(chapterJump.top-article.scrollTop)>1)chapterJump=null;
    markSection(article,chapterJump?.section);
  }
  reader.querySelector('.paper').replaceWith(article);reader.querySelector('.'+tocClass).replaceWith(toc);
  present(reader,origin,fullscreen ? true : parked?.maximized);
  article.setAttribute('aria-busy','true');
  try{await renderDocument(item,article,toc,updateSection,signal);}
  catch{article.append(element('p','', 'Не удалось открыть документ.'),Object.assign(element('a','source-link','Открыть оригинал'),{href:item.href}));}
  article.removeAttribute('aria-busy');
  if(serial!==generation)return;
  if(!item.project)applyTypography(article);
  applyTypography(toc);
  if(item.kind==='article'){
    const copy=[...article.children].filter(section=>!section.matches('.work-more')).map(section=>section.textContent);
    const words=copy.join(' ').trim().split(/\s+/).length;
    time.textContent='≈ '+Math.max(1,Math.round(words/200))+' мин';
    time.hidden=false;
  }
  if (parked || !push && history.state?.scroll) {
    article.scrollTop=parked?.scroll ?? history.state.scroll;
    updateSection();
  }
  article.addEventListener('scroll',()=>updateSection(),{passive:true,signal});
  if(!item.project)toc.addEventListener('click',()=>{if(matchMedia('(max-width:680px)').matches)setOutline(false);},{signal});
}
function closeWindow(panel,{restoreArchiveAddress=true}={}){
  if(panel===avoraChooser)panel.close();
  if (panel.matches('.image-preview')) { panel.querySelector('.preview-close').click(); return; }
  if(panel.classList.contains('web-window')){
    closeBrowser(panel);
    const other=foremost();
    if(other?.classList.contains('web-window')){
      history.replaceState(null,'',uri(other.dataset.fileId));return;
    }
    history.replaceState(null,'',location.pathname+location.search+(current && !reader.hidden?uri(current.id):''));
    return;
  }
  // A scrolled grid is cheaper to close with its existing scroll layer.
  if(compact.matches && panel.dataset.finderRoot==='cases'){
    const files=panel.querySelector('.files');
    files.toggleAttribute('data-close-at-top',files.scrollTop===0);
  }
  dismiss(panel,false,()=>{
    if(exercises.has(panel)){
      exercises.get(panel).destroy();
      exercises.delete(panel);
      forgetWindow(panel);
      document.querySelector('[data-restore="'+panel.id+'"]').remove();
      panel.remove();
    }
    if(panel===gameWindow){
      destroyArcade?.();
      destroyArcade=null;
    }
    finders.get(panel)?.dispose();
    if(panel!==mainFinder && finders.has(panel)){
      finders.delete(panel);forgetWindow(panel);
      document.querySelector('[data-restore="'+panel.id+'"]').remove();
      panel.remove();
    }
    if(panel===reader){
      // An outstanding document request can still finish on its detached article.
      const paper=reader.querySelector('.paper');
      paper.replaceWith(element('article','paper'));
    }
  });
  if(panel.matches('.game-window') && new URLSearchParams(location.hash.slice(1)).get('file')===panel.dataset.fileId){
    const next=foremost();
    const id=next===reader?current?.id:next?.dataset.fileId;
    history.replaceState(null,'',next?.dataset.previewUrl || location.pathname+location.search+(id?uri(id):''));
  }
  if(panel===reader){
    documentController?.abort();
    parkedDocuments.delete(current?.id);
    syncParkedWindows();
    current=null;++generation;
    const web=restoreArchiveAddress ? foremost() : null;
    history.replaceState(null,'',location.pathname+location.search+(web?.classList.contains('web-window')?uri(web.dataset.fileId):''));
  }
}
function closeCase(){
  closeWindow(reader,{restoreArchiveAddress:false});
  const cases=[...finders.keys()].filter(panel=>panel.dataset.finderRoot==='cases' && (!panel.hidden || panel.dataset.minimized)).sort((a,b)=>Number(b.style.zIndex)-Number(a.style.zIndex))[0];
  if(!cases || cases.hidden && !cases.dataset.minimized)openFolder('cases');
  else if(foremost()!==cases)present(cases);
}
function composeMail(item,origin){
  const panel=document.querySelector('#mail-window');
  const body=panel.querySelector('textarea');
  if(!panel.dataset.ready){
    const address=item.href.slice('mailto:'.length).split('?')[0];
    const copy=panel.querySelector('.mail-copy');
    copy.querySelector('span').textContent=address;
    copy.setAttribute('aria-label','Скопировать адрес '+address);
    copy.onclick=()=>copyText(address);
    const subject=panel.querySelector('input');
    const send=panel.querySelector('.mail-send');
    const update=()=>{
      const content=body.value.replaceAll('\n','\r\n');
      send.href='mailto:'+address+'?subject='+encodeURIComponent(subject.value)+'&body='+encodeURIComponent(content);
    };
    panel.addEventListener('input',update);
    update();
    body.setSelectionRange(body.value.length,body.value.length);
    panel.dataset.ready='true';
  }
  present(panel,origin);
  if(!compact.matches)body.focus({preventScroll:true});
}
async function copyText(value){
  try{await navigator.clipboard.writeText(value);notify('Скопировано');}
  catch{window.prompt('Скопируйте текст',value);}
}
function copyFile(id){copyText(location.origin+location.pathname+uri(id));}
function followAddress(){
  if(avoraChooser.open)closeWindow(avoraChooser);
  // Back from the chooser must leave the window underneath intact.
  if(avoraReturn){
    const returning=location.href===avoraReturn;
    avoraReturn=undefined;
    if(returning)return;
  }
  const params=new URLSearchParams(location.hash.slice(1));
  const id=params.get('file');
  const top=foremost();
  if(top?.matches('.game-window') && id!==top.dataset.fileId)closeWindow(top);
  if(id==='posters'){
    const poster=library.get('poster-ya-budu-govorit');
    if(!poster){openFolder('graphic');return;}
    history.replaceState(history.state,'',previewUri(poster));
    openFile(poster.id,null,false);
    return;
  }
  if(id)openFile(id,null,false,undefined,params.get('preview')==='1');
  else {
    closeBrowser();
    if(current)closeWindow(reader);
  }
}
function seriesFor(node) {
  const list=node.closest('.files,.case-options');
  return list ? [...list.querySelectorAll('[data-file]')].map(link=>link.dataset.file) : undefined;
}
let caseProjects=[];
function renderCaseOptions(){
  const query=searchText(caseQuery.value);
  const matches=caseProjects.filter(item=>matchesSearch(item,query));
  caseOptions.replaceChildren();
  for (const [section,label] of projectSections) {
    const projects=matches.filter(item=>projectSection(item)===section);
    if(!projects.length)continue;
    const heading=element('h3','case-option-heading',label);
    const list=element('ul','case-option-list');
    for(const item of projects){
      const row=element('li');
      const link=fileLink(item);
      link.classList.add('case-option');
      link.querySelector('.type-badge')?.remove();
      if(link.target==='_blank')link.append(toolbarIcon('external'));
      row.append(link);list.append(row);
    }
    caseOptions.append(heading,list);
  }
  if(!matches.length)caseOptions.append(emptyState());
  caseOptions.scrollTop=0;
  searchClear(caseQuery).hidden=!caseQuery.value;
  caseSwitcher.querySelector('[role=status]').textContent='Найдено: '+matches.length;
}
function closeCaseSwitcher(refocus=false){
  if(caseSwitcher.hidden)return;
  showSurface(caseSwitcher,false);
  casesTrigger.setAttribute('aria-expanded','false');
  if(refocus)casesTrigger.focus({preventScroll:true});
}
function positionCaseSwitcher(){
  const rect=casesTrigger.getBoundingClientRect();
  const width=document.documentElement.clientWidth;
  const left=Math.max(8,Math.min(rect.left,width-caseSwitcher.offsetWidth-8));
  caseSwitcher.style.left=(left-caseSwitcher.offsetParent.getBoundingClientRect().left)+'px';
}
function openCaseSwitcher(){
  if (compact.matches) return openWorksSheet(document.querySelector('.identity'));
  updates.close();hideMenu();
  closeBarSearch();
  caseQuery.value='';
  renderCaseOptions();
  showSurface(caseSwitcher,true);
  casesTrigger.setAttribute('aria-expanded','true');
  positionCaseSwitcher();
  caseQuery.focus({preventScroll:true});
}
function moveOption(event,options,{edges=true}={}){
  if(!options.length)return false;
  const index=options.indexOf(event.target);
  const last=options.length-1;
  const steps={
    ArrowDown:index<0 || index===last ? 0 : index+1,
    ArrowUp:index<=0 ? last : index-1
  };
  if(edges){steps.Home=0;steps.End=last;}
  const next=steps[event.key];
  if(next===undefined)return false;
  event.preventDefault();
  options[next].focus();
  return true;
}
connectSearch(caseQuery,renderCaseOptions,caseSwitcher,caseOptions);
caseSwitcher.parentElement.addEventListener('focusout',event=>{
  if(event.relatedTarget && !caseSwitcher.contains(event.relatedTarget) && event.relatedTarget!==casesTrigger)closeCaseSwitcher();
});
window.addEventListener('resize',()=>{if(!caseSwitcher.hidden)positionCaseSwitcher();});
let menuOrigin=null;
function hideMenu(focus=false){
  if(menu.hidden)return;
  showSurface(menu,false);
  menuOrigin?.closest('[aria-haspopup=menu]')?.setAttribute('aria-expanded','false');
  if(focus && menuOrigin?.isConnected)menuOrigin.focus({preventScroll:true});
}
function showMenu(x,y,entries,origin,keyboard=false){
  updates.close();hideMenu();closeBarSearch();closeCaseSwitcher();menuOrigin=origin;
  if (compact.matches) {
    const title = origin.querySelector('.filename')?.textContent || origin.getAttribute('aria-label') || 'Действия';
    return actionSheet(title, origin, entries);
  }
  if(origin.matches('[aria-haspopup=menu]'))origin.setAttribute('aria-expanded','true');
  menu.setAttribute('aria-label',origin.dataset.menu ? origin.textContent.trim() : 'Действия');
  menu.toggleAttribute('data-favorites',origin.dataset.menu==='favorites');
  menu.replaceChildren();
  for(const entry of entries){
    if(entry === null){
      menu.append(document.createElement('hr'));
      continue;
    }
    const [label,callback,key,checked,icon,state]=entry;
    const b=element('button');b.setAttribute('role','menuitem');
    b.append(element('span','command-label',label));
    if(icon)b.prepend(icon.cloneNode(true));
    b.tabIndex=-1;
    if(typeof checked==='boolean'){b.setAttribute('role','menuitemradio');b.setAttribute('aria-checked',String(checked));}
    if(key)b.append(element('kbd','',key));
    if(state)b.append(element('small','command-state',state));
    if(checked)b.append(toolbarIcon('check'));
    b.addEventListener('click',()=>{hideMenu(true);callback();});menu.append(b);
  }
  showSurface(menu,true);
  menu.style.left=Math.max(4,Math.min(x,document.documentElement.clientWidth-menu.offsetWidth-4))+'px';
  menu.style.top=Math.max(4,Math.min(y,innerHeight-menu.offsetHeight-4))+'px';
  (keyboard?menu.querySelector('button'):menu).focus({preventScroll:true});
}
configureBrowserMenus(showMenu, hideMenu);
function contextEntries(node){
  const file=node.closest('[data-file]');
  const group=node.closest('[data-folder]');
  const shortcut=node.closest('.objects .object');
  let shortcutCommands = [];
  if (shortcut) shortcutCommands = [null,['Убрать ярлык в корзину',()=>moveShortcuts([shortcutKey(shortcut)],false),null,null,folderArtwork('trash')]];
  else if (node.closest('.finder .files') && (file || group)) {
    const key = shortcutKey(file || group);
    const restore=node.closest('.bin-entry,tr')?.querySelector('.bin-restore');
    if (restore) {
      shortcutCommands = [null,['Вернуть на рабочий стол',()=>restore.click(),null,null,toolbarIcon('monitor')]];
    }else if (trash.has(key) || !defaultShortcuts.has(key) && !shortcuts.has(key)) {
      shortcutCommands = [null,['Создать ярлык на рабочем столе',()=>placeShortcut(key),null,null,toolbarIcon('plus')]];
    }
  }
  if(file && file.target==='_blank')return [
    ...(publicationPlatform(library.get(file.dataset.file))?[['Открыть в Preview',()=>openFile(file.dataset.file,seriesFor(file),true,file,true),null,null,toolbarIcon('picture')]]:[]),
    ['Открыть ресурс',()=>file.click(),null,null,toolbarIcon('external')],
    ['Скопировать адрес',()=>copyText(file.href),null,null,toolbarIcon('copy')],...shortcutCommands
  ];
  if(file) {
    const item=library.get(file.dataset.file);
    return [
      [item.id==='avora'?'Открыть AVORA':'Открыть предпросмотр',()=>openFile(item.id,seriesFor(file),true,file),null,null,toolbarIcon('picture')],
      ['Скопировать ссылку',()=>copyText(file.href),null,null,toolbarIcon('copy')],
      ...(groups.has(item?.group)?[['Показать в папке',()=>openFolder(item.group,file),null,null,toolbarIcon('windows')]]:[]),
      ...shortcutCommands
    ];
  }
  const search=['Поиск по портфолио',openBarSearch,'⌘ K',null,toolbarIcon('search')];
  if(group)return [['Открыть папку',()=>openFolder(group.dataset.folder,group),null,null,toolbarIcon('windows')],search,...shortcutCommands];
  const panel=node.closest('.os-window');
  if(panel)return windowCommands(panel);
  return [
    ['Написать Артёму',()=>openFile('telegram'),null,null,art('glass-telegram.webp','folder-art')],
    ['Скопировать почту',()=>copyText(library.get('email').href.slice(7)),null,null,art('glass-mail.webp','folder-art')],
    ['Открыть резюме',()=>openFile('cv'),null,null,art('glass-resume.webp','folder-art')],null,
    ['Упорядочить по имени',()=>setDesktopLayout('name'),null,null,toolbarIcon('sort')],
    ['Вернуть расположение',()=>setDesktopLayout('grouped'),null,null,toolbarIcon('grid')],search
  ];
}
function openCommands(node,x,y,keyboard=false){
  const origin=node.closest('button,a,[tabindex]') || document.querySelector('.identity');
  showMenu(x,y,contextEntries(node),origin,keyboard);
}
// Touch browsers differ on whether holding a file emits contextmenu. Let movement scroll normally.
let heldFile, holdTimer;
function cancelHold() { clearTimeout(holdTimer); heldFile = null; }
document.addEventListener('pointerdown', event => {
  cancelHold();
  const file = event.target.closest('.objects .object,.finder .files [data-folder],.finder .files [data-file]');
  if (!compact.matches || event.pointerType !== 'touch' || !file || !event.isPrimary) return;
  heldFile = {file, x:event.clientX, y:event.clientY};
  holdTimer = setTimeout(() => {
    if (!heldFile) return;
    openCommands(file,event.clientX,event.clientY);
    cancelHold();
  },550);
}, {passive:true});
document.addEventListener('pointermove', event => {
  if (heldFile && Math.hypot(event.clientX-heldFile.x,event.clientY-heldFile.y) > 8) cancelHold();
}, {passive:true});
for (const type of ['pointerup','pointercancel']) document.addEventListener(type,cancelHold);
document.addEventListener('contextmenu',e=>{
  cancelHold();
  if(!library.size || e.target.closest('input,textarea,.paper,.image-preview'))return;
  e.preventDefault();openCommands(e.target,e.clientX,e.clientY);
});
document.addEventListener('pointerdown',e=>{
  if(!updates.root.contains(e.target))updates.close();
  if(!menu.hidden && !menu.contains(e.target) && !e.target.closest('[aria-haspopup=menu]'))hideMenu();
  if(!caseSwitcher.hidden && !caseSwitcher.contains(e.target) && !casesTrigger.contains(e.target))closeCaseSwitcher();
});
menu.addEventListener('focusout',event=>{
  if(event.relatedTarget && !menu.contains(event.relatedTarget))hideMenu();
});
document.addEventListener('keydown',e=>{
  if(e.isComposing)return;
  if(e.key==='Escape' && updates.close(true)){e.preventDefault();return;}
  if(!library.size)return;
  if((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='k'){e.preventDefault();openBarSearch();return;}
  if(e.key==='Escape'){
    e.preventDefault();
    if(bar.classList.contains('expanded'))closeBarSearch(true);
    else if(!menu.hidden)hideMenu(true);
    else if(!caseSwitcher.hidden)closeCaseSwitcher(true);
    else if(finders.get(foremost())?.backToAlbums && !e.target.closest('.find-field'))finders.get(foremost()).backToAlbums();
    else if(e.target.closest('.finder .find-field') || e.target.closest('.finder .files') && e.target.closest('.finder').querySelector('input').value){
      const panel=e.target.closest('.finder');
      panel.querySelector('input').value='';
      finders.get(panel).renderFiles();
      panel.focus({preventScroll:true});
    }
    else if(foremost()===reader && caseOutline.closeFromKeyboard())return;
    else if(foremost()?.classList.contains('maximized'))zoom(foremost());
    else if(foremost())closeWindow(foremost());
    return;
  }
  if(!menu.hidden || !caseSwitcher.hidden){
    const top=caseSwitcher.hidden ? menuOrigin : casesTrigger;
    const editing=e.target===caseQuery && caseQuery.value;
    if(!editing && top?.hasAttribute('data-menu') && ['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();
      const buttons=[...document.querySelectorAll('[data-menu]:not([hidden])')];
      openTopMenu(buttons[(buttons.indexOf(top)+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length],true);return;
    }
    if(!caseSwitcher.hidden)return;
    if(e.key==='Tab'){hideMenu(true);return;}
    moveOption(e,[...menu.querySelectorAll('[role^=menuitem]')]);
    return;
  }
  if(e.key==='ContextMenu' || (e.shiftKey && e.key==='F10')){
    if(e.target.closest('input,textarea,.paper'))return;
    e.preventDefault();const r=e.target.getBoundingClientRect();openCommands(e.target,r.left+12,r.top+12,true);
  }
});
document.addEventListener('click',e=>{
  if (sheet.open && !e.target.closest('.mobile-sheet')) { e.preventDefault(); return; }
  const b=e.target.closest('[data-folder],[data-search],[data-file],[data-action],[data-restore]');
  if(!b || !library.size)return;
  const fromSheet = Boolean(b.closest('.mobile-sheet'));
  if (fromSheet) closeSheet();
  const fromCaseSwitcher=caseSwitcher.contains(b);
  if(fromCaseSwitcher)closeCaseSwitcher(true);
  if(b.hasAttribute('download') || (b.dataset.file && b.target==='_blank'))return;
  if(b.dataset.file && (e.metaKey||e.ctrlKey||e.shiftKey||e.altKey))return;
  e.preventDefault();
  let origin=fromSheet ? document.querySelector('.identity') : b;
  if(!fromSheet && updates.panel.contains(b))origin=updates.close(true);
  else if(fromCaseSwitcher)origin=casesTrigger;
  else if(hits.contains(b))origin=searchCommand;
  if(b.dataset.file)return openFile(b.dataset.file,seriesFor(b),true,origin);
  if(b.hasAttribute('data-search'))return openBarSearch();
  if(b.dataset.folder)return openFolder(b.dataset.folder,origin);
  if(b.dataset.restore){
    if(b.dataset.restore===avoraChooser.id)return openFile('avora',null,true,b);
    if(b.dataset.restore==='web-window')return openArchive(b);
    if (b.dataset.restore === 'reader') { parkedDocuments.delete(current?.id); syncParkedWindows(); }
    return present(document.getElementById(b.dataset.restore));
  }
  const panel=b.closest('.os-window');
  switch(b.dataset.action){
    case 'back':{
      if (history.state?.readerPrevious && (compact.matches || !current?.project)) { history.back(); break; }
      if (current && inGroup(current,'all')) { closeCase(); break; }
      const returnFolder = !current?.project && !history.state?.openedFromDesk && !document.querySelector('.finder:not([hidden],[inert])') && current?.group;
      closeWindow(reader);
      if (returnFolder && groups.has(returnFolder)) openFolder(returnFolder);
      break;
    }
    case 'close':
      if(panel===reader && current && inGroup(current,'all') && !readerFromCaseSwitcher && !compact.matches)closeCase();
      else closeWindow(panel);
      break;
    case 'zoom':zoom(panel);break;
    case 'minimize':minimizeWindow(panel);break;
    case 'sidebar':setOutline(!reader.classList.contains('outline-open'));break;
    case 'print-pdf':{
      const sheet=reader.querySelector('.pdf-paper');
      if(!sheet || b.disabled)break;
      b.disabled=true;
      Promise.all([...sheet.querySelectorAll('img')].map(image=>{image.loading='eager';return image.decode();}))
        .then(()=>{if(sheet.isConnected && foremost()===reader)window.print();})
        .catch(()=>notify('Не удалось загрузить страницы для печати'))
        .finally(()=>{b.disabled=false;});
      break;
    }
    case 'copy':copyFile(current.id);break;
    case 'next':openFile(b.dataset.next,sequence);break;
  }
});
const bar=document.querySelector('.bar-search');
const queryField=bar.querySelector('input');
const hits=bar.querySelector('.search-results');
const searchCommand=bar.querySelector('.search-command');
const searchControls=bar.querySelector('.bar-search-controls');
function closeBarSearch(refocus=false){
  if(!bar.classList.contains('expanded'))return;
  showSurface(searchControls,false,compact.matches ? undefined : bar);
  bar.classList.remove('expanded');
  searchCommand.hidden=false;
  showSurface(hits,false);queryField.value='';
  searchCommand.setAttribute('aria-expanded','false');
  if (refocus) {
    const target = compact.matches && foremost()?.classList.contains('maximized') ? foremost() : searchCommand;
    target.focus({preventScroll:true});
  }
}
function showHits(){
  const q=searchText(queryField.value);
  hits.replaceChildren();
  hits.classList.toggle('quick-access',!q);
  showSurface(hits,true);
  if(!q){
    hits.append(element('p','quick-label','Быстрый доступ'));
    for (const id of ['zavod','certificates','cv']) {
      const item=library.get(id);
      if (!item && !groups.has(id)) continue;
      const option=item ? fileLink(item) : folderButton(id);
      if (item) option.firstElementChild.replaceWith(art(id==='cv'?'glass-resume.webp':'cases/zavod.png','folder-art'));
      option.append(toolbarIcon('next'));
      hits.append(option);
    }
    return;
  }
  for(const [key,label] of groups){
    if(key!=='interface' && searchText(label).includes(q))hits.append(folderButton(key));
  }
  for(const item of library.values()){
    if(isProjectListed(item.id) && matchesSearch(item,q))hits.append(fileLink(item));
  }
  if(!hits.childElementCount){
    const empty=emptyState();
    const action=element('button','','Все работы');
    action.dataset.folder='cases';
    action.prepend(toolbarIcon('grid'));
    empty.append(element('p','','Попробуйте другое название или откройте все работы.'),action);
    hits.append(empty);
  }
}
function fitSearchResults() {
  if (!compact.matches || !bar.classList.contains('expanded')) return;
  const viewport = window.visualViewport;
  const bottom = viewport ? viewport.offsetTop + viewport.height : innerHeight;
  hits.style.setProperty('--search-space', Math.max(0,bottom - bar.getBoundingClientRect().bottom - 18) + 'px');
}
window.visualViewport?.addEventListener('resize',fitSearchResults);
window.visualViewport?.addEventListener('scroll',fitSearchResults);
function openBarSearch(){
  updates.close();hideMenu();closeCaseSwitcher();bar.classList.add('expanded');
  searchCommand.setAttribute('aria-expanded','true');
  fitSearchResults();
  showSurface(searchControls,true,compact.matches ? undefined : bar);
  searchCommand.hidden=true;
  queryField.focus({preventScroll:true});showHits();
}
connectSearch(queryField,showHits,bar,hits);
bar.querySelector('.search-dismiss').onclick=()=>closeBarSearch(true);
hits.addEventListener('click',event=>{if(event.target.closest('a,button'))closeBarSearch(true);});
bar.addEventListener('focusout',e=>{if(e.relatedTarget && !bar.contains(e.relatedTarget))closeBarSearch();});
document.addEventListener('pointerdown',e=>{if(!bar.contains(e.target))closeBarSearch();});
const menus={
  identity:()=>[
    ['Обо мне',()=>openFile('about'),null,null,art('glass-card.webp','folder-art')],
    ['Резюме',()=>openFile('cv'),null,null,art('glass-resume.webp','folder-art')],
    folderEntry('certificates'),folderEntry('team'),
    null,folderEntry('goodies'),folderEntry('tools'),folderEntry('resources'),folderEntry('cases'),
    null,
    ['Написать в Telegram',()=>openFile('telegram'),null,null,art('glass-telegram.webp','folder-art')],
    ['Скопировать почту',()=>copyText(library.get('email').href.slice(7)),null,null,art('glass-mail.webp','folder-art')]
  ],
  view:()=>{
    const root=foremost()?.dataset.finderRoot;
    const options=root
      ? finders.get(foremost()).optionMenu('view')
      : [['grouped','По группам','grid'],['free','Свободно','windows'],['name','По имени','sort']].map(([mode,label,icon])=>
          [label,()=>setDesktopLayout(mode),null,deskView===mode,toolbarIcon(icon)]);
    if (compact.matches) return options;
    const search=['Найти на столе',openBarSearch,'⌘ K',null,toolbarIcon('search')];
    return options.length ? [...options,null,search] : [search];
  },
  favorites:favoriteEntries
};
function menuFolderArtwork(key) {
  const icon=folderArtwork(key,false);
  if(key==='certificates' || key==='team')icon.classList.add('foldable');
  return icon;
}
function folderEntry(key) {
  return [groups.get(key),()=>{
    const existing=panels.filter(p=>p.dataset.finderFolder===key && (p.dataset.minimized || !p.hidden && !p.inert))
      .sort((a,b)=>b.style.zIndex-a.style.zIndex)[0];
    if(existing)activateWindow(existing);
    else openFolder(key);
  },null,null,menuFolderArtwork(key)];
}
// Reuse the traffic lights so Preview, the browser and the reader keep their
// own close handlers, history, and Dock destinations.
function windowCommands(panel) {
  const press=color=>()=>panel.querySelector('.lights button.'+color).click();
  return [
    ['Свернуть в Dock',press('yellow'),null,null,toolbarIcon('minus')],
    [panel.classList.contains('maximized')?'Вернуть обычный размер':'На весь экран',press('green'),null,null,toolbarIcon('monitor')],
    ['Закрыть окно',press('red'),null,null,toolbarIcon('close')]
  ];
}
function windowEntry(panel, active) {
  const title=panel.querySelector('.window-bar h2,.preview-bar strong')?.textContent.trim() || panel.getAttribute('aria-label');
  const key=panel.dataset.finderFolder;
  const icon=key ? folderArtwork(key)
    : panel.querySelector('.preview-mark,.case-mark img,.game-mark') ||
      art('glass-'+(panel.matches('.web-window')?'browser':panel.id==='channel-window'?'channel':panel.id==='mail-window'?'mail':panel.matches('.pdf-window')?'resume':'card')+'.webp','folder-art');
  return [title,()=>activateWindow(panel),null,active===undefined?null:panel===active,icon,
    panel.dataset.minimized?'Свёрнуто':null];
}
function favoriteEntries(){
  const ids=['gpb','zavod','ritmod'].filter(id=>library.has(id) && isProjectListed(id));
  const launcher=document.querySelector(compact.matches?'.identity':'[data-menu=favorites]');
  return ids.map(id=>[catalogTitle(library.get(id)),()=>openFile(id,ids,true,launcher),
    null,null,art('cases/'+id+'.png','folder-art')]);
}
function openDesktopSheet(origin) {
  openSheet('Рабочий стол', origin, body => {
    const content = document.querySelector('#desktop-menu-layout').content.cloneNode(true);
    populateIcons(content);
    for (const slot of content.querySelectorAll('[data-folder-art]')) {
      slot.replaceWith(menuFolderArtwork(slot.dataset.folderArt));
    }
    body.append(content);
    const toggle = document.querySelector('.theme-slot .theme-toggle');
    const slot = toggle.parentElement;
    body.querySelector('.menu-appearance').append(toggle);
    const shortcuts=element('div','sheet-tools');
    const header=body.previousElementSibling;
    header.querySelector('.sheet-close').before(shortcuts);
    for (const [kind,label,icon] of [['updates','Что нового','bell'],['calendar','Календарь','calendar']]){
      const button=element('button');
      button.type='button';
      button.setAttribute('aria-label',label);
      button.setAttribute('aria-haspopup','dialog');
      button.append(toolbarIcon(icon));
      if(kind==='updates' && !updates.root.querySelector('.updates-dot').hidden)button.append(element('span','updates-dot'));
      button.onclick=()=>{
        button.querySelector('.updates-dot')?.remove();
        openSheet(label,button,content=>updates.mobilePanel(kind,content));
      };
      shortcuts.append(button);
    }
    const commands = {
      works:openWorksSheet,
      favorites:control=>actionSheet('Избранное',control,favoriteEntries()),
      folders:control => actionSheet('Все папки', control, [
        ...['cases','profile','certificates','team','goodies','tools','design-games','resources','trash'].map(folderEntry)
      ]),
      view:control => actionSheet(foremost()?.dataset.finderRoot?'Вид папки':'Расположение ярлыков', control, menus.view())
    };
    for (const control of body.querySelectorAll('[data-command]:not([hidden])')) {
      const key = control.dataset.command;
      if (key === 'view' && !menus.view().length) { control.hidden = true; continue; }
      if (commands[key]) {
        control.setAttribute('aria-haspopup','dialog');
        control.onclick = () => commands[key](control);
      } else control.onclick = () => {
        closeSheet();
        if (key === 'certificates') openFolder('certificates',origin);
        else openFile(key === 'resume' ? 'cv' : 'about',null,true,origin);
      };
    }
    return () => {shortcuts.remove();slot.append(toggle);};
  });
}
function openTopMenu(button,keyboard=false){
  if (compact.matches && button.dataset.menu === 'identity') return openDesktopSheet(button);
  if(button===casesTrigger){openCaseSwitcher();return;}
  const r=button.getBoundingClientRect();showMenu(r.left,r.bottom+4,menus[button.dataset.menu](),button,keyboard);
}
document.querySelectorAll('[data-menu]').forEach(button=>{
  button.addEventListener('click',event=>{
    if(!library.size)return;
    if(button===casesTrigger && !caseSwitcher.hidden){closeCaseSwitcher(true);return;}
    if(!menu.hidden && menuOrigin===button)hideMenu(true);else openTopMenu(button,event.detail===0);
  });
  button.addEventListener('keydown',e=>{
    if(e.key==='ArrowDown' && library.size){
      e.preventDefault();e.stopPropagation();openTopMenu(button,true);
    }
  });
});
const windowList = document.querySelector('.window-list');
function syncParkedWindows() {
  windowList.toggleAttribute('data-parked', [...parkedDocuments.keys()].some(id => id !== current?.id));
}
function minimizeWindow(panel) {
  if(panel===avoraChooser)panel.close();
  if (panel === reader && compact.matches) parkDocument();
  dismiss(panel,true);
  if (compact.matches) windowList.focus({preventScroll:true});
}
function activateWindow(panel) {
  if(panel===avoraChooser)return openFile('avora',null,true,windowList);
  if (panel.matches('.image-preview')) panel.dispatchEvent(new Event('activatepreview'));
  else if (panel.id==='web-window' && panel.dataset.minimized) openArchive();
  else present(panel);
  if (panel === reader) { parkedDocuments.delete(current?.id); syncParkedWindows(); }
  const id = panel === reader ? current?.id : panel.dataset.fileId;
  const address = panel.dataset.previewUrl || location.pathname + location.search + (id ? uri(id) : '');
  history.replaceState(history.state, '', address);
}
windowList.onclick = () => {
  const entries = panels.filter(panel => panel.dataset.minimized)
    .sort((a,b) => Number(b.style.zIndex) - Number(a.style.zIndex))
    .map(panel => windowEntry(panel));
  for (const {item} of parkedDocuments.values()) if (item.id !== current?.id) entries.push([item.title, () => openFile(item.id, null, true, windowList), null, null, toolbarIcon('notes')]);
  if (!compact.matches) {
    const bounds = windowList.getBoundingClientRect();
    return showMenu(bounds.left,bounds.bottom,entries,windowList,true);
  }
  if (entries.length) actionSheet('Свёрнутые окна', windowList, entries);
};

function openWorksSheet(origin) {
  openSheet('Работы', origin, body => {
    const field = element('input','sheet-query');
    field.type = 'search';
    field.placeholder = 'Поиск по работам';
    field.setAttribute('aria-label', field.placeholder);
    const results = element('div','sheet-results');
    const footer = element('footer','works-footer');
    const all = element('button','','Все работы');
    all.dataset.folder = 'cases';
    footer.append(all);
    function render() {
      results.replaceChildren();
      const query = searchText(field.value);
      for (const item of caseProjects) {
        if (!matchesSearch(item,query)) continue;
        const link = fileLink(item);
        link.append(element('small','work-type',fileType(item)));
        results.append(link);
      }
      if (!results.childElementCount) results.append(emptyState());
      results.scrollTop = 0;
    }
    body.append(field,results,footer);
    field.oninput = render;
    field.onkeydown = event => {
      if (event.key === 'Enter') { event.preventDefault(); results.querySelector('a,button')?.click(); }
      if (event.key === 'ArrowDown') { event.preventDefault(); results.querySelector('a,button')?.focus(); }
    };
    render();
  });
}
const sheet = document.querySelector('#mobile-sheet');
const identity = document.querySelector('.identity');
const brand = element('span','mobile-brand');
const brandContents = [...identity.children];
const menuIcon = toolbarIcon('menu');
identity.before(brand);
function syncShellMode() {
  const focused = document.activeElement === identity;
  if (compact.matches) {
    brand.append(...brandContents);
    identity.replaceChildren(menuIcon);
    identity.setAttribute('aria-label','Меню рабочего стола');
    bar.after(windowList,updates.root,identity);
  } else {
    identity.replaceChildren(...brandContents);
    identity.removeAttribute('aria-label');
    brand.after(identity);
    bar.before(windowList);
    document.querySelector('.theme-slot').after(updates.root);
  }
  const bell = updates.root.querySelector('.updates-trigger');
  bell.setAttribute('aria-controls',compact.matches ? 'mobile-sheet' : 'desktop-updates');
  bell.setAttribute('aria-haspopup','dialog');
  if (focused) identity.focus({preventScroll:true});
  if (library.size) arrangeDesktop();
  identity.setAttribute('aria-haspopup',compact.matches ? 'dialog' : 'menu');
  identity.setAttribute('aria-controls',compact.matches ? 'mobile-sheet' : 'commands');
  windowList.setAttribute('aria-haspopup',compact.matches ? 'dialog' : 'menu');
  windowList.setAttribute('aria-controls',compact.matches ? 'mobile-sheet' : 'commands');
  searchCommand.setAttribute('aria-controls','bar-search-controls');
  if (compact.matches) { hideMenu(); closeCaseSwitcher(); closeBarSearch(); updates.close(); }
}
compact.addEventListener('change',syncShellMode);
syncShellMode();
document.addEventListener('click', event => {
  if (event.target.closest('.mobile-sheet .update-card[href]:not([data-file])')) closeSheet();
});
const more = reader.querySelector('.reader-more');
more.onclick = () => {
  const isCase = Boolean(current?.project);
  const controls = [...reader.querySelectorAll('.reader-tools > :not([hidden])')]
    .filter(control => !isCase || control.dataset.action !== 'next' &&
      !(reader.matches('[data-case-tab].maximized') && control.matches('.open-case-page')));
  const entries = controls.map(control => [control.getAttribute('aria-label') || control.title,
    () => control.click(),null,null,control.querySelector('svg')]);
  const portfolioCase = current && inGroup(current,'all');
  actionSheet(portfolioCase ? 'Кейс' : 'Документ',more,entries,portfolioCase ? appendOtherCases : undefined);
};
function appendOtherCases(body) {
  const cases = caseProjects.filter(item => item.kind === 'article');
  const index = cases.findIndex(item => item.id === current.id);
  const others = index < 0 ? cases : [...cases.slice(index+1),...cases.slice(0,index)];
  if (!others.length) return;
  const section = element('section','other-cases');
  const title = element('h3','','Другие кейсы');
  const strip = element('div','sheet-case-strip');
  for (const item of others) {
    const card = element('a','sheet-case-card');
    card.href = casePagePath(item.id);
    card.dataset.file = item.id;
    const img = element('img');
    img.alt = ''; img.loading = 'lazy'; img.src = item.image;
    if (item.previewSources) { img.sizes='200px'; img.srcset=item.previewSources; }
    card.append(img,element('strong','',catalogTitle(item)));
    strip.append(card);
  }
  section.append(title,strip);
  body.append(section);
}
// Warm just the first rows of Finder, never full-size artwork or media.
function firstFolderPreviews(){
  if(!library.size || !document.querySelector('.desktop-lock[data-loading]') || navigator.connection?.saveData)return [];
  const items=[...library.values()];
  const covers=caseProjects.slice(0,8).map(item=>item.icon || item.thumbnail || item.image);
  const games=items.filter(item=>inGroup(item,'design-games')).slice(0,6);
  const extras=items.filter(item=>inGroup(item,'goodies') || inGroup(item,'tools'));
  return [
    ...covers.filter(src=>src?.endsWith('.webp')),
    ...[...games,...extras].map(item=>item.icon).filter(Boolean),
    ...children.profile.map(key=>'/assets/desktop/icons/glass-'+shortcutArt.get(key)+'.webp'),
    '/assets/desktop/media/avatars/first-frame.webp',
    '/assets/desktop/icons/folders/notes.png'
  ];
}

window.addEventListener('hashchange',()=>{if(library.size)followAddress();});
loadLibrary().then(items=>{
  library=items;
  updates.setLibrary(items);
  caseProjects=orderedProjects([...library.values()].filter(item=>inGroup(item,'all')));
  arrangeDesktop();refreshBins();followAddress();
})
  .catch(()=>{document.querySelector('.load-error').hidden=false;})
  .finally(()=>document.dispatchEvent(new CustomEvent('desktop-ready',{detail:{previews:firstFolderPreviews()}})));
