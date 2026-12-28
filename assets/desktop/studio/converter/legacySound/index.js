const max=64*1024**2;
function job(file,source,target,signal) {
  signal?.throwIfAborted();
  if (file.size>max) throw new Error('Для этого аудиоформата нужен файл и промежуточный WAV до 64 МБ.');
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  return new Promise((resolve,reject)=>{
    const cancel=()=>finish(null,new DOMException('Отменено','AbortError'));
    const timer=setTimeout(()=>finish(null,new Error('Обработка звука заняла больше двух минут.')),120000);
    function finish(output,error) {
      worker.terminate();
      clearTimeout(timer);
      signal?.removeEventListener('abort',cancel);
      if (error) reject(error); else resolve(output);
    }
    signal?.addEventListener('abort',cancel,{once:true});
    worker.onmessage=({data})=>finish(data.blob,data.error?new Error(data.error):null);
    worker.onerror=worker.onmessageerror=()=>finish(null,new Error('Не удалось запустить аудиокодек.'));
    worker.postMessage({file,source,target});
  });
}

// Use separate short-lived workers. The two WASM heaps never overlap.
export async function convert(file,target,options,signal,progress,fromLegacy,toLegacy,ffmpeg) {
  let wav;
  if (fromLegacy) wav=await job(file,options.source,'wav',signal);
  else {
    const rate=target==='cdda'?44100:['avr','htk','maud','smp','paf','pvf'].includes(target)?44100:8000;
    wav=await ffmpeg(file,'wav',{...options,rate,channels:['cdda','avr','maud','paf','pvf'].includes(target)?2:1,compact:true},
      signal,n=>progress?.(n*.55));
  }
  progress?.(.58);
  if (toLegacy) return job(wav,'wav',target,signal);
  if (target==='wav' && !options.channels && !options.rate) return wav;
  return ffmpeg(wav,target,{...options,source:'wav'},signal,n=>progress?.(.58+.42*n));
}
