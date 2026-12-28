const message='Проверьте описание Graphviz. Нужен граф DOT без внешних изображений до 1 МБ.';
export async function svg(file,signal) {
  signal.throwIfAborted();
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  const text=await new Promise((resolve,reject)=>{
    const stop=()=>finish(null,signal.reason);
    const timer=setTimeout(()=>finish(null),15000);
    function finish(value,error) {
      worker.terminate();
      clearTimeout(timer);
      signal.removeEventListener('abort',stop);
      if (value) resolve(value); else reject(error||new Error(message));
    }
    signal.addEventListener('abort',stop,{once:true});
    worker.onmessage=e=>finish(e.data);
    worker.onerror=()=>finish(null);
    worker.postMessage(file);
  });
  const doc=new DOMParser().parseFromString(text.slice(text.indexOf('<svg')),'image/svg+xml');
  const root=doc.documentElement;
  if (root.localName!=='svg') throw new Error(message);
  const elements=new Set('svg g path ellipse polygon polyline circle rect text title tspan'.split(' '));
  const attrs=new Set(('xmlns width height viewBox transform x y cx cy rx ry r points d fill stroke opacity '+
    'stroke-width stroke-linecap stroke-linejoin stroke-dasharray fill-opacity stroke-opacity '+
    'text-anchor font-family font-size font-weight font-style text-decoration').split(' '));
  for (const el of [...doc.querySelectorAll('*')]) {
    if (el.localName==='a') { el.replaceWith(...el.childNodes);continue; }
    if (!elements.has(el.localName)||el.namespaceURI!=='http://www.w3.org/2000/svg') { el.remove();continue; }
    for (const {name,value} of [...el.attributes]) {
      if (!attrs.has(name)||/url\s*\(|\\|\/\*/i.test(value)) el.removeAttribute(name);
    }
  }
  return new Blob([new XMLSerializer().serializeToString(root)],{type:'image/svg+xml'});
}
