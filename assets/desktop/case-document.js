import {connectCaseTabs} from './liquid-flow.js';
import {connectPrototype} from './prototype-preview.js';
import {connectImagePreviews} from './image-preview.js';
import {connectCaseLoop,connectCaseMotion} from './case-motion.js';
import {toolbarIcon} from './toolbar-icons.js';
import {applyTypography} from '../ui/typography.js';
import {updateCarouselEdges} from '../ui/carousel-edges.js';
const archivePaths = new Map([
  ["d/skynet.webp", "skynet"],
  ["d/adminka.webp", "adminka"],
  ["d/signal_labs.webp", "signal-labs"],
  ["d/port.webp", "port"],
  ["d/gruzy_1.webp", "nordway"],
  ["d/fotograf_1.webp", "anna-lebedeva"],
  ["24582160-Poster-for-design-school-Форма", "forma"],
  ["jandeks-metch-Product-Page-Яндекс Мэтч", "yandex-match"],
  ["Tinkoff-Product-task-soncept-mobile-app-Тинькофф", "tinkoff-split"],
  ["23170337-Posters-for-the-event-DDW at PIXL CLUB", "ddw"],
  ["23164352-Poster-for-the-book-Hagakure-Хагакурэ", "hagakure"],
  ["Tinkoff-Dashboard-concept-of-a-call-center-operator-Тинькофф", "tinkoff-dashboard"],
  ["LearnSpeak-Online-Language-Learning-School-LearnSpeak", "learnspeak"],
  ["Space-posters-challenge-Космос", "space-posters"],
  ["Smart-Home-Mobile-app-Smart-Home-Management-SmartHome", "smarthome"],
  ["Be-able-to-choose-correctly-Poster-БФ «Выбор»", "vybor"],
  ["20466901-LIIS-Website-redesign-concept-ЛИИС", "liis"],
  ["24486890-Landing-page-design-for-a-technology-company-Dronodo", "dronodo"],
  ["24486890-Landing-page-design-for-a-technology-company-PalateJive", "palatejive"],
  ["vkusno-i-doma-Mobile-App-Вкусно и дома", "vkusno-i-doma"],
  ["Parkgo-Mobile-app-for-parks-and-recreation-areas-Park.Go", "parkgo"],
  ["23140057-Monochrome-precision-TRIUMPH-BEARING-website-concept-Triump Bearing", "triump-bearing"],
]);

import {element, groups, inGroup, isProjectListed, loadProjects, source} from './library.js';

export function casePath(id) {
  return '/cases-desktop/' + encodeURIComponent(archivePaths.get(id) || id);
}

// Keep new tabs in the same full-screen reader as the green window button.
export function casePagePath(id) {
  return '/cases-desktop#file=' + encodeURIComponent(id) + '&fullscreen=1';
}

function connectCaseCarousel(track, controls, labels, reduced, signal) {
  const buttons = ['previous','next'].map((icon,index)=>{
    const button = element('button');
    button.type = 'button';
    button.setAttribute('aria-label',labels[index]);
    button.setAttribute('aria-controls',track.id);
    button.append(toolbarIcon(icon));
    return button;
  });
  controls.append(...buttons);

  function update() {
    const end = track.scrollWidth - track.clientWidth;
    const atStart = track.scrollLeft <= 1;
    const atEnd = track.scrollLeft >= end - 1;
    buttons[0].setAttribute('aria-disabled', String(atStart));
    buttons[1].setAttribute('aria-disabled', String(atEnd));
    updateCarouselEdges(track);
  }
  function navigate(direction) {
    const secondCard = track.children[1];
    if (!secondCard) return;
    const step = secondCard.offsetLeft - track.firstElementChild.offsetLeft;
    track.scrollBy({left:direction*step,behavior:reduced.matches?'auto':'smooth'});
  }
  buttons.forEach((button,index)=>button.addEventListener('click',()=>{
    if (button.getAttribute('aria-disabled')==='false') navigate(index===0?-1:1);
  },{signal}));
  track.addEventListener('keydown',event=>{
    if (event.target!==track || event.altKey || event.ctrlKey || event.metaKey) return;
    const behavior = reduced.matches?'auto':'smooth';
    switch (event.key) {
      case 'ArrowLeft': navigate(-1); break;
      case 'ArrowRight': navigate(1); break;
      case 'Home': track.scrollTo({left:0,behavior}); break;
      case 'End': track.scrollTo({left:track.scrollWidth,behavior}); break;
      default: return;
    }
    event.preventDefault();
  },{signal});
  track.addEventListener('scroll',update,{passive:true,signal});
  const size = new ResizeObserver(update);
  size.observe(track);
  signal?.addEventListener('abort',()=>size.disconnect(),{once:true});
  update();

  return update;
}

function connectRelatedWorks(section, reduced, signal, currentId) {
  const track = section.querySelector('.related-grid');
  for (const link of track.querySelectorAll('a[data-file]')) {
    if (!isProjectListed(link.dataset.file)) link.remove();
  }
  section.hidden = !track.childElementCount;
  const heading = section.querySelector('h2');
  const header = element('div','work-more-header');
  heading.before(header);
  header.append(heading);
  const controls = element('div','work-more-controls');
  controls.setAttribute('role','group');
  controls.setAttribute('aria-label','Листать другие работы');
  track.id = 'related-works';
  track.tabIndex = 0;
  track.setAttribute('role','group');
  track.setAttribute('aria-label','Карточки других работ');

  header.append(controls);
  const update = connectCaseCarousel(track, controls, ['Предыдущие работы', 'Следующие работы'], reduced, signal);

  if (!currentId) return;
  loadProjects().then(projects => {
    if (signal?.aborted || !track.isConnected) return;
    const current = projects.get(currentId);
    if (!current) return;
    const category = current.group === 'graphic' ? 'graphic' : 'web';
    const works = [...projects.values()].filter(item => !item.previewOnly && inGroup(item, category));
    const index = works.indexOf(current);
    const label = groups.get(category);
    const focused = track.contains(document.activeElement) ? document.activeElement.dataset.file : null;
    const related = index < 0 ? works : [...works.slice(index + 1), ...works.slice(0, index)];
    const cards = related.map(item => {
      const link = element('a');
      if (item.kind === 'publication') {
        link.href = item.href;
        link.target = '_blank';
        link.rel = 'noopener';
      } else if (item.kind === 'image') {
        link.href = '/cases-desktop#file=' + encodeURIComponent(item.id) + '&preview=1';
      } else link.href = casePagePath(item.id);
      link.dataset.file = item.id;
      const image = element('img');
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      if (item.previewSources) {
        image.sizes = 'auto, (max-width: 600px) 80vw, 280px';
        image.srcset = item.previewSources;
      }
      image.src = item.image;
      link.append(image, element('span', 'related-meta', label), element('strong', '', item.catalogTitle || item.title));
      return link;
    });
    track.replaceChildren(...cards);
    section.hidden = !cards.length;
    applyTypography(track);
    if (focused) (cards.find(link => link.dataset.file === focused) || track).focus();
    update();
  }, () => {
    // Keep the authored cards available if the catalog fails to load.
  });
}

function connectCover(root, reduced, signal) {
  const image = root.querySelector('.work-cover .work-cover-image:not(.case-cover-screenshot) .case-cover');
  if (!image) return;
  const media = image.closest('.work-cover-image');
  const cover = media.closest('.work-cover');
  const standalone = root===document;
  const scroller = standalone ? window : root;
  let frame = 0, height = 1, start = 0, travel = 0, previous = 0;
  function update() {
    frame = 0;
    const scroll = standalone ? window.scrollY : root.scrollTop;
    const offset = reduced.matches ? 0 : Math.max(0,Math.min((scroll-start)/height,1))*travel;
    const rounded = Math.round(offset*100)/100;
    if (rounded===previous) return;
    previous = rounded;
    if (rounded) image.style.translate = '0 '+rounded+'px';
    else image.style.removeProperty('translate');
  }
  function queue() {
    if (!frame && !reduced.matches) frame = requestAnimationFrame(update);
  }
  function measure() {
    height = Math.max(media.offsetHeight,1);
    const scroll = standalone ? window.scrollY : root.scrollTop;
    const viewport = standalone ? window.innerHeight : root.clientHeight;
    const top = standalone ? 0 : root.getBoundingClientRect().top;
    start = Math.max(0,media.getBoundingClientRect().top-top+scroll-viewport*.8);
    travel = media.clientWidth<430 ? 14 : 24;
    queue();
  }
  scroller.addEventListener('scroll',queue,{passive:true,signal});
  reduced.addEventListener('change',update,{signal});
  const size = new ResizeObserver(measure);
  size.observe(cover);
  size.observe(media);
  signal?.addEventListener('abort',()=>{
    size.disconnect();
    cancelAnimationFrame(frame);
  },{once:true});
  cover.classList.add('has-parallax');
  measure();
}

function connectChoose(figure, signal) {
  const frame = figure.querySelector('.snapa-reveal');
  const range = figure.querySelector('input[type=range]');
  function update() {
    frame.style.setProperty('--snapa-reveal', range.valueAsNumber * 1.3 + '%');
  }
  range.addEventListener('input', update, {signal});
  range.hidden = false;
  update();
}

function connectCaseModel(figure, reduced, signal) {
  const stage = figure.querySelector('.case-model-stage');
  const control = figure.querySelector('.case-model-control');
  const posterTemplate = stage.querySelector('template[data-case-poster]');
  const poster = (posterTemplate?.content || stage).querySelector('img');
  let frame;

  function updateControl() {
    control.setAttribute('aria-label', frame ? 'Остановить 3D-модель' : 'Показать 3D-модель');
    control.replaceChildren(toolbarIcon(frame ? 'pause' : 'play'));
  }

  function stop() {
    frame?.remove();
    frame = undefined;
    if (posterTemplate && poster.parentNode !== stage) control.before(poster);
    poster.removeAttribute('aria-hidden');
    updateControl();
  }

  function start() {
    if (frame) return;
    if (posterTemplate) poster.remove();
    frame = element('iframe', 'case-model-frame');
    const project = figure.closest('.work-overview')?.querySelector('.case-byline strong');
    frame.title = '3D — ' + (project?.textContent || poster.alt);
    frame.tabIndex = -1;
    frame.setAttribute('aria-hidden', 'true');
    frame.addEventListener('case-model-ready', () => {
      frame.dataset.ready = '';
      frame.removeAttribute('aria-hidden');
      poster.setAttribute('aria-hidden', 'true');
    }, {once: true});
    frame.addEventListener('case-model-unavailable', () => {
      stop();
      control.hidden = true;
    }, {once: true});
    frame.addEventListener('case-model-wheel', event => {
      const scroller = figure.closest('.paper') || window;
      scroller.scrollBy({top: event.detail, behavior: 'instant'});
    });
    frame.src = '/assets/desktop/case-model.html#' + encodeURIComponent(figure.dataset.caseModel);
    stage.append(frame);
    updateControl();
  }

  const panel = figure.closest('.reader');
  const observer = new IntersectionObserver(async ([entry]) => {
    if (!entry.isIntersecting || reduced.matches || signal?.aborted) return;
    observer.disconnect();
    // Initializing WebGL during the reader's entrance can stall its first frames.
    const moving = panel?.getAnimations().filter(animation => animation.playState === 'running') || [];
    if (moving.length) {
      await Promise.allSettled(moving.map(animation => animation.finished));
      if (!signal?.aborted && !reduced.matches) observer.observe(stage);
      return;
    }
    control.hidden = false;
    start();
  });

  control.addEventListener('click', () => frame ? stop() : start(), {signal});
  function showStill() {
    observer.disconnect();
    stop();
    control.hidden = false;
  }
  reduced.addEventListener('change', () => { if (reduced.matches) showStill(); }, {signal});
  signal?.addEventListener('abort', () => {
    observer.disconnect();
    frame?.remove();
  }, {once:true});
  // An authored cover stays visible until play. Templates are fallbacks for autoplay scenes.
  if (reduced.matches || !posterTemplate) showStill();
  else observer.observe(stage);
}

function connectPrompt(button, signal) {
  const kit = button.closest('.tv-prompt');
  const prompt = kit.querySelector('blockquote');
  const status = kit.querySelector('[role=status]');
  const label = button.textContent;
  // Let readers know there is more text when the OS hides scrollbars.
  function showOverflow() {
    prompt.toggleAttribute('data-more-text', prompt.scrollTop + prompt.clientHeight < prompt.scrollHeight - 1);
  }
  const observer = new ResizeObserver(showOverflow);
  observer.observe(prompt);
  prompt.addEventListener('scroll', showOverflow, {passive:true, signal});
  let reset;
  function clearFeedback() {
    clearTimeout(reset);
    button.replaceChildren(toolbarIcon('copy'), label);
    status.textContent = '';
    delete kit.dataset.copied;
  }
  clearFeedback();
  button.hidden = false;
  button.addEventListener('click', async () => {
    clearFeedback();
    try {
      // Copy the entire prompt even when only a few lines fit on screen.
      await navigator.clipboard.writeText(prompt.textContent.trim());
      if (signal?.aborted) return;
      kit.dataset.copied = '';
      button.replaceChildren(toolbarIcon('check'), 'Скопировано');
      status.textContent = 'Промпт скопирован';
      reset = setTimeout(clearFeedback, 2500);
    } catch {
      if (signal?.aborted) return;
      const range = document.createRange();
      range.selectNodeContents(prompt);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = 'Текст выделен. Выберите «Копировать».';
    }
  }, {signal});
  signal?.addEventListener('abort', () => {
    observer.disconnect();
    clearTimeout(reset);
  }, {once:true});
}

export function connectCaseDocument(root, signal, currentId) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  applyTypography(root);
  for (const link of root.querySelectorAll('body > footer a[href^="/cases-desktop/"]')) {
    const id = decodeURIComponent(link.getAttribute('href').slice('/cases-desktop/'.length));
    if (!isProjectListed(id)) link.hidden = true;
  }
  connectCover(root,reduced,signal);
  for (const list of root.querySelectorAll('[data-case-tabs]')) {
    const tabs = [...list.querySelectorAll('[role=tab]')];
    const panels = list.parentElement.querySelectorAll('[role=tabpanel]');
    const disconnect = connectCaseTabs(list, active => {
      for (const tab of tabs) {
        tab.setAttribute('aria-selected', String(tab === active));
        tab.tabIndex = tab === active ? 0 : -1;
      }
      for (const panel of panels) panel.hidden = panel.id !== active.getAttribute('aria-controls');
    });
    signal?.addEventListener('abort', disconnect, {once:true});
  }
  root.querySelectorAll('[data-copy-prompt]').forEach(button => connectPrompt(button, signal));
  root.querySelectorAll('[data-prototype-launch]').forEach(launch => connectPrototype(launch, signal));
  root.querySelectorAll('.snapa-choose').forEach(figure => connectChoose(figure, signal));
  root.querySelectorAll('.case-model').forEach(figure => connectCaseModel(figure, reduced, signal));
  root.querySelectorAll('.case-card-carousel').forEach(carousel => {
    const track = carousel.querySelector('.case-card-track');
    const controls = carousel.querySelector('.work-more-controls');
    connectCaseCarousel(track, controls, ['Назад по серии', 'Вперёд по серии'], reduced, signal);
  });
  root.querySelectorAll('.work-more').forEach(section=>connectRelatedWorks(section,reduced,signal,currentId));
  root.querySelectorAll('video[data-case-loop]').forEach(video => connectCaseLoop(video, root, reduced, signal));
  connectCaseMotion(root, signal);
}

export async function renderCase(item, article, toc, onSection, signal) {
  const path = casePath(item.id);
  const fragment = await source(path);
  const doc = fragment.querySelector('main.case-document');
  // A different document may have opened while this one was loading.
  if (signal.aborted || !article.isConnected) return;
  if (!doc) throw new Error('Не найден документ ' + path);


  for (const original of doc.children) {
    const section = original.cloneNode(true);
    section.querySelector('.case-page-back')?.remove();
    const button = element('button', 'chapter-link', section.dataset.chapter);
    button.type = 'button';
    button.addEventListener('click', () => {
      article.scrollTop += section.getBoundingClientRect().top - article.getBoundingClientRect().top - 18;
      onSection(section);
    });
    toc.append(button);
    article.append(section);
  }
  connectCaseDocument(article,signal,item.id);
  connectImagePreviews(article);
  onSection();
}
