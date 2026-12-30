import {compact,openSheet} from './mobile-shell.js';
import {showSurface} from './panel-motion.js';
import {toolbarIcon} from './toolbar-icons.js';
import {connectCalendar} from './updates-calendar.js';
import {updatesFor} from './updates-data.js';

// The old key was also populated on first load, before the feed had been opened.
const seenKey = 'desktop-updates-viewed';
const icons = {case:'grid', post:'notes', certificate:'picture', news:'notes', video:'play'};
const clockDate = new Intl.DateTimeFormat('ru', {weekday: 'short', day: 'numeric', month: 'short'});
const clockTime = new Intl.DateTimeFormat('ru', {hour: '2-digit', minute: '2-digit'});

function savedUpdates() {
  try {
    const saved = JSON.parse(localStorage.getItem(seenKey));
    return Array.isArray(saved) ? new Set(saved) : null;
  } catch {
    return null;
  }
}

function saveUpdates(seen) {
  try { localStorage.setItem(seenKey, JSON.stringify([...seen])); } catch {}
}

function updateCard(entry, listId) {
  const item = document.createElement('li');
  item.dataset.update = entry.id;
  const href = entry.href || (entry.file && '#file=' + encodeURIComponent(entry.file));
  const card = item.appendChild(document.createElement(href ? 'a' : 'div'));
  const external = Boolean(entry.href && entry.file) || /^https?:\/\//i.test(href ?? '');
  card.className = 'update-card';
  if (href) card.href = href;
  if (entry.file) card.dataset.file = entry.file;
  if (external && !entry.file) {
    card.target = '_blank';
    card.rel = 'noopener';
  }

  if (entry.cover) {
    const media = card.appendChild(document.createElement('img'));
    if (entry.icon) media.className = 'update-app-icon';
    media.alt = '';
    media.loading = 'lazy';
    media.decoding = 'async';
    media.src = entry.cover;
  } else {
    const media = card.appendChild(document.createElement('span'));
    media.className = 'update-cover-icon';
    media.append(toolbarIcon(icons[entry.kind]));
  }

  const copy = card.appendChild(document.createElement('div'));
  copy.className = 'update-copy';
  if (entry.section) {
    const section = copy.appendChild(document.createElement('span'));
    section.id = listId + '-' + entry.id + '-section';
    section.className = 'update-section';
    section.textContent = entry.section;
  }
  const title = copy.appendChild(document.createElement('h3'));
  title.id = listId + '-' + entry.id;
  title.textContent = entry.title;
  if (href) {
    card.setAttribute('aria-labelledby', entry.section ? title.id + '-section ' + title.id : title.id);
  }

  if (entry.description) {
    const description = copy.appendChild(document.createElement('p'));
    description.id = title.id + '-description';
    description.textContent = entry.description;
    if (href) card.setAttribute('aria-describedby', description.id);
  }

  if (href) card.append(toolbarIcon(external ? 'external' : 'next'));
  return item;
}

export function connectUpdates(root, onOpen) {
  const trigger = root.querySelector('.updates-trigger');
  const clock = root.querySelector('#desktop-clock');
  const panel = root.querySelector('#desktop-updates');
  const heading = panel.querySelector('h2');
  const clockButton = clock.closest('button');
  const calendar = root.querySelector('#desktop-calendar');
  const showMonth = connectCalendar(calendar);
  const dot = root.querySelector('.updates-dot');
  const recent = panel.querySelector('#recent-updates');
  let entries = [];
  function setLibrary(library) {
    entries = updatesFor(library);
    if (!panel.hidden || !panel.contains(recent)) renderEntries(recent, entries);
    refreshDot();
  }

  const seen = savedUpdates() ?? new Set();
  function mergeSeen() {
    savedUpdates()?.forEach(id => seen.add(id));
  }

  function refreshDot() {
    dot.hidden = entries.every(entry => seen.has(entry.id));
    trigger.setAttribute('aria-label', dot.hidden ? 'Что нового' : 'Что нового, есть новые записи');
  }

  function renderEntries(list, visibleEntries) {
    const cards = visibleEntries.map(entry => updateCard(entry, list.id));
    list.replaceChildren(...cards);
    if (visibleEntries.some(entry => !seen.has(entry.id))) {
      visibleEntries.forEach(entry => seen.add(entry.id));
      saveUpdates(seen);
      refreshDot();
    }
  }

  function close(refocus = false) {
    const opened = panel.hidden ? calendar : panel;
    if (opened.hidden) return false;
    const button = opened === panel ? trigger : clockButton;
    showSurface(opened, false);
    button.setAttribute('aria-expanded', 'false');
    if (refocus) button.focus({preventScroll:true});
    return button;
  }

  trigger.addEventListener('click', () => {
    if (compact.matches) {
      close();
      onOpen();
      return openSheet('Что нового',trigger,body => mobilePanel('updates',body));
    }
    if (!panel.hidden) return close(true);
    close();
    onOpen();
    trigger.setAttribute('aria-expanded', 'true');
    showSurface(panel, true);
    mergeSeen();
    renderEntries(recent, entries);
    recent.scrollTop = 0;
    heading.focus({preventScroll: true});
  });
  clockButton.addEventListener('click', () => {
    if (!calendar.hidden) return close(true);
    close();
    onOpen();
    clockButton.setAttribute('aria-expanded','true');
    showSurface(calendar,true);
    showMonth();
  });
  panel.addEventListener('click', event => {
    const link = event.target.closest('a.update-card');
    if (link && !link.dataset.file) close(true);
  });
  root.addEventListener('focusout', event => {
    if (event.relatedTarget && !root.contains(event.relatedTarget)) close();
  });
  window.addEventListener('storage', event => {
    if (event.key !== seenKey) return;
    mergeSeen();
    refreshDot();
  });

  function updateClock() {
    const now = new Date();
    clockButton.setAttribute('aria-label',clockDate.format(now) + ' ' + clockTime.format(now) + ', календарь');
    clock.dateTime = now.toISOString();
    clock.textContent = clockDate.format(now) + '  ' + clockTime.format(now);
  }

  refreshDot();
  updateClock();
  setInterval(updateClock, 30000);

  function mobilePanel(kind, body) {
    const source = kind === 'calendar' ? calendar : panel;
    const nodes = kind === 'calendar' ? [...calendar.children] : [recent];
    for (const node of nodes) body.append(node);
    let tools;
    if (kind === 'calendar') showMonth();
    else {
      mergeSeen();
      renderEntries(recent, entries);
      body.scrollTop = 0;
      const close = body.previousElementSibling.querySelector('.sheet-close');
      tools = document.createElement('div');
      tools.className = 'sheet-tools';
      const done = tools.appendChild(document.createElement('button'));
      done.type = 'button';
      done.setAttribute('aria-label','Отметить всё прочитанным и закрыть');
      done.append(toolbarIcon('check'));
      done.onclick = () => close.click();
      close.before(tools);
    }
    return () => { tools?.remove(); source.append(...nodes); };
  }
  return {root, panel, close, mobilePanel, setLibrary};
}
