import {studioSheet} from './studio-windows.js';
import {toolbarIcon} from '../toolbar-icons.js';
import {families} from './harmony.js';
import {escapeText,strip} from './ui.js';
import {gamut} from './spaces.js';
const svg=name=>toolbarIcon(name).outerHTML;
const previews=[
  '142632 1A6F78 6CC5AB F2E7C6 FD8657','45205C 704290 A575D3 EAAEF4 FAD4DF','16203C 223F7A 417BC1 70A7EC C2E6FA',
  '0E4D63 158796 E4DBB1 FF9A5C C84F43','444BA4 E5476D F4C439 666ACD F2ABD9','563BAE 007F9A D1774E A0CA4D DCD6A2',
  '223353 4877CA E9E1BE F3A75B DE6574','E1C5FF C3D6F8 C5EFDA FFF1B3 FFBCC9','FD2657 FC7221 FAD800 3982FA 8D35EE',
  '5D96FC C06D95 F2A300 4E6F2F DFA929','A03C36 E0642A F29639 F5BE59 F7EA99','183A57 2F798D 53B2C7 9ADAE4 DAF5FB',
  '0D473F 44643E A1A963 DAD8AC C37D4D','344E4C 40958C E8D9A2 F5A342 CF5945','534854 847589 B28F9C D5BBB8 EAE1DE',
  'F9FAFE E7EDF8 262E45 4461DE 24AA89','151827 30364C F3F3FE 839FFF 3BDBB8','141523 484953 9D9EAD ECECF0 FD5134',
  '3F1963 886DC4 C4AFE7 FD9B59 FDC999','48298E 645AB5 7E88CF 98B8DD B1EDED','643C24 855130 C28F61 EAC198 F4E7D7',
  '192A65 157B95 25A7B2 83D8BD FAE8AF','1C1244 8422FA FF1187 14E99D CAFF14','171717 444444 828282 C4C4C4 F1F1F1',
  '392865 96377B EF5C62 FF9A56 FFDF87','263449 6F959F AAC7BE F5F0E7 DB8B66','FE61A3 FE9E86 FFDD77 75EBC2 5DBAF6',
  '12102D 23204A 38398E A383D4 EFB76F','6AD2E7 A7DBD8 E0E4CC F38630 FA6900'
].map(s=>s.split(' ').map(c=>'#'+c));

export function pickers(root,signal){
  let active,list,trigger,sheet,anchorY,buffer='',timer;
  const panel=root.closest('.os-window');
  function close(focus=false){
    if(!list)return;
    const target=trigger;
    if(sheet){sheet.close();sheet.remove();sheet=null}
    list.remove();list=null;
    target.setAttribute('aria-expanded','false');
    active=trigger=null;buffer='';clearTimeout(timer);
    if(focus&&target.isConnected)target.focus({preventScroll:true});
  }
  function sync(select){
    const button=select.nextElementSibling;
    if(!button?.matches('.pal-select'))return;
    const text=select.selectedOptions[0]?.textContent||'';
    const name=select.getAttribute('aria-label')||select.closest('label')?.firstChild?.textContent?.trim()||'Выбор';
    button.setAttribute('aria-label',name+' · '+text);
    if(!select.closest('.ty-select'))button.title=name+' · '+text;
    button.disabled=select.disabled;
    button.innerHTML=(/^#[\dA-F]{6}$/i.test(text)?'<i style="background:'+text+'"></i>':'')+'<span>'+escapeText(text)+'</span>'+svg('down');
  }
  function open(select,button){
    if(select===active){close(true);return;}
    close();active=select;trigger=button;
    button.setAttribute('aria-expanded','true');
    list=document.createElement('div');list.className='pal-dropdown';
    list.setAttribute('role','listbox');list.setAttribute('aria-label',select.getAttribute('aria-label')||'Выбор');
    const scheme=select.hasAttribute('data-method');
    list.classList.toggle('has-descriptions',!!select.querySelector('[data-description]'));
    const row=i=>{
      const option=select.options[i],name=option.textContent;
      const help=option.dataset.description;
      const description=help?'<small>'+escapeText(help)+'</small>':'';
      const swatch=/^#[\dA-F]{6}$/i.test(name)?'<i style="background:'+name+'"></i>':'';
      return '<button type="button" role="option" aria-selected="'+option.selected+'" tabindex="-1" data-index="'+i+'">'+
        swatch+'<span>'+escapeText(name)+description+'</span>'+(scheme?strip(previews[i]):'')+svg('check')+'</button>';
    };
    list.innerHTML=scheme?families.map(([label,...ids])=>'<p>'+label+'</p>'+ids.map(row).join('')).join(''):
      [...select.options].map((o,i)=>row(i)).join('');
    sheet=studioSheet(root,button.getAttribute('aria-label').split(' · ')[0],list,()=>close(true));
    if(!sheet)position();
    function position(){
      root.append(list);
      const rect=button.getBoundingClientRect(),frame=root.getBoundingClientRect();
      anchorY=rect.top-frame.top;
      const below=frame.bottom-rect.bottom-12,above=rect.top-frame.top-12;
      const down=below>=Math.min(324,list.scrollHeight)||below>=above;
      list.style.minWidth=Math.min(root.clientWidth-16,Math.max(rect.width,scheme?296:162))+'px';
      list.style.maxHeight=Math.min(445,Math.max(92,down?below:above))+'px';
      list.style.left=Math.max(8,Math.min(frame.width-list.offsetWidth-8,rect.left-frame.left))+'px';
      list.style[down?'top':'bottom']=Math.max(4,down?rect.bottom-frame.top+5:frame.bottom-rect.top+5)+'px';
    }
    const rows=[...list.querySelectorAll('button')];
    const focus=node=>{
      node.focus({preventScroll:true});
      const top=node.offsetTop,bottom=top+node.offsetHeight;
      if(top<list.scrollTop)list.scrollTop=top;
      else if(bottom>list.scrollTop+list.clientHeight)list.scrollTop=bottom-list.clientHeight;
    };
    focus(rows.find(b=>b.ariaSelected==='true')||rows[0]);
    list.onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return;
      e.stopPropagation();
      select.selectedIndex=+b.dataset.index;close(true);
      select.dispatchEvent(new Event('change',{bubbles:true}));sync(select);
    };
    list.onkeydown=e=>{
      const i=rows.indexOf(document.activeElement);
      const next={ArrowDown:(i+1)%rows.length,ArrowUp:(i+rows.length-1)%rows.length,Home:0,End:rows.length-1};
      e.stopPropagation();
      if(e.key==='Escape'||e.key==='Tab'){if(e.key==='Escape')e.preventDefault();close(true);return;}
      if(e.key in next){e.preventDefault();focus(rows[next[e.key]]);return;}
      if(e.key.length===1&&e.key!==' '){
        buffer+=e.key.toLowerCase();clearTimeout(timer);timer=setTimeout(()=>buffer='',650);
        const target=rows.find(b=>b.innerText.toLowerCase().trim().startsWith(buffer));
        if(target)focus(target);
      }
    };
  }
  function enhance(scope){
    for(const select of scope.querySelectorAll('select')){
      if(!select.hidden){
        select.hidden=true;
        const b=document.createElement('button');b.type='button';b.className='pal-select';
        b.setAttribute('aria-haspopup','listbox');b.setAttribute('aria-expanded','false');
        select.after(b);
        b.onclick=e=>{e.preventDefault();e.stopPropagation();open(select,b);};
        b.onkeydown=e=>{
          if(['ArrowDown','ArrowUp',' '].includes(e.key)){e.preventDefault();e.stopPropagation();open(select,b);}
        };
      }
      sync(select);
    }
  }
  document.addEventListener('pointerdown',e=>{
    if(list&&!sheet&&!list.contains(e.target)&&!trigger.contains(e.target))close();
  },{capture:true,signal});
  panel.addEventListener('windowfrontchange',()=>close(),{signal});
  root.addEventListener('scroll',e=>{
    if(!list||sheet||!e.target.contains(trigger))return;
    const top=trigger.getBoundingClientRect().top-root.getBoundingClientRect().top;
    if(Math.abs(top-anchorY)>1)close();
  },{capture:true,signal});
  const ro=new ResizeObserver(()=>{if(!sheet)close()});ro.observe(root);
  signal.addEventListener('abort',()=>{ro.disconnect();close();});
  return {enhance,close,sync};
}

export const paletteScale=c=>[.976,.944,.886,.815,.739,.646,.553,.474,.403,.334,.242].map((L,i)=>{
  const [chroma,h]=c;
  return gamut(L,Math.min(.315,chroma)*[.12,.24,.46,.66,.85,1,1,.93,.8,.67,.55][i],h);
});
