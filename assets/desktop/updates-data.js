import {inGroup, isProjectListed} from './library.js';

// Keep release IDs stable so returning visitors retain their read receipts.
const recent = [
  {
    id: 'avora-2026-12-30', file: 'avora',
    title: 'Добавил кейс AVORA',
    description: 'Спроектировал сайт каркасных домов с выбором планировки и фасада.',
    cover: '/assets/avora/mockup-480.webp',
  },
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

// Captions are in release order. The catalog supplies links and artwork.
const releases = new Map([
  ['drevo', ['Добавил «Древо»', 'Собрал семейный архив. На странице можно запросить доступ.']],
  ['converter', ['Обновил конвертер', 'Теперь можно менять формат сразу у нескольких файлов.']],
  ['fx-kinetic', ['Добавил «Кинетику»', 'Теперь можно оживить надпись и сохранить анимацию в GIF.']],
  ['fx-inflate', ['Добавил надувной текст', 'Объёмные буквы можно скачать в PNG или в виде 3D-модели.']],
  ['fx-fabric', ['Добавил «Фактуру»', 'Снимок можно превратить в вышивку, вязку или мозаику.']],
  ['fx-glass', ['Добавил «Стекло»', 'Сделал девять эффектов для фото, от рифлёного стекла до льда.']],
  ['fx-dither', ['Добавил дизеринг', 'Теперь можно разложить фото на точки и подобрать цвета растра.']],
  ['hartens-tv', ['Обновил экран ТВ', 'Показал, как убрать лишнее с главного экрана Android TV.']],
  ['tekstom', ['Сделал «Текстом»', 'В моём приложении для Mac можно диктовать и оформлять текст.']],
  ['svyaz-call', ['Добавил «Связь»', 'Открыл быстрый доступ к сервису видеозвонков.']],
  ['compressor', ['Добавил «Сжиматель»', 'Можно уменьшить вес фото и сравнить результат с оригиналом.']],
  ['fonts', ['Добавил «Шрифты»', 'Теперь можно примерить шрифтовые пары на своём тексте.']],
  ['typograph', ['Добавил типограф', 'Он расставит кавычки, тире и неразрывные пробелы.']],
  ['palette', ['Добавил палитру', 'Можно подобрать цвета по фотографии и проверить контраст.']],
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
    if (!inGroup(item, 'tools') && !inGroup(item, 'goodies')) continue;
    const icon = item.shortcutIcon || item.icon;
    const [title, description] = releases.get(item.id) || ['Добавил «' + item.title + '»', item.description];
    additions.set(item.id, {
      id: 'catalog-' + item.id, file: item.id,
      title, description,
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
