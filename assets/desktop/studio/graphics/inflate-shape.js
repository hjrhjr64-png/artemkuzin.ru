// Balloon letters. The preview and the GLB share one two-sided pressure surface.
function blur(values, width, radius) {
  const height = values.length / width;
  const temp = new Float32Array(values.length);
  function pass(src, dst, size, stride, count, step) {
    for (let j = 0; j < count; j++) {
      const row = j * step;
      let sum = 0;
      for (let i = -radius; i < size; i++) {
        if (i + radius < size) sum += src[row + (i + radius) * stride];
        if (i > radius) sum -= src[row + (i - radius - 1) * stride];
        if (i >= 0) dst[row + i * stride] = sum / (2 * radius + 1);
      }
    }
  }
  for (let i = 0; i < 3; i++) {
    pass(values, temp, width, 1, height, width);
    pass(temp, values, height, width, width, 1);
  }
}

// Flood-fill the exterior before thickening. Interior counters in heavy
// fonts (А, В, Р) should not disappear as the balloon expands.
function counters(image, w) {
  const values = new Float32Array(image.length);
  const stack = new Uint32Array(values.length);
  for (let i = 0; i < values.length; i++) values[i] = 1 - image[i];
  let length = 0;
  function add(i) {
    if (values[i] > .5) {
      values[i] = 0;
      stack[length++] = i;
    }
  }
  add(0);
  while (length) {
    const i = stack[--length];
    add(i - 1); add(i + 1); add(i - w); add(i + w);
  }
  for (let i = 0; i < values.length; i++) if (values[i] <= .5) values[i] = 0;
  return values;
}

// Extract bands of ink before offsetting the outlines. Adjacent diacritics
// often have just a few pixels of air between them at the heaviest weights.
function bands(values, start, end, gap) {
  const spans = [];
  for (let i = start; i < end;) {
    if (values[i] < .3) { i++; continue; }
    const a = i;
    while (i < end && values[i] >= .3) i++;
    spans.push({a, b:i, shift:0});
  }
  if (!spans.length) return spans;
  let main = 0;
  for (let i = 1; i < spans.length; i++) {
    if (spans[i].b - spans[i].a > spans[main].b - spans[main].a) main = i;
  }
  // Move only detached parts. The letter body stays on its baseline.
  for (const direction of [-1, 1]) {
    for (let i = main + direction; spans[i]; i += direction) {
      const prev = spans[i - direction], curr = spans[i];
      const distance = direction < 0 ? prev.a - curr.b : curr.a - prev.b;
      curr.shift = prev.shift + direction * Math.max(0, gap - distance);
    }
  }
  return spans;
}

function separate(ink, w, cuts, gap) {
  const h = ink.length / w;
  const result = new Float32Array(ink.length);
  const rows = new Float32Array(h), cols = new Float32Array(w);
  let start = 0;
  for (const end of cuts) {
    rows.fill(0);
    for (let y = 0; y < h; y++) {
      for (let x = start; x < end; x++) rows[y] = Math.max(rows[y], ink[y*w+x]);
    }
    const lines = bands(rows, 0, h, gap);
    for (const {a,b,shift} of lines) {
      cols.fill(0, start, end);
      for (let y = a; y < b; y++) {
        for (let x = start; x < end; x++) cols[x] = Math.max(cols[x], ink[y*w+x]);
      }
      const parts = bands(cols, start, end, gap);
      // Centre a pair of dots above its original letter.
      const centre = Math.round((parts[0].shift + parts.at(-1).shift) / 2);
      for (const part of parts) {
        const move = shift * w + part.shift - centre;
        for (let y = a; y < b; y++) {
          const left = y*w + part.a, right = y*w + part.b;
          for (let i = left; i < right; i++) result[i+move] = ink[i];
        }
      }
    }
    start = end;
  }
  return result;
}

// Two chamfer sweeps grow every stroke by the same radius. A soft contour
// rounds corners before solving the pressure field on the final silhouette.
function expand(mask, w, radius) {
  for (let i = 0; i < mask.length; i++) mask[i] = mask[i] ? .5 - mask[i] : 1000;
  for (let i = w+1; i < mask.length-w-1; i++) {
    mask[i] = Math.min(mask[i], 1+Math.min(mask[i-1],mask[i-w]),
      Math.SQRT2+Math.min(mask[i-w-1],mask[i-w+1]));
  }
  for (let i = mask.length-w-2; i > w; i--) {
    mask[i] = Math.min(mask[i], 1+Math.min(mask[i+1],mask[i+w]),
      Math.SQRT2+Math.min(mask[i+w+1],mask[i+w-1]));
  }
  for (let i = 0; i < mask.length; i++) mask[i] = Math.min(1, Math.max(0, radius+.5-mask[i]));
}

// Euler characteristic (vertices - edges + squares) of the grid of
// positive samples. Thin hairlines can break if rounded as much as bold stems.
function topology(mask, w) {
  let total = 0;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] <= 0) continue;
    const right = mask[i+1] > 0, bottom = mask[i+w] > 0;
    total += 1 - right - bottom + (right && bottom && mask[i+w+1] > 0);
  }
  return total;
}

const segmenter = globalThis.Intl?.Segmenter && new Intl.Segmenter('ru');
function stencil({text, font, amount, weight=900, tracking=4}) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  ctx.font = weight + ' 256px ' + font;
  const word = text.trim().normalize('NFC');
  const chars = segmenter ? Array.from(segmenter.segment(word), g => g.segment) : Array.from(word);
  const gap = .145 + tracking / 100;
  let length = .2;
  const glyphs = chars.map(char => {
    const m = ctx.measureText(char);
    const x = length + m.actualBoundingBoxLeft / 256;
    const span = (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) / 256;
    length += (span || m.width / 256) + gap;
    return {char, x, end:length - gap/2};
  });
  const em = Math.max(1, Math.floor(Math.min(190, 2350 / length, 344 / Math.sqrt(length))));
  const w = canvas.width = Math.ceil((length + .2) * em);
  const h = canvas.height = Math.ceil(1.95 * em);
  ctx.font = weight + ' ' + em + 'px ' + font;
  for (const glyph of glyphs) ctx.fillText(glyph.char, glyph.x * em, em * 1.38);
  const image = ctx.getImageData(0, 0, w, h).data;
  const ink = new Float32Array(w*h);
  for (let i = 0; i < ink.length; i++) ink[i] = image[i*4+3] / 255;
  const radius = Math.max(1.4 - weight * .0012, em * (.002 + .035 * (1 - weight / 1060) ** 1.65 * amount / 100));
  const mask = separate(ink, w, glyphs.map(g => Math.round(g.end * em)), Math.ceil(radius*2 + .10*em));
  const holes = counters(mask, w);
  expand(mask, w, radius);
  const rounded = mask.slice();
  blur(rounded, w, Math.max(1, Math.round(em * (.008 + weight * .000045))));
  const soft = Math.min(.023 * em, .6 * radius + .006 * em);
  blur(mask, w, Math.max(1, Math.round(soft)));
  const threshold = weight < 350 ? .78 : .49;
  blur(holes, w, Math.max(1, Math.round(em * .000015 * weight)));
  for (let i = 0; i < mask.length; i++) {
    mask[i] = Math.min(mask[i] - .5, threshold - holes[i]);
    rounded[i] = Math.min(mask[i], rounded[i] - .455);
  }
  if (topology(mask, w) === topology(rounded, w)) mask.set(rounded);
  // Keep the pressure stencil closed even for oversized combining marks.
  mask.fill(-1, 0, w);
  mask.fill(-1, -w);
  for (let i = w; i < mask.length; i += w) mask[i-1] = mask[i] = -1;
  return {mask, w};
}

// Solve -Δ(z²) = 2 inside the silhouette with zero height at its outline.
// Fractional edge distances prevent staircase reflections on diagonal strokes.
function pressure(mask, w) {
  const z = new Float32Array(mask.length);
  const cells = new Uint32Array(mask.length);
  const weight = new Float32Array(mask.length);
  let count = 0, edges = 0, squares = 0;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] <= 0) continue;
    const edge = Math.min(0, mask[i - 1]) + Math.min(0, mask[i + 1]) +
      Math.min(0, mask[i - w]) + Math.min(0, mask[i + w]);
    weight[i] = 1 / (4 - edge / mask[i]);
    edges += (mask[i-1]<=0) + (mask[i+1]<=0) + (mask[i-w]<=0) + (mask[i+w]<=0);
    if (mask[i+1]>0 && mask[i+w]>0 && mask[i+w+1]>0) squares++;
    cells[count++] = i;
  }
  for (let step = 0; step < 92; step++) {
    for (let j = 0; j < count; j++) {
      const i = cells[j];
      const next = (2 + z[i - 1] + z[i + 1] + z[i - w] + z[i + w]) * weight[i];
      z[i] += (next - z[i]) * 1.87;
    }
  }
  return {z, count, edges, squares};
}

export function inflate(settings) {
  const {mask, w} = stencil(settings);
  const {z, count, edges, squares} = pressure(mask, w);
  if (!count) return null;
  const depth = .16 + (settings.amount / 100) ** .8 * 1.24;
  // Front and back vertex pairs meet at shared, single vertices on the seam.
  const inside = new Uint32Array(mask.length);
  const seam = new Uint32Array(mask.length * 2);
  const positions = new Float32Array(3 * (count * 2 + edges));
  const normals = new Float32Array(positions.length);
  // Each covered corner contributes one triangle per side, except that
  // a full square needs just two. Allocate the final buffers only once.
  const faces = new Uint32Array(6 * (count * 4 - squares * 2));
  let vertices = 0, indices = 0;
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  function vertex(x, y, height, dx, dy) {
    const j = vertices * 3;
    positions[j] = x;
    positions[j + 1] = -y;
    positions[j + 2] = height;
    const dz = height * 2 / (depth * depth);
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    normals[j] = -dx / length;
    normals[j + 1] = dy / length;
    normals[j + 2] = dz / length;
    for (let k = 0; k < 3; k++) {
      low[k] = Math.min(low[k], positions[j + k]);
      high[k] = Math.max(high[k], positions[j + k]);
    }
    return vertices++;
  }
  // Estimate the tangent outside the mask by continuing the edge slope.
  function slope(i, stride) {
    const a = i - stride, b = i + stride;
    const left = mask[a] > 0 ? z[a] : z[i] * mask[a] / mask[i];
    const right = mask[b] > 0 ? z[b] : z[i] * mask[b] / mask[i];
    return (right - left) * .5;
  }
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] <= 0) continue;
    const x = i % w, y = Math.floor(i / w), h = Math.sqrt(Math.max(.0001, z[i])) * depth;
    const dx = slope(i, 1), dy = slope(i, w);
    inside[i] = vertex(x, y, h, dx, dy);
    vertex(x, y, -h, dx, dy);
  }
  const boundary = vertices;
  function crossing(i, j) {
    const slot = Math.min(i, j) + (Math.abs(i - j) === 1 ? 0 : mask.length);
    if (!seam[slot]) {
      // Keep neighbouring crossings distinct after encoding float32 positions.
      const f = Math.max(.01, Math.min(.99, mask[i] / (mask[i] - mask[j])));
      const x = i % w + f * (j % w - i % w);
      const y = Math.floor(i / w) + f * (Math.floor(j / w) - Math.floor(i / w));
      const p = mask[i] > 0 ? i : j;
      const dx = slope(p, 1), dy = slope(p, w);
      seam[slot] = dx || dy ? vertex(x, y, 0, dx, dy)
        : vertex(x, y, 0, p % w - x, Math.floor(p / w) - y);
    }
    return seam[slot];
  }
  function triangle(a, b, c) {
    faces[indices++] = a;
    faces[indices++] = b;
    faces[indices++] = c;
    faces[indices++] = a < boundary ? a + 1 : a;
    faces[indices++] = c < boundary ? c + 1 : c;
    faces[indices++] = b < boundary ? b + 1 : b;
  }
  // March squares in counter-clockwise order. Keep diagonal islands separate.
  const corners = [0, w, w + 1, 1];
  for (let i = 0; i < mask.length - w - 1; i++) {
    const bits = (mask[i] > 0) | (mask[i+w] > 0) << 1 |
      (mask[i+w+1] > 0) << 2 | (mask[i+1] > 0) << 3;
    if (!bits) continue;
    if (bits === 15) {
      triangle(inside[i], inside[i+w], inside[i+w+1]);
      triangle(inside[i], inside[i+w+1], inside[i+1]);
    } else if (bits === 5 || bits === 10) {
      for (let k = bits === 5 ? 0 : 1; k < 4; k += 2) {
        const a = i + corners[k];
        triangle(inside[a], crossing(a, i + corners[(k+1)%4]), crossing(a, i + corners[(k+3)%4]));
      }
    } else {
      const polygon = [];
      for (let k = 0; k < 4; k++) {
        const a = i + corners[k], b = i + corners[(k+1)%4];
        if (mask[a] > 0) polygon.push(inside[a]);
        if ((mask[a] > 0) !== (mask[b] > 0)) polygon.push(crossing(a, b));
      }
      while (polygon[0] >= boundary) polygon.push(polygon.shift());
      for (let k = 2; k < polygon.length; k++) triangle(polygon[0], polygon[k-1], polygon[k]);
    }
  }
  const scale = 2 / Math.max(high[0]-low[0], high[1]-low[1]);
  for (let k = 0; k < 3; k++) {
    const center = (low[k] + high[k]) / 2;
    for (let i = k; i < vertices * 3; i += 3) positions[i] = (positions[i] - center) * scale;
    high[k] = (high[k] - center) * scale;
    low[k] = -high[k];
  }
  return {positions, normals, faces, low, high};
}
