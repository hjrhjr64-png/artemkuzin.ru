import {pickers} from './controls.js';

// Text tools and Palette share one listbox, including keyboard navigation,
// outside clicks, positioning in a resized window and cleanup on close.
export function bindTypeMenus(root){
  const events=new AbortController();
  const {enhance,sync}=pickers(root,events.signal);
  for(const name of ['change','input'])root.addEventListener(name,event=>{
    if(event.target.matches('.ty-select select'))sync(event.target);
  },{signal:events.signal});
  enhance(root);
  return {enhance,destroy:()=>events.abort()};
}
