// One dedicated worker per document. No upload, IndexedDB or persistent image cache.
importScripts('./vendor/tesseract-core-simd-lstm.js');

let core, api;
const report = progress=>self.postMessage({progress});
async function model(code) {
  const response = await fetch('./vendor/'+code+'.txt', {mode:'same-origin'});
  if (!response.ok) throw new Error();
  const data = await response.text();
  const compressed = Uint8Array.fromBase64 ? Uint8Array.fromBase64(data) :
    Uint8Array.from(atob(data),c=>c.charCodeAt(0));
  const {gunzipSync}=await import('../fflate.js');
  return gunzipSync(compressed);
}

async function start(lang) {
  const codes = ['rus','eng','spa','ita','deu','pol','por','tur','ukr','fra'].includes(lang) ? [lang] : ['rus','eng'];
  report(.03);
  const [engine, models] = await Promise.all([
    TesseractCore({
      locateFile: name=>new URL('./vendor/'+name,self.location.href).href,
      TesseractProgress: n=>report(.18+.78*Math.max(0,(n-30)/70))
    }),
    Promise.all(codes.map(model))
  ]);
  core=engine;
  codes.forEach((code,i)=>core.FS.writeFile(code+'.traineddata',models[i]));
  // The Italian model requests a local user dictionary even when none was supplied.
  if (lang==='ita') core.FS.writeFile('ita.special-words',new Uint8Array());
  api=new core.TessBaseAPI();
  if (api.Init(null,codes.join('+'),1)!==0) throw new Error();
  api.SetVariable('user_defined_dpi','240');
}

self.onmessage = async ({data:{bytes,lang,positions}})=>{
  try {
    if (!api) await start(lang);
    report(.18);
    core.FS.writeFile('/input',new Uint8Array(bytes));
    const status=api.SetImageFile(1,0);
    core.FS.unlink('/input');
    if (status!==0) throw new Error();
    // Try automatic page layout first. A short label may need single-block mode.
    let text='';
    for (const mode of ['3','6']) {
      api.SetVariable('tessedit_pageseg_mode',mode);
      if (api.Recognize(null)!==0) throw new Error();
      text=api.GetUTF8Text().trim();
      if (text) break;
    }
    const words=[];
    if (text && positions) {
      for (const row of api.GetTSVText().split('\n')) {
        const fields=row.split('\t');
        if (fields[0]!=='5' || !fields[11]?.trim()) continue;
        const [x,y,width,height]=fields.slice(6,10).map(Number);
        if (width>0 && height>0) words.push({x,y,width,height,text:fields[11]});
      }
    }
    api.Clear();
    self.postMessage({text,words});
  } catch {
    self.postMessage({error:api?'Не удалось распознать изображение. Проверьте качество скана.':
      'Не удалось запустить распознавание. Проверьте загрузку языковых моделей и поддержку WebAssembly.'});
  }
};
