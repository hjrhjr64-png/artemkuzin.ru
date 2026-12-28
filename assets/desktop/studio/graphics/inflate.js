import {inflate} from './inflate-shape.js';
import {materials, makeShader} from './inflate-materials.js';
export {bindInflate, camera, inflateControls} from './inflate-panel.js';

const rgb = color => [1,3,5].map(i => parseInt(color.slice(i, i + 2), 16));

// Orthographic, software z-buffer so export also works without WebGL.
function project(mesh, settings, width, height, scale) {
  const {positions, normals, faces} = mesh;
  const yaw = settings.angle * Math.PI / 180, pitch = (settings.tilt || 0) * Math.PI / 180;
  const c = Math.cos(yaw), s = Math.sin(yaw), ct = Math.cos(pitch), st = Math.sin(pitch);
  const shade = makeShader(settings);
  const xy = new Float32Array(positions.length);
  const tint = new Uint8ClampedArray(positions.length);
  for (let i = 0; i < xy.length; i += 3) {
    // Turn about Y first, then tilt about the horizontal screen axis.
    const x = positions[i], y = positions[i+1], z = positions[i+2];
    const depth = z * c - x * s;
    xy[i] = width / 2 + scale * (x * c + z * s);
    xy[i+1] = height / 2 - scale * (y * ct - depth * st);
    xy[i+2] = y * st + depth * ct;
  }
  // Shade only vertices of front-facing triangles. A silhouette triangle
  // can include a vertex whose smoothed normal points away from the viewer.
  const shaded = new Uint8Array(positions.length / 3);
  function paint(i) {
    if (shaded[i/3]) return;
    shaded[i/3] = 1;
    const nx = normals[i] * c + normals[i+2] * s;
    const q = normals[i+2] * c - normals[i] * s;
    const ny = normals[i+1] * ct - q * st;
    const nz = normals[i+1] * st + q * ct;
    shade(tint, i, nx, ny, nz, positions[i], positions[i+1], positions[i+2]);
  }
  const pixels = new ImageData(width, height);
  const depth = new Float32Array(width * height).fill(-Infinity);
  const rgba = pixels.data;
  for (let t = 0; t < faces.length; t += 3) {
    const a = faces[t] * 3, b = faces[t+1] * 3, d = faces[t+2] * 3;
    const ax = xy[a], ay = xy[a+1];
    const bx = xy[b] - ax, by = xy[b+1] - ay, dx = xy[d] - ax, dy = xy[d+1] - ay;
    const det = bx * dy - dx * by;
    if (det >= 0) continue;
    paint(a); paint(b); paint(d);
    const x0 = Math.max(0, Math.ceil(ax + Math.min(0,bx,dx)));
    const x1 = Math.min(width - 1, Math.floor(ax + Math.max(0,bx,dx)));
    const y0 = Math.max(0, Math.ceil(ay + Math.min(0,by,dy)));
    const y1 = Math.min(height - 1, Math.floor(ay + Math.max(0,by,dy)));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const u = ((x - ax) * dy - (y - ay) * dx) / det;
        const v = ((y - ay) * bx - (x - ax) * by) / det;
        const w = 1 - u - v;
        if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
        const z = w * xy[a+2] + u * xy[b+2] + v * xy[d+2];
        const k = y * width + x;
        if (z <= depth[k]) continue;
        depth[k] = z;
        for (let j = 0; j < 3; j++) rgba[4*k+j] = w * tint[a+j] + u * tint[b+j] + v * tint[d+j];
        rgba[4*k+3] = 255;
      }
    }
  }
  return pixels;
}

function glb({positions, normals, faces, low, high}, settings) {
  // The node quaternion must match the two rotations in project (qX × qY).
  const a = settings.angle * Math.PI / 360, b = (settings.tilt || 0) * Math.PI / 360;
  const rotation = [Math.sin(b)*Math.cos(a), Math.cos(b)*Math.sin(a), Math.sin(b)*Math.sin(a), Math.cos(b)*Math.cos(a)];
  const linear = rgb(settings.color).map(x => x <= 10 ? x / 3294.6 : ((x / 255 + .055) / 1.055) ** 2.4);
  const {metallic:metallicFactor, roughness} = materials[settings.material];
  const roughnessFactor = Math.max(.04, Math.min(1, roughness + (70 - settings.shine) * .004));
  const size = positions.byteLength;
  const byteLength = 2 * size + faces.byteLength;
  const json = {
    asset:{version:'2.0'}, scene:0, scenes:[{nodes:[0]}],
    nodes:[{mesh:0, rotation}],
    meshes:[{primitives:[{attributes:{POSITION:0, NORMAL:1}, indices:2, material:0}]}],
    materials:[{name:settings.material, pbrMetallicRoughness:{baseColorFactor:[...linear,1], metallicFactor, roughnessFactor}}],
    buffers:[{byteLength}],
    bufferViews:[
      {buffer:0, byteLength:size, target:34962},
      {buffer:0, byteOffset:size, byteLength:size, target:34962},
      {buffer:0, byteOffset:2*size, byteLength:faces.byteLength, target:34963}
    ],
    accessors:[
      {bufferView:0, componentType:5126, count:positions.length/3, type:'VEC3', min:low, max:high},
      {bufferView:1, componentType:5126, count:normals.length/3, type:'VEC3'},
      {bufferView:2, componentType:5125, count:faces.length, type:'SCALAR'}
    ]
  };
  const raw = JSON.stringify(json);
  const padded = raw.padEnd(Math.ceil(raw.length / 4) * 4);
  const header = new Uint32Array([0x46546c67, 2, 28 + padded.length + byteLength, padded.length, 0x4e4f534a]);
  const bin = new Uint32Array([byteLength, 0x004e4942]);
  return new Blob([header, padded, bin, positions, normals, faces], {type:'model/gltf-binary'});
}

export function createInflate() {
  let key, mesh, rasterKey;
  const layer = document.createElement('canvas');
  function shape(settings) {
    const id = JSON.stringify([settings.text, settings.font, settings.weight, settings.tracking, settings.amount]);
    if (id !== key) {
      mesh = inflate(settings);
      key = id;
      rasterKey = null;
    }
    return mesh;
  }
  return {
    render(canvas, settings) {
      const {width, height} = canvas;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, width, height);
      if (!settings.transparent) {
        ctx.fillStyle = settings.background;
        ctx.fillRect(0, 0, width, height);
      }
      const geometry = shape(settings);
      if (!geometry) return false;
      // Preserve the text size as it turns. Only shrink when the projected
      // bounds (including thickness) would run into the canvas margins.
      const {angle, tilt=0, material, color, light=-35, shine, shadow=40} = settings;
      const yaw = angle * Math.PI / 180, pitch = tilt * Math.PI / 180;
      const [x,y,z] = geometry.high;
      const halfW = x * Math.cos(yaw) + z * Math.abs(Math.sin(yaw));
      const halfH = y * Math.cos(pitch) + (z * Math.cos(yaw) + x * Math.abs(Math.sin(yaw))) * Math.abs(Math.sin(pitch));
      const scale = Math.min(.436 * width / Math.max(x, halfW), .37 * height / Math.max(y, halfH));
      const w = Math.ceil(scale * halfW + 2) * 2, h = Math.ceil(scale * halfH + 2) * 2;
      const raster = [width, height, angle, tilt, material, color, light, shine].join('/');
      if (rasterKey !== raster) {
        layer.width = w * 1.5;
        layer.height = h * 1.5;
        layer.getContext('2d').putImageData(project(geometry, settings, layer.width, layer.height, scale * 1.5), 0, 0);
        rasterKey = raster;
      }
      ctx.save();
      if (!settings.transparent && shadow) {
        const direction = light * Math.PI / 180;
        ctx.shadowBlur = width * .022;
        ctx.shadowOffsetY = width * .026 * Math.cos(direction);
        ctx.shadowOffsetX = -width * .026 * Math.sin(direction);
        ctx.shadowColor = 'rgba(36,4,46,' + shadow * .006 + ')';
      }
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(layer, (width - w) / 2, (height - h) / 2, w, h);
      ctx.restore();
      return true;
    },
    model(settings) {
      const geometry = shape(settings);
      if (!geometry) throw new Error('Введите текст для модели');
      return glb(geometry, settings);
    }
  };
}
