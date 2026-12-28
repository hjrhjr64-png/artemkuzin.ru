// Infer only closed, axis-aligned grids from the painted page. Colour changes
// catch thin rules as well as borders between differently shaded cells.
function rules(data,width,height,vertical,min) {
  const size=vertical ? height : width, across=vertical ? width : height;
  const step=vertical ? width*4 : 4, side=vertical ? 4 : width*4;
  const lines=[];
  for (let k=1;k<across-1;k++) {
    let start=-1,end=-1;
    for (let j=0,p=k*side;j<=size+3;j++,p+=step) {
      const q=p-side,r=p+side;
      const edge=j<size && (Math.abs(data[q]-data[r])+Math.abs(data[q+1]-data[r+1])+Math.abs(data[q+2]-data[r+2])>40 ||
        Math.abs(data[p]-data[r])+Math.abs(data[p+1]-data[r+1])+Math.abs(data[p+2]-data[r+2])>40);
      if (edge) {
        if (start<0) start=j;
        end=j;
      } else if (start>=0 && j-end>3) {
        if (end-start>=min) {
          if (lines.length>2400) return [];
          let line=lines.at(-1);
          if (!line || k-line.last>4) {
            line={first:k,segments:[]};
            lines.push(line);
          }
          line.last=k;
          line.pos=Math.round((line.first+k)/2);
          line.segments.push({start,end});
        }
        start=-1;
      }
    }
  }
  return lines.filter(line=>line.last-line.first<=10);
}

function covers(line,a,b) {
  let reach=a;
  for (const {start,end} of line.segments.slice().sort((x,y)=>x.start-y.start)) {
    if (start>reach+6) break;
    reach=Math.max(reach,end);
    if (reach>=b-5) return true;
  }
  return false;
}

function assemble(x,y,runs) {
  const n=x.length-1,m=y.length-1;
  if (n<2 || m<2 || n>20 || m>150 || m*n>1800) return;
  if (x.some((line,i)=>i && line.pos-x[i-1].pos<16) || y.some((line,i)=>i && line.pos-y[i-1].pos<14)) return;
  const horizontal=y.map(line=>x.slice(1).map((next,j)=>covers(line,x[j].pos,next.pos)));
  const vertical=x.map(line=>y.slice(1).map((next,i)=>covers(line,y[i].pos,next.pos)));
  for (const edges of [horizontal,vertical]) {
    if (!edges[0].every(Boolean) || !edges.at(-1).every(Boolean) || edges.some(row=>!row.some(Boolean))) return;
  }
  // An absent separator is a merge only if all four sides close and the
  // interior contains no partial divisions. L-shaped regions are ambiguous.
  const owner=Array.from({length:m},()=>Array(n));
  const spans=Array.from({length:m},()=>Array(n).fill(null));
  const rows=Array.from({length:m},()=>Array(n).fill(''));
  const cells=[];
  for (let i=0;i<m;i++) for (let j=0;j<n;j++) {
    if (owner[i][j]) continue;
    let right=j+1,bottom=i+1;
    while (!vertical[right][i]) right++;
    while (!horizontal[bottom][j]) bottom++;
    const cell={i,j,right,bottom,items:[]};
    cells.push(cell);
    for (let a=i;a<bottom;a++) {
      spans[a][j]={width:right-j,merge:a!==i?'continue':bottom>i+1?'restart':null};
      for (let b=j;b<right;b++) {
        if (owner[a][b] || horizontal[a][b] !== (a===i) || vertical[b][a] !== (b===j) ||
          horizontal[a+1][b] !== (a===bottom-1) || vertical[b+1][a] !== (b===right-1)) return;
        owner[a][b]=cell;
      }
    }
  }
  const before=[],after=[];
  for (const run of runs) {
    const cy=run.y-run.h*.34,cx=(run.x+run.right)/2;
    if (cy<y[0].pos) before.push(run);
    else if (cy>=y[m].pos) after.push(run);
    else {
      const a=y.findIndex(line=>line.pos>cy)-1,b=x.findIndex(line=>line.pos>cx)-1;
      const cell=owner[a]?.[b];
      if (!cell || run.x<x[cell.j].pos-3 || run.right>x[cell.right].pos+3) return;
      cell.items.push(run);
    }
  }
  if (cells.filter(cell=>cell.items.length).length<Math.max(4,cells.length*.35)) return;
  for (const {i,j,items} of cells) {
    let previous;
    for (const run of items.sort((a,b)=>a.y-b.y || a.x-b.x)) {
      if (previous) {
        if (run.y-previous.y>run.h*.4) rows[i][j]+='\n';
        else if (run.x-previous.right>run.h*.1 && !rows[i][j].endsWith(' ') && !run.text.startsWith(' ')) rows[i][j]+=' ';
      }
      rows[i][j]+=run.text;
      previous=run;
    }
  }
  const widths=x.slice(1).map((line,i)=>Math.round(9638*(line.pos-x[i].pos)/(x[n].pos-x[0].pos)));
  return {before,after,block:{rows,spans,widths}};
}

export function readGrid(canvas,runs) {
  const {width,height}=canvas;
  const pixels=canvas.getContext('2d').getImageData(0,0,width,height).data;
  const horizontal=rules(pixels,width,height,false,36);
  if (horizontal.length<3 || horizontal.length>200) return;
  const vertical=rules(pixels,width,height,true,26);
  if (vertical.length<3 || vertical.length>160) return;
  let attempts=0;
  // Prefer one dominant table to partial matches within its body.
  const candidates=horizontal.flatMap(line=>line.segments.map(segment=>({...segment,top:line.pos})))
    .filter(s=>s.end-s.start>=width*.24).sort((a,b)=>Math.round((b.end-b.start)/20)-Math.round((a.end-a.start)/20) || a.top-b.top);
  const seen=new Set();
  for (const {start,end,top} of candidates) {
    const xs=vertical.filter(line=>line.pos>=start-5 && line.pos<=end+5);
    if (xs.length<3 || Math.abs(xs[0].pos-start)>5 || Math.abs(xs.at(-1).pos-end)>5) continue;
    const left=xs[0],right=xs.at(-1);
    const key=left.pos+'-'+right.pos+'-'+top;
    if (seen.has(key)) continue;
    seen.add(key);
    if (++attempts>8) return;
    const ys=horizontal.filter(line=>line.pos>=top && line.segments.some(s=>s.start>=left.pos-5 && s.end<=right.pos+5));
    const bottom=ys.findLast(line=>covers(line,left.pos,right.pos) && covers(left,top,line.pos) && covers(right,top,line.pos));
    if (!bottom || bottom.pos-top<38) continue;
    const inside=ys.filter(line=>line.pos<=bottom.pos);
    const joined=(line,axes)=>line.segments.some(s=>axes.some(a=>Math.abs(a.pos-s.start)<=5) &&
      axes.some(a=>Math.abs(a.pos-s.end)<=5));
    const cols=xs.filter(line=>joined(line,inside));
    const rows=inside.filter(line=>joined(line,cols));
    const result=assemble(cols.filter(line=>joined(line,rows)),rows,runs);
    if (result) return result;
  }
}
