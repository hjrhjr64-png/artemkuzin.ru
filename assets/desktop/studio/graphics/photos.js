import {tools} from './controls.js';

function fit(image,limit){
  const scale=Math.min(1,limit/Math.max(image.naturalWidth,image.naturalHeight));
  return [image.naturalWidth,image.naturalHeight].map(side=>Math.max(1,Math.round(side*scale)));
}

function resize(image,[w,h]){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,0,0,w,h);
  return canvas;
}

export function photoEditor(root,engine,settings,signal,refresh,notify,menus){
  const panel=root.closest('.studio-window');
  const field=root.querySelector('input[type=file]');
  const output=root.querySelector('.gx-result');
  let image,source,loading=false,view='result',generation=0,thumbnailKey;

  const editor=engine.bindPhotoView(root,settings,signal,menus,refresh,setView);
  function setView(next){
    view=next;
    editor.showView(next);
  }
  function swatches(){
    const style=engine.sampleStyle?.(settings) || engine.sampleSettings;
    const key=JSON.stringify(style);
    if(key===thumbnailKey)return;
    const {defaults}=tools[root.dataset.tool];
    engine.photoSamples(root,image,{...defaults,...style},engine.render);
    thumbnailKey=key;
  }
  async function load(file){
    const token=++generation;
    if(file && (!/^image\/(png|jpeg|webp|gif|avif)$/i.test(file.type) || file.size>40*1024*1024)){
      loading=false;
      refresh();
      notify('Выберите PNG, JPEG, WebP, GIF или AVIF до 40 МБ.');
      return;
    }
    const url=file?URL.createObjectURL(file):'/assets/desktop/media/lock-portrait.jpg';
    loading=true;
    refresh();
    try{
      const next=new Image();
      next.src=url;
      await next.decode();
      if(signal.aborted || token!==generation)return;
      if(next.naturalWidth*next.naturalHeight>64000000)throw Error('large');
      const preview=resize(next,fit(next,1100));
      source=preview;
      image=next;
      editor.loaded(source,image);
      output.width=source.width;output.height=source.height;
      output.setAttribute('aria-label','Обработка · '+(file?file.name:'Портрет'));
      thumbnailKey=null;
      if(file?.type==='image/gif')notify('Для GIF используется первый кадр.');
    }catch(error){
      if(token===generation && !signal.aborted)notify(error.message==='large'
        ?'Слишком большое фото. Выберите файл до 64 Мп.':'Не удалось прочитать изображение. Попробуйте другое.');
    }finally{
      if(file)URL.revokeObjectURL(url);
      if(!signal.aborted && token===generation){
        loading=false;
        refresh();
      }
    }
  }

  field.onchange=()=>{
    const file=field.files[0];
    field.value='';
    if(file)load(file);
  };
  root.ondragover=e=>{
    if(!e.dataTransfer.types.includes('Files'))return;
    e.preventDefault();
    root.classList.add('gx-drag');
  };
  root.ondragleave=e=>{if(!root.contains(e.relatedTarget))root.classList.remove('gx-drag')};
  root.ondrop=e=>{
    e.preventDefault();
    e.stopPropagation();
    root.classList.remove('gx-drag');
    const file=e.dataTransfer.files[0];
    if(file)load(file);
  };
  document.addEventListener('paste',e=>{
    if(e.defaultPrevented || !panel.classList.contains('front') || panel.inert || panel.hidden ||
       e.target.closest?.('input:not([type=range]),textarea,[contenteditable=true]'))return;
    const file=Array.from(e.clipboardData?.files||[]).find(file=>file.type.startsWith('image/'));
    if(file){e.preventDefault();load(file)}
  },{signal});
  setView('result');
  return {
    load,editor,
    // Changes and saving leave the original view, but keep a live split.
    compare(active){
      if(active || view==='original')setView(active?'original':'result');
    },
    choose(){field.click()},
    message(){return loading?'Загрузка…':!image?'Выберите изображение':''},
    render(){
      editor.disable(!image || loading);
      for(const field of root.querySelectorAll('.gx-fields [name]:not([type=color]), [data-mode]'))field.disabled=!image || loading;
      if(!image || loading)return;
      swatches();
      if(view==='original'){
        const ctx=output.getContext('2d');
        ctx.clearRect(0,0,output.width,output.height);
        ctx.drawImage(source,0,0);
      }else engine.render(output,source,settings);
    },
    exportImage(){
      const size=editor.size();
      // Error diffusion is order-sensitive. Sample exactly the same grid at
      // every output size instead of re-decoding a larger or smaller bitmap.
      const input=engine.fixedGrid?source:resize(image,size);
      const result=document.createElement('canvas');
      [result.width,result.height]=size;
      engine.render(result,input,settings);
      if(input!==source)input.width=input.height=0;
      return result;
    }
  };
}
