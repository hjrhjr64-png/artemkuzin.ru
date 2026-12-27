// The two colors of each 8×8 attribute cell share one brightness bit.
const palette = [205,255].flatMap(level=>Array.from({length:8},(_,i)=>[
  i&2 ? level : 0, i&4 ? level : 0, i&1 ? level : 0
]));
function distance(r,g,b) {
  return 3*r*r + 5*g*g + 2*b*b;
}
const pairs = [];
for (let a=0; a<16; a++) {
  for (let b=a+1; b<(a<8?8:16); b++) {
    const [r,g,blue] = palette[a];
    const length = distance(r-palette[b][0],g-palette[b][1],blue-palette[b][2]);
    pairs.push({a,b,length});
  }
}

// Ordered thresholds keep the texture anchored when re-encoding a preview.
let thresholds = [0];
for (let size=1; size<8; size*=2) {
  const prior = thresholds;
  thresholds = Array.from({length:4*size*size},(_,i)=>{
    const x=i%(2*size), y=Math.floor(i/(2*size));
    return 4*prior[(y%size)*size+x%size]+(y<size ? x<size?0:2 : x<size?3:1);
  });
}

function bestPair(errors, weights, count, dither) {
  let best, least=Infinity;
  for (const pair of pairs) {
    const {a,b,length} = pair;
    let cost = 0;
    for (let i=0; i<count; i++) {
      const first=errors[i*16+a], second=errors[i*16+b];
      // A dithered pair can also represent colors between its endpoints.
      // Reward that projection while retaining a small penalty for noise.
      const overlap = Math.max(0,length-Math.abs(first-second));
      const error = Math.min(first,second) - .85*dither*overlap*overlap/(4*length);
      cost += weights[i]*error;
      if (cost>=least) break;
    }
    if (cost<least) {
      best=pair;
      least=cost;
      if (!cost) break;
    }
  }
  return best;
}

export function spectrum({data,width,height}, dither=1) {
  if (!Number.isFinite(dither) || dither<0 || dither>1) throw new RangeError('Проверьте силу дизеринга');
  const result = new ImageData(width,height), out=result.data;
  const errors = new Int32Array(64*16), offsets = new Uint32Array(64);
  const weights = new Uint8Array(64), pattern = new Float32Array(64);
  for (let top=0; top<height; top+=8) {
    for (let left=0; left<width; left+=8) {
      let count=0;
      for (let y=top; y<top+8 && y<height; y++) {
        for (let x=left; x<left+8 && x<width; x++) {
          const p=(y*width+x)*4;
          if (!data[p+3]) continue;
          offsets[count]=p;
          weights[count]=data[p+3];
          pattern[count]=(thresholds[(y-top)*8+x-left]-31.5)*dither/32;
          for (let k=0; k<16; k++) {
            const color=palette[k];
            errors[count*16+k]=distance(data[p]-color[0],data[p+1]-color[1],data[p+2]-color[2]);
          }
          count++;
        }
      }
      if (!count) continue;
      const {a,b,length}=bestPair(errors,weights,count,dither);
      for (let i=0; i<count; i++) {
        const p=offsets[i];
        const color=palette[errors[i*16+a]-errors[i*16+b] > pattern[i]*length ? b : a];
        out[p]=color[0]; out[p+1]=color[1]; out[p+2]=color[2]; out[p+3]=weights[i];
      }
    }
  }
  return result;
}
