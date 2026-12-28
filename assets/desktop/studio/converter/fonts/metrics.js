// AFM stores metrics, not glyph contours. Restrict names before CSV export.
export function metrics(bytes,target) {
  const valid=ok=>{if(!ok)throw new Error('В файле не найдены метрики символов AFM.');};
  valid(bytes.length<=8*1048576);
  const text=new TextDecoder('windows-1252').decode(bytes);
  valid(/^StartFontMetrics\s+[\d.]+/m.test(text));
  const rows=[];
  let active=false,expected;
  for(const raw of text.split(/[\r\n]+/)){
    const row=raw.trim();
    if(row.startsWith('StartCharMetrics ')){
      expected=Number(row.split(/\s+/)[1]);
      valid(expected>0&&expected<=65536);
      active=true;continue;
    }
    if(!active)continue;
    if(row==='EndCharMetrics'){active=false;break;}
    if(!/^(?:C|CH)\s/.test(row))continue;
    const values=Object.create(null);
    for(const entry of row.split(';')){
      const [k,...rest]=entry.trim().split(/\s+/);
      values[k]=rest;
    }
    const name=values.N?.[0]||'';
    const code=values.CH?parseInt(values.CH[0].replace(/[<>]/g,''),16):Number(values.C?.[0]);
    const width=Number((values.WX||values.W0X||values.W||values.W0)?.[0]);
    const bounds=(values.B||[0,0,0,0]).map(Number);
    valid(name.length<=256 && /^[\w.][\w.-]*$/.test(name) && bounds.length===4 && [code,width,...bounds].every(Number.isFinite));
    rows.push({name,code,width,left:bounds[0],bottom:bounds[1],right:bounds[2],top:bounds[3]});
    valid(rows.length<=expected);
  }
  valid(!active && rows.length===expected);
  if(target==='json')return new Blob([JSON.stringify(rows,null,2)],{type:'application/json'});
  valid(target==='csv');
  return new Blob(['\ufeff'+Object.keys(rows[0]).join(',')+'\r\n',rows.map(r=>Object.values(r).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
}
