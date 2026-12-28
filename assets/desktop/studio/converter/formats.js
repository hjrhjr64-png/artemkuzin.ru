export const drawings=['aff','ccx','cdr','cdt','cgm','cmx','dst','emf','exp','fig','pcs','pes','plt','sk','sk1','wmf','wmz','jef','pec','vp3','xxx'];
export const graphs=['gv'];
export const directSVG=src=>src==='dxf'||drawings.includes(src)||graphs.includes(src);
const outlines=['pfa','pfb','cff','dfont','bin','t42','sfd','ufo','t11'];
const stitches=['dst','exp','pcs','pes','jef','pec','vp3','xxx'];
const vectorDocs=['ccx','cdr','cdt','cmx','wmf','wmz','emf'];
const legacyAudio='avr cdda cvs cvsd cvu dvms fssd gsm gsrt hcom htk ima maud paf pvf sln smp sndr sndt sou txw vms vox wve'.split(' ');
const rawAudio=['cvu','fssd','ima','sln','sou','vox'];
const tarTypes=['tar.7z','tar.bz','tar.lz','tar.lzma','tar.lzo','tar.xz','tar.z','tar.gz','tar.bz2'];
export const rawPixels=['rgb','rgba','rgbo','yuv','uyvy','pal','map','fax','g3','g4'];
export const cameras=['dng','cr2','cr3','nef','nrw','arw','sr2','srf','orf','rw2','raf','pef','srw','3fr','mef','mrw','erf','kdc','mos','rwl','dcr','crw','iiq','k25','x3f','fff'];
export const postscript=['eps','epsf','ps'];
export const rareImages=['jp2','j2k','jls','jbg','jbig','pcx','sgi','ras','pam','xbm','xwd','exr','hdr','dpx','pfm'];
export const legacyOutputs=['dds','pict','pct','six','sixel','wbmp','xpm','picon','sun','hrz','mtv','otb','palm','fts','fits','miff','xv','avs','mng','viff','wpg','cin','jng','ipl','pgx','vips','aai','rgf','rgb','rgba','rgbo','uyvy','yuv','pal','map'];
export const legacyImages=[...legacyOutputs,'pcd','jps','fax','g3','g4','mac','dcm','jnx','pix','pwp','rla','rle','sct','sfw','tim','tm2','xc','plasma'];
export const layered=['psd','psb','ora','xcf'];
export const officeExtra=['docm','dotx','dotm','dot','ott','fodt','otp','fodp','pptm','ppsm','potx','potm','pot'];
const presentations=['pptx','ppsx','pptm','ppsm','potx','potm'];
const booksheets=['xlsx','xlsm','xltx','xltm'];
export const words=['docx','docm','dotx','dotm'];
export const layoutEngine=(source,target)=>{
  if (words.includes(source)&&['pdf','html','jpg','png','odt','rtf'].includes(target)||
      booksheets.includes(source)&&['pdf','jpg','png'].includes(target)) return 'fidelity';
  if (source==='pdf'&&['docx','pptx','odp','odt'].includes(target)||
      presentations.includes(source)&&['pdf','jpg','png'].includes(target)) return 'fixed';
  return '';
};
export const isLayerJob=(source,target)=>layered.includes(source)&&(layered.includes(target)||target==='layers');
const extraAudio=['w64','sox','tta','sbc','eac3','voc'];
const extraVideo=['ogv','nut','asf','swf','mpeg-2'];
const audio=['mp3','wav','m4a','ogg','flac','opus','aac','wma','aiff','ac3','mp2','caf','au','wv','mka',...extraAudio,...legacyAudio];
const video=['mp4','webm','mkv','mov','avi','wmv','flv','mpg','3gp','ts',...extraVideo];
const office=['pdf','docx','txt','jpg','png','epub','fb2','pptx','odp','odt','rtf','html','md'];
const tables=['xlsx','csv','tsv','json','xls','ods','xlsb','fods'];
const archives=['zip','7z','tar','tgz','txz','tbz2',...tarTypes];
export const pictureInputs=['tif','tiff','psd','ico','tga','ppm','pgm','pbm','ai','svgz','icns','psb','ora','xcf','kra','cur','ff','pnm'];
export const pictureOutputs=['svg','dxf','eps','svgz','tiff','psd','ico','icns','bmp','gif','tga','ppm','pgm','pbm','psb','ora','cur','ff','pnm'];
const images=['jpg','png','webp','avif','pdf','docx','txt','searchable','xlsx','csv','jxl','qoi',...pictureOutputs,...rareImages,...legacyOutputs];
const ocrTargets=['txt','docx','searchable','xlsx','csv'];

export const groups={
  documents:{title:'Документы', inputs:['pdf','docx','doc','txt','rtf','odt','md','markdown','html','htm','xhtml',...officeExtra.slice(0,6),'abw','aw','dbk','kwd','sxw','xps','oxps','wps','djvu'], sample:'PDF → DOCX', limit:32},
  image:{title:'Изображения', inputs:['webp','jpg','jpeg','png','avif','heic','heif','gif','bmp','jxl','qoi','wp2',...rareImages,...legacyImages,'jpe','jfif','jfi','jif',...pictureInputs.filter(x=>x!=='ai'&&x!=='svgz')], sample:'WebP → JPG', limit:64},
  sheets:{title:'Таблицы', inputs:[...tables,'xlsm','xltx','xltm','ots','xlt','dbf','slk','dif'], sample:'XLSX → CSV', limit:5},
  audio:{title:'Аудио', inputs:['wav','mp3','m4a','ogg','opus','aac','flac','aiff','aif','oga','wma','m4b','mka','mp2','ac3','caf','au','wv','ape','amr','dts',...extraAudio,'dsf','mpc','spx','dss','vag','vqf','aifc','adts','3ga','8svx','amb','fap','ircam','m4r','nist','ra','shn','snd','sph','tak',...legacyAudio,'xa','aaf','sd2'], sample:'WAV → MP3', limit:Infinity},
  video:{title:'Видео', inputs:['mp4','mov','m4v','webm','mkv','avi','wmv','flv','mpg','mpeg','3gp','3g2','mts','m2ts','ts','vob',...extraVideo,'mxf','m2v','dv','ivf','rm','rmvb','y4m','h264','hevc','ogm','3gpp','3gpp2','av1','avchd','divx','f4v','mjpeg','mod','tod','wtv','xvid','cavs'], sample:'MP4 → GIF', limit:Infinity},
  slides:{title:'Презентации', inputs:['pptx','ppt','pps','ppsx','odp',...officeExtra.slice(6)],sample:'PPTX → PDF',limit:32},
  books:{title:'Книги',inputs:['epub','fb2','mobi','azw','prc','pdb','fbz','fb2.zip','azw3','rb','snb','tcr','lrf'],sample:'EPUB → PDF',limit:32},
  vector:{title:'Векторы',inputs:['svg','svgz','ai','dxf',...postscript,...drawings,...graphs],sample:'SVG → PNG',limit:64},
  raw:{title:'Камеры RAW',inputs:cameras,sample:'DNG → JPG',limit:128},
  subtitles:{title:'Субтитры',inputs:['srt','vtt','ass','ssa'],sample:'SRT → VTT',limit:5},
  fonts:{title:'Шрифты',inputs:['ttf','otf','woff','woff2','afm','cid','pt3',...outlines],sample:'TTF → WOFF2',limit:8},
  archive:{title:'Архивы',inputs:['rar','zip','7z','tar','tgz','gz','bz2','xz','txz','tbz2','cab','jar','cbz','cbr','cpio','ar','deb','rpm','arj','lha','lzh','z','xar','iso','zst','arc','alz','ace',...tarTypes],sample:'RAR → ZIP',limit:32}
};
const labels={pages:'Страницы ZIP',ff:'Farbfeld',layers:'Слои в ZIP',webp:'WebP',sfnt:'TTF / OTF',searchable:'PDF + OCR',compress:'Сжать PDF',tgz:'TGZ',tbz2:'TBZ2',txz:'TXZ'};
export const label=ext=>Object.hasOwn(labels,ext)?labels[ext]:ext.toUpperCase();
export const accept=Object.values(groups).flatMap(g=>g.inputs).map(s=>'.'+s).join(',');
const groupFor=source=>Object.keys(groups).find(key=>groups[key].inputs.includes(source));
export const limitFor=source=>drawings.includes(source)?(stitches.includes(source)?2:vectorDocs.includes(source)?32:8):
  legacyAudio.includes(source)?64:({xc:1,plasma:1,aaf:64,sd2:64,jbg:16,jbig:16,gv:1,abw:12,aw:12,dbk:12,psd:Infinity,psb:Infinity,ora:Infinity,dxf:16,fodt:16,fodp:16,rtf:12,fb2:12,html:2,htm:2,xhtml:2,md:2,markdown:2,txt:1.2})[source]||groups[groupFor(source)]?.limit;
export function targets(source) {
  const other=list=>list.filter(t=>t!==source);
  switch (groupFor(source)) {
    case 'documents': case 'books': case 'slides':
      if (source==='pdf') return ['docx','compress','searchable','jpg','png','txt','xlsx','csv','pdf',...office.slice(5)];
      return [...other(office),...(source==='docx'?['xlsx','csv']:[])];
    case 'subtitles': return other(['vtt','srt','ass']);
    case 'raw': case 'vector': case 'image': {
      if (directSVG(source)) return ['svg',...images.filter(t=>!['dxf','svg'].includes(t))];
      if (['tif','tiff'].includes(source)) return ['pdf','pages',...images.filter(t=>t!=='pdf'&&t!=='tiff')];
      if (layered.includes(source)) return [...other(['psd','psb','ora']),'layers',...images.filter(t=>!layered.includes(t))];
      if (postscript.includes(source)) return ['pdf',...images.filter(t=>t!=='pdf'&&t!=='eps')];
      const first=['kra','xc','plasma'].includes(source)?'png':['jpg','jpeg','png'].includes(source)?'webp':['gif','svg','svgz','ai','bmp','psd','ico','icns'].includes(source)?'png':'jpg';
      return [first,...images.filter(t=>t!==first && (t!==source||['jpg','png','webp','avif','jxl'].includes(t)))];
    }
    case 'sheets': return [...other(tables),'pdf',...(booksheets.includes(source)?['png','jpg']:[])];
    case 'audio': return [...other(audio),...audio.filter(t=>t===source && !legacyAudio.includes(t) && !['wav','flac','aiff','wv','caf','au','tta','w64','sox','voc'].includes(t))];
    case 'video': return [...(source==='mp4'?['gif',...video]:[...video,'gif']),...audio];
    case 'fonts': return ['pt3','cid'].includes(source)?['svg','csv','json']:source==='afm'?['csv','json']:['woff','woff2',...outlines].includes(source)?['sfnt',...other(['woff2','woff'])]:['woff2','woff'];
    case 'archive': return other(archives);
    default: return [];
  }
}

export function inspect(file) {
  const name=file.name.toLowerCase();
  const source=name.endsWith('.ufo.zip')?'ufo':['fb2.zip',...tarTypes].find(ext=>name.endsWith('.'+ext))||name.split('.').pop();
  const group=groupFor(source), limit=limitFor(source);
  const error=!group?'Формат пока не поддерживается.':!file.size?'Файл пуст.':
    file.size>limit*1024*1024?'Выберите файл до '+limit.toLocaleString('ru')+' МБ.':'';
  return {file, group:['vector','raw'].includes(group)?'image':group,source,target:targets(source)[0],error,invalid:!!error,
    inputWidth:0,inputHeight:0,layout:'fixed',selected:!error,rate:0,channels:0,sound:'keep',fps:12,quality:82,width:0,bitrate:192,pages:'',sheet:1,level:2,colors:8,
    compression:2,archiveLevel:2,ocr:'auto',lang:'rus+eng'};
}

export function settings({source,group,target,layout}) {
  const hasLayout=!!layoutEngine(source,target)&&!(group==='sheets'&&target!=='pdf'),fixed=hasLayout&&layout!=='text';
  const scan=group==='image'&&ocrTargets.includes(target);
  const quality=['jpg','webp','avif','jxl',...video].includes(target)||(group==='image'&&!postscript.includes(source)||source==='djvu')&&target==='pdf';
  const width=directSVG(source)&&target==='svg'||target==='hrz'||scan||isLayerJob(source,target)||postscript.includes(source)&&target==='pdf'?0:group==='image'?16384:target==='gif'?800:video.includes(target)?1920:0;
  const bitrate=['mp3','m4a','ogg','opus','aac','wma','ac3','mp2','mka','eac3','sbc'].includes(target);
  const pages=(source==='djvu'||['tif','tiff'].includes(source)&&['pdf','pages'].includes(target)||source==='pdf'&&target!=='compress'||presentations.includes(source)&&fixed),level=group==='image'&&target==='png';
  const sheet=[...booksheets,'xls','xlsb','ods','xlt','fods','ots'].includes(source);
  const ocr=!fixed&&source==='pdf'&&pages&&!['jpg','png','pdf'].includes(target);
  const controls={inputSize:rawPixels.includes(source),layout:hasLayout,channels:audio.includes(target)&&!legacyAudio.includes(target),rate:audio.includes(target)&&!legacyAudio.includes(target)&&target!=='voc',fps:group==='video'&&target==='gif',sound:group==='video'&&video.includes(target),quality,width,bitrate,pages,level,sheet,ocr,lang:ocr||scan,
    colors:!(directSVG(source)&&target==='svg')&&['svg','svgz','eps','dxf'].includes(target),compression:target==='compress',archiveLevel:group==='archive'&&!['tar','tar.lz','tar.lzma','tar.lzo','tar.z'].includes(target)};
  return {...controls,any:Object.values(controls).some(Boolean)};
}

function pixelNote(ext) {
  if (ext==='yuv') return 'YUV 4:2:0, 8 бит, чётные размеры.';
  if (ext==='uyvy'||ext==='pal') return 'UYVY 4:2:2, 8 бит, чётная ширина.';
  if (ext==='map') return 'Палитра до 256 цветов RGB и индексы по 8 бит.';
  if (['g3','g4','fax'].includes(ext)) return 'Чёрно-белый факс CCITT, одна страница.';
  return '8 бит на канал.';
}

export function hint({group,source,target,ocr,layout,fps,sound}) {
  if (layoutEngine(source,target)&&layout!=='text') {
    if (source==='pdf') return layout==='positioned'?'Редактируемые поля поверх фона. Шрифт и интервалы могут измениться. Нужен текстовый слой.':
      'Страницы как изображения. Для правки текста смените режим в настройках.';
    if (group==='sheets') return 'Оформление выбранного листа с рисунками и объединёнными ячейками.';
    if (group==='slides') return 'Сохраняются макет и изображения. Сложные эффекты могут отличаться.';
    return 'Сохраняются оформление, картинки и таблицы. Шрифты и переносы могут отличаться.';
  }
  if (['jbg','jbig'].includes(source)||['jbg','jbig'].includes(target)) return 'Однобитное чёрно-белое изображение JBIG до 16 Мп.';
  if (stitches.includes(source)) return 'Схема вышивки по стежкам. Цвета нитей могут отличаться.';
  if (drawings.includes(source)) return vectorDocs.includes(source)?'Первая страница. Проверьте шрифты и сложные эффекты.':'Геометрия без надписей и сложного оформления.';
  if (graphs.includes(source)) return 'Схема Graphviz из текста DOT. Внешние ссылки и картинки не загружаются.';
  if (source==='djvu') return ['jpg','png','pdf'].includes(target)?'Страницы как изображения. Несколько JPG или PNG скачаются в ZIP.':'Для извлечения текста нужен текстовый слой DjVu.';
  if (source==='swf'||target==='swf') return 'Только видео. Сценарии и интерактивные элементы не поддерживаются.';
  if (source==='jnx') return 'Первый доступный фрагмент карты. Геоданные не переносятся.';
  if (source==='ace') return 'Однотомный архив без пароля. Поддерживаются не все методы сжатия ACE.';
  if (source==='sd2') return 'Звук Sound Designer II. Нужен файл MacBinary или AppleSingle с ресурсами.';
  if (source==='aaf') return 'Одна встроенная запись PCM. Без монтажа и внешних дорожек.';
  if (source==='pt3'||source==='cid') return (target==='svg'?'Лист контуров до 4096 глифов. ':'Метрики глифов. ')+(source==='pt3'?'Только простые контуры Type 3.':'Сохраняются номера CID.');
  if (source==='xc'||source==='plasma') return 'Текстовое описание ImageMagick, например «-size 800x600 '+(source==='xc'?'xc:navy':'plasma:blue-red')+'». До 16 Мп.';
  if (source==='cavs') return 'Видеопоток AVS без звука.';
  if (source==='cdda'||target==='cdda') return 'CDDA без заголовка, стерео, 44,1 кГц.';
  if (rawAudio.includes(source)||rawAudio.includes(target)) return 'Поток без заголовка, моно, 8 кГц.';
  if (legacyAudio.includes(source)||legacyAudio.includes(target)) return 'Параметры зависят от кодека. Промежуточный WAV до 64 МБ.';
  if (rawPixels.includes(source)) return 'Укажите исходную ширину и высоту в пикселях. '+pixelNote(source);
  if (rawPixels.includes(target)) return 'Файл без заголовка. Запомните размеры изображения. '+pixelNote(target);
  if (source==='dcm') return 'Первый кадр для просмотра. Метаданные не переносятся.';
  if (source==='dxf') return 'Плоские контуры DXF. Без надписей, блоков и заливок.';
  if (['tif','tiff'].includes(source)&&['pdf','pages'].includes(target)) return target==='pdf'?'Все страницы TIFF или выбранный диапазон.':'Каждая страница TIFF отдельным PNG в ZIP.';
  if (['psd','psb'].includes(source)&&['psd','psb'].includes(target)) return 'Слои, смарт-объекты и эффекты сохраняются. Связанные файлы остаются внешними.';
  if (source==='xcf'&&isLayerJob(source,target)) return 'Растровые слои GIMP, 8 бит. Сложные эффекты могут измениться.'+(['ora','layers'].includes(target)?' Скрытые слои также войдут в файл.':'');
  if (['mobi','azw','prc','pdb'].includes(source)) return 'Текст PalmDOC или MOBI 7 без защиты. Без исходной вёрстки и иллюстраций.';
  if (isLayerJob(source,target)) return target==='layers'?'Исходник со скрытыми слоями, структура и доступные слои в PNG.':
    target==='ora'?'В ORA встроен исходник со всеми слоями, включая скрытые.':'Слои и группы. Сложные эффекты могут измениться.';
  if (['psd','psb'].includes(source)&&['jpg','png','webp','avif'].includes(target)) return 'Сводное изображение без слоёв. Для большого холста задайте ширину в настройках.';
  if (layered.includes(source)) return 'Плоский результат. Выберите ORA или «Слои в ZIP», чтобы сохранить слои.';
  if (layered.includes(target)) return 'Один слой. Для сборки нескольких отметьте файлы и выберите «Собрать PSD».';
  if (target==='rgf') return 'Чёрно-белая графика LEGO, до 255 px по каждой стороне.';
  if (legacyImages.includes(source)||legacyOutputs.includes(target)) {
    if (target==='picon') return 'Палитра PICON, до 48 пикселей.';
    if (target==='hrz') return 'Изображение HRZ будет приведено к 256 × 240 пикселям.';
    return 'Первый кадр, до 16 Мп. Возможны изменения палитры и прозрачности.';
  }
  if (cameras.includes(source)) return 'Проявка RAW в sRGB. Снимки больше 32 Мп уменьшаются вдвое по каждой стороне.';
  if (postscript.includes(source)) return target==='pdf'?'Векторное содержимое PostScript. Проверьте подстановку шрифтов.':'Первая страница PostScript.';
  if (source==='kra') return 'Сводное изображение Krita без отдельных слоёв.';
  if (group==='subtitles') return 'Текст и время показа. Стили зависят от формата.';
  if (group==='video'&&audio.includes(target)) return 'Только звуковая дорожка.';
  if (group==='video'&&target==='gif') return 'До 800 пикселей, без звука.';
  if (group==='video') return 'До 1920 пикселей по длинной стороне.'+(sound==='mute'?' Без звука.':'');
  if (target==='compress') return 'Сжатие изображений во всём PDF. Существующий текстовый слой сохранится.';
  if (target==='searchable') return group==='image'?'PDF с изображением и текстовым слоем для поиска.':
    ocr==='always'?'Каждая страница будет заменена сканом с новым текстовым слоем.':'Поиск по тексту. Распознаются только страницы без текста.';
  if (source==='pdf') {
    if (target==='pdf') return 'Все страницы или выбранный диапазон.';
    if (target==='jpg'||target==='png') return 'Несколько страниц скачаются в ZIP.';
    const content=target==='docx'?'Редактируемый текст и таблицы. Для объединённых ячеек нужны чёткие границы и текстовый слой.':
      ['xlsx','csv'].includes(target)?'Таблицы и строки текста. Проверьте столбцы.':target==='txt'?'':'Перевёрстка текста без иллюстраций.';
    return [content,ocr==='off'?'Только текстовый слой.':ocr==='always'?'Распознавание всех страниц.':'Сканы распознаются автоматически.'].filter(Boolean).join(' ');
  }
  if (source==='docx'&&['pdf','txt','xlsx','csv'].includes(target)) return 'Текст и таблицы без исходного оформления и изображений.';
  if (['slides','books','documents'].includes(group)) return 'Текст без исходной вёрстки и иллюстраций.'+(['jpg','png'].includes(target)?' Несколько страниц скачаются в ZIP.':'');
  if (source==='afm') return 'Таблица метрик и размеров глифов. Контуров в AFM нет.';
  if (outlines.includes(source)) return 'Один шрифт. Проверьте контуры и интервалы.'+(source==='ufo'?' UFO нужен в ZIP.':'');
  if (group==='fonts') return target==='sfnt'?'Формат TTF или OTF зависит от исходного шрифта.':'Для одного шрифта. Проверьте, что лицензия разрешает конвертацию.';
  if (group==='archive') return 'Без паролей и ссылок. До 1000 записей и 64 МБ после распаковки.';
  if (group==='sheets'&&target==='pdf') return 'Значения одного листа, до 16 столбцов.';
  if (group==='sheets'&&[...booksheets,'xls','xlsb','ods','xlt','fods','ots','dbf','slk','dif'].includes(source)) return 'Значения одного листа без оформления и макросов.';
  if (target==='json') return 'Первая строка станет заголовками.';
  if (source==='json') return 'Массив объектов без вложенных полей.';
  if (group!=='image') return '';
  const src=({gif:'Первый кадр.',tif:'Первая страница.',tiff:'Первая страница.',psd:'Сведённое изображение.',ai:'Первая область AI с данными PDF или PostScript.',icns:'Только встроенные PNG.'})[source];
  const dest=['xlsx','csv'].includes(target)?'Распознавание простых таблиц. Проверьте столбцы и числа.':ocrTargets.includes(target)?'Распознавание печатного текста. Проверьте имена и числа.':
    ['svg','eps','svgz','dxf'].includes(target)?'Трассировка до 1024 px.'+(target==='dxf'?' Контуры без заливки.':''):
    target==='cur'?'До 256 × 256 px. Активная точка в левом верхнем углу.':target==='ico'?'До 256 × 256 px.':target==='icns'?'До 1024 × 1024 px.':target==='gif'?'Один кадр.':
    ['jpg','pdf','bmp','ppm','pgm','pbm'].includes(target)?'Прозрачные области станут белыми.':'';
  return [src,dest].filter(Boolean).join(' ');
}
