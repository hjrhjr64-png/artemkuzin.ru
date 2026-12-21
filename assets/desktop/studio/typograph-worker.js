// One Textom instance per open window. No user text leaves the worker's tab.
const engine = fetch(new URL('./textom.wasm', import.meta.url)).then(async response => {
  if (!response.ok) throw new Error('Textom ' + response.status);
  const {instance} = await WebAssembly.instantiate(await response.arrayBuffer());
  return instance.exports;
});
const encoder = new TextEncoder();
const decoder = new TextDecoder();
self.onmessage = async ({data}) => {
  try {
    const wasm = await engine;
    const bytes = encoder.encode(JSON.stringify(data));
    const input = wasm.reserve(bytes.length);
    new Uint8Array(wasm.memory.buffer, input, bytes.length).set(bytes);
    const length = wasm.process();
    // Calls can grow the memory, invalidating all earlier views.
    const result = decoder.decode(new Uint8Array(wasm.memory.buffer, wasm.output(), length));
    self.postMessage({op:data.op, revision:data.revision, ...JSON.parse(result)});
  } catch {
    self.postMessage({failure:true});
  }
};
