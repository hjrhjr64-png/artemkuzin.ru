export function publicationPlatform(item) {
  if (item.kind !== 'publication') return '';
  const host = new URL(item.href).hostname.replace(/^www\./, '');
  return {'dribbble.com':'Dribbble', 'behance.net':'Behance'}[host] || '';
}

export function fileType(item) {
  return publicationPlatform(item) || ({
    image:'Изображение', video:'Видео', browser:'Сайт', link:'Ссылка', pdf:'PDF',
    album:'Фотоальбом', profile:'Профиль', article:'Кейс', publication:'Кейс', game:'Игра'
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

export function orderedProjects(items) {
  return projectSections.flatMap(([section]) => items.filter(item => projectSection(item) === section));
}

export function sorted(entries, mode) {
  if (mode === 'original') return entries;
  return entries.sort((a,b) => (mode === 'type' && compareNames(a.type,b.type)) || compareNames(a.name,b.name));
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
