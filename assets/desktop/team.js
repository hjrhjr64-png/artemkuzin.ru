import {element} from './library.js';
import {mountPetGame} from './game-loader.js';
import {applyTypography} from '../ui/typography.js';

export function albumPhotos(item) {
  return item.gallery.map(({src,alt},index)=>({
    id:item.id,group:item.group,kind:'image',title:alt,href:src,image:src,albumPhoto:index+1
  }));
}

// Keep the full descriptions in the library for Finder and portfolio search.
const stories={
  eiva:'Под Новый год Эйву оставили в коробке в подъезде. Она сама зашла к нам с видом «Я тут живу». Теперь проверяет, как лежит провод от зарядки.',
  zhora:'Жору мы нашли на трассе, долго лечили и выкармливали. Вырос спокойный, ласковый кот. Эйва делает вид, что они просто коллеги по проекту.',
  bas:'Только Баса мы завели специально. Ездили за ним очень далеко. Добрейший пёс и тот ещё дурачина. Думали, берём собаку себе, а взяли Эйве и Жоре.'
};

function image(photo) {
  const img=element('img');
  img.src=photo.src;
  img.alt='';
  img.draggable=false;
  return img;
}

function cover(node,item){
  const count=element('span','album-count',item.gallery.length+' фото');
  const label=element('span','album-caption');
  label.append(element('strong','album-name',item.title),count);
  node.classList.add('album-cover');
  node.title='Открыть историю «'+item.title+'»';
  node.setAttribute('aria-label',item.title+' — история и '+count.textContent);
  node.replaceChildren(image(item.gallery[0]),label);
}

function gallery(item,href){
  const film=element('div','album-film');
  film.setAttribute('role','group');
  film.setAttribute('aria-label',item.title+' · '+item.gallery.length+' фото');
  for(const [index,photo] of item.gallery.entries()){
    const n=index+1;
    const link=element('a','album-still');
    link.href=n===1?href:href+'&photo='+n;
    link.dataset.file=item.id;
    link.dataset.photo=String(n);
    link.setAttribute('aria-haspopup','dialog');
    link.setAttribute('aria-label','Фото '+n+'. '+photo.alt);
    link.append(image(photo));
    film.append(link);
  }
  return film;
}

export function showAlbums(files,entries,library,onStory) {
  const albums=element('div','team-albums');
  const covers=element('div','album-covers');
  const pets=entries.map(({node},index)=>{
    const item=library.get(node.dataset.file);
    cover(node,item);
    // Keep Finder's draggable links, modifier clicks and context menu for Preview.
    node.onclick=event=>{
      if(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return;
      event.preventDefault();
      event.stopPropagation();
      showStory(index);
    };
    covers.append(node);
    return {item,node};
  });
  function showStory(index){
    const {item,node}=pets[index];
    const article=element('article','team-album');
    article.dataset.pet=item.id;
    const heading=element('h3','album-name',item.title);
    heading.id=files.id+'-album-title';
    article.setAttribute('aria-labelledby',heading.id);
    article.append(heading,element('p','album-story',stories[item.id] || item.description),gallery(item,node.href));
    applyTypography(article);
    albums.replaceChildren(article);
    files.scrollTop=0;
    onStory(item,()=>{
      albums.replaceChildren(covers);
      node.focus();
    });
  }
  covers.onkeydown=event=>{
    const i=pets.findIndex(pet=>pet.node===event.target);
    if(i<0)return;
    if(event.key==='ArrowRight')pets[(i+1)%pets.length].node.focus();
    else if(event.key==='ArrowLeft')pets[(i+pets.length-1)%pets.length].node.focus();
    else if(event.key===' ')pets[i].node.click();
    else return;
    event.preventDefault();
  };
  albums.append(covers);
  files.replaceChildren(albums);
  const host=element('div','team-play');
  files.after(host);
  const destroy=mountPetGame(host);
  return ()=>{destroy();host.remove();};
}
