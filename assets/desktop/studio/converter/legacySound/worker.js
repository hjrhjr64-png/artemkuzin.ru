import createSox from './sox.js';

const formats=new Set('wav avr cdda cvs cvsd cvu dvms fssd gsm gsrt hcom htk ima maud sln smp sndr sndt sou txw vms vox wve paf pvf'.split(' '));
const raw=new Set(['fssd','cvu','sln','sou','vox','ima']);
const limit=64*1024**2;
function pcm(source,input) {
  const view=new DataView(input.buffer);
  let channels,rate,bits,little=false,start;
  if (source==='paf') {
    const le=view.getUint32(0)===0x66617020;
    if (!le && view.getUint32(0)!==0x20706166 || view.getUint32(4,le)!==0) throw new Error();
    little=view.getUint32(8,le)!==0;
    rate=view.getUint32(12,le);
    bits=[16,0,8][view.getUint32(16,le)];
    channels=view.getUint32(20,le);
    start=2048;
  } else {
    const header=new TextDecoder().decode(input.subarray(0,80)).match(/^PVF1\r?\n(\d+) +(\d+) +(\d+)\r?\n/);
    if (!header) throw new Error('Нужен бинарный PVF1.');
    [channels,rate,bits]=header.slice(1).map(Number);
    start=header[0].length;
  }
  if (![8,16,32].includes(bits) || channels<1 || channels>8 || rate<1000 || rate>192000 ||
      input.length<=start || (input.length-start)%(channels*bits/8)) throw new Error('Проверьте параметры PCM.');
  return {bytes:input.subarray(start),args:['-t','raw',little?'-L':'-B','-e','signed-integer','-b',String(bits),'-r',String(rate),'-c',String(channels)]};
}

async function convert(file,source,target) {
  if ((source==='aaf'||source==='sd2') && target==='wav') {
    const {extract}=await import('./containers.js');
    return extract(new Uint8Array(await file.arrayBuffer()),source);
  }
  if (!formats.has(source) || !formats.has(target)) throw new Error();
  const data=new Uint8Array(await file.arrayBuffer());
  const {bytes,args}=source==='paf'||source==='pvf'?pcm(source,data):
    {bytes:data,args:['-t',source,...(raw.has(source)?['-c','1','-r','8000']:[])]};
  const custom=target==='paf'||target==='pvf';
  const output=custom?['-t','raw','-B','-e','signed-integer','-b','16','-r','44100','-c','2']:
    target==='wav'?['-t','wavpcm','-e','signed-integer','-b','16']:
    ['-t',target,...(target==='cdda'?['-r','44100','-c','2']:['avr','htk','maud','smp'].includes(target)?[]:['-r','8000','-c','1'])];
  let failed=false;
  const module={thisProgram:'sox',arguments:['-R',...args,'input.data',...output,'result.data'],
    locateFile:()=>new URL('./sox.wasm',import.meta.url).href,
    print:()=>{},printErr:line=>{if (/FAIL|premature EOF|unexpected EOF|truncat|short read|exited \(with status: [1-9]/i.test(line)) failed=true;},
    preRun:()=>{
      const fs=module.FS;
      fs.writeFile('input.data',bytes);
      const write=fs.write;
      fs.write=(stream,buffer,offset,length,position,...rest)=>{
        if (stream.fd>2 && (position??stream.position)+length>limit) {
          failed=true;
          throw new Error('Слишком большой файл.');
        }
        return write(stream,buffer,offset,length,position,...rest);
      };
    }};
  await createSox(module);
  if (failed) throw new Error();
  const out=module.FS.readFile('result.data');
  if (out.length<1 || (target==='wav' && out.length<=44)) throw new Error();
  let header='';
  if (target==='pvf') header='PVF1\n2 44100 16\n';
  if (target==='paf') {
    header=new DataView(new ArrayBuffer(2048));
    header.setUint32(0,0x20706166);
    header.setUint32(12,44100);
    header.setUint32(20,2);
  }
  return new Blob([header,out],{type:target==='wav'?'audio/wav':'audio/x-'+target});
}

self.onmessage=async({data:{file,source,target}})=>{
  try { postMessage({blob:await convert(file,source,target)}); }
  catch(e) { postMessage({error:/[а-яё]/i.test(e.message)?e.message:'Не удалось преобразовать звук. Проверьте кодек и параметры исходника.'}); }
};
