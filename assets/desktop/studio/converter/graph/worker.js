import {instance} from './viz.js';
self.onmessage=async({data:file})=>{
  try {
    const source=await file.text();
    if (file.size>1048576 || /(?:^|[\s[,;])(?:image|shapefile|imagepath)\s*=|<\s*img\b/i.test(source)) throw new Error();
    const engine=await instance();
    const text=engine.renderString(source,{format:'svg',engine:'dot'});
    if (text.length>8388608) throw new Error();
    self.postMessage(text);
  } catch { self.postMessage(null); }
};
