import {pickers} from '../controls.js';
import {colorPanels} from '../color-panel.js';
import {tools,layout,updateControls,transport,applyPair} from './controls.js';

// Only the selected renderer is fetched. Each window owns its canvas and caches.
const modules={
  kinetic:()=>import('./kinetic.js'),
  inflate:()=>import('./inflate.js'),
  fabric:()=>import('./fabric-panel.js'),
  glass:()=>import('./glass-panel.js'),
  dither:()=>import('./dither-panel.js')
};

export async function prepare(id){
  const photo=tools[id].photo;
  const [renderer,extras,fonts,video]=await Promise.all([modules[id](),
    photo?import('./photos.js'):import('../font-library.js'),
    photo?null:import('../fonts-catalog.js'),
    id==='kinetic'?import('./video.js'):null]);
  if(!photo)extras.registerFaces();
  return {mount(stage){return mount(stage,id,renderer,extras,fonts,video)}};
}

function download(blob,name){
  if(!blob?.size)throw Error('Empty export');
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.download=name;
  a.href=url;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}

function mount(stage,id,renderer,extras,fonts,video){
  const root=document.createElement('div');
  root.className='st-app gx-app'+(tools[id].photo?' gx-photo':'');
  root.dataset.tool=id;
  const videoFormats=video?.videoFormats()||[];
  root.innerHTML=layout(id,renderer,videoFormats);
  stage.replaceChildren(root);
  const panel=stage.closest('.studio-window');
  const find=s=>root.querySelector(s);
  const output=find('.gx-result'),save=find('[data-cmd=save]'),message=find('.gx-message');
  const toast=find('.st-toast'),format=find('[name=format]');
  const {defaults}=tools[id], settings={...defaults};
  const lifetime=new AbortController(), {signal}=lifetime;
  const motion=id==='kinetic';
  const syncInflate=renderer.bindInflate?.(root,settings,extras,changed,refresh);
  const engine=motion?renderer.createKinetic():id==='inflate'?renderer.createInflate():renderer;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let playing=motion && !reduced.matches,phase=0,previous=0,frame=0;
  let loadingFont=false,fontRequest=0,busy=false,timer;
  const menus=pickers(root,signal),colors=colorPanels(root,signal);
  const photo=tools[id].photo?extras.photoEditor(root,engine,settings,signal,refresh,notify,menus):null;
  let readyFont=defaults.font;
  const textSettings=()=>({...settings,weight:extras.weightFor(settings.font,settings.weight??900),
    font:extras.family(settings.font)+', '+extras.family('Rubik')+', sans-serif'});
  const isVideo=()=>videoFormats.includes(format?.value);
  if(fonts){
    const input=find('.gx-type input'),view=window.visualViewport;
    function fitInput(){
      if(document.activeElement!==input || !view || view.scale!==1 || view.height>=innerHeight-90){
        root.removeAttribute('data-keyboard');
        root.style.removeProperty('--gx-visible');
        return;
      }
      const visible=view.height+view.offsetTop-root.getBoundingClientRect().top;
      root.style.setProperty('--gx-visible',Math.max(112,visible)+'px');
      root.dataset.keyboard=visible<260?'short':'open';
      const fields=find('.gx-fields'),box=fields.getBoundingClientRect(),r=input.getBoundingClientRect();
      if(r.bottom>box.bottom-12)fields.scrollTop+=r.bottom-box.bottom+12;
      if(r.top<box.top+12)fields.scrollTop-=box.top+12-r.top;
    }
    input.addEventListener('focus',fitInput,{signal});
    input.addEventListener('blur',fitInput,{signal});
    view?.addEventListener('resize',fitInput,{signal});
    view?.addEventListener('scroll',fitInput,{signal});
    const close=fonts.fontChooser(root,(_,name)=>{
      settings.font=name;
      loadFont();
      changed();
    });
    signal.addEventListener('abort',()=>close());
    panel.addEventListener('windowfrontchange',e=>{if(!e.detail)close()},{signal});
  }

  function notify(text){
    clearTimeout(timer);
    toast.textContent=text;
    toast.hidden=false;
    timer=setTimeout(()=>toast.hidden=true,3700);
  }
  function refresh(){
    if(!frame && !signal.aborted)frame=requestAnimationFrame(draw);
  }
  function draw(now){
    frame=0;
    const hint=photo?photo.message():!settings.text.replace(/\p{Cf}/gu,'').trim()?'Введите текст':loadingFont?'Загрузка шрифта…':'';
    const animate=playing && !hint && !busy && !document.hidden && panel.classList.contains('front') && !panel.inert;
    if(animate && previous)phase=(phase+Math.min(now-previous,100)/(settings.duration*1000))%1;
    previous=animate?now:0;
    output.hidden=!!hint;
    message.textContent=hint;
    message.hidden=!hint;
    save.disabled=busy || !!hint;
    try{
      if(photo)photo.render();
      else if(!hint){
        output.classList.toggle('gx-alpha',settings.transparent);
        if(engine.render(output,textSettings(),phase)===false){
          output.hidden=save.disabled=true;
          message.textContent='Введите видимые символы';
          message.hidden=false;
        }
      }
    }catch(error){
      console.error(error);
      notify('Не удалось построить изображение. Измените настройки.');
      save.disabled=true;
      return;
    }
    if(motion)transport(root,playing,phase,settings.duration);
    if(animate)refresh();
  }
  async function loadFont(){
    const token=++fontRequest;
    const {font,text}=settings,weight=extras.weightFor(font,settings.weight??900);
    const note=find('.gx-fields .gx-note');
    note.textContent='';
    loadingFont=true;
    save.disabled=true;
    refresh();
    try{
      await extras.loadFamily(font,weight,text);
      const fallback=!extras.catalog.get(font).cyrillic && /\p{Script=Cyrillic}/u.test(text);
      await document.fonts.load(weight+' 180px '+extras.family(font),text||'Aa');
      if(fallback)await document.fonts.load((settings.weight?weight:900)+' 180px '+extras.family('Rubik'),text);
      if(signal.aborted || token!==fontRequest)return;
      readyFont=font;
      if(fallback)note.textContent='У шрифта нет кириллицы. Для неё используется Rubik.';
    }catch{
      if(signal.aborted || token!==fontRequest)return;
      settings.font=readyFont===font?defaults.font:readyFont;
      notify('Не удалось загрузить '+font+'. Выбран '+settings.font+'.');
      changed();
      if(settings.font!==font)loadFont();
    }finally{
      if(!signal.aborted && token===fontRequest){
        loadingFont=false;
        refresh();
      }
    }
  }
  function exportNote(){
    photo?.editor?.sync();
    if(syncInflate)find('.gx-export .gx-note').textContent=format.value==='glb'?'3D-модель без фона и освещения.':'';
    if(!motion)return;
    find('.gx-export .gx-note').textContent=!videoFormats.length?'Этот браузер не поддерживает запись видео.':
      isVideo()?(settings.transparent?'В видео будет фон '+settings.background.toUpperCase()+'.':'1200 × 900 · 25 кадров/с'):'';
  }
  function changed(){
    photo?.compare(false);
    updateControls(root,syncInflate?syncInflate():settings);
    renderer.syncControls?.(root,settings);
    menus.enhance(root);
    colors(root);
    exportNote();
    refresh();
  }
  root.onchange=e=>{
    if(e.target===format)exportNote();
    else if(e.target.matches('.gx-fields select')){
      if(e.target.name==='weight'){
        settings.weight=Number(e.target.value);
        loadFont();
      }else settings[e.target.name]=e.target.value;
      changed();
    }
  };
  root.oninput=e=>{
    const field=e.target;
    if(field.matches('.gx-time input')){
      playing=false;
      phase=field.valueAsNumber/1000;
      refresh();
    }else if(field.matches('.gx-fields [name]')){
      settings[field.name]=field.type==='range'?field.valueAsNumber:field.type==='checkbox'?field.checked:field.value;
      if(field.name==='text')loadFont();
      changed();
    }
  };

  async function exportFile(){
    if(busy || save.disabled)return;
    const type=format?.value || 'png';
    const label=save.querySelector('span'),initial=label.textContent;
    const options=photo?null:textSettings();
    const position=phase;
    busy=true;
    save.disabled=true;
    label.textContent='Подготовка…';
    root.setAttribute('aria-busy','true');
    if(format){format.disabled=true;menus.sync(format)}
    try{
      let blob;
      if(videoFormats.includes(type)){
        blob=await video.makeVideo(renderer.createKinetic(),options,type,n=>label.textContent=n+'%',signal);
      }else if(type==='gif'){
        const {makeGif}=await import('./animation.js');
        blob=await makeGif(renderer.createKinetic(),options,n=>label.textContent=n+'%',signal);
      }else if(type==='glb'){
        blob=engine.model(options);
      }else{
        const result=photo?photo.exportImage():document.createElement('canvas');
        if(!photo){
          result.width=2000;result.height=1500;
          if(engine.render(result,options,position)===false)throw Error('Empty image');
        }
        try{
          blob=renderer.encodePhoto?await renderer.encodePhoto(result,type,settings.quality):
            await new Promise(resolve=>result.toBlob(resolve,'image/png'));
        }finally{
          result.width=result.height=0;
        }
      }
      if(!signal.aborted)download(blob,id+'.'+type);
    }catch(error){
      if(!signal.aborted){
        console.error(error);
        notify('Не удалось сохранить файл. Попробуйте другие настройки.');
      }
    }finally{
      busy=false;
      root.removeAttribute('aria-busy');
      if(format){format.disabled=false;menus.sync(format)}
      label.textContent=initial;
      refresh();
    }
  }
  root.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    const {cmd,mode,pair,quad}=button.dataset;
    if(mode){settings.mode=mode;changed()}
    if(quad!==undefined || cmd==='reverse'){
      renderer.setQuad(settings,quad);
      changed();
    }
    if(pair!==undefined || cmd==='swap'){
      applyPair(settings,pair,!!photo);
      changed();
    }
    if(cmd==='play'){playing=!playing;refresh()}
    if(cmd==='upload')photo.choose();
    if(cmd==='save'){
      photo?.compare(false);
      exportFile();
    }
    if(cmd==='reset'){
      Object.assign(settings,defaults);
      photo?.editor?.reset();
      phase=0;
      if(!photo)loadFont();
      changed();
    }
  };
  if(motion){
    reduced.addEventListener('change',()=>{if(reduced.matches)playing=false;refresh()},{signal});
    panel.addEventListener('windowfrontchange',refresh,{signal});
    document.addEventListener('visibilitychange',refresh,{signal});
  }
  if(photo)photo.load();
  else{
    output.width=1200;output.height=900;
    loadFont();
  }
  changed();
  return {destroy(){
    lifetime.abort();
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    root.remove();
  }};
}
