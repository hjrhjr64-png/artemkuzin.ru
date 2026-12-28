// Extract just one supported PCM stream. Never resolve external references
// or execute content from an AAF project or Macintosh resource fork.
const limit=64*1024**2;
const check=ok=>{if (!ok) throw new Error('Проверьте структуру файла и параметры звука PCM.');};
const text=bytes=>new TextDecoder().decode(bytes);
const view=bytes=>new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
const block=(data,start,n)=>{
  check(start>=0 && n>=0 && start+n<=data.length);
  return data.subarray(start,start+n);
};

function wav(data,rate,channels,bits,bigEndian) {
  check(Number.isInteger(rate) && rate>=1000 && rate<=384000 && Number.isInteger(channels) && channels>=1 && channels<=8 &&
    [8,16,24,32].includes(bits) && data.length && data.length+45<=limit);
  const bytes=bits/8,stride=channels*bytes;
  check(data.length%stride===0);
  const h=new DataView(new ArrayBuffer(44));
  h.setUint32(0,0x52494646);
  h.setUint32(4,36+data.length+(data.length%2),true);
  h.setUint32(8,0x57415645);
  h.setUint32(12,0x666d7420);
  h.setUint32(16,16,true);
  h.setUint16(20,1,true);
  h.setUint16(22,channels,true);
  h.setUint32(24,rate,true);
  h.setUint32(28,rate*stride,true);
  h.setUint16(32,stride,true);
  h.setUint16(34,bits,true);
  h.setUint32(36,0x64617461);
  h.setUint32(40,data.length,true);
  if (bigEndian) {
    for(let i=0;i<data.length;i+=bytes) {
      if (bits===8) data[i]^=128;
      else for(let j=0;j<Math.floor(bytes/2);j++) {
        const a=i+j,b=i+bytes-1-j,t=data[a];
        data[a]=data[b];
        data[b]=t;
      }
    }
  }
  return new Blob([h,data,new Uint8Array(data.length%2)],{type:'audio/wav'});
}

function sd2(data) {
  const header=view(data);
  const missing='Для SD2 нужен контейнер MacBinary или AppleSingle с данными и ресурсной частью.';
  let audio,resources;
  if (data.length>=26 && header.getUint32(0)===0x00051600) {
    const count=header.getUint16(24);
    check(count<=256 && 26+count*12<=data.length);
    for(let i=0;i<count;i++) {
      const offset=26+i*12,id=header.getUint32(offset);
      if (id!==1 && id!==2) continue;
      const start=header.getUint32(offset+4);
      check(start>=26+count*12 && !(id===1?audio:resources));
      const part=block(data,start,header.getUint32(offset+8));
      if (id===1) audio=part;
      else resources=part;
    }
  } else if (data.length>=128 && !data[0] && data[1]>=1 && data[1]<=63 &&
      /^sd2[f ]$/i.test(text(data.subarray(65,69)))) {
    const aligned=n=>Math.ceil(n/128)*128;
    const start=128+aligned(header.getUint16(120));
    audio=block(data,start,header.getUint32(83));
    resources=block(data,start+aligned(audio.length),header.getUint32(87));
  }
  if (!audio?.length || !resources?.length) throw new Error(missing);
  check(audio.byteOffset+audio.length<=resources.byteOffset || resources.byteOffset+resources.length<=audio.byteOffset);
  const r=view(resources),base=r.getUint32(0),map=r.getUint32(4);
  const types=map+r.getUint16(map+24),count=r.getUint16(types)+1;
  const dataEnd=base+r.getUint32(8),mapEnd=map+r.getUint32(12);
  check(count<=2048 && base>=16 && dataEnd<=map && mapEnd<=resources.length &&
    types>=map+28 && types+2+count*8<=mapEnd);
  // Sound Designer II stores sample width (bytes), sample rate and channel
  // count as Pascal strings in STR resources 1000, 1001 and 1002.
  const values=new Map();
  for(let i=0;i<count;i++) {
    const pos=types+2+i*8;
    if (r.getUint32(pos)!==0x53545220) continue;
    const entries=r.getUint16(pos+4)+1,first=types+r.getUint16(pos+6);
    check(entries<=4096 && first>=types+2+count*8 && first+entries*12<=mapEnd);
    for(let j=0;j<entries;j++) {
      const rec=first+j*12,id=r.getUint16(rec);
      if (id<1000 || id>1002) continue;
      const offset=base+(r.getUint32(rec+4)&0xffffff);
      check(offset+5<=dataEnd && offset+4+r.getUint32(offset)<=dataEnd);
      const length=r.getUint8(offset+4);
      check(!values.has(id) && length>0 && length<=30 && length+1<=r.getUint32(offset));
      values.set(id,Number(text(block(resources,offset+5,length))));
    }
    break;
  }
  return wav(audio,Math.round(values.get(1001)),values.get(1002),8*values.get(1000),true);
}

// Read the compound file's FAT, directory and short streams. Follow only
// class IDs and properties needed for the AAF EssenceData / SourceMob pair.
function compound(data) {
  const h=view(data),u32=(v,i)=>v.getUint32(i,true);
  check(h.getUint32(0)===0xd0cf11e0 && h.getUint32(4)===0xa1b11ae1);
  const size=2**h.getUint16(30,true),end=0xfffffffe,none=0xffffffff;
  check((size===512 || size===4096) && h.getUint16(32,true)===6 && u32(h,56)===4096);
  check(h.getUint16(28,true)===0xfffe && data.length%size===0);
  const sectors=data.length/size-1;
  const sector=id=>block(data,size*(id+1),size);
  const fat=[],count=u32(h,44);
  check(count && count<=Math.ceil((sectors+1)*4/size)+2);
  function indices(v,start,stop) {
    for(let i=start;i<stop && fat.length<count;i+=4) fat.push(view(sector(u32(v,i))));
  }
  indices(h,76,512);
  let next=u32(h,68);
  check(u32(h,72)<=16);
  for(let i=0;i<u32(h,72);i++) {
    const v=view(sector(next));
    indices(v,0,size-4);
    next=u32(v,size-4);
  }
  let mini,small;
  function read(start,length,miniature=false) {
    const step=miniature?64:size,seen=new Set(),parts=[];
    let id=start,offset=0;
    while(id!==end) {
      check(id!==none && !seen.has(id) && offset<length && (miniature?id<small.length/64:id<sectors));
      seen.add(id);
      const part=miniature?block(small,id*64,64):sector(id);
      parts.push(part.subarray(0,length-offset));
      offset+=step;
      id=miniature?u32(mini,id*4):u32(fat[Math.floor(id*4/size)],id*4%size);
    }
    if (length!==Infinity) check(offset>=length);
    const out=new Uint8Array(Math.min(offset,length));
    parts.forEach((part,i)=>out.set(part,i*step));
    return out;
  }
  const bytes=read(u32(h,48),Infinity),dir=view(bytes);
  const utf16=new TextDecoder('utf-16le'),list=[];
  check(bytes.length<=128*65536);
  for(let i=0;i<bytes.length;i+=128) {
    const type=bytes[i+66],len=dir.getUint16(i+64,true);
    if (!type) {list.push(null);continue;}
    check(len>=2 && len<=64);
    const cls=dir.getUint32(i+80)===0x0101010d && dir.getUint32(i+88)===0x060e2b34 ? bytes[i+87]:0;
    list.push({type,cls,name:utf16.decode(bytes.subarray(i,i+len-2)),left:u32(dir,i+68),right:u32(dir,i+72),
      child:u32(dir,i+76),start:u32(dir,i+116),length:u32(dir,i+120)});
  }
  check(list[0]?.type===5 && list[0].length<=data.length && u32(h,64)*size<=data.length);
  mini=view(read(u32(h,60),u32(h,64)*size));
  small=read(list[0].start,list[0].length);
  function child(parent,name) {
    const stack=[parent.child],seen=new Set();
    while(stack.length) {
      const id=stack.pop();
      if(id===none) continue;
      const node=list[id];
      check(node && !seen.has(id));
      seen.add(id);
      if (node.name.toLowerCase()===name.toLowerCase()) return node;
      stack.push(node.left,node.right);
    }
    throw new Error('В AAF нет подходящих встроенных аудиоданных.');
  }
  function stream(parent,name) {
    const item=child(parent,name);
    check(item.type===2 && item.length>0 && item.length<=data.length);
    if (name==='properties') check(item.length<=1024**2);
    return read(item.start,item.length,item.length<4096);
  }
  return {list,child,stream};
}

function properties(data) {
  const d=view(data),count=d.getUint16(2,true);
  check(data[0]===0x4c && count<=512);
  let cursor=4+count*6;
  const props=new Map();
  for(let i=0;i<count;i++) {
    const pos=4+i*6,len=d.getUint16(pos+4,true);
    props.set(d.getUint16(pos,true),block(data,cursor,len));
    cursor+=len;
  }
  return props;
}

function aaf(data) {
  const {list,child,stream}=compound(data);
  const sources=list.filter(n=>n?.cls===0x37 && n.type===1);
  const embedded=list.filter(n=>n?.cls===0x23 && n.type===1);
  if (embedded.length!==1 || sources.length>128)
    throw new Error('Нужен AAF с одним встроенным звуковым источником PCM. Внешние ссылки не открываются.');
  const id=properties(stream(embedded[0],'properties')).get(0x2701);
  check(id?.length===32);
  const source=sources.find(item=>{
    const ref=properties(stream(item,'properties')).get(0x4401);
    return ref?.length===32 && id.every((v,i)=>v===ref[i]);
  });
  check(source);
  const descriptor=child(source,'EssenceDescription-4701');
  if (descriptor.cls!==0x48) throw new Error('В AAF поддерживается только встроенный PCM.');
  const props=properties(stream(descriptor,'properties'));
  const get=(id,offset=0)=>view(props.get(id)).getUint32(offset,true);
  const rate=get(0x3d03)/get(0x3d03,4),bits=get(0x3d01),channels=get(0x3d07);
  const audio=stream(embedded[0],'Data-2702');
  check([16,24,32].includes(bits) && channels*bits/8===view(props.get(0x3d0a)).getUint16(0,true));
  check(get(0x3002,4)===0 && get(0x3002)*channels*bits/8===audio.length);
  return wav(audio,rate,channels,bits,false);
}

export function extract(input,source) {
  check(input.length>0 && input.length<=limit && (source==='sd2'||source==='aaf'));
  return source==='sd2'?sd2(input):aaf(input);
}
