// Files are sent to a short-lived local worker. Termination releases the codec heap.
export function convert(file,target,options,signal,progress) {
  signal.throwIfAborted();
  const url=options.group==='archive'?new URL('./archive/worker.js',import.meta.url):new URL('./fonts/worker.js',import.meta.url);
  const worker=new Worker(url,{type:'module'});
  return new Promise((resolve,reject)=>{
    const stop=()=>finish(null,signal.reason);
    const timer=setTimeout(()=>finish(null,new Error('Обработка заняла больше двух минут. Попробуйте меньший файл.')),120000);
    function finish(output,error) {
      worker.terminate();
      clearTimeout(timer);
      signal.removeEventListener('abort',stop);
      if (error) reject(error);
      else resolve(output);
    }
    signal.addEventListener('abort',stop,{once:true});
    worker.onmessage=({data})=>{
      if (data.progress) progress(data.progress);
      else if (data.error) finish(null,new Error(data.error));
      else finish(data);
    };
    worker.onerror=()=>finish(null,new Error('Модуль недоступен. Обновите страницу и попробуйте снова.'));
    worker.postMessage({file,target,options});
  });
}
