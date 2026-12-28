import {rgb,ink} from './color.js';
import {blend} from './spaces.js';
import {options,button,dialogActions} from './ui.js';
import {png} from './exports.js';

export function collage(dialog,photo,picks,colors){
  const el=dialog('Коллаж и фильтры','<canvas class="pal-collage"></canvas><div class="st-row pal-collage-actions">'+
    '<div class="pal-field">Цвета коллажа<select aria-label="Цвета коллажа">'+options(['Из снимка','Моя палитра'])+'</select></div>'+
    '<div class="pal-field">Расположение<select aria-label="Расположение">'+options(['Снизу','Справа','Только фото'])+'</select></div>'+
    '<div class="pal-field">Обработка<select aria-label="Обработка">'+options(['Оригинал','Дуотон','Карта градиента','Постеризация','Чёрно-белый'])+'</select></div>'+
    '<i class="st-gap"></i>'+dialogActions(button('collagePNG','Сохранить PNG','export','PNG','st-primary'),
      button('flip','Развернуть палитру','move','Развернуть'),
      button('label','Показать или скрыть коды','grid','Коды','is-on'))+'</div>',true);
  el.parentElement.classList.add('pal-composer');
  const [palette,position,filter]=el.querySelectorAll('select');
  const canvas=el.querySelector('canvas'),g=canvas.getContext('2d',{willReadFrequently:true});
  let reverse=false,labels=true;
  const w=photo.width,h=photo.height;
  function paint(){
    const a=palette.selectedIndex?[...colors]:[...picks];
    if(reverse)a.reverse();
    const right=position.selectedIndex===1,show=position.selectedIndex!==2;
    label.disabled=!show;
    const delta=show?Math.round((right?w:h)*.21):0;
    canvas.width=w+(right?delta:0);canvas.height=h+(right?0:delta);
    g.drawImage(photo,0,0);
    const mode=filter.selectedIndex;
    if(mode){
      const image=g.getImageData(0,0,w,h),data=image.data;
      const tones=Array.from({length:256},(_,i)=>{
        const t=i/255*(a.length-1),j=Math.floor(t);
        if(mode===4)return [i,i,i];
        if(mode===3)return rgb(a[Math.round(t)]);
        if(mode===2)return rgb(blend(a[j],a[j+1]||a[j],t-j));
        return rgb(blend(a[0],a.at(-1),i/255));
      });
      for(let i=0;i<data.length;i+=4){
        const color=tones[Math.round(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2])];
        data[i]=color[0];data[i+1]=color[1];data[i+2]=color[2];
      }
      g.putImageData(image,0,0);
    }
    if(!show)return;
    const step=(right?h:w)/a.length;
    g.textAlign='center';g.textBaseline='middle';
    g.font='500 '+Math.min(26,(right?delta:step)*.18,(right?step:delta)*.3)+'px sans-serif';
    a.forEach((c,i)=>{
      const x=right?w:Math.round(step*i),y=right?Math.round(step*i):h;
      const width=right?delta:Math.round(step*(i+1))-x,height=right?Math.round(step*(i+1))-y:delta;
      g.fillStyle=c;g.fillRect(x,y,width,height);
      if(labels){g.fillStyle=ink(c);g.fillText(c,x+width/2,y+height/2);}
    });
  }
  el.onchange=paint;
  el.querySelector('[data-cmd=flip]').onclick=()=>{reverse=!reverse;paint();};
  const label=el.querySelector('[data-cmd=label]');
  label.setAttribute('aria-pressed','true');
  label.onclick=()=>{labels=!labels;label.setAttribute('aria-pressed',labels);label.classList.toggle('is-on',labels);paint();};
  el.querySelector('[data-cmd=collagePNG]').onclick=()=>png(canvas,'collage');
  paint();
}
