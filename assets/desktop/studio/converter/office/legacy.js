// Read only the body streams in an unencrypted Office 97–2003 compound file.
// Sector chains are bounded by the actual file size. Never open embedded objects.
const utf16 = new TextDecoder('utf-16le');
const invalid = 'Не удалось прочитать файл Office 97–2003. Проверьте формат и защиту паролем.';
function check(value) {
  if (!value) throw new Error(invalid);
}
function u16(b, i) {
  check(i >= 0 && i + 2 <= b.length);
  return b[i] | b[i+1] << 8;
}
function u32(b, i) {
  return (u16(b, i) | u16(b, i+2) << 16) >>> 0;
}

function compound(data) {
  check(u32(data,0) === 0xe011cfd0 && u32(data,4) === 0xe11ab1a1);
  const size = 2 ** u16(data,30);
  check((size === 512 || size === 4096) && u16(data,32) === 6 && u32(data,56) === 4096);
  const count = Math.floor(data.length / size) - 1;
  function sector(index) {
    check(index < count);
    return data.subarray((index+1)*size, (index+2)*size);
  }
  const fat = [];
  function addFat(bytes, start, end) {
    for (let i=start; i<end && fat.length<u32(data,44); i+=4) fat.push(sector(u32(bytes,i)));
  }
  addFat(data,76,512);
  check(u32(data,72) <= 16);
  let next = u32(data,68);
  for (let i=0; i<u32(data,72); i++) {
    const bytes = sector(next);
    addFat(bytes,0,size-4);
    next = u32(bytes,size-4);
  }
  const miniFat = [], miniStream = [];
  function chain(index, mini = false) {
    const step = mini ? 64 : size;
    const table = mini ? miniFat : fat;
    const parts = [], seen = new Set();
    while (index !== 0xfffffffe) {
      check(!seen.has(index) && index < (mini ? miniStream.length * size / 64 : count));
      seen.add(index);
      const offset = index*step;
      parts.push(mini ? miniStream[Math.floor(offset/size)].subarray(offset%size,offset%size+64) : sector(index));
      const block = table[Math.floor(index*4/size)];
      check(block);
      index = u32(block,index*4%size);
    }
    return parts;
  }
  if (u32(data,64)) miniFat.push(...chain(u32(data,60)));
  const directory = new Map();
  for (const block of chain(u32(data,48))) {
    for (let i=0; i<size; i+=128) {
      const type = block[i+66];
      if (type !== 5 && type !== 2) continue;
      const len = u16(block,i+64);
      check(len>=2 && len<=64 && directory.size < 4096);
      const name = utf16.decode(block.subarray(i,i+len-2));
      const start = u32(block,i+116), length = u32(block,i+120);
      if (type === 5 && length) {
        check(!miniStream.length);
        miniStream.push(...chain(start));
      }
      if (type === 2) {
        if (directory.has(name) && ['WordDocument','1Table','0Table','PowerPoint Document'].includes(name)) {
          throw new Error('В файле несколько вложенных документов. Сохраните нужный отдельно.');
        }
        directory.set(name, {start,length});
      }
    }
  }
  return name => {
    const entry = directory.get(name);
    check(entry && entry.length && entry.length <= data.length);
    const out = new Uint8Array(entry.length);
    let pos = 0;
    for (const part of chain(entry.start, entry.length<4096)) {
      check(pos < out.length);
      out.set(part.subarray(0,out.length-pos),pos);
      pos += part.length;
    }
    check(pos >= out.length);
    return out;
  };
}

export function readDoc(data) {
  const stream = compound(data), word = stream('WordDocument');
  const flags = u16(word,10);
  check(u16(word,0)===0xa5ec && u16(word,2)>=0xc1 && !(flags & 0x8100));
  const table = stream(flags & 0x200 ? '1Table' : '0Table');
  const end = u32(word,76);
  if (end > 300000) throw new Error('В документе больше 300 000 знаков.');
  // MS-DOC: fcClx points to optional Prc records followed by the piece table.
  let p = u32(word,0x1a2);
  while (table[p]===1) p += 3+u16(table,p+1);
  check(table[p]===2);
  const n = (u32(table,p+1)-4)/12;
  p+=5;
  check(Number.isInteger(n) && n>0 && n<=300000 && p+12*n+4<=table.length);
  const ansi = new TextDecoder('windows-1252');
  const parts = [];
  let pos = 0;
  for (let i=0; i<n && pos<end; i++) {
    const start = u32(table,p+i*4), stop = Math.min(end,u32(table,p+i*4+4));
    check(start===pos && stop>pos);
    const fc = u32(table,p+4*(n+1)+8*i+2);
    const compressed = !!(fc & 0x40000000);
    const offset = (fc & 0x3fffffff) / (compressed ? 2 : 1);
    const last = offset+(stop-start)*(compressed ? 1 : 2);
    check(Number.isInteger(offset) && last<=word.length);
    parts.push((compressed ? ansi : utf16).decode(word.subarray(offset,last)));
    pos = stop;
  }
  check(pos===end);
  // Keep the displayed field result, not its instruction or link address.
  let text = '', hidden = 0;
  const stack = [];
  for (const ch of parts.join('')) {
    if (ch==='\x13') { stack.push(true); hidden++; }
    else if (ch==='\x14' && stack.at(-1)) { stack[stack.length-1]=false; hidden--; }
    else if (ch==='\x15') { if (stack.pop()) hidden--; }
    else if (!hidden) text += ch;
  }
  return text.replace(/\x07/g,'\t').replace(/[\r\v]/g,'\n').replace(/\x1e/g,'-');
}

export function readPpt(data) {
  const bytes = compound(data)('PowerPoint Document');
  const pages = [], outline = [];
  let edits = 0, chars = 0;
  const latin1 = new TextDecoder('windows-1252');
  function visit(from, to, depth, slide, list) {
    check(depth < 40);
    while (from+8<=to) {
      const flags = u16(bytes,from), type = u16(bytes,from+2);
      const start = from+8, end = start+u32(bytes,from+4);
      check(end<=to);
      if (!depth && type===4085 && ++edits>1) {
        throw new Error('В PPT несколько версий. Сохраните презентацию в PPTX.');
      }
      if (list && type===1011) { slide=[]; outline.push(slide); }
      if (slide && (type===4000 || type===4008)) {
        const part = (type===4000 ? utf16 : latin1).decode(bytes.subarray(start,end));
        chars += part.length;
        check(chars<=600000);
        slide.push(part.replace(/[\r\v]/g,'\n'));
      }
      if ((flags & 15)===15) {
        if (!depth && type===1006) {
          const content = [];
          pages.push(content);
          visit(start,end,depth+1,content,false);
        } else if (slide || type===1000 || (type===4080 && (flags>>4)===0)) {
          visit(start,end,depth+1,slide,type===4080);
        }
      }
      check(pages.length<=200 && outline.length<=200);
      from=end;
    }
  }
  visit(0,bytes.length,0,null,false);
  check(pages.length>0);
  return pages.map((page,i)=>[...new Set([...(outline[i]||[]), ...page])].join('\n')).join('\f');
}

// Microsoft Works 2000 and later store the body as a UTF-16 TEXT chunk.
export function readWorks(data) {
  const worksHint='Подходит текстовый файл Microsoft Works 2000 или более поздней версии.';
  let bytes;
  try {bytes=compound(data)('CONTENTS');}
  catch {throw new Error(worksHint);}
  const label=i=>String.fromCharCode(...bytes.subarray(i,i+4));
  if (label(0)!=='CHNK' || !['WKS ','INK '].includes(label(4))) throw new Error(worksHint);
  const count=u16(bytes,26);
  check(count>0 && count<=512);
  for (let i=0,p=32;i<count;i++) {
    const length=u16(bytes,p);
    check(length>=24 && p+length<=bytes.length);
    if (label(p+2)==='TEXT' && label(p+12)==='TEXT') {
      const start=u32(bytes,p+16),size=u32(bytes,p+20);
      check(size>0 && size<=600000 && !(size%2) && start>=p+length && start+size<=bytes.length);
      return new TextDecoder('utf-16le',{fatal:true}).decode(bytes.subarray(start,start+size));
    }
    p+=length;
  }
  throw new Error('Основной текст Microsoft Works не найден.');
}
