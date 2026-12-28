// Feed one chunk at a time. Already encoded images and media need no second compression.
import {Zip, ZipPassThrough} from './fflate.js';

export function uniqueName(used, original) {
  const clean = original.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '_');
  const dot = clean.lastIndexOf('.');
  const stem = dot > 0 ? clean.slice(0, dot) : clean;
  const ext = clean.slice(stem.length);
  let name = clean;
  for (let n=2; used.has(name.toLowerCase()); n++) name = stem + ' (' + n + ')' + ext;
  used.add(name.toLowerCase());
  return name;
}

export async function zip(entries, signal) {
  // Standard ZIP uses 32-bit offsets and 16-bit entry counts. Never truncate them.
  const encoder = new TextEncoder();
  const used = new Set(), parts = [];
  let size = 22;
  const files = entries.map(({name,blob})=>{
    const safeName = uniqueName(used,name);
    size += blob.size + 92 + 2 * encoder.encode(safeName).length;
    return {name:safeName,blob};
  });
  if (files.length >= 65535 || size >= 0xffffffff) {
    throw new Error('Для обычного ZIP нужно меньше 4 ГБ и 65 535 файлов. Скачайте результаты частями.');
  }
  const archive = new Zip((error, chunk) => {
    if (error) throw error;
    parts.push(chunk);
  });
  const step = 1024 * 1024;
  for (const {name, blob} of files) {
    const file = new ZipPassThrough(name);
    archive.add(file);
    for (let offset=0; offset<blob.size; offset+=step) {
      signal?.throwIfAborted();
      file.push(new Uint8Array(await blob.slice(offset,offset+step).arrayBuffer()));
    }
    file.push(new Uint8Array(0), true);
  }
  archive.end();
  return new Blob(parts, {type:'application/zip'});
}
