import {compactSearch} from './compact-search.js';
import {escapeText} from './ui.js';
import {bindTypeMenus} from './type-menus.js';
import {studioWindow} from './studio-windows.js';

export function select(name, label, entries, value) {
  const values = entries.map(([id,text,description]) =>
    '<option value="'+escapeText(id)+'"'+(id===value?' selected':'')+
    (description?' data-description="'+escapeText(description)+'"':'')+'>'+escapeText(text)+'</option>');
  return '<span class="ty-select"><select name="'+name+'" aria-label="'+label+'" title="'+label+'">'+
    values.join('')+'</select></span>';
}

// A local panel stays inside its own resizable application. Other windows
// (including the window controls) remain usable while this panel is open.
export function application(stage, kind, html) {
  const root = document.createElement('div');
  root.className = 'st-app ty-app '+kind;
  root.innerHTML = '<div class="ty-main">'+html+'</div><div class="st-toast" role="status" hidden></div>';
  stage.replaceChildren(root);
  const menus = bindTypeMenus(root);
  const q = selector => root.querySelector(selector);
  const main = q('.ty-main');
  // WebKit does not normally focus buttons clicked with the mouse. Keep a
  // consistent return point after the local dialog closes with Escape.
  main.addEventListener('click',e=>e.target.closest('button')?.focus({preventScroll:true}),true);
  const notice = q('.st-toast');
  let timer;
  function toast(message) {
    clearTimeout(timer);
    notice.textContent = message;
    notice.hidden = false;
    timer = setTimeout(()=>notice.hidden=true,2400);
  }
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast('Скопировано');
    } catch {
      const area = modal('Скопируйте текст вручную',
        '<textarea class="ty-manual" readonly aria-label="Текст для копирования"></textarea>');
      const field = area.querySelector('textarea');
      field.value = text;
      field.focus();
      field.select();
    }
  }
  function modal(title, content, wide=false) {
    clearTimeout(timer);
    notice.hidden = true;
    const origin = document.activeElement;
    // A nested sheet, e.g. manual copy in Symbols, leaves the editor intact.
    q('.st-return')?.remove();
    if(!q('.ty-shade .st-sheet[open]'))q('.ty-shade')?.remove();
    const shade = document.createElement('div');
    shade.className = 'st-shade ty-shade';
    root.append(shade);
    function dismiss() {
      dialog.dispatchEvent(new Event('st-dismiss'));
      if(dialog.open)dialog.close();
      shade.remove();
      main.inert = !!q('.ty-shade .st-sheet[open]');
      origin?.focus({preventScroll:true});
    }
    const dialog = studioWindow(shade,main,title,content,wide,dismiss);
    dialog.dismiss = dismiss;
    shade.onclick = e=>{if(e.target===shade)dialog.dismiss()};
    menus.enhance(dialog);
    const filters=dialog.querySelector('.ty-filter,.sym-tools');
    if(filters)compactSearch(filters,filters.querySelector('input[type=search]'));
    if(!dialog.open)(dialog.querySelector('[data-start]') || dialog.querySelector('button')).focus({preventScroll:true});
    return dialog;
  }
  function destroy() {
    clearTimeout(timer);
    menus.destroy();
    root.remove();
  }
  return {root,q,modal,toast,copy,destroy};
}
