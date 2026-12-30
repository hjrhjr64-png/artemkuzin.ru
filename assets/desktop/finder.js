export function publicationPlatform(item) {
  if (item.kind !== 'publication') return '';
  const host = new URL(item.href).hostname.replace(/^www\./, '');
  return {'dribbble.com':'Dribbble', 'behance.net':'Behance'}[host] || '';
}

export function fileType(item) {
  return publicationPlatform(item) || ({
    image:'Изображение', video:'Видео', browser:'Сайт', link:'Ссылка', pdf:'PDF',
    album:'Фотоальбом', profile:'Профиль', article:'Кейс', publication:'Кейс', game:'Игра', tool:'Приложение'
  })[item.kind];
}

const names = new Intl.Collator('ru', {numeric:true, sensitivity:'base', ignorePunctuation:true});
export const compareNames = (a,b) => names.compare(a,b);

export const projectSections = [
  ['article','Кейсы'], ['Behance','Behance'], ['Dribbble','Dribbble'], ['image','Изображения']
];

export function projectSection(item) {
  if (item.kind === 'image') return 'image';
  return publicationPlatform(item) || 'article';
}

function featuredFirst(items, getId) {
  // Keep the two featured works ahead of the selected folder sort.
  for (const id of ['gpb', 'avora']) {
    const index = items.findIndex(item => getId(item) === id);
    if (index > 0) items.unshift(...items.splice(index, 1));
  }
  return items;
}

export function orderedProjects(items) {
  const projects = projectSections.flatMap(([section]) => items.filter(item => projectSection(item) === section));
  return featuredFirst(projects, item => item.id);
}

export function sorted(entries, mode, projects = false) {
  if (mode === 'original') return entries;
  entries.sort((a,b) => (mode === 'type' && compareNames(a.type,b.type)) || compareNames(a.name,b.name));
  return projects ? featuredFirst(entries, entry => entry.node.dataset.file) : entries;
}

export function folderTable(entries) {
  const table = document.createElement('table');
  table.className = 'file-table';
  const row = table.createTHead().insertRow();
  for (const label of ['Имя','Тип','Раздел']) {
    const th = document.createElement('th');
    th.scope = 'col'; th.textContent = label; row.append(th);
  }
  const body = table.createTBody();
  for (const entry of entries) {
    const tr = body.insertRow();
    tr.insertCell().append(entry.node);
    tr.insertCell().textContent = entry.type;
    tr.insertCell().textContent = entry.group;
  }
  return table;
}
