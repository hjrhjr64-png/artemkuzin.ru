import {compact,openSheet,closeSheet} from './mobile-shell.js';
import {present,dismiss,registerWindow,forgetWindow,raise} from './windows.js';
import {connectTabs} from './liquid-flow.js';
import {element} from './library.js';
import {toolbarIcon,populateIcons} from './toolbar-icons.js';

const main=document.querySelector('#web-window');
const template=main.cloneNode(true);
template.querySelectorAll('.window-edge').forEach(edge=>edge.remove());
const browsers=new Map();
const archiveTabs={
  tilda:['Tilda','Портфолио на Tilda'],
  'portfolio-1':['Классика','Классическое портфолио'],
  'portfolio-2':['Визитка','Сайт-визитка']
};
function archiveArt(key,preview=false){
  const image=element('img');
  if(key==='windows')image.loading='lazy';
  image.src='/assets/desktop/icons/viewers/'+(preview?'thumb-'+key+'.jpg':key+'.png');
  image.alt='';image.draggable=false;
  return image;
}
let nextId=0, windowId=0, openMenu, hideMenu;
export function configureBrowserMenus(open,hide){openMenu=open;hideMenu=hide;}

function httpAddress(text,base){
  try{
    const url=new URL(text,base);
    if(['https:','http:'].includes(url.protocol))return url.href;
  }catch{}
}
function externalCommand(url){
  return ['Открыть во внешнем браузере',()=>window.open(url,'_blank','noopener')];
}
function openWindow(item,url,title,origin){
  const panel=template.cloneNode(true);
  panel.id='archive-window-'+(++windowId);
  for(const node of panel.querySelectorAll('[id]'))node.id+='-'+windowId;
  panel.setAttribute('aria-labelledby',panel.querySelector('h2').id);
  populateIcons(panel);
  const dock=document.querySelector('[data-restore="web-window"]');
  const restore=dock.cloneNode(true);
  restore.hidden=true;restore.dataset.restore=panel.id;
  dock.after(restore);main.after(panel);registerWindow(panel);
  const browser=initBrowser(panel);
  present(panel,origin);browser.createTab(item,url,title).label.focus();
}
function initBrowser(panel){
  const viewport=panel.querySelector('.browser-viewport'),strip=panel.querySelector('.browser-tabs');
  const back=panel.querySelector('[id^=browser-back]'),forward=panel.querySelector('[id^=browser-forward]');
  const disconnectTabs=connectTabs(strip,'.browser-tab:has([aria-selected=true])');
  const mode=panel.querySelector('.desktop-mode');
  const title=panel.querySelector('h2');
  title.classList.remove('sr-only');
  const allTabs=element('button','archive-overview');
  const tabCount=element('span');
  allTabs.setAttribute('aria-haspopup','dialog');allTabs.setAttribute('aria-expanded','false');
  allTabs.append(archiveArt('windows'),tabCount);
  panel.append(allTabs);
  allTabs.onclick=()=>openSheet('Открытые вкладки',allTabs,body=>{
    for (const tab of tabs) {
      const current=tab===active;
      const button=element('button','archive-row');
      const info=element('span');
      if(current)button.setAttribute('aria-current','page');
      info.append(element('strong','',tab.displayName),element('small','',current?'Текущая вкладка':'Архив портфолио'));
      button.append(archiveArt(tab.item.id,true),info,toolbarIcon(current?'check':'next'));
      button.onclick=()=>{closeSheet();selectFromUI(tab);};
      body.append(button);
    }
  });
  let userMode = false, shortTabs = false;
  function chooseMode(desktop) {
    mode.setAttribute('aria-pressed', String(desktop));
    mode.title = desktop ? 'Десктопная версия · переключить на адаптивную' : 'Адаптивная версия · переключить на десктопную';
  }
  function fitPage(){
    if (!userMode) chooseMode(!compact.matches);
    const width=viewport.clientWidth,height=viewport.clientHeight;
    if(!width || !height)return;
    if(shortTabs!==(width<940)){
      shortTabs=width<940;
      for(const tab of tabs)tab.refreshLabel();
    }
    // Keep the archives' viewport stable when the user resizes or maximizes the window.
    const desktop=mode.getAttribute('aria-pressed')==='true';
    const pageWidth=desktop?1920:width,pageHeight=desktop?1080:height;
    viewport.style.setProperty('--page-width',pageWidth+'px');
    viewport.style.setProperty('--page-height',pageHeight+'px');
    viewport.style.setProperty('--page-scale',Math.min(width/pageWidth,height/pageHeight));
  }
  const sizes=new ResizeObserver(fitPage);
  sizes.observe(viewport);
  mode.onclick=()=>{
    const desktop=mode.getAttribute('aria-pressed')!=='true';
    userMode = true;
    chooseMode(desktop);
    fitPage();
  };
  const more = panel.querySelector('.browser-more');
  more.onclick = () => {
    const rect = more.getBoundingClientRect();
    openMenu(rect.left,rect.bottom,[
      [mode.getAttribute('aria-pressed') === 'true' ? 'Адаптивная версия' : 'Десктопная версия', () => mode.click()],
      externalCommand(active.history[active.index]),
      ['Закрыть вкладку',()=>removeTab(active)]
    ],more);
  };
  const tabs=[];
  let active,draggedTab;

  function update(){
    if(!active)return;
    const {history:trail,index,item}=active;
    panel.dataset.fileId=item.id;
    title.textContent='Браузер';
    const n=tabs.length;
    const form=new Intl.PluralRules('ru').select(n);
    tabCount.textContent=n+' '+({one:'вкладка',few:'вкладки',many:'вкладок'}[form]);
    panel.style.setProperty('--archive-still','url("'+item.thumbnail+'")');
    const address = panel.querySelector('.address');
    address.textContent=compact.matches?active.displayName:'Архив   /   '+item.title+'   /   '+(active.isHome?'Главная':active.displayName);
    address.title=trail[index];
    panel.querySelector('.open-tab').href=trail[index];
    back.disabled=!compact.matches && index===0;forward.disabled=index===trail.length-1;
    back.setAttribute('aria-label',index===0 && compact.matches?'Назад к архиву':'Назад');
  }
  function select(tab,focus=false){
    active=tab;
    for(const t of tabs){
      const current=t===tab;
      t.frame.hidden=!current;t.label.tabIndex=current?0:-1;
      // Some archives measure their layout only on load. A hidden tab has zero width.
      if(current && !t.frame.hasAttribute('src'))t.frame.src=t.history[t.index];
      t.label.setAttribute('aria-selected',String(current));
      t.node.classList.toggle('active',current);
      if(!current){
        try{t.frame.contentDocument?.querySelectorAll('video:not([muted]),audio').forEach(media=>media.pause());}catch{}
      }
    }
    update();
    tab.node.scrollIntoView({block:'nearest',inline:'nearest'});
    if(focus)tab.label.focus({preventScroll:true});
  }
  function selectFromUI(tab,focus=true){
    select(tab,focus);
    if(location.hash!=='#file='+tab.item.id)history.replaceState(null,'','#file='+tab.item.id);
  }
  function removeTab(tab){
    if(tabs.length===1){panel.querySelector('[data-action=close]').click();return;}
    const index=tabs.indexOf(tab);
    tabs.splice(index,1);tab.frame.remove();tab.node.remove();
    if(active===tab)selectFromUI(tabs[Math.min(index,tabs.length-1)]);
    else { update(); active.label.focus({preventScroll:true}); }
  }
  function navigate(tab,url){
    tab.expected=url;
    tab.frame.src=url;
    if(active===tab)update();
  }
  function createTab(item,url,title,background=false){
    const frame=element('iframe'),node=element('div','browser-tab'),label=element('button');
    const tabName=element('span');
    label.append(archiveArt(item.id),tabName);
    if(new URL(url).origin===location.origin)frame.allow='autoplay; fullscreen; picture-in-picture';
    frame.id='archive-page-'+(++nextId);frame.title=title;frame.setAttribute('role','tabpanel');
    label.id='archive-tab-'+nextId;label.setAttribute('role','tab');
    frame.setAttribute('aria-labelledby',label.id);label.setAttribute('aria-controls',frame.id);
    const close=element('button','tab-close');
    close.setAttribute('aria-label','Закрыть вкладку «'+title+'»');close.append(toolbarIcon('close'));
    const tab={item,frame,node,label,history:[url],index:0,expected:url};
    function nameTab(pageTitle) {
      tab.isHome=tab.history[tab.index]===new URL(item.href,location.href).href;
      const [shortName,displayName]=archiveTabs[item.id] || [item.title,item.title];
      tab.displayName=tab.isHome?displayName:pageTitle;
      tabName.textContent=tab.isHome?(compact.matches || shortTabs?shortName:item.title):tab.displayName;
      label.title=pageTitle;
      close.setAttribute('aria-label','Закрыть вкладку «'+tab.displayName+'»');
    }
    tab.refreshLabel=()=>nameTab(frame.title);
    nameTab(title);
    label.draggable=true;
    label.ondragstart=e=>{
      draggedTab=tab;
      e.dataTransfer.setData('text/uri-list',tab.history[tab.index]);e.dataTransfer.effectAllowed='copyMove';
    };
    label.ondragend=()=>{draggedTab=null;strip.classList.remove('drop-target');};
    label.onclick=event=>selectFromUI(tab,event.detail===0); close.onclick=()=>removeTab(tab);
    node.append(label,close);strip.append(node);tabs.push(tab);
    function record(){
      let actual;
      try{actual=frame.contentWindow.location.href;}catch{return;}
      if(actual==='about:blank')return;
      if(actual!==tab.expected && actual!==tab.history[tab.index]){
        tab.history.splice(tab.index+1,Infinity,actual);tab.index++;
      }else tab.history[tab.index]=actual;
      tab.expected=null;
      if(tab===active)update();
    }
    frame.addEventListener('load',()=>{
      record();
      const doc=frame.contentDocument;
      if(!doc)return;
      const pageTitle=doc.title.trim() || title;
      frame.title=pageTitle; nameTab(pageTitle);
      if(tab===active)update();
      frame.contentWindow.addEventListener('hashchange',record);
      function handleLink(e){
        const a=e.target.closest?.('a[href]');
        if(!a || e.defaultPrevented || a.hasAttribute('download') || e.altKey)return;
        if(e.type==='auxclick'?e.button!==1:e.button!==0)return;
        const url=new URL(a.href,doc.baseURI);
        if(!['http:','https:'].includes(url.protocol))return;
        if(url.origin!==location.origin){
          a.target='_blank';
          a.relList.add('noopener');
          return;
        }
        const newTab=a.target==='_blank' || e.metaKey || e.ctrlKey || e.shiftKey || e.button===1 || a.matches('.case__item-linkblock');
        if(!newTab && !['_top','_parent'].includes(a.target))return;
        e.preventDefault();
        if(newTab){
          const next=createTab(item,url.href,(a.querySelector('.case__card-title')?.textContent || a.textContent || url.hostname).trim());
          next.label.focus({preventScroll:true});
        }else{
          tab.history.splice(tab.index+1,Infinity,url.href);tab.index++;
          navigate(tab,url.href);
        }
      }
      function pageMenu(event,keyboard=false){
        if(event.target.closest?.('input,textarea,[contenteditable=true]'))return;
        const link=event.target.closest?.('a[href]');
        const url=httpAddress(link?link.href:tab.history[tab.index],doc.baseURI);
        if(!url)return;
        event.preventDefault();raise(panel);
        const target=link || doc.activeElement;
        const rect=frame.getBoundingClientRect(),scale=rect.width/frame.offsetWidth;
        const point=target.getBoundingClientRect();
        const x=rect.left+(keyboard?point.left+6:event.clientX)*scale;
        const y=rect.top+(keyboard?point.top+12:event.clientY)*scale;
        const caption=link?.textContent.trim() || (link?new URL(url).hostname:frame.title);
        const where=link?'ссылку':'страницу';
        const commands=[];
        if(new URL(url).origin===location.origin)commands.push(
          ['Открыть '+where+' в новой вкладке',()=>createTab(item,url,caption).label.focus()],
          ['Открыть '+where+' в новом окне',()=>openWindow(item,url,caption,tab.label)]
        );
        commands.push(externalCommand(url));
        openMenu(x,y,commands,target,keyboard);
      }
      doc.addEventListener('contextmenu',e=>pageMenu(e));
      doc.addEventListener('keydown',e=>{
        if(e.key==='ContextMenu' || (e.shiftKey && e.key==='F10'))pageMenu(e,true);
      });
      doc.addEventListener('pointerdown',()=>{hideMenu();raise(panel);});
      doc.addEventListener('dragstart',e=>{
        const link=e.target.closest?.('a[href]');
        const url=link && httpAddress(link.href,doc.baseURI);
        if(url && e.dataTransfer){
          e.dataTransfer.setData('text/uri-list',url);e.dataTransfer.setData('text/plain',url);
          e.dataTransfer.effectAllowed='copyLink';
        }
      });
      doc.addEventListener('click',handleLink);
      doc.addEventListener('auxclick',handleLink);
    });
    if(new URL(url).origin!==location.origin)frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-presentation');
    frame.hidden=background;
    viewport.append(frame);
    if(!background)select(tab);
    return tab;
  }
  strip.addEventListener('keydown',e=>{
    if(!e.target.matches('[role=tab]'))return;
    const i=tabs.indexOf(active);
    const at={ArrowLeft:(i+tabs.length-1)%tabs.length,ArrowRight:(i+1)%tabs.length,Home:0,End:tabs.length-1}[e.key];
    if(at!==undefined){e.preventDefault();selectFromUI(tabs[at]);}
    if(e.key==='Delete'){e.preventDefault();removeTab(active);}
  });
  strip.addEventListener('dragover',e=>{
    if(!active || !e.dataTransfer.types.some(type=>['text/uri-list','text/plain'].includes(type)))return;
    e.preventDefault();
    e.dataTransfer.dropEffect=draggedTab?'move':'copy';strip.classList.add('drop-target');
  });
  strip.addEventListener('dragleave',e=>{if(!strip.contains(e.relatedTarget))strip.classList.remove('drop-target');});
  strip.addEventListener('drop',e=>{
    e.preventDefault();strip.classList.remove('drop-target');
    if(!active)return;
    if(draggedTab){
      const node=e.target.closest('.browser-tab');
      if(node!==draggedTab.node){
        const rect=node?.getBoundingClientRect();
        const before=rect && e.clientX<rect.left+rect.width/2?node:node?.nextElementSibling;
        strip.insertBefore(draggedTab.node,before || null);
        tabs.splice(tabs.indexOf(draggedTab),1);
        tabs.splice([...strip.querySelectorAll('.browser-tab')].indexOf(draggedTab.node),0,draggedTab);
      }
      draggedTab=null;return;
    }
    const raw=e.dataTransfer.getData('text/uri-list').split(/\r?\n/).find(line=>line.trim() && !line.startsWith('#')) || e.dataTransfer.getData('text/plain');
    const url=httpAddress(raw.trim());
    if(!url)return;
    const address=new URL(url);
    if(address.origin!==location.origin)openMenu(e.clientX,e.clientY,[externalCommand(url)],active.label);
    else createTab(active.item,url,address.hostname).label.focus();
  });
  back.onclick=()=>{
    if(active.index>0)navigate(active,active.history[--active.index]);
    else if(compact.matches){
      panel.querySelector('[data-action=close]').click();
      document.querySelector('.dock [data-folder=trash]').click();
    }
  };
  forward.onclick=()=>{if(active.index+1<active.history.length)navigate(active,active.history[++active.index]);};
  panel.querySelector('[id^=browser-reload]').onclick=()=>navigate(active,active.history[active.index]);
  function adaptTabs(){
    if(!active)return;
    for(const tab of tabs)tab.refreshLabel();
    update();
    active.node.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  compact.addEventListener('change',adaptTabs);
  const browser={
    createTab,
    browse(pages,origin,selected){
      const previous=active;
      present(panel,origin);fitPage();
      // Refill closed archive tabs on launch without discarding history or user-created tabs.
      const roots=(compact.matches?[...pages].reverse():pages).map(entry=>{
        const url=new URL(entry.href,location.href).href;
        return tabs.find(tab=>tab.item.id===entry.id && tab.history[tab.index]===url)
          || tabs.find(tab=>tab.item.id===entry.id && tab.history[0]===url)
          || createTab(entry,url,entry.description,true);
      });
      const ordered=[...roots,...tabs.filter(tab=>!roots.includes(tab))];
      if(ordered.some((tab,index)=>tab!==tabs[index])){
        tabs.splice(0,tabs.length,...ordered);
        strip.append(...tabs.map(tab=>tab.node));
      }
      select(roots.find(tab=>tab.item.id===selected) || previous || roots[0]);
    },
    close(){
      dismiss(panel,false,()=>{
        tabs.length=0;active=null;strip.replaceChildren();viewport.replaceChildren();delete panel.dataset.fileId;
        userMode=false;
        chooseMode(!compact.matches);
        if(panel!==main){
          compact.removeEventListener('change',adaptTabs);
          sizes.disconnect();disconnectTabs();browsers.delete(panel);forgetWindow(panel);
          document.querySelector('[data-restore="'+panel.id+'"]').remove();panel.remove();
        }
      });
    }
  };
  browsers.set(panel,browser);return browser;
}

const primary=initBrowser(main);
export function browse(pages,origin,selected){primary.browse(pages,origin,selected);}
export function closeBrowser(panel){
  if(panel)browsers.get(panel)?.close();
  else for(const browser of browsers.values())browser.close();
}
