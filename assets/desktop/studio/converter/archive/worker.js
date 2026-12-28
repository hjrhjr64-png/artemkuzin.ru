import SevenZip from './7zz.es6.js';

const limit=64*1024*1024;
const wrappers={'tar.7z':'7z','tar.bz':'bzip2','tar.bz2':'bzip2','tar.gz':'gzip','tar.xz':'xz',
  'tar.z':'Z','tar.lz':'lzip','tar.lzma':'lzma','tar.lzo':'lzo',tgz:'gzip',gz:'gzip',tbz2:'bzip2',bz2:'bzip2',txz:'xz',xz:'xz',zst:'zstd'};
const extension={'7z':'7z',gzip:'gz',bzip2:'bz2',xz:'xz',zstd:'zst',Z:'Z',lzip:'lz',lzma:'lzma',lzo:'lzo'};
const mime={'tar.7z':'application/x-7z-compressed','tar.bz':'application/x-bzip2','tar.bz2':'application/x-bzip2',
  'tar.gz':'application/gzip','tar.xz':'application/x-xz','tar.z':'application/x-compress','tar.lz':'application/x-lzip',
  'tar.lzma':'application/x-lzma','tar.lzo':'application/x-lzop',zip:'application/zip','7z':'application/x-7z-compressed',tar:'application/x-tar',
  tgz:'application/gzip',txz:'application/x-xz',tbz2:'application/x-bzip2'};
const check=(ok,message)=>{if (!ok) throw new Error(message);};
const tooBig='Допустимо до 1000 записей и 64 МБ после распаковки.';
const damaged='Не удалось открыть архив. Проверьте формат и целостность файла.';
const badPath='В архиве есть недопустимые имена, ссылки или повторяющиеся пути.';

function safe(path) {
  const clean=path.replaceAll('\\','/').replace(/^(\.\/)+/,'').replace(/\/$/,'');
  check(clean.length<1024 && !/^[\/\\]|[\u0000-\u001f:]/.test(clean) && !clean.split('/').includes('..'),badPath);
  return clean;
}

async function convert(file,target,{source,archiveLevel}) {
  let listing=false,lines=[];
  const z=await SevenZip({print(line){
    if (!listing) return;
    if (lines.length>=40000) throw new Error(tooBig);
    lines.push(line);
  },printErr:()=>{},stdin:()=>null});
  const fs=z.FS;
  const call=(args,message=damaged)=>check(z.callMain([...args,'-bsp0','-bd','-y'])===0,message);
  fs.mkdir('/result');
  fs.mkdir('/stage');
  check(Object.hasOwn(mime,target) && /^[a-z0-9.]+$/.test(source),damaged);
  const wrapper=wrappers[source];
  const input='/input.'+(wrapper?'tar.'+extension[wrapper]:source);
  const bytes=new Uint8Array(await file.arrayBuffer());
  let lzip,custom;
  if (wrapper==='lzip'||wrapper==='lzo') custom=await import('./wrappers.js');
  if (wrapper==='lzip') lzip=custom.readLzip(bytes);
  fs.writeFile(input,lzip?lzip.bytes:bytes);
  postMessage({progress:.1});
  function extract(path,folder,format) {
    lines=[];listing=true;
    const type=format?['-t'+format]:[];
    call(['l','-ba','-slt',...type,path]);
    listing=false;
    const seen=new Set();
    let size=0;
    for (const line of lines) {
      if (/^(Symbolic Link|Hard Link) = .|^(Mode|Attributes) = .*l[rwxs-]{9}/.test(line)) throw new Error(badPath);
      if (line==='Encrypted = +') throw new Error('Выберите архив без пароля.');
      if (line.startsWith('Path = ')) {
        const name=safe(line.slice(7));
        check(!seen.has(name),badPath);
        seen.add(name);
      }
      if (line.startsWith('Size = ')) size+=Number(line.slice(7));
      check(size<=limit && seen.size<=1000,tooBig);
    }
    // Some streaming formats do not declare the unpacked size. Bound writes as well.
    let used=0;
    const write=fs.write;
    fs.write=(stream,bytes,offset,length,...args)=>{
      if (stream.fd>2) {
        used+=length;
        check(used<=limit && (args[0]??0)+length<=limit,tooBig);
      }
      return write(stream,bytes,offset,length,...args);
    };
    try { call(['x','-o'+folder,...type,path]); }
    finally { fs.write=write; }
    let count=0,total=0;
    function inspect(dir,depth) {
      check(depth<40,badPath);
      for (const item of fs.readdir(dir)) {
        if (item==='.'||item==='..') continue;
        safe(item);
        const child=dir+'/'+item,stat=fs.lstat(child);
        check(++count<=1000,tooBig);
        if (fs.isDir(stat.mode)) inspect(child,depth+1);
        else {
          check(fs.isFile(stat.mode),badPath);
          total+=stat.size;
          check(total<=limit,tooBig);
        }
      }
    }
    inspect(folder,0);
    check(count>0,'В архиве нет файлов.');
  }
  if (source==='ace'||source==='arc'||source==='alz') {
    const {normalize}=source==='ace'?await import('./ace.js'):await import('./old.js');
    const zip=normalize(bytes,source,safe,(data,bits)=>{
      const stream=new Uint8Array(3+data.length);
      stream.set([31,157,128+bits]);
      stream.set(data,3);
      fs.writeFile('/stream.Z',stream);
      extract('/stream.Z','/stage','Z');
      const path='/stage/'+fs.readdir('/stage').find(p=>p!=='.'&&p!=='..');
      const unpacked=fs.readFile(path);
      fs.unlink(path);
      fs.unlink('/stream.Z');
      return unpacked;
    });
    fs.writeFile('/checked.zip',zip);
    extract('/checked.zip','/result','zip');
  } else if (wrapper==='lzo') {
    fs.writeFile('/stage/container.tar',await custom.readLzop(bytes));
    extract('/stage/container.tar','/result','tar');
  } else if (wrapper) {
    extract(input,'/stage',lzip?'lzma':wrapper);
    check(fs.readdir('/stage').length===3,damaged);
    const [item]=fs.readdir('/stage').filter(p=>p!=='.'&&p!=='..');
    const path='/stage/'+item;
    check(fs.isFile(fs.lstat(path).mode),damaged);
    if (lzip) check(fs.stat(path).size===lzip.length && custom.crc32(fs.readFile(path))===lzip.crc,damaged);
    const tar=/^t/.test(source)||/\.tar\./i.test(file.name)||/\.tar$/i.test(item)&&
      ['ustar','ustar '].includes(new TextDecoder().decode(fs.readFile(path).subarray(257,262)));
    if (tar) extract(path,'/result','tar');
    else {
      const fallback=safe(file.name.replace(/\.[^.]+$/,''))||'file';
      const name=item==='input.tar'?fallback:item;
      check(!name.includes('/')&&name!=='.',badPath);
      fs.rename(path,'/result/'+name);
    }
  } else extract(input,'/result');
  postMessage({progress:.55});
  fs.chdir('/result');
  const method=wrappers[target],dest=method?'/result.tar':'/result.'+target;
  const quality='-mx='+({1:1,2:4,3:7}[archiveLevel]||4);
  const error='Не удалось собрать архив. Попробуйте другой формат.';
  call(['a','-t'+(method?'tar':target),dest,'.','-mmt=1',...(method||target==='tar'?[]:[quality])],error);
  if (['Z','lzo','lzip','lzma'].includes(method)) {
    const {wrap}=await import('./wrappers.js');
    const data=await wrap(fs.readFile(dest),method);
    return {blob:new Blob([data],{type:mime[target]}),ext:target==='tar.z'?'tar.Z':target};
  }
  const packed='/output.'+extension[method];
  if (method) call(['a','-t'+method,quality,'-mmt=1',packed,dest],error);
  const data=fs.readFile(method?packed:dest);
  return {blob:new Blob([data],{type:mime[target]}),ext:target};
}

self.onmessage=async({data:{file,target,options}})=>{
  try { postMessage(await convert(file,target,options)); }
  catch(e) { postMessage({error:/[а-яё]/i.test(e.message)?e.message:damaged}); }
};
