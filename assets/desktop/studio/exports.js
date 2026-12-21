import {rgb,ink,format} from './color.js';

export function download(data,name,type){
  const href=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));
  const a=document.createElement('a');
  a.href=href;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(href),30000);
}
export function png(canvas,name){
  canvas.toBlob(blob=>{if(blob)download(blob,name+'.png');});
}
export function code(colors,kind){
  const variables=colors.map((c,i)=>'  --color-'+(i+1)+': '+c+';').join('\n');
  switch(kind){
    case 'CSS':return ':root {\n'+variables+'\n}';
    case 'Градиент':return 'background: linear-gradient(90deg, '+colors.join(', ')+');';
    case 'Tailwind':return '@theme {\n'+variables.replaceAll('--color-','--color-brand-')+'\n}';
    case 'SCSS':return variables.trim().replaceAll('--','$').replaceAll('\n  ','\n');
    case 'HTML':return '<div style="display:flex">\n'+colors.map(c=>'  <span style="flex:1;padding:2em 0;text-align:center;background:'+c+';color:'+ink(c)+'">'+c+'</span>').join('\n')+'\n</div>';
    case 'JSON':return JSON.stringify(colors,null,2);
    case 'Ссылка':return location.origin+location.pathname+'#file=palette&colors='+colors.map(c=>c.slice(1)).join('-');
    default:return colors.map(c=>format(c,kind)).join('\n');
  }
}
function ase(colors){
  // ASE 1.0, single RGB swatch per block with six UTF-16BE characters.
  const buffer=new ArrayBuffer(12+colors.length*40),v=new DataView(buffer);
  v.setUint32(0,0x41534546);v.setUint16(4,1);v.setUint32(8,colors.length);
  colors.forEach((c,i)=>{
    const start=12+40*i;
    v.setUint16(start,1);v.setUint32(start+2,34);v.setUint16(start+6,7);
    for(let k=0;k<6;k++)v.setUint16(start+8+k*2,c.charCodeAt(k+1));
    v.setUint32(start+22,0x52474220);
    rgb(c).forEach((value,k)=>v.setFloat32(start+26+k*4,value/255));
    v.setUint16(start+38,2);
  });
  return buffer;
}
function pdf(colors){
  const w=120*colors.length;
  const paint=c=>rgb(c).map(n=>(n/255).toFixed(4)).join(' ')+' rg ';
  const stream=colors.map((c,i)=>paint(c)+(120*i)+' 0 120 360 re f\n'+paint(ink(c))+'BT /F1 17 Tf '+(120*i+22)+' 22 Td ('+c+') Tj ET\n').join('');
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' 360] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'];
  let result='%PDF-1.4\n',offsets='0000000000 65535 f \n';
  objects.forEach((object,i)=>{
    offsets+=String(result.length).padStart(10,'0')+' 00000 n \n';
    result+=(i+1)+' 0 obj\n'+object+'\nendobj\n';
  });
  return result+'xref\n0 6\n'+offsets+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+result.length+'\n%%EOF';
}
export function exportFile(colors,type){
  if(type==='PDF')return download(pdf(colors),'palette.pdf','application/pdf');
  if(type==='ASE')return download(ase(colors),'palette.ase','application/octet-stream');
  if(type==='SVG'){
    const blocks=colors.map((c,i)=>'<rect x="'+(i*240)+'" width="240" height="720" fill="'+c+'"/><text x="'+(i*240+120)+'" y="650" font-family="sans-serif" font-size="32" fill="'+ink(c)+'" text-anchor="middle">'+c+'</text>').join('');
    return download('<svg xmlns="http://www.w3.org/2000/svg" width="'+(240*colors.length)+'" height="720">'+blocks+'</svg>','palette.svg','image/svg+xml');
  }
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  canvas.width=colors.length*400;canvas.height=1200;
  ctx.font='600 54px Inter, sans-serif';ctx.textAlign='center';
  colors.forEach((c,i)=>{
    ctx.fillStyle=c;ctx.fillRect(400*i,0,400,1200);
    ctx.fillStyle=ink(c);ctx.fillText(c,400*i+200,1090);
  });
  png(canvas,'palette');
}
