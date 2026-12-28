// Read the browser's constrained value, including negative minima and fractional steps.
export function rangeProgress(input){
  const min=Number(input.min),max=Number(input.max || 100);
  const fraction=max>min?(input.valueAsNumber-min)/(max-min):0;
  input.classList.toggle('st-range',true);
  input.style.setProperty('--pos',fraction*100+'%');
}

const paths={
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 11v6m0-10v.6',
  generate:'M3 5h3c6 0 6 14 12 14h3m-4-4 4 4-4 4M3 19h3c2 0 3-2 4-4m4-6c1-2 2-4 4-4h3m-4-4 4 4-4 4',
  undo:'M9 5 3 11l6 6M4 11h11a6 6 0 0 1 6 6v2',redo:'m15 5 6 6-6 6m5-6H9a6 6 0 0 0-6 6v2',
  folder:'M2 7V5a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7Zm0 3h20',
  minus:'M5 12h14',
  plus:'M4 12h16M12 4v16',close:'M5 5l14 14m0-14L5 19',left:'m14 5-7 7 7 7',right:'m10 5 7 7-7 7',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 5v2',
  unlock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0m-4 8v2',
  copy:'M9 9h12v12H9zM5 15H3V3h12v2',
  move:'M4 12h16m-4-4 4 4-4 4M8 8l-4 4 4 4',
  shades:'M3 4h18v16H3zM9 4v16m6-16v16M5.7 5v14',
  heart:'M12 21 3.8 13C-2 6 6-1 12 6 18-1 26 6 20.2 13Z',
  photo:'M3 4h18v16H3zM3 17l5-6 4 4 3-3 6 6M16 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  tune:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0m7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
  view:'M2 12Q12-3 22 12 12 27 2 12ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  contrast:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 2v20M9 3v18M6 5v14',
  save:'M5 3h14v18l-7-5-7 5Z',export:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  library:'M4 4v16M9 4v16M14 4l5 16',tools:'M4 12h.2M12 12h.2M20 12h.2',
  play:'M6 4v16l13-8Z',pause:'M8 5v14m8-14v14',reset:'M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6',
  lab:'M9 3h6m-5 0v6L3 20q0 1 1 1h16q1 0 1-1L14 9V3M7 14h10',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  check:'m4 12 5 5L20 6', droplet:'M12 2Q5 10 5 14a7 7 0 1 0 14 0q0-4-7-12Z'
};
export const icon=name=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(name==='tools'?3.5:1.75)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
export const button=(cmd,title,symbol,label='',cls='')=>'<button type="button" class="st-btn '+cls+'" data-cmd="'+cmd+'" title="'+title+'" aria-label="'+title+'">'+(symbol?icon(symbol):'')+(label?'<span>'+label+'</span>':'')+'</button>';
export const action=(cmd,label)=>button(cmd,label,null,label,'st-primary');
// Keep the visual and keyboard order identical, with the main action last.
export const dialogActions=(primary,...secondary)=>'<div class="pal-dialog-actions">'+secondary.join('')+primary+'</div>';
export const strip=colors=>'<span class="st-strip">'+colors.map(c=>'<i style="background:'+c+'"></i>').join('')+'</span>';
export const options=list=>list.map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('');
export const escapeText=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
