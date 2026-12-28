// Fixed timestamps keep a full loop even when a complex effect takes longer
// than a frame to draw. No camera, audio track or real-time screen capture.
const width=1200, height=900, framerate=25, step=1000000/framerate;
const base={width,height,framerate,bitrate:7200000,latencyMode:'quality'};
const configs={
  mp4:{...base,codec:'avc1.42E020',avc:{format:'avc'}},
  webm:{...base,codec:'vp09.00.31.08'}
};
const supported=await Promise.all(Object.keys(configs).map(async format=>{
  if(!globalThis.VideoEncoder?.isConfigSupported || !globalThis.VideoFrame)return;
  try{
    if((await VideoEncoder.isConfigSupported(configs[format])).supported)return format;
  }catch{ /* An unavailable codec must not prevent GIF and PNG export. */ }
}));

export function videoFormats(){
  return supported.filter(Boolean);
}

const bytes=(...values)=>new Uint8Array(values);
const short=n=>bytes(n>>>8,n);
const long=n=>bytes(n>>>24,n>>>16,n>>>8,n);
const empty=n=>new Uint8Array(n);

// Preserve the encoder's colour range and transfer curve when provided.
function colourInfo(space){
  if(space?.matrix!=='bt709' || space.primaries!=='bt709' || typeof space.fullRange!=='boolean')return;
  const transfer={'iec61966-2-1':13,bt709:1}[space.transfer];
  if(transfer)return {transfer,full:space.fullRange};
}

// Single-track ISO BMFF. Constrained Baseline has no reordered pictures.
// The complete sample table precedes one contiguous chunk of AVC samples.
function mp4(frames,keys,{description,colorSpace}){
  if(!description?.byteLength)throw new Error('Нет параметров кодека H.264');
  function box(name,...parts){
    const body=new Blob(parts);
    return new Blob([long(8+body.size),name,body]);
  }
  const header=(name,...parts)=>box(name,long(0),...parts);
  const count=frames.length;
  const matrix=[long(65536),empty(12),long(65536),empty(12),long(0x40000000)];
  const file=box('ftyp','isom',long(512),'isomiso2avc1mp41');
  const movie=header('mvhd',empty(8),long(framerate),long(count),long(65536),short(256),
    empty(10),...matrix,empty(24),long(2));
  const track=box('tkhd',long(7),empty(8),long(1),long(0),long(count),empty(16),
    ...matrix,long(width<<16),long(height<<16));
  const media=header('mdhd',empty(8),long(framerate),long(count),short(0x55c4),short(0));
  const handler=header('hdlr',long(0),'vide',empty(12),'Video',bytes(0));
  const references=box('dinf',header('dref',long(1),box('url ',long(1))));
  const colour=colourInfo(colorSpace);
  // Both tested AVC encoders produce studio-range YUV. WebKit reports
  // the source canvas range even when its bitstream has no VUI.
  const tags=colour?[box('colr','nclx',short(1),short(colour.transfer),short(1),bytes(0))]:[];
  const entry=box('avc1',empty(6),short(1),empty(16),short(width),short(height),
    long(72<<16),long(72<<16),long(0),short(1),empty(32),short(24),short(65535),
    box('avcC',description),...tags);
  function index(offset){
    const table=box('stbl',
      header('stsd',long(1),entry),
      header('stts',long(1),long(count),long(1)),
      header('stss',long(keys.length),...keys.map(i=>long(i+1))),
      header('stsc',long(1),long(1),long(count),long(1)),
      header('stsz',long(0),long(count),...frames.map(frame=>long(frame.length))),
      header('stco',long(1),long(offset)));
    const info=box('minf',box('vmhd',long(1),empty(8)),references,table);
    return box('moov',movie,box('trak',track,box('mdia',media,handler,info)));
  }
  const offset=file.size+index(0).size+8;
  return new Blob([file,index(offset),box('mdat',...frames)],{type:'video/mp4'});
}

// A short silent WebM needs just one cluster. Explicit duration and a cue
// allow players to seek immediately without scanning for the last frame.
function webm(frames,keys,{colorSpace}){
  function element(id,...parts){
    const body=new Blob(parts);
    const n=body.size;
    const length=n<127?1:n<16383?2:n<2097151?3:4;
    const size=long((1<<(7*length))|n).slice(4-length);
    const tag=long(id).slice(id<256?3:id<65536?2:id<16777216?1:0);
    return new Blob([tag,size,body]);
  }
  const ebml=element(0x1a45dfa3,element(0x4282,'webm'),element(0x4287,bytes(2)),element(0x4285,bytes(2)));
  const duration=new DataView(new ArrayBuffer(8));
  duration.setFloat64(0,frames.length*step/1000);
  const info=element(0x1549a966,element(0x2ad7b1,long(1000000)),element(0x4489,duration),
    element(0x4d80,'Kinetika'),element(0x5741,'Kinetika'));
  const colour=colourInfo(colorSpace);
  const tags=colour?[element(0x55b0,element(0x55b1,bytes(1)),element(0x55b9,bytes(colour.full?2:1)),
    element(0x55ba,bytes(colour.transfer)),element(0x55bb,bytes(1)))]:[];
  const video=element(0xe0,element(0xb0,short(width)),element(0xba,short(height)),...tags);
  const tracks=element(0x1654ae6b,element(0xae,element(0xd7,bytes(1)),element(0x73c5,bytes(1)),
    element(0x83,bytes(1)),element(0x86,'V_VP9'),element(0x23e383,long(step*1000)),video));
  const blocks=frames.map((data,i)=>element(0xa3,bytes(0x81),short(i*step/1000),bytes(keys.includes(i)?128:0),data));
  const cluster=element(0x1f43b675,element(0xe7,bytes(0)),...blocks);
  const cues=element(0x1c53bb6b,element(0xbb,element(0xb3,bytes(0)),
    element(0xb7,element(0xf7,bytes(1)),element(0xf1,long(info.size+tracks.size)))));
  return new Blob([ebml,element(0x18538067,info,tracks,cluster,cues)],{type:'video/webm'});
}

export async function makeVideo(engine,settings,format,progress,signal){
  signal.throwIfAborted();
  if(!videoFormats().includes(format))throw new Error('Формат видео недоступен');
  const count=settings.duration*framerate;
  if(!Number.isInteger(count) || count<=0 || count>framerate*30)throw new Error('Неверная длина цикла');
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  canvas.getContext('2d',{alpha:false});
  const options={...settings,transparent:false};
  const frames=[],keys=[];
  let config,failure,timer;
  const encoder=new VideoEncoder({
    output(chunk,metadata){
      if(chunk.timestamp!==frames.length*step || !chunk.byteLength){
        failure=new Error('Видеокодек пропустил кадр');
        return;
      }
      const data=new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      if(chunk.type==='key')keys.push(frames.length);
      config??=metadata?.decoderConfig;
      frames.push(data);
    },
    error(error){failure=error}
  });
  function close(){
    if(encoder.state!=='closed')encoder.close();
  }
  signal.addEventListener('abort',close,{once:true});
  try{
    encoder.configure(configs[format]);
    progress(0);
    for(let i=0;i<count;i++){
      // Bound the number of uncompressed frames in memory and yield to the UI.
      const start=performance.now();
      if(i%3===2 || encoder.encodeQueueSize>=5){
        do{
          await new Promise(resolve=>setTimeout(resolve,1));
          signal.throwIfAborted();
          if(failure)throw failure;
          if(performance.now()-start>15000)throw new Error('Видеокодек не отвечает');
        }while(encoder.encodeQueueSize>=5);
      }
      signal.throwIfAborted();
      if(failure)throw failure;
      engine.render(canvas,options,i/count);
      const frame=new VideoFrame(canvas,{timestamp:i*step,duration:step});
      try{encoder.encode(frame,{keyFrame:i%(framerate*2)===0})}
      finally{frame.close()}
      progress(Math.floor((i+1)*99/count));
    }
    timer=setTimeout(close,30000);
    await encoder.flush();
    signal.throwIfAborted();
    if(failure)throw failure;
    if(frames.length!==count || keys[0]!==0)throw new Error('Неполная видеозапись');
    const file=(format==='mp4'?mp4:webm)(frames,keys,config || {});
    progress(100);
    return file;
  }catch(error){
    signal.throwIfAborted();
    throw failure || error;
  }finally{
    clearTimeout(timer);
    signal.removeEventListener('abort',close);
    close();
    canvas.width=canvas.height=0;
  }
}
