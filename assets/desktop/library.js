import {designGames} from './design-games.js';
const webCategory = 'Веб и интерфейсы';
const catalogTitles = new Map([
  ['medicine-spb','Медицина Петербурга'],
  ['bank','Редизайн банка'],
  ['operator','Мониторинг стройки'],
  ['certificate-uprock-ultra-ui','Ultra UI'],
  ['certificate-uprock-neuroboost','3D-графика с ИИ'],
  ['certificate-taptop-pro','Вёрстка на Taptop'],
  ['certificate-logomachine-web-intensive','Интенсив по веб-дизайну'],
  ['certificate-logomachine-web-marathon','Марафон по веб-дизайну']
]);
export const groups = new Map([
  ['design-games','Дизайн-игры'],
  ['cases','Работы'], ['goodies','Ништяки'], ['tools','Инструменты'], ['all','Все проекты'], ['web',webCategory], ['interface',webCategory], ['graphic','Графический дизайн'],
  ['profile','Про меня'], ['certificates','Сертификаты'], ['team','Домашняя команда'], ['resources','Мои ресурсы'], ['trash','Корзина'], ['dribbble-folder','Dribbble'], ['behance-folder','Behance'], ['letters','Рекомендательные письма'], ['thanks','Благодарности']
]);
export const caseCategories = ['all','web','graphic'];
export const children = {
  resources: ['dribbble-folder','behance-folder'],
  profile: ['certificates','letters','thanks','team']
};
// Hidden projects still resolve from saved links. Remove an ID here to relist it.
const unlistedProjects = new Set();
export function isProjectListed(id) {
  return !unlistedProjects.has(id);
}
export function inGroup(item, key) {
  if (!isProjectListed(item.id)) return false;
  if (key==='all') return item.project && item.group!=='goodies';
  if (key==='goodies' && (item.id==='svyaz-call' || item.id==='tekstom')) return true;
  if (key==='web') return item.group==='web' || item.group==='interface';
  if (key==='dribbble-folder' || key==='behance-folder') {
    const service=key.split('-')[0];
    return item.id===service || (item.project && item.href.startsWith('https:') && new URL(item.href).hostname.replace(/^www\./,'')===service+'.'+(service==='behance'?'net':'com'));
  }
  return item.group===key;
}
const cached = new Map();
export function source(path) {
  if (!cached.has(path)) cached.set(path, fetch(path).then(async response => {
    if (!response.ok) throw new Error(path);
    const t = document.createElement('template');
    t.innerHTML = await response.text();
    return t.content;
  }).catch(error => { cached.delete(path); throw error; }));
  return cached.get(path);
}
export function element(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}
export function textOf(node) {
  if (!node) return '';
  const copy = node.cloneNode(true);
  copy.querySelectorAll('br').forEach(br => br.replaceWith(' '));
  return copy.textContent.replace(/\s+/g, ' ').trim();
}
// Product tools and application concepts can carry the original generic “Веб” tag.
function category(tags, id) {
  const product = /^(?:zavod|market|svyaz|ab|d\/(?:skynet|adminka)\.webp)$|Яндекс Мэтч$|call-center-operator|LearnSpeak$|PalateJive$/i;
  if (product.test(id)) return 'interface';
  if (/Графика|Брендинг|Плакат|SMM/i.test(tags)) return 'graphic';
  if (/Приложение|Инструменты/i.test(tags)) return 'interface';
  return 'web';
}
// Pages combines just the fragments read below. Keep full documents in source() for the reader.
let catalog;
async function catalogSource(path) {
  const hint = document.querySelector('link[data-desktop-catalog]');
  if (!hint) return source(path);
  catalog ??= fetch(hint.href).then(response => response.ok ? response.json() : null).catch(() => null);
  const html = (await catalog)?.[path];
  if (!html || typeof html !== 'string') return source(path);
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content;
}
export async function loadProjects() {
  const [cases, posters] = await Promise.all([
    catalogSource('/cases'),
    catalogSource('/cases-desktop/posters').catch(() => null)
  ]);
  const items = new Map();
  for (const card of cases.querySelectorAll('.case__card-list-wrapper a.case__item-linkblock')) {
    const href = card.getAttribute('href');
    const title = textOf(card.querySelector('.case__card-title'));
    const photo = card.querySelector('.card__img img');
    if (!title || !href || href === '/' || href === '/posters' || !photo) continue;
    const external = href.startsWith('https://');
    // Published JPEGs keep the document IDs used by saved links and notes.
    const pathId = href.slice(1).replace(/^d\/(skynet|adminka|signal_labs|port|gruzy_1|fotograf_1)\.jpg$/, 'd/$1.webp');
    const id = card.dataset.fileId || (external ? new URL(href).pathname.split('/').filter(Boolean).pop() + '-' + title : pathId);
    if (items.has(id)) continue;
    const cover=['smm','defender','ds','house'].includes(id) ? '/assets/desktop/media/case-figma/'+id+'.png' : null;
    items.set(id, {id, title, shortcutIcon:card.dataset.shortcutIcon, catalogTitle:catalogTitles.get(id), href, project:true, group:category(textOf(card.querySelector('.card__tag-left-wrapper')),id),
      kind:external ? 'publication' : href.startsWith('/d/') ? 'image' : 'article',
      description:textOf(card.querySelector('.case__card-description')), image:cover || photo.getAttribute('srcset')?.split(' ')[0] || photo.getAttribute('src'),
      previewSources:cover || photo.getAttribute('srcset'), original:cover || photo.getAttribute('data-origin-src') || photo.getAttribute('src')});
  }
  for (const link of posters?.querySelectorAll('a[data-poster]') || []) {
    const photo = link.querySelector('img');
    const id = link.dataset.poster;
    const href = link.getAttribute('href');
    const image = photo.getAttribute('src');
    items.set(id, {
      id, title: photo.alt, href, image, previewSources: image,
      aspectRatio: Number(photo.getAttribute('width')) / Number(photo.getAttribute('height')),
      group: 'graphic', kind: 'image', project: true, previewOnly: true, description: 'Авторские плакаты'
    });
  }
  return items;
}
export async function loadLibrary() {
  const [items,home,about,cats] = await Promise.all([loadProjects(), ...['/archive/classic/','/about','/cats'].map(catalogSource)]);
  const add = item => items.set(item.id, item);
  add({id:'hartens-tv', title:'Новый экран ТВ', group:'goodies', kind:'article', project:true,
    href:'/cases-desktop/hartens-tv', image:'/assets/hartens-tv/cover-480.webp',icon:'/assets/desktop/icons/glass-hartens.webp',
    description:'Я убрал мусор с главного экрана ТВ. Вайбкодинг дома с ИИ. Промпт и инструкция для Android TV на примере Hartens с Яндекс ТВ и CleanYourTV.'});
  add({id:'about', title:'Обо мне', group:'profile', kind:'profile', href:'/about',
    image:'/assets/desktop/media/artem-original.png', description:'Артём Кузин. Дизайнер интерфейсов. Опыт и работа в команде.'});
  const resume = home.querySelector('a[href*=".pdf"]').getAttribute('href').split('?')[0];
  add({id:'cv',title:'Резюме',group:'resources',kind:'pdf',href:resume,preview:'/assets/desktop/media/resume/page-1.jpg',description:'Артём Кузин · UX/UI-дизайнер', mark:'PDF',
    pages:{folder:'resume',count:7,width:1018,height:1440}});
  for (const card of home.querySelectorAll('.skills-slider__list__item')) {
    const img = card.querySelector('img');
    if (!img?.alt) continue;
    const href = img.getAttribute('data-origin-src') || img.getAttribute('src');
    const id='certificate-'+href.split('/').pop().split('.')[0];
    add({id,title:img.alt,catalogTitle:catalogTitles.get(id),group:'certificates',kind:'image',href,
      image:img.getAttribute('srcset')?.split(' ')[0] || href,description:textOf(card.querySelector('.text')).replace(/^[^\p{L}]+/u,'')});
  }
  for (const [id,sel] of [['eiva','.cats__about-wrapper-eiva'],['zhora','.cats__about-wrapper-gora']]) {
    const card = cats.querySelector(sel);
    const title = textOf(card.querySelector('h3'));
    const gallery = [...cats.querySelectorAll('.section__cats img')].filter(im => im.alt.includes(title) || im.alt.includes(id==='eiva'?'Эйв':'Жор')).map(im=>({src:im.getAttribute('src'),alt:im.alt}));
    const cover=gallery.findIndex(pic=>pic.alt.includes('в коробке'));
    if(cover>0)gallery.unshift(...gallery.splice(cover,1));
    add({id,title,group:'team',kind:'album',href:'/cats',description:textOf(card.querySelector('.cats__about-text')),image:gallery[0].src,gallery});
  }
  const basPhotos=[
    ['12','Бас показывает язык'],
    ['01','Бас на жёлтых подушках'],
    ['02','Бас протягивает лапу с террасы'],
    ['03','Бас ловит струю воды в саду'],
    ['04','Бас отдыхает на песке в тени'],
    ['05','Бас у печки'],
    ['06','Бас у окна, передние лапы на кресле'],
    ['07','Бас и большая косточка'],
    ['08','Бас и то, что осталось от тапка'],
    ['09','Бас свернулся на детском батуте'],
    ['sofa','Бас и Жора растянулись на диване'],
    ['13','Бас положил морду на лапы']
  ].map(([file,alt])=>({src:'/assets/desktop/media/bas/'+file+'.jpg',alt}));
  add({id:'bas',title:'Бас',group:'team',kind:'album',href:basPhotos[0].src,
    description:'Бас — единственный из всей троицы, кого мы завели специально. Ездили за ним очень далеко. Привезли домой, а он оказался тот ещё дурачина) Добрейший, очень душевный пёс. Котов обожает. Мы-то думали, что заводим собаку себе, а получилось, что Эйве и Жоре. Вот так и живут втроём.',
    image:basPhotos[0].src,gallery:basPhotos});
  const icons='/assets/desktop/icons/';
  // The catalog controls visibility on the desktop, in Finder and in search.
  add({id:'palette',title:'Палитра',description:'Подбор цветов, контраст, палитры из фотографий и экспорт',
    group:'tools',kind:'tool',href:'/cases-desktop#file=palette',icon:icons+'glass-palette.webp'});
  add({id:'typograph',title:'Типограф',description:'Оформление текста, кавычки, тире и пробелы по правилам «Текстом»',
    group:'tools',kind:'tool',href:'/cases-desktop#file=typograph',icon:icons+'glass-typograph.svg'});
  add({id:'fonts',title:'Шрифты',description:'Шрифтовые пары, примерка своего текста и сравнение кириллицы',
    group:'tools',kind:'tool',href:'/cases-desktop#file=fonts',icon:icons+'glass-fonts.svg'});
  add({id:'compressor',title:'Сжиматель',description:'Сжатие изображений, изменение размера и сравнение форматов в браузере',
    group:'tools',kind:'tool',href:'/cases-desktop#file=compressor',icon:icons+'glass-compressor.svg'});
  add({id:'converter',title:'Конвертер',description:'Преобразование PDF, документов, таблиц, изображений, аудио и видео в браузере',
    group:'tools',kind:'tool',href:'/cases-desktop#file=converter',icon:icons+'glass-converter.svg'});
  for(const [effect,title,description] of [
    ['kinetic','Кинетика','Кинетическая типографика, анимация текста и экспорт GIF'],
    ['inflate','Надувной текст','Объёмные буквы с разными материалами, PNG и 3D-модель GLB'],
    ['fabric','Фактура','Девять фактур для фото, от вязки и вышивки до бисера и мозаики'],
    ['glass','Стекло','Девять видов стекла для фото, от рифлёного и матового до линз, капель и льда'],
    ['dither','Дизеринг','Девять видов растра для фото, двухцветные и четырёхцветные палитры, цвета фото']
  ]){
    const id='fx-'+effect;
    add({id,title,description,effect,group:'tools',kind:'tool',href:'/cases-desktop#file='+id,icon:icons+'glass-'+id+'.svg'});
  }
  add({id:'pet-game',title:'Лови мяч!',group:'apps',kind:'game',href:'/cases-desktop#file=pet-game',
    icon:icons+'glass-game.svg',description:'Игра с Эйвой, Жорой и Басом. Сколько точных передач получится за 45 секунд?'});
  add({id:'paper-toss',title:'В корзину!',group:'apps',kind:'game',href:'/cases-desktop#file=paper-toss',
    icon:icons+'paper-toss.svg',description:'Рогатка из карандашей, башни из линеек и 18 уровней. Сбей все стикеры бумажным шариком.'});
  add({id:'drevo',title:'Древо',group:'goodies',kind:'link',href:'/drevo',
    icon:icons+'glass-drevo.svg',description:'Семейный архив. Запросить доступ у Артёма в новой вкладке.'});
  // The desktop shortcut opens the service. The article remains in «Работы».
  add({id:'svyaz-call',title:'Связь',group:'apps',kind:'link',href:'https://svyaz-call.vercel.app/',
    icon:icons+'cases/svyaz.png',description:'Открыть сервис видеозвонков'});
  for (const [id,title,pattern,icon] of [
    ['telegram','Telegram','t.me/artem_unfa','/thumb/2/B6me9GqLslf8Ey1wQSA-kA/640r480/d/bstelegram.svg'],
    ['channel','Хабар дизайнера','t.me/s/habar_designer',icons+'channel.jpg'],
    ['behance','Behance','behance.net/unfa','/thumb/2/IDjt1B7ro3Y42QBFquD-9Q/640r480/d/bsbehance.svg'],
    ['dribbble','Dribbble','dribbble.com/Unfa','/thumb/2/pb0yFIUlTO22-F9OqhFbdw/640r480/d/bsdribbble.svg'],
    ['music','Яндекс Музыка','music.yandex.ru',icons+'music.png'],
    ['hh','HeadHunter','hh.ru/resume/',icons+'hh.png'],
    ['linkedin','LinkedIn','linkedin.com/in/',icons+'linkedin.svg'],
    ['email','Электронная почта','mailto:',icons+'glass-mail.webp']
  ]) {
    const href = (home.querySelector('a[href*="'+pattern+'"]') || about.querySelector('a[href*="'+pattern+'"]'))?.getAttribute('href');
    if (href) add({id,title,group:'resources',kind:'link',href,icon,description:href.replace(/^(mailto:|https?:\/\/)/,'').split('?')[0]});
  }
  for (const [id,title,href,description] of [
    ['tilda','портфолио_финал','/archive/tilda/','Первая версия на Tilda'],
    ['portfolio-1','портфолио_финал_2','/archive/classic/','Классическое портфолио'],
    ['portfolio-2','портфолио_точно_финал','/archive/card/','Сайт-визитка']
  ]) add({id,title,href,description,group:'trash',kind:'browser',thumbnail:icons+id+'.jpg'});
  add({id:'archive-browser',title:'Браузер',kind:'browser',group:'resources',icon:icons+'glass-browser.webp',
    tabs:['portfolio-2','portfolio-1','tilda'],description:'Открыть три версии портфолио'});
  add({id:'desktop-sketch',title:'ну_допустим.jpg',kind:'image',group:'trash',href:'/assets/desktop/media/desktop-sketch.jpg',
    icon:icons+'crumpled-paper.webp',aspectRatio:1.5,description:'Мятый лист с наброском рабочего стола',
    alt:'Карандашный набросок рабочего стола. Стрелка к корзине с пометкой «придумать, что будет в корзине».'});
  const recent=home.querySelector('.video-main__wrapper video');
  add({id:'showreel-2025',title:'Showreel 2025',group:'videos',kind:'video',href:recent.getAttribute('src'),image:recent.getAttribute('poster'),description:''});
  add({id:'showreel-2023',title:'Showreel 2023',group:'videos',kind:'video',href:'/assets/desktop/media/showreel-2023.mp4',image:'/assets/desktop/media/showreel-2023.jpg',description:''});
  for (const [id,title,href,folder,count,width] of [
    ['crowd-letter','Рекомендация от команды «Крауда»','/f/recommendation-crowd.pdf','letters/crowd',2,1217],
    ['bank-letter','Рекомендация Банка «РОССИЯ»','/f/recommendation-bank-rossiya.pdf','letters/bank',1,1162]
  ]) {
    add({id,title,href,group:'letters',kind:'pdf',mark:'PDF',description:'Рекомендательное письмо',
      preview:'/assets/desktop/media/'+folder+'/page-1.jpg',pages:{folder,count,width,height:1720}});
  }
  for(const [id,title] of [['give-tomorrow','Подари завтра'],['right-choice','Правильный выбор']]){
    const href='/assets/desktop/media/'+id+'.jpg';
    add({id,title,href,image:href,group:'thanks',kind:'image',description:'Благодарственное письмо'});
  }
  for(const game of designGames)add(game);
  return items;
}
