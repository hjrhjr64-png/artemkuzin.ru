// Display and export share the same grid in image coordinates.
export function sampleGrid(source, count, aspect=1) {
  const scale=count/Math.max(source.width,source.height);
  const grid=document.createElement('canvas');
  grid.width=Math.max(1,Math.round(source.width*scale));
  grid.height=Math.max(1,Math.round(source.height*scale/aspect));
  const context=grid.getContext('2d',{willReadFrequently:true});
  context.imageSmoothingQuality='high';
  context.drawImage(source,0,0,grid.width,grid.height);
  const {data}=context.getImageData(0,0,grid.width,grid.height);
  const result={data,cols:grid.width,rows:grid.height};
  grid.width=grid.height=0;
  return result;
}

// A deterministic grain pattern avoids flicker while dragging sliders.
export function grain(x,y) {
  let n=Math.imul(x,0x1f123bb5)^Math.imul(y,0x54ea2551);
  n=Math.imul(n^(n>>>16),0x45d9f3b);
  n=Math.imul(n^(n>>>16),0x45d9f3b);
  return ((n^(n>>>16))>>>0)/4294967296;
}

// Keep one reusable strip of output pixels even for a 4K export.
export function paintRows(canvas,draw) {
  const ctx=canvas.getContext('2d');
  const {width,height}=canvas;
  const strip=ctx.createImageData(width,Math.min(96,height));
  for(let y=0;y<height;y+=strip.height){
    const end=Math.min(height,y+strip.height);
    for(let row=y;row<end;row++)draw(strip.data,row,(row-y)*width*4);
    ctx.putImageData(strip,0,y);
  }
}
