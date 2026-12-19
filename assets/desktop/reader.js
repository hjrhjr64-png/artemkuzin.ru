import {connectImagePreviews} from './image-preview.js';
import {observeProfileChapters} from './profile-exhibit.js';
import {renderCase} from './case-document.js';
import {element,groups,source,textOf} from './library.js';

function picture(src, alt = '') {
  const img = element('img','reader-image');
  img.src = src;
  img.alt = alt;
  img.loading = 'lazy';
  return img;
}
function sourceLink(item, label) {
  const link = element('a','source-link',label);
  link.href = item.href;
  link.target = '_blank';
  link.rel = 'noopener';
  return link;
}
const typeNames = {video:'Шоурил',article:'Кейс',publication:'Публикация',image:'Изображение',profile:'Профиль',pdf:'PDF',link:'Контакт и ресурсы'};
function chaptersFromPage(fragment, profile) {
  const body = fragment.cloneNode(true);
  const gallery = [];
  const originals = new Set();
  for (const link of body.querySelectorAll('a.prev__link-wrapper[href^="/artemkuzin.ru/d/"]')) {
    const path = link.getAttribute('href');
    const img = link.querySelector('img');
    if (img && !originals.has(path)) {
      originals.add(path);
      const frame = element('figure','screen-figure');
      const preview = picture(img.getAttribute('src'),img.alt);
      if (img.hasAttribute('srcset')) {
        preview.srcset=img.getAttribute('srcset'); preview.sizes='(max-width:680px) 90vw, 680px';
      }
      preview.dataset.original=path;
      frame.append(preview);
      gallery.push(frame);
    }
    link.remove();
  }
  body.querySelectorAll('header,footer,script,style,nav,template,noscript,.sectrion__contacts,.section__prev,.section__tag-stroke,.section__cover,.tag-wrapper,.hover__tag,[hidden]').forEach(e=>e.remove());
  const sections=[];
  let current;
  const seen = new Set();
  for (const n of body.querySelectorAll('section h2,section h3,section p,section blockquote,section div.text,section img,section li')) {
    if(n.closest('[aria-hidden=true]') || n.querySelector('h2,h3,p,blockquote,div.text,li')) continue;
    if (n.tagName==='IMG') {
      const src=n.getAttribute('data-origin-src') || n.getAttribute('src');
      if(!src || !current || seen.has(src) || /\.svg($|\?)|placeholder|sticker/i.test(src)) continue;
      seen.add(src); current.nodes.push(picture(src,n.alt)); continue;
    }
    const text=textOf(n);
    if(!text || seen.has(text)) continue;
    if (/^H[23]$/.test(n.tagName)) {
      seen.add(text); current={title:text,nodes:[]}; sections.push(current);
    } else if(text.length>24) {
      if(!current){current={title:profile?'О себе':'О проекте',nodes:[]};sections.push(current);}
      seen.add(text);current.nodes.push(element(n.tagName==='BLOCKQUOTE'?'blockquote':'p','',text));
    }
  }
  if(gallery.length)sections.push({title:'Макеты',nodes:gallery});
  return sections.filter(s=>s.nodes.length);
}
export async function renderDocument(item,article,toc,onSection,signal) {
  if (item.project) return renderCase(item,article,toc,onSection,signal);
  const sections=[];
  function chapter(label,heading,overview=false){
    const section=element('section','paper-section');
    const index=sections.length;
    const button=element('button','chapter-link');
    button.append(element('span','chapter-number',String(index+1).padStart(2,'0')),element('span','',label));
    button.addEventListener('click',()=>{
      if(item.id==='about'){
        const heading=section.querySelector('h2,h3');
        heading.tabIndex=-1;
        heading.focus({preventScroll:true});
      }
      article.scrollTop+=section.getBoundingClientRect().top-article.getBoundingClientRect().top;
      onSection(item.id==='about' ? section : undefined);
    });
    toc.append(button);sections.push(section);
    if(!overview)section.append(element('h3','',heading || label));
    article.append(section);
    return section;
  }
  if(item.kind==='pdf'){
    article.classList.add('pdf-paper');
    toc.setAttribute('aria-label','Страницы PDF');
    const {folder,count,width,height}=item.pages;
    for(let page=1;page<=count;page++){
      const sheet=chapter('Страница '+page,'',true);
      const image=picture('/artemkuzin.ru/assets/desktop/media/'+folder+'/page-'+page+'.jpg',item.title+', страница '+page);
      image.width=width;image.height=height;
      if(page===1)image.loading='eager';
      sheet.append(image);
      const thumb=new Image();
      thumb.alt='';thumb.width=82;thumb.height=Math.round(82*height/width);thumb.src=image.src;
      const jump=toc.lastElementChild;
      jump.setAttribute('aria-label','Страница '+page);
      jump.replaceChildren(thumb,element('span','',String(page)));
    }
    connectImagePreviews(article);
    onSection();return;
  }
  if(item.id==='about'){
    const profile=await source('/artemkuzin.ru/assets/desktop/profile.html');
    if(signal.aborted)return;
    article.classList.add('profile-paper');
    article.addEventListener('keydown',event=>{
      if(event.target!==article || event.altKey || event.shiftKey || !['Home','End'].includes(event.key))return;
      event.preventDefault();
      article.scrollTop=event.key==='Home' ? 0 : article.scrollHeight;
      onSection();
    },{signal});
    for(const row of profile.querySelectorAll('section[data-chapter]')){
      const section=chapter(row.dataset.chapter,'',true);
      section.classList.add(...row.classList);
      section.append(...row.cloneNode(true).childNodes);
    }
    observeProfileChapters(article,signal);
    connectImagePreviews(article);
    onSection();
    return;
  }
  let chapters=[];
  let description=item.description;
  let headline=item.title;
  if(item.kind==='article' || item.kind==='profile'){
    const fragment=await source(item.href);
    if(item.kind==='article') {
      const main=fragment.querySelector('.text-case__title, .zavod-main__title, .snapa-cover h1');
      if(main)headline=textOf(main);
      const lead=fragment.querySelector('.snapa-cover .snapa-lead, .zavod-main__text, .text-case__redact-2');
      const intro=textOf(lead);
      if(intro && intro.length<=280)description=intro;
      else if(intro){
        const first=intro.match(/^.+?[.!?](?=\s|$)/u)?.[0];
        if(first && first.length<=280)description=first;
      }
      if(item.id==='ds')description='Взял Ant Design за основу, адаптировал компоненты под бренд банка и связал библиотеку Figma с разработкой через Storybook.';
    }
    chapters=chaptersFromPage(fragment,item.kind==='profile');
    if(item.kind==='profile') description=textOf(fragment.querySelector('.about__hero-section .text16, .about__hero-section .text14')) || 'Дизайнер интерфейсов';
  }
  const hero=chapter('Обзор','',true);
  const byline=element('div','paper-byline');
  byline.append(element('span','document-mark',item.mark || 'А'),element('strong','',item.project?'Артём Кузин':groups.get(item.group)),element('span','',typeNames[item.kind]));
  hero.append(byline,element('h2','paper-title',headline));
  if(description)hero.append(element('p','paper-lead',description));
  if(item.project){
    const info=element('dl','paper-facts');
    for(const [k,v] of [['Направление',groups.get(item.group)],['Материал',typeNames[item.kind]],['Площадка',item.href.startsWith('https:') ? new URL(item.href).hostname.replace('www.','') : 'Портфолио']]){
      const cell=element('div');cell.append(element('dt','',k),element('dd','',v));info.append(cell);
    }
    hero.append(info);
  }
  const cover = item.kind==='image'?item.href : item.original || item.image;
  if(cover) {
    const img=picture(cover,item.title);
    img.loading='eager';
    hero.append(img);
  }
  for(const chapter of chapters)chapter.nodes=chapter.nodes.filter(node=>node.textContent!==description);
  chapters=chapters.filter(chapter=>chapter.nodes.length);
  for(const row of chapters)chapter(row.title===headline?'О проекте':row.title).append(...row.nodes);
  if(item.kind==='article') {
    const full=element('details','live-original');
    full.append(element('summary','','Открыть исходный кейс в этом окне'));
    full.addEventListener('toggle',()=>{
      if(full.open && !full.querySelector('iframe')){
        const frame=element('iframe');frame.src=item.href;frame.title=item.title;full.append(frame);
      }
    });
    article.lastElementChild.append(full);
  }
  if(item.kind!=='pdf') {
    const action=item.kind==='link'?'Открыть ресурс':item.kind==='publication'?'Открыть публикацию':item.kind==='image'?'Открыть оригинал':'Открыть полную страницу';
    article.lastElementChild.append(sourceLink(item,action));
  }
  connectImagePreviews(article);
  onSection();
}
