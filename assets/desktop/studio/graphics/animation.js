// A text frame contains blends of two chosen inks. A tiny global palette
// keeps antialiased edges without quantising each frame independently.
function palette({color,background}){
  const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  const bg=rgb(background), fg=rgb(color);
  const delta=fg.map((v,i)=>v-bg[i]);
  const channel=delta.map(Math.abs).indexOf(Math.max(...delta.map(Math.abs)));
  const colors=[];
  for(let i=0;i<32;i++)colors.push(...bg.map((v,j)=>Math.round(v+delta[j]*i/31)));
  const lookup=Uint8Array.from({length:256},(_,i)=>
    Math.min(31,Math.max(0,Math.round((i-bg[channel])*31/(delta[channel]||1)))));
  return {colors,channel,lookup};
}

// Only one palette index can be transparent. Distribute the faint
// outlines in Echo over a fixed 4×4 Bayer grid to keep their coverage.
function alphaThresholds(width,mode){
  if(mode!=='echo')return [128];
  const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
  return Uint8Array.from({length:width*4},(_,i)=>
    8+16*bayer[Math.floor(i/width)*4+(i%width)%4]);
}

// GIF LZW codes are packed least significant bit first, then split into
// sub-blocks of at most 255 bytes. Clear the dictionary at 12 bits.
function compress(data,{channel,lookup},alpha){
  const bytes=[], dictionary=new Map();
  let bits=0,buffer=0,width=6,next=34;
  function emit(code){
    buffer|=code<<bits;
    bits+=width;
    while(bits>=8){
      bytes.push(buffer&255);
      buffer>>>=8;
      bits-=8;
    }
  }
  emit(32);
  let prefix;
  for(let i=0;i<data.length;i+=4){
    const value=alpha ? (data[i+3]<alpha[(i>>>2)%alpha.length]?0:31) : lookup[data[i+channel]];
    if(prefix===undefined){prefix=value;continue}
    const key=(prefix<<5)|value;
    const match=dictionary.get(key);
    if(match!==undefined){prefix=match;continue}
    emit(prefix);
    if(next===(1<<width) && width<12)width++;
    if(next<4096)dictionary.set(key,next++);
    else{
      emit(32);
      dictionary.clear();
      width=6;
      next=34;
    }
    prefix=value;
  }
  emit(prefix);
  if(next===(1<<width) && width<12)width++;
  emit(33);
  if(bits)bytes.push(buffer);
  const out=[5];
  for(let i=0;i<bytes.length;i+=255){
    const block=bytes.slice(i,i+255);
    out.push(block.length,...block);
  }
  out.push(0);
  return new Uint8Array(out);
}

export async function makeGif(engine,settings,progress,signal){
  const canvas=document.createElement('canvas');
  canvas.width=800;
  canvas.height=600;
  // Match the source canvases. WebKit otherwise copies the source back
  // to the CPU for every one-pixel strip of the wave.
  const ctx=canvas.getContext('2d',{willReadFrequently:false});
  const table=palette(settings);
  const alpha=settings.transparent ? alphaThresholds(canvas.width,settings.mode) : null;
  const bytes=(...values)=>new Uint8Array(values);
  const frameCount=settings.duration*20;
  const parts=['GIF89a',bytes(32,3,88,2,0xf4,0,0,...table.colors),
    bytes(33,255,11),'NETSCAPE2.0',bytes(3,1,0,0,0)];
  for(let i=0;i<frameCount;i++){
    signal.throwIfAborted();
    engine.render(canvas,settings,i/frameCount);
    parts.push(bytes(33,249,4,settings.transparent?9:4,5,0,0,0,44,0,0,0,0,32,3,88,2,0),
      compress(ctx.getImageData(0,0,800,600).data,table,alpha));
    if(i%3===0){
      progress(Math.round(100*i/frameCount));
      await new Promise(resolve=>setTimeout(resolve,0));
    }
  }
  parts.push(bytes(59));
  return new Blob(parts,{type:'image/gif'});
}
