// Standalone interpreter. Only the supplied bytes and bundled resources exist
// inside this worker's virtual filesystem. No user filenames or arguments.
importScripts('./gs.js');
self.onmessage=async({data:{file,source}})=>{
  try {
    const bytes=new Uint8Array(await file.arrayBuffer());
    if (!new TextDecoder().decode(bytes.subarray(0,128)).includes('%!PS')) throw new Error();
    const response=await fetch('./gs.wasm',{mode:'same-origin'});
    if (!response.ok) throw new Error();
    const runtime=await Module({wasmBinary:await response.arrayBuffer(),noInitialRun:true,print:()=>{},printErr:()=>{}});
    runtime.FS.writeFile('input.ps',bytes);
    const code=runtime.callMain(['-dSAFER','-dBATCH','-dNOPAUSE','-dQUIET','-dAutoRotatePages=/None',
      ...(source==='ps'?[]:['-dEPSCrop']),'-sDEVICE=pdfwrite','-sOutputFile=output.pdf','input.ps']);
    if (code!==0) throw new Error();
    const data=runtime.FS.readFile('output.pdf');
    if (!data.length||data.length>64*1024**2) throw new Error();
    self.postMessage({pdf:new Blob([data],{type:'application/pdf'})});
  } catch { self.postMessage({error:true}); }
};
