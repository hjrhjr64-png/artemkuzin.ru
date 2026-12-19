// A map of surface normals. The compositor supplies the pixels behind the lens.
const bend = Float32Array.from({length:257}, (_, i) => {
  const angle = Math.asin(i / 256 * .98);
  return Math.tan(angle - Math.asin(Math.sin(angle) / 1.5));
});

export function displacementMap(width, height, radius, depth) {
  const canvas = document.createElement('canvas');
  const step = width * height > 100000 ? 3 : 1.5;
  canvas.width = Math.max(1, Math.round(width / step));
  canvas.height = Math.max(1, Math.round(height / step));
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  const map = ctx.createImageData(canvas.width, canvas.height);
  const rim = Math.min(radius, depth);

  for (let y = 0; y < canvas.height; y++) {
    const py = (y + .5) * height / canvas.height - height / 2;
    const qy = Math.abs(py) - height / 2 + radius;
    for (let x = 0; x < canvas.width; x++) {
      const px = (x + .5) * width / canvas.width - width / 2;
      const qx = Math.abs(px) - width / 2 + radius;
      const i = (y * canvas.width + x) * 4;
      map.data[i + 3] = 255;
      // The centre of the pane has no displacement. Only the rim needs normals.
      if (qx <= 0 && qy <= 0) {
        map.data[i] = map.data[i + 1] = 128;
        continue;
      }
      const ax = Math.max(0, qx), ay = Math.max(0, qy);
      const corner = Math.hypot(ax, ay);
      const distance = radius - corner - Math.min(Math.max(qx, qy), 0);
      const amount = distance >= 0 && distance < rim ? bend[Math.round(256 * (1 - distance / rim))] : 0;
      const nx = corner ? ax / corner : Number(qx >= qy);
      const ny = corner ? ay / corner : Number(qy > qx);
      map.data[i] = 128 + Math.round(120 * amount * nx * Math.sign(px));
      map.data[i + 1] = 128 + Math.round(120 * amount * ny * Math.sign(py));
    }
  }
  ctx.putImageData(map, 0, 0);
  return canvas.toDataURL();
}
