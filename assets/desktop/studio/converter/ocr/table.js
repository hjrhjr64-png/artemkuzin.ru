// Tesseract may read each column as a separate block. Rebuild rows by
// position only when repeated cell boundaries make a table plausible.
export function scanBlocks(text,words) {
  const plain=()=>text.split('\n').map(text=>({text}));
  if (words.length<6 || words.length>30000) return plain();
  const compact=s=>s.replace(/\s/g,'');
  if (compact(text).length!==words.reduce((n,w)=>n+compact(w.text).length,0)) return plain();
  const lines=[];
  const center=word=>word.y+word.height/2;
  for (const word of words.slice().sort((a,b)=>center(a)-center(b))) {
    const row=lines.at(-1), y=center(word);
    if (!row || y-row.y>.55*Math.max(row.height,word.height)) {
      lines.push({y,height:word.height,words:[word]});
    } else {
      row.words.push(word);
      row.y+=(y-row.y)/row.words.length;
      row.height=Math.max(row.height,word.height);
    }
  }

  for (const line of lines) {
    const cells=line.cells=[];
    const gap=Math.max(9,line.height*1.25);
    for (const word of line.words.sort((a,b)=>a.x-b.x)) {
      const prev=cells.at(-1);
      const right=word.x+word.width;
      if (!prev || word.x-prev.right>=gap) cells.push({x:word.x,right,text:word.text});
      else {
        prev.text+=' '+word.text;
        prev.right=Math.max(prev.right,right);
      }
    }
  }

  function matches(first,line,previous) {
    const height=Math.max(first.height,line.height);
    if (line.cells.length!==first.cells.length || line.y-previous.y>4.5*height) return false;
    return first.cells.every((a,i)=>{
      const b=line.cells[i];
      const offset=Math.min(Math.abs(a.x-b.x),Math.abs(a.right-b.right),
        Math.abs(a.x+a.right-b.x-b.right)/2);
      if (offset>.85*height) return false;
      // The white space between two columns should overlap on each row.
      return !i || Math.max(first.cells[i-1].right,line.cells[i-1].right)<Math.min(a.x,b.x);
    });
  }

  const blocks=[];
  let found=false;
  for (let i=0;i<lines.length;) {
    const first=lines[i];
    let j=i+1;
    if (first.cells.length>=2 && first.cells.length<=16) {
      while (j<lines.length && matches(first,lines[j],lines[j-1])) j++;
    }
    if (j-i>=3) {
      blocks.push({rows:lines.slice(i,j).map(row=>row.cells.map(cell=>cell.text))});
      found=true;
      i=j;
    } else {
      blocks.push({text:first.words.map(word=>word.text).join(' ')});
      i++;
    }
  }
  return found ? blocks : plain();
}
