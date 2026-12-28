// @ffmpeg/core 0.13.0, single-thread build. See licenses.txt.
import createCore from './ffmpeg-core.js';

// FFmpeg writes sequentially, then seeks back to finalise headers. Keep just
// the active page mutable, so a large result never requires a contiguous array.
function outputSink(fs,path,type,compact) {
  const size=4*1024*1024, chunks=[], reader=new FileReaderSync();
  const node=fs.create(path);
  let page=-1, buffer;
  function flush() {
    if (page>=0) chunks[page]=new Blob([buffer]);
  }
  function select(index) {
    if (page===index) return;
    flush();
    buffer=chunks[index]?new Uint8Array(reader.readAsArrayBuffer(chunks[index])):new Uint8Array(size);
    page=index;
  }
  function transfer(bytes,offset,length,position,write) {
    if (write && compact && position+length>64*1024**2) throw new Error();
    if (!write) length=Math.max(0,Math.min(length,node.usedBytes-position));
    for (let done=0;done<length;) {
      const cursor=position+done, start=cursor%size, count=Math.min(size-start,length-done);
      select(Math.floor(cursor/size));
      if (write) buffer.set(bytes.subarray(offset+done,offset+done+count),start);
      else bytes.set(buffer.subarray(start,start+count),offset+done);
      done+=count;
    }
    if (write) node.usedBytes=Math.max(node.usedBytes,position+length);
    return length;
  }
  node.stream_ops={...node.stream_ops,
    read:(_,bytes,off,n,pos)=>transfer(bytes,off,n,pos,false),
    write:(_,bytes,off,n,pos)=>transfer(bytes,off,n,pos,true)
  };
  return ()=>{
    flush();
    if (!node.usedBytes) throw new Error();
    const parts=Array.from({length:Math.ceil(node.usedBytes/size)},(_,i)=>chunks[i]||new Blob([new Uint8Array(size)]));
    return new Blob(parts).slice(0,node.usedBytes,type);
  };
}

const audio = {
  eac3:'eac3',tta:'tta',w64:'pcm_s16le',sbc:'sbc',voc:'pcm_u8',sox:'pcm_s32le',
  mp3:'libmp3lame', m4a:'aac', ogg:'libvorbis', opus:'libopus', wav:'pcm_s16le', flac:'flac',
  aac:'aac', wma:'wmav2', aiff:'pcm_s16be', ac3:'ac3', mp2:'mp2',
  caf:'pcm_s16le', au:'pcm_s16be', wv:'wavpack', mka:'libopus'
};
const lossless = new Set(['wav','flac','aiff','caf','au','wv','tta','w64','sox','voc']);
const formats = 'aac,aiff,asf,avi,flac,matroska,webm,mov,mp4,m4a,3gp,3g2,mj2,mp3,ogg,wav,au,ac3,caf,wv,ape,amr,amrnb,amrwb,dts,tta,mpeg,mpegts,mpegvideo,flv,asf_o,eac3,w64,sox,mpc,mpc8,sbc,dsf,voc,dss,ircam,vqf,vag,mxf,dv,ivf,rm,nut,yuv4mpegpipe,hevc,h264,m4v,vc1,av1,image2pipe,srt,ass,webvtt,iff,nistsphere,shorten,tak,wtv,mjpeg,obu,swf,cavsvideo,xa';
const number = (value, min, max) => Math.min(max, Math.max(min, Math.round(Number(value) || 0)));

function encode({target,quality,bitrate,width,channels,rate,fps,sound,writeCodec}) {
  if (writeCodec) return ['-map','0:v:0','-frames:v','1','-c:v',writeCodec,
    ...(target==='j2k'?['-format','j2k']:[]),'-f','image2pipe'];
  if (['srt','ass','vtt'].includes(target)) return ['-map','0:s:0','-c:s',target==='vtt'?'webvtt':target];

  if (Object.hasOwn(audio, target)) {
    const args = ['-map','0:a:0','-c:a',audio[target]];
    const lossy=!lossless.has(target);
    if (channels || lossy) args.push('-ac',channels===1?'1':'2');
    if (rate || lossy) args.push('-ar',String(rate===8000?8000:rate===44100?44100:48000));
    if (lossy) args.push('-b:a',number(bitrate || 192,64,320) + 'k');
    return args;
  }
  const gif = target === 'gif';
  const limit = gif ? 800 : 1920;
  const w = number(width || limit, 2, limit);
  const scale = "scale=w='min(iw," + w + ")':h='min(ih," + limit + ")':force_original_aspect_ratio=decrease:force_divisible_by=2:reset_sar=1";
  // A palette per frame avoids buffering the entire video for palettegen.
  if (gif) return ['-map','0:V:0','-vf','fps='+number(fps||12,1,30)+',' + scale +
    ',split[a][b];[a]palettegen=stats_mode=single[p];[b][p]paletteuse=new=1:dither=bayer','-loop','0'];
  const q = number(quality ?? 80, 1, 100);
  // Legacy containers require MPEG-4 Part 2, Windows Media or MPEG-2.
  // Other supported movie containers all accept H.264 and AAC.
  const legacy = {avi:['mpeg4','libmp3lame'], wmv:['wmv2','wmav2'], mpg:['mpeg2video','mp2']};
  let video = ['-c:v','libx264','-preset','veryfast','-crf',String(Math.round(42 - q * 0.26)),'-c:a','aac'];
  if (target === 'webm') {
    video = ['-c:v','libvpx-vp9','-deadline','realtime','-cpu-used','7','-crf',String(Math.round(58 - q * 0.36)),'-b:v','0','-c:a','libopus'];
  } else if (Object.hasOwn(legacy, target)) {
    const [picture,sound] = legacy[target];
    video = ['-c:v',picture,'-q:v',String(Math.round(28 - q * .26)),'-c:a',sound,'-ar','48000'];
    if (target === 'mpg') video.push('-r','25');
  }
  if (target==='swf') video=['-c:v','flv','-q:v',String(Math.round(26-q*.23)),'-c:a','libmp3lame','-ar','44100','-f','swf'];
  if (target==='mpeg-2') video=['-c:v','mpeg2video','-q:v',String(Math.round(28-q*.26)),'-c:a','mp2','-ar','48000','-r','25','-f','mpeg'];
  if (target==='ogv') video=['-c:v','libtheora','-q:v',String(Math.round(q/10)),'-c:a','libvorbis'];
  if (target==='asf') video=['-c:v','wmv2','-q:v',String(Math.round(28-q*.26)),'-c:a','wmav2','-ar','48000'];
  return ['-map','0:V:0',...(sound==='mute'?['-an']:['-map','0:a:0?']),'-vf',scale,'-pix_fmt','yuv420p',...video,'-ac','2','-b:a','160k'];
}

self.onmessage = async ({data}) => {
  let core, missingStream = false, previous = 0;
  try {
    const wasmURL = URL.createObjectURL(data.wasm);
    try {
      // The core accepts a base64-encoded URL map after the module URL.
      core = await createCore({mainScriptUrlOrBlob:import.meta.url + '#' + btoa(JSON.stringify({wasmURL}))});
    } finally {
      URL.revokeObjectURL(wasmURL);
    }
    // Never use a user-supplied filename in a command or virtual path.
    const fs = core.FS;
    fs.mkdir('/src');
    fs.mount(fs.filesystems.WORKERFS, {blobs:[{name:'input', data:data.file}]}, '/src');
    core.setLogger(({message}) => {
      if (/matches no streams|does not contain any stream/i.test(message)) missingStream = true;
    });
    core.setProgress(({progress}) => {
      const percent = Math.min(99, Math.floor(progress * 100));
      if (percent > previous) {
        previous = percent;
        self.postMessage({progress:percent/100});
      }
    });
    const output = 'result.' + data.target;
    const finish=outputSink(fs,output,data.type,data.compact);
    const input=data.source==='cavs'?['-f','cavsvideo']:['swf','xa'].includes(data.source)?['-f',data.source]:['sbc','h264','hevc','mjpeg'].includes(data.source)?['-f',data.source]:data.readCodec ? ['-f','image2pipe','-c:v',data.readCodec] :
      ['srt','ass','ssa','vtt'].includes(data.source)?['-f',data.source==='vtt'?'webvtt':data.source==='ssa'?'ass':data.source]:[];
    const code=await core.exec('-hide_banner','-y','-xerror','-abort_on','empty_output_stream',
      '-protocol_whitelist','file','-format_whitelist',formats,'-max_pixels','16777216',
      ...input,'-i','/src/input','-map_metadata','-1','-map_chapters','-1',...encode(data),output);
    if (code!==0) throw new Error();
    self.postMessage({blob:finish()});
  } catch {
    let error = 'Не удалось прочитать или преобразовать файл. Проверьте формат и попробуйте ещё раз.';
    if (!core) error = 'Браузер не смог открыть медиакодеки. Попробуйте обновить браузер.';
    if (missingStream) error = Object.hasOwn(audio, data.target)
      ? 'В файле нет аудиодорожки.' : 'В файле нет видеодорожки.';
    self.postMessage({error});
  }
};
