import {button, icon, escapeText} from '../ui.js';
import {fileSize} from '../compressor/files.js';
import {groups, label, targets, settings, hint} from './formats.js';

const symbols = {
  documents:'M6 3h8l5 5v13H5V3zm8 0v6h5M9 13h6m-6 4h4',
  sheets:'M3 4h18v16H3zM3 9h18M3 14h18M10 9v11',
  audio:'M9 17V5l11-2v12M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0m11-2a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0',
  video:'M3 5h13v14H3zM16 10l5-3v10l-5-3',
  slides:'M2 4h20M4 4v13h16V4M12 17v4M9 21h6M8 13l3-4 3 2 2-3',
  books:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  fonts:'M3 19 9 4l6 15m-10-5h8M17 11q5-2 5 2v6m0-5q-7-1-6 3t6 0',
  archive:'M5 8v12h14V8M3 4h18v4H3zm7 8h4',
  vector:'M3 21 6 9l8-5 6 6-5 8-12 3zm0 0 7-7m4-2a2 2 0 1 1-4 0 2 2 0 1 1 4 0M14 4l2-2 6 6-2 2',
  compress:'M4 4l6 6M4 10h6V4M20 20l-6-6m0 6v-6h6M4 20l6-6m-6 0h6v6M20 4l-6 6m6 0h-6V4',
  scan:'M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4M7 10V8h10v2m-5-2v8m-2 0h4',
  subtitles:'M3 5h18v14H3zM6 12h3m3 0h6M6 15h7m3 0h2',
  raw:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  search:'M18 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 5 6',
  folder:'M2 7V5a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7Zm0 3h20',
  arrow:'M4 12h16m-6-6 6 6-6 6'
};
export const art = group=>icon('photo').replace(/<path d="[^"]*"/,s=>symbols[group]?'<path d="'+symbols[group]+'"':s);
const arrow=art('arrow');
const folder=button('pick','Выбрать файлы',null,'Выбрать файлы','st-primary').replace('<span>',art('folder')+'<span>');
export const layout = `<div class="st-app pal cv-app">
  <input type="file" hidden multiple>
  <div class="cv-home">
    <div class="cv-drop">
      <img src="${new URL('./files.svg',import.meta.url).href}" class="cv-art" alt="" draggable="false">
      <div class="cv-default">
        <h3>Перетащите файлы сюда</h3>
        <p>или вставьте из буфера обмена <kbd>${/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ V':'Ctrl + V'}</kbd></p>
      </div>
      <div class="cv-preset" hidden>
        <div><select name="from" aria-label="Исходный формат"></select>${arrow}<select name="to" aria-label="Новый формат"></select></div>
        <p></p>
        ${button('reset','Все форматы','close')}
      </div>
      ${folder}
    </div>
    <section class="cv-catalog" aria-label="Каталог форматов">
      <div class="cv-heading"><h3>Каталог</h3><span class="cv-match" aria-live="polite"></span></div>
      <div class="cv-filters">
        <label class="cv-search">${art('search')}<input name="search" type="search" placeholder="Поиск" aria-label="Найти формат или действие" autocomplete="off"></label>
        <div class="cv-filter">
          <select name="category" aria-label="Категория"><option value="popular">Популярные</option><option value="all">Все форматы</option>
            ${Object.entries(groups).map(([id,g])=>'<option value="'+id+'">'+g.title+'</option>').join('')}
          </select>
        </div>
      </div>
      <div class="cv-results" role="group" aria-label="Направления конвертации"></div>
    </section>
  </div>
  <div class="cv-queue" hidden>
    <div class="cv-toolbar" role="group" aria-label="Очередь файлов">
      <label class="cv-summary">
        <input name="select-all" type="checkbox" aria-label="Выбрать все доступные файлы">
        <span class="cv-total" role="status"></span>
      </label>
      ${button('add','Добавить файлы','plus','Добавить')}
      <select name="all" data-actions aria-label="Действия с файлами"></select>
    </div>
    <div class="cv-scroll">
      <div class="cv-list" role="list" aria-label="Файлы для конвертации"></div>
      ${button('append','Добавить ещё файлы','plus','Добавить ещё файлы')}
    </div>
    <div class="cv-actions">
      ${button('separate','По отдельности','undo','По отдельности')}
      ${button('convert','Конвертировать',null,'Конвертировать','st-primary')}
      ${button('zip','Скачать ZIP','export','Скачать ZIP','st-primary')}
      ${button('cancel','Отменить обработку',null,'Отменить','st-primary')}
      ${button('combined','Скачать файл','export','Скачать файл','st-primary')}
    </div>
  </div>
  <div role="alert" class="st-toast" hidden></div>
</div>`;

export function choices(list, selected) {
  return list.map(v=>'<option value="'+v+'"'+(v===selected?' selected':'')+'>'+label(v)+'</option>').join('');
}

function controls(row) {
  const {quality,width,bitrate,level,pages,sheet,lang,ocr,colors,compression,archiveLevel,layout,channels,rate,fps,sound}=settings(row);
  function select(name,title,values) {
    return '<label>'+title+'<select name="'+name+'">'+Object.entries(values).map(([v,text])=>
      '<option value="'+v+'"'+(String(row[name])===v?' selected':'')+'>'+text+'</option>').join('')+'</select></label>';
  }
  return [
    settings(row).inputSize && ['inputWidth','inputHeight'].map((key,i)=>
      '<label>Исходная '+(i?'высота':'ширина')+', px<input name="'+key+'" type="number" min="1" max="16384" inputmode="numeric" required placeholder="В пикселях" value="'+(row[key]||'')+'"></label>').join(''),
    layout && select('layout','Режим документа',{
      fixed:row.source==='pdf'?'Страницы целиком':'Сохранить оформление',
      ...(row.source==='pdf'&&row.target==='docx'?{positioned:'Текстовые поля'}:{}),
      text:row.source==='pdf'?'Текст и OCR':'Только содержимое'}),
    fps && select('fps','Кадров в секунду',{6:'6',12:'12',15:'15',24:'24',30:'30'}),
    sound && select('sound','Звук',{keep:'Оставить',mute:'Убрать'}),
    channels && select('channels','Каналы',{0:'Автоматически',1:'Моно',2:'Стерео'}),
    rate && select('rate','Частота, Гц',{0:'Автоматически',44100:'44 100',48000:'48 000'}),
    compression && select('compression','Сжатие PDF',{1:'Бережное',2:'Обычное',3:'Сильное'}),
    archiveLevel && select('archiveLevel','Сжатие архива',{1:'Быстрое',2:'Обычное',3:'Максимальное'}),
    ocr && select('ocr','Распознавание',{auto:'Автоматически',always:'Все страницы',...(row.target==='searchable'?{}:{off:'Выключено'})}),
    lang && select('lang','Язык текста',{'rus+eng':'Русский и английский',rus:'Русский',eng:'Английский',spa:'Испанский',ita:'Итальянский',deu:'Немецкий',pol:'Польский',por:'Португальский',tur:'Турецкий',ukr:'Украинский',fra:'Французский'}),
    colors && select('colors','Число цветов',{2:'2',4:'4',8:'8',16:'16',32:'32'}),
    quality && `<label class="cv-range">Качество <output>${row.quality}%</output><input type="range" min="1" max="100" name="quality" value="${row.quality}"></label>`,
    width && `<label>Макс. ширина, px<input type="number" inputmode="numeric" name="width" min="2" max="${width}" placeholder="${row.group==='image'?'Исходная':width}" value="${row.width||''}"></label>`,
    bitrate && `<label>Битрейт, кбит/с<select name="bitrate">${[64,96,128,160,192,256,320].map(n=>'<option'+(row.bitrate===n?' selected':'')+'>'+n+'</option>').join('')}</select></label>`,
    level && `<label>Сжатие PNG<select name="level">${['Быстрое','Обычное','Максимальное'].map((v,i)=>'<option value="'+(i+1)+'"'+(row.level===i+1?' selected':'')+'>'+v+'</option>').join('')}</select></label>`,
    pages && `<label>${row.source==='pdf'?'Страницы PDF':row.source==='djvu'?'Страницы DjVu':row.group==='image'?'Страницы TIFF':'Слайды'}<input name="pages" maxlength="160" placeholder="Все или 1, 3–5" value="${escapeText(row.pages)}" autocomplete="off"></label>`,
    sheet && `<label>Номер листа<input name="sheet" type="number" inputmode="numeric" min="1" max="9999" required value="${row.sheet||''}"></label>`
  ].filter(Boolean).join('');
}
export function optionPanel(row,i) {
  return '<div class="cv-disclosure" id="cv-options-'+i+'"><div class="cv-opts">'+controls(row)+'</div></div>';
}
export function result(row) {
  const {blob,name}=row.result;
  const delta=Math.max(-99,Math.round((blob.size/row.file.size-1)*100));
  const compare=row.target==='compress'||row.target===row.source||
    (row.group==='image'&&!settings(row).lang&&row.target!=='pdf')||
    ['audio','video','archive','fonts'].includes(row.group);
  return `<span class="cv-done">${icon('check')}${escapeText(name)}</span> · ${fileSize(blob.size)}${compare&&delta?' · '+(delta>0?'+':'')+delta+'%':''}`;
}
export function item(row,i,merge,position,count) {
  const title=escapeText(row.file.name||'Файл'), options=settings(row);
  const picture=row.url?'<img src="'+row.url+'" alt="">':art(row.group||'documents');
  const merging=merge&&row.selected, done=row.result&&!merging;
  const adobe=['psd','psb'].includes(row.source);
  const note=adobe?(row.embed?'Внутри смарт-объекта останется оригинал со скрытыми слоями и эффектами. На общем холсте размещение до 16 Мп.':
    'Группа слоёв. Сложные эффекты могут измениться. Для точного переноса выберите «PSD со смарт-объектами».'):'';
  const message=row.invalid?'':merging&&merge==='psd'?'Слой '+(position+1)+' снизу. '+note:hint(row);
  const settingsButton=options.any&&!(merging&&merge==='psd') ?
    button('settings','Настройки — '+title,'tune').replace('<button','<button '+(row.expanded?'aria-controls="cv-options-'+i+'" ':'')+'aria-expanded="'+!!row.expanded+'"'):'';
  return `<div class="cv-item" data-index="${i}" role="listitem" aria-label="${title}" data-state="${row.error?'error':row.busy?'busy':done?'done':row.selected?'selected':'idle'}">
    <div class="cv-line">
      <label class="cv-mark"><input type="checkbox" name="selected" aria-label="Выбрать ${title}" ${row.selected?'checked':''} ${row.invalid?'disabled':''}></label>
      <i class="cv-type" data-group="${row.group}">${picture}</i>
      <div class="cv-name"><strong title="${title}">${title}</strong><small>${row.invalid?'':label(row.source)+' · '}${fileSize(row.file.size)}</small></div>
      ${row.invalid?'':`<div class="cv-output">
        ${arrow}
        ${merging?'<div class="cv-field"><span>На выходе</span><strong>'+label(merge)+'</strong></div>':
        '<select name="target" aria-label="Формат для '+title+'">'+choices(targets(row.source),row.target)+'</select>'}
        ${settingsButton}
      </div>`}
      <div class="cv-status">
        ${done?button('download','Скачать '+escapeText(row.result.name),'export','Скачать'):''}
        ${merging?button('up','Переместить выше','left').replace('<button',position===0?'<button disabled':'<button') + button('down','Переместить ниже','right').replace('<button',position===count-1?'<button disabled':'<button'):''}
      </div>
      ${button('remove','Убрать '+title,'close')}
    </div>
    <div class="cv-message" role="status">${row.busy?'<progress aria-label="Обработка файла"></progress> Обработка…':row.error?'<span class="cv-error">'+escapeText(row.error)+'</span>':done?result(row):message}</div>
    ${row.expanded&&settingsButton?optionPanel(row,i):''}
  </div>`;
}
