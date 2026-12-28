// SPDX-License-Identifier: GPL-2.0-or-later
// Independent one-file command. Input and output are standard PBM P4 / JBG.
self.onmessage = async ({data:file})=>{
  try {
    if (!(file instanceof Blob) || file.size<8 || file.size>16777216) throw new Error();
    const response=await fetch(new URL('./pbm-jbig.wasm',import.meta.url));
    if (!response.ok) throw new Error();
    const {instance}=await WebAssembly.instantiate(await response.arrayBuffer(),{});
    const tool=instance.exports;
    const input=tool.input(file.size);
    if (!input) throw new Error();
    new Uint8Array(tool.memory.buffer,input,file.size).set(new Uint8Array(await file.arrayBuffer()));
    const length=tool.run();
    if (!length) throw new Error();
    const result=new Uint8Array(tool.memory.buffer,tool.result(),length);
    const type=result[0]===80?'image/x-portable-bitmap':'image/jbig';
    self.postMessage(new Blob([result],{type}));
  } catch { self.postMessage(null); }
};
