const stitch=['dst','exp','pcs','pes','jef','pec','vp3','xxx'];
const drawings=['aff','cgm','plt','fig','sk','sk1'];
const rich=['cdr','cdt','cmx','ccx','wmf','wmz','emf'];

export async function svg(file,source,signal=new AbortController().signal) {
  signal.throwIfAborted();
  const limit=stitch.includes(source)?2:drawings.includes(source)?8:rich.includes(source)?32:0;
  if (!limit || !file.size || file.size>limit*1048576) throw new Error('Для этого чертежа допустимо до '+limit+' МБ.');
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  return new Promise((resolve,reject)=>{
    const cancel=()=>close(null,signal.reason);
    const timer=setTimeout(()=>close(null,new Error('Слишком сложный рисунок. Попробуйте уменьшить файл.')),60000);
    function close(blob,error) {
      worker.terminate();
      clearTimeout(timer);
      signal.removeEventListener('abort',cancel);
      if (blob?.size) resolve(blob);
      else reject(error||new Error('Не удалось прочитать рисунок. Проверьте формат и версию файла.'));
    }
    signal.addEventListener('abort',cancel,{once:true});
    worker.onmessage=({data})=>close(data.blob,data.error?new Error(data.error):null);
    worker.onerror=()=>close();
    worker.postMessage({file,source,kind:stitch.includes(source)?'stitch':drawings.includes(source)?'drawing':'rich'});
  });
}
