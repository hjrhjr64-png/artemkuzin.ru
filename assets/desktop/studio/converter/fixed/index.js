import { zipSync } from '../fflate.js';

const equivalents = {
  docm:'docx', dotm:'docx', dotx:'docx', dot:'doc', ott:'odt', fodt:'odt',
  pptm:'pptx', ppsm:'ppsx', potx:'pptx', potm:'pptx', pot:'ppt', otp:'odp', fodp:'odp'
};

// Flat ODF stores the same office:body as content.xml in a single document.
// Wrap that XML only for the existing inert text reader. Do not copy scripts to output.
async function wrapFlat(file) {
  const xml = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
  if (!/<office:document(?=[\s>])/.test(xml) || /<!DOCTYPE|<!ENTITY/i.test(xml)) {
    throw new Error('В документе OpenDocument не найдено основное содержимое.');
  }
  const content = xml.replace(/<(\/?)office:document(?=[\s>])/g,'<$1office:document-content');
  const bytes = new TextEncoder().encode(content);
  if (bytes.length>16*1024*1024) throw new Error('Выберите плоский документ до 16 МБ.');
  return new File([zipSync({'content.xml':bytes},{level:0})],file.name);
}

export async function convert(file,target,options,signal=new AbortController().signal,progress=()=>{}) {
  signal.throwIfAborted();
  if (!file.size || file.size>32*1024*1024) throw new Error('Выберите непустой документ до 32 МБ.');
  const source = Object.hasOwn(equivalents,options.source) ? equivalents[options.source] : options.source;
  let result;
  progress(.01);
  try {
    if (source==='pdf' && ['docx','pptx','odp','odt'].includes(target) && options.layout!=='text') {
      const {placePages}=await import('./pdf-layout.js');
      result=await placePages(file,target,options,signal,progress);
    } else if (['pptx','ppsx'].includes(source) && ['pdf','jpg','png'].includes(target) && options.layout!=='text') {
      const {renderSlides}=await import('./slides.js');
      result=await renderSlides(file,target,options,signal,progress);
    } else {
      if (options.source==='fodt' || options.source==='fodp') file=await wrapFlat(file);
      const office=await import('../office/index.js');
      result=await office.convert(file,target,{...options,source},signal,progress);
    }
    signal.throwIfAborted();
  } catch (error) {
    signal.throwIfAborted();
    if (error.name==='PasswordException') throw new Error('Документ защищён паролем. Выберите файл без защиты.');
    if (/[а-яё]/i.test(error.message)) throw error;
    throw new Error('Не удалось преобразовать документ. Проверьте файл или выберите текстовый режим.');
  }
  progress(1);
  return result;
}
