import {toolbarIcon} from '../toolbar-icons.js';

// A sheet can replace its filters when switching tabs. Delegate once per
// sheet so that detached rows are not retained, even with a search open.
function cancelSearch(event){
  if(event.defaultPrevented || event.isComposing || (event.type==='keydown' && event.key!=='Escape'))return;
  const sheet=event.currentTarget;
  if(event.target.closest('.st-sheet')!==sheet)return;
  const close=sheet.querySelector('.st-search-open .st-search-dismiss');
  if(!close)return;
  event.preventDefault();
  event.stopImmediatePropagation();
  close.click();
}

function searchButton(name,icon,label){
  const button=document.createElement('button');
  button.type='button';
  button.className=name;
  button.setAttribute('aria-label',label);
  button.append(toolbarIcon(icon));
  return button;
}

export function compactSearch(row,field){
  const sheet=row?.closest('.st-sheet');
  if(!sheet || !field || !row.contains(field))return;
  sheet.addEventListener('keydown',cancelSearch,true);
  sheet.addEventListener('cancel',cancelSearch,true);
  if(row.querySelector(':scope > .st-search-start'))return;
  if(field.parentElement===row){
    const wrapper=document.createElement('div');
    wrapper.className='search-field';
    field.before(wrapper);
    wrapper.append(toolbarIcon('search'),field);
  }
  const box=field.parentElement;
  const start=searchButton('st-search-start','search',field.getAttribute('aria-label')||'Поиск');
  const end=searchButton('st-search-dismiss','close','Закрыть поиск');
  row.classList.add('st-compact-search');
  box.classList.add('st-search-box');
  box.append(end);
  row.append(start);
  function expand(open){
    row.classList.toggle('st-search-open',open);
    start.setAttribute('aria-expanded',String(open));
  }
  expand(!!field.value);
  start.onclick=()=>{
    expand(true);
    field.focus({preventScroll:true});
  };
  end.onclick=()=>{
    if(field.value){
      field.value='';
      field.dispatchEvent(new Event('input',{bubbles:true}));
    }
    expand(false);
    start.focus({preventScroll:true});
  };
}
