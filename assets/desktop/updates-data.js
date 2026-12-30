import {inGroup, isProjectListed} from './library.js';

// Keep release IDs stable so returning visitors retain their read receipts.
const recent = [
  {
    id: 'snapa-2026-12-30', file: 'snapa',
    title: 'Обновил кейс Snapa',
    description: 'Показал, как работают анимации на сайте моментальной камеры.',
    cover: '/assets/snapa/cover-480.webp',
  },
  {
    id: 'certificates-2026-12-30', file: 'certificate-uprock-ultra-ui',
    title: 'Добавил 14 сертификатов',
    cover: '/assets/desktop/icons/glass-certificates.webp', icon: true,
    description: 'Мои курсы по дизайну, вёрстке и 3D-графике.',
  },
];

// Release order and short captions for the menu. Names, links and artwork come from the catalog.
const releases = new Map([
  ['drevo', 'Собрал семейный архив. На странице можно запросить доступ.'],
  ['converter', 'Теперь можно менять формат сразу у нескольких файлов.'],
  ['fx-kinetic', 'Оживите надпись и сохраните анимацию в GIF.'],
  ['fx-inflate', 'Сделайте объёмные буквы и скачайте PNG или 3D-модель.'],
  ['fx-fabric', 'Превратите фото в вышивку, вязку или мозаику.'],
  ['fx-glass', 'Посмотрите на фото сквозь рифлёное стекло, капли или лёд.'],
  ['fx-dither', 'Разложите снимок на точки и подберите цвета растра.'],
  ['hartens-tv', 'Показал, как убрать лишнее с главного экрана Android TV.'],
  ['tekstom', 'Сделал приложение для Mac с голосовым вводом и типографом.'],
  ['svyaz-call', 'Открыл быстрый доступ к сервису видеозвонков.'],
  ['compressor', 'Уменьшите вес фотографий и сравните результат с оригиналом.'],
  ['fonts', 'Примерьте шрифтовые пары на своём тексте и сравните кириллицу.'],
  ['typograph', 'Расставьте кавычки, тире и неразрывные пробелы в тексте.'],
  ['palette', 'Соберите палитру по фотографии и проверьте контраст цветов.'],
]);

const cases = [
  {
    id: 'boyazno-2026-12-19', kind: 'case', file: 'boyazno',
    title: 'Добавил кейс «Боязно»',
    description: 'Как я превратил лестницу в часы в клипе на песню группы «Бонд с кнопкой».',
    cover: '/assets/boyazno/update.webp',
  },
  {
    id: 'gpb-2026-12-14', kind: 'case', file: 'gpb',
    title: 'Добавил кейс «Накопительный счёт»',
    description: 'Упростил сравнение счетов и расчёт процентов на сайте Газпромбанка.',
    cover: '/optimized/previews/1_241241232-3fec4eb9fd2e-480.webp',
  },
  {
    id: 'ritmod-2026-12-04', kind: 'case', file: 'ritmod',
    title: 'Добавил кейс «Ритмод»',
    description: 'Показал, как сверстал сайт студии и оживил фирменную «Р».',
    cover: '/assets/ritmod/plainara-card-small.webp',
  },
];

export function updatesFor(library) {
  const additions = new Map();
  for (const item of library.values()) {
    const section = inGroup(item, 'tools') ? 'Инструменты' : inGroup(item, 'goodies') ? 'Ништяки' : null;
    if (!section) continue;
    const icon = item.shortcutIcon || item.icon;
    additions.set(item.id, {
      id: 'catalog-' + item.id, file: item.id, section,
      title: item.title, description: releases.get(item.id) || item.description,
      cover: icon || item.image, icon: Boolean(icon),
      href: item.kind === 'link' ? item.href : undefined,
    });
  }
  // Newly listed items appear even before they receive a custom caption.
  const newItems = [...additions.values()].filter(item => !releases.has(item.file));
  const ordered = [...releases.keys()].map(id => additions.get(id)).filter(Boolean);
  return [...newItems, ...recent, ...ordered, ...cases]
    .filter(entry => library.has(entry.file) && isProjectListed(entry.file));
}
