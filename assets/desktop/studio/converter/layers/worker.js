import {assemble,convertLayered} from './core.js';

self.onmessage = async ({data})=>{
  try {
    const progress = n=>self.postMessage({progress:n});
    const {file,source,target,images}=data;
    const native=['psd','psb'].includes(source)&&['psd','psb'].includes(target);
    let result;
    if (images) result=await assemble(images,target,progress);
    else if (native) {
      const {transplant}=await import('./photoshop.js');
      result=transplant(file,source,target,progress);
    } else result=await convertLayered(await file.arrayBuffer(),source,target,progress);
    self.postMessage({result});
  } catch (e) {
    const fallback = 'Не удалось прочитать все слои. Проверьте формат и размер документа.';
    self.postMessage({error:/[а-яё]/i.test(e.message) ? e.message : fallback});
  }
};
