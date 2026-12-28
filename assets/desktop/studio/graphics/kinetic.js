export const kineticModes = {
  wave:'Волна', stretch:'Растяжение', scatter:'Разлёт', twist:'Скручивание', echo:'Эхо',
  orbit:'Орбита', fold:'Гармошка', bounce:'Пружина', shift:'Сдвиг', flip:'Табло',
  dots:'Растр', lens:'Линза', shutters:'Жалюзи'
};

const tau = 2 * Math.PI;
const segmenter = typeof Intl.Segmenter === 'function' && new Intl.Segmenter('ru');
const clamp = x => Math.min(1, Math.max(0, x));

// Bake the ink once per design. Measure the ink rather than its advance so
// the outer edge, including accents and flourishes, stays inside the mask.
function compose(context, text, color, mode, w, h, metrics) {
  const font = context.font;
  const left = metrics.actualBoundingBoxLeft, top = metrics.actualBoundingBoxAscent;
  const width = Math.max(1, left + metrics.actualBoundingBoxRight);
  const height = Math.max(1, top + metrics.actualBoundingBoxDescent);
  const aspect = width / height;
  const lineWidth = Math.max(1, Math.round(Math.min(w * .92, h * 1.18 * Math.max(.56, aspect))));
  const lineHeight = Math.max(1, Math.round(h * Math.min(.61, .22 + 1.32 / aspect)));

  function sheet(cols, rows) {
    const canvas = document.createElement('canvas');
    canvas.width = cols;
    canvas.height = rows;
    const ctx = canvas.getContext('2d');
    ctx.font = font;
    if ('letterSpacing' in ctx) ctx.letterSpacing = context.letterSpacing;
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.lineJoin = 'round';
    return ctx;
  }
  function print(ctx, y, size, outline, repeats = 1) {
    ctx.save();
    ctx.translate(ctx.canvas.width / (2 * repeats), y);
    const advance = width + Math.max(width * .022, repeats === 1 ? 18 : 28);
    ctx.scale(ctx.canvas.width / (advance * repeats), size / (height + 16));
    const x = left - width / 2, baseline = top - height / 2;
    for (let i = 0; i < repeats; i++) {
      if (outline) {
        // Variable glyphs can contain overlapping paths. Keep only the
        // outside of the contour so internal construction lines disappear.
        ctx.globalCompositeOperation = 'source-over';
        ctx.lineWidth = Math.min(7, height * .05);
        ctx.strokeText(text, x + i * advance, baseline);
        ctx.globalCompositeOperation = 'destination-out';
      }
      ctx.fillText(text, x + i * advance, baseline);
    }
    ctx.restore();
  }

  if (['stretch', 'orbit', 'bounce', 'flip'].includes(mode)) {
    const chars = segmenter ? [...segmenter.segment(text)].map(g => g.segment) : [...text];
    const glyphs = chars.map(char => {
      const m = context.measureText(char);
      const ink = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
      return {char, x:m.actualBoundingBoxLeft - ink / 2, advance:Math.max(m.width, ink + 9)};
    });
    const span = glyphs.reduce((sum, g) => sum + g.advance, 0);
    function letter(ctx, g, x, y, cw, ch) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(cw / g.advance, ch / height);
      ctx.fillText(g.char, g.x, top - height / 2);
      ctx.restore();
    }
    if (mode === 'orbit') {
      const centre = sheet(lineWidth, lineHeight);
      print(centre, lineHeight / 2, lineHeight, false);
      const n = Math.max(1, Math.ceil(12 / glyphs.length));
      const arc = tau / n, gap = Math.min(.13, arc * .25);
      return (ctx, t, a) => {
        ctx.translate(w / 2, h / 2);
        ctx.scale(w, h);
        ctx.fillStyle = color;
        const size = .48 + a * .04 * Math.cos(2 * t);
        const sizeY = Math.min(.22, size * w / h / aspect * 1.15);
        ctx.drawImage(centre.canvas, -size / 2, -sizeY / 2, size, sizeY);
        for (let i = 0; i < n; ++i) {
          let angle = i * arc + a * (1.3 * Math.sin(t) + .17 * Math.sin(2 * t));
          ctx.beginPath();
          ctx.arc(.36 * Math.sin(angle), -.36 * Math.cos(angle), .012, 0, tau);
          ctx.fill();
          angle += gap / 2;
          for (const g of glyphs) {
            const step = (arc - gap) * g.advance / span;
            const direction = angle + step / 2;
            const lift = a * .018 * Math.sin(direction * 3 - 2 * t);
            ctx.save();
            ctx.rotate(direction);
            letter(ctx, g, 0, -.355 - lift, Math.min(.21, step * .289), .144 + lift);
            ctx.restore();
            angle += step;
          }
        }
      };
    }
    if (mode === 'bounce' || mode === 'flip') {
      return (ctx, t, a) => {
        const rows = mode === 'flip' ? 4 : 1;
        ctx.fillStyle = color;
        for (let j = 0; j < rows; j++) {
          let x = (w - lineWidth) / 2;
          glyphs.forEach((g, i) => {
            const slot = lineWidth * g.advance / span;
            const angle = t - i * tau / glyphs.length;
            if (mode === 'flip') {
              const sweep = t + j * tau / rows - i * .98 / glyphs.length;
              const turn = 1 - a * (1 - Math.cos(sweep));
              const ch = h * .194 * Math.abs(turn);
              if (ch > .3) letter(ctx, g, x + slot / 2, h * (.17 + j * .22), slot, ch);
            } else {
              const lift = a * Math.max(0, Math.sin(angle));
              const squash = a * (1 - Math.abs(Math.sin(angle))) ** 5;
              const size = Math.min(h * .42, lineHeight) * (1 - .34 * squash);
              const floor = h / 2 + Math.min(h * .42, lineHeight) / 2 + h * (.22 * a - .44 * lift);
              letter(ctx, g, x + slot / 2, floor - size / 2, slot, size);
            }
            x += slot;
          });
        }
      };
    }
    return (ctx, t, a) => {
      const count = glyphs.length;
      let total = 0;
      glyphs.forEach((g, i) => {
        const angle = t - i * tau / count;
        g.w = g.advance * (1 + a * .80 * Math.cos(angle));
        g.h = lineHeight * (1 + a * .46 * Math.sin(angle));
        total += g.w;
      });
      const extent = lineWidth * (1 - (count === 1 ? .35 * a * (1 - Math.cos(t)) : 0));
      let x = (w - extent) / 2;
      ctx.fillStyle = color;
      for (const g of glyphs) {
        const slot = extent * g.w / total;
        letter(ctx, g, x + slot / 2, h / 2, slot, g.h);
        x += slot;
      }
    };
  }

  if (mode === 'scatter') {
    const imprint = sheet(lineWidth, lineHeight);
    const {canvas} = imprint;
    print(imprint, lineHeight / 2, lineHeight, false);
    const x0 = Math.round((w - lineWidth) / 2), y0 = Math.round((h - lineHeight) / 2);
    // Reflect distant targets into the safe area instead of cutting pieces off.
    function reflect(target, length) {
      const m = .05 * length;
      if (target < m) return 2 * m - target;
      if (target > length - m) return 2 * (length - m) - target;
      return target;
    }
    const tiles = [];
    let seed = 127;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const step = Math.max(1, Math.round(w / 40));
    for (let y = 0; y < lineHeight; y += step) {
      for (let x = 0; x < lineWidth; x += step) {
        const dx = x / lineWidth - .5, dy = y / lineHeight - .5;
        tiles.push({x, y, width:Math.min(step, lineWidth - x), height:Math.min(step, lineHeight - y),
          speed:random(), angle:(random() - .5) * tau,
          vx:w * (.36 * dx - .30 * dy + .55 * (random() - .5)),
          vy:h * (.33 * dx + .56 * dy + .55 * (random() - .5))});
      }
    }
    return (ctx, t, a) => {
      const pulse = (1 - Math.cos(t)) / 2;
      if (!a || pulse < .02) return ctx.drawImage(canvas, x0, y0);
      for (const tile of tiles) {
        const {x, y, width, height, speed} = tile;
        const p = a * clamp((pulse - .02 - .42 * speed) / .56) ** 2 * (1 - .75 * speed);
        ctx.save();
        const cx = x0 + x + width / 2, cy = y0 + y + height / 2;
        ctx.translate(cx + p * (reflect(cx + tile.vx, w) - cx),
          cy + p * (reflect(cy + tile.vy, h) - cy));
        ctx.rotate(p * tile.angle);
        ctx.scale(1 - .54 * p, 1 - .54 * p);
        ctx.drawImage(canvas, x, y, width, height, -width / 2, -height / 2, width, height);
        ctx.restore();
      }
    };
  }

  if (mode === 'dots') {
    // Capture coverage on the dot grid only once, including thin strokes.
    const cols = Math.max(48, Math.min(196, Math.ceil(37 * Math.sqrt(aspect))));
    const cell = lineWidth / cols, rows = Math.max(1, Math.round(lineHeight / cell));
    const grid = sheet(cols, rows);
    print(grid, rows / 2, rows, false);
    const pixels = grid.getImageData(0, 0, cols, rows).data, dots = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const alpha = pixels[(y * cols + x) * 4 + 3];
      if (!alpha) continue;
      const dx = (x + .5 - cols / 2) * cell, dy = (y + .5 - rows / 2) * cell;
      dots.push({x:w / 2 + dx, y:h / 2 + dy, r:cell * .51 * Math.sqrt(alpha / 255),
        angle:tau * 2.8 * Math.hypot(dx, dy) / lineWidth});
    }
    return (ctx, t, a) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const dot of dots) {
        const radius = dot.r * (1 - a * (.32 + .55 * Math.cos(dot.angle - t)));
        ctx.moveTo(dot.x + radius, dot.y);
        ctx.arc(dot.x, dot.y, radius, 0, tau);
      }
      ctx.fill();
    };
  }

  if (['fold', 'shift', 'lens', 'shutters'].includes(mode)) {
    const imprint = sheet(lineWidth, lineHeight);
    print(imprint, lineHeight / 2, lineHeight, false);
    const {canvas} = imprint;
    const x0 = Math.round((w - lineWidth) / 2), y0 = Math.round((h - lineHeight) / 2);
    if (mode === 'fold') {
      // Both sides of a crease share the same hinge coordinate.
      const count = 8;
      return (ctx, t, a) => {
        const hinge = i => .135 * h * a * (i % 2 ? -1 : 1) * Math.cos(t - i * .45);
        const edge = i => Math.round(i * lineWidth / count);
        for (let i = 0; i < count; i++) {
          const x = edge(i), width = edge(i + 1) - x, y = hinge(i);
          const slope = (hinge(i + 1) - y) / width;
          ctx.save();
          ctx.transform(1, slope, 0, 1, x0 + x, y0 + y);
          ctx.globalAlpha = 1 - .38 * clamp(slope);
          ctx.drawImage(canvas, x, 0, width, lineHeight, 0, 0, width, lineHeight);
          ctx.restore();
        }
      };
    }

    if (mode === 'shift') {
      const cuts = [0,.16,.18,.35,.42,.49,.51,.71,.75,.80,1].map(y => Math.round(y * lineHeight));
      return (ctx, t, a) => {
        const pulse = a * (.5 - .5 * Math.cos(2 * t));
        const width = lineWidth * (1 - .25 * pulse);
        for (let i = 1; i < cuts.length; ++i) {
          const y = cuts[i - 1], ch = cuts[i] - y;
          const dx = .115 * w * pulse * Math.sin(i * 2.7 + 3 * t);
          ctx.drawImage(canvas, 0, y, lineWidth, ch, (w - width) / 2 + dx, y0 + y, width, ch);
        }
      };
    }

    if (mode === 'lens') {
      return (ctx, t, a) => {
        const centre = .5 + .31 * Math.sin(t);
        const bell = d => Math.exp(-32 * d * d);
        const map = u => u - .78 * a * (u - centre) * bell(u - centre);
        const start = map(0), scale = lineWidth / (map(1) - start);
        for (let x = 0; x < lineWidth; x++) {
          const u = x / lineWidth, sx = Math.min(lineWidth - 1, (map(u) - start) * scale);
          const size = lineHeight * (1 + a * (.55 * bell(u - centre) - .12));
          ctx.drawImage(canvas, sx, 0, 1, lineHeight, x0 + x, (h - size) / 2, 1, size);
        }
      };
    }

    const outline = sheet(lineWidth, lineHeight);
    print(outline, lineHeight / 2, lineHeight, true);
    return (ctx, t, a) => {
      ctx.drawImage(outline.canvas, x0, y0);
      // A single diagonal mask sweeps the solid ink across the open letters.
      ctx.beginPath();
      const step = w / 10, skew = .18 * w;
      for (let i = -3; i < 13; i++) {
        const x = step * (i + 1.4 * a * Math.sin(t));
        const size = step * (.51 + .45 * a * Math.sin(i * .6 + 2 * t));
        ctx.moveTo(x, 0);
        ctx.lineTo(x + size, 0);
        ctx.lineTo(x + size + skew, h);
        ctx.lineTo(x + skew, h);
        ctx.closePath();
      }
      ctx.clip();
      ctx.drawImage(canvas, x0, y0);
    };
  }

  if (mode === 'echo') {
    const filled = sheet(lineWidth, lineHeight), edge = sheet(lineWidth, lineHeight);
    print(filled, lineHeight / 2, lineHeight, false);
    print(edge, lineHeight / 2, lineHeight, true);
    return (ctx, t, a) => {
      const spread = a * (.5 + .5 * Math.cos(t * 2));
      for (let i = 10; i >= 0; --i) {
        const u = i / 10;
        const scale = 1 - .38 * spread * u;
        const ox = w * spread * (.015 - .16 * u) * Math.sin(t - u * .8);
        const oy = h * spread * (.12 - .365 * u) * Math.cos(t - u * .8);
        ctx.globalAlpha = i ? spread * (.98 - .82 * u) : 1;
        ctx.drawImage(i ? edge.canvas : filled.canvas,
          w / 2 + ox - lineWidth * scale / 2, h / 2 + oy - lineHeight * scale / 2,
          lineWidth * scale, lineHeight * scale);
      }
    };
  }

  if (mode === 'twist') {
    const ribbon = sheet(lineWidth, Math.round(h * .88));
    const row = ribbon.canvas.height / 3;
    for (let i = 0; i < 3; i++) print(ribbon, (i + .5) * row, row * .96, i !== 1);
    return (ctx, t, a) => {
      const {canvas} = ribbon, y0 = Math.round((h - canvas.height) / 2);
      for (let y = 0; y < canvas.height; y++) {
        const angle = (y / canvas.height - .5) * tau - t;
        const fold = .5 - .5 * Math.cos(angle);
        const size = lineWidth * (1 - .88 * a * fold);
        const shift = .36 * a * lineWidth * fold * Math.sin(angle + t * 2);
        ctx.drawImage(canvas, 0, y, lineWidth, 1, (w - size) / 2 + shift, y0 + y, size, 1);
      }
    };
  }

  const pitch = Math.max(1, Math.round(h * .18));
  const repeats = aspect < 1.6 ? 4 : aspect < 2.8 ? 2 : 1;
  const waves = sheet(lineWidth, pitch * 5);
  for (let i = 0; i < 5; ++i) print(waves, (i + .5) * pitch, pitch, i % 2 === 1, repeats);
  return (ctx, t, a) => {
    const {canvas} = waves, x0 = Math.round((w - lineWidth) / 2);
    for (let x = 0; x < lineWidth; x++) {
      const angle = x / lineWidth * tau - t;
      const wave = .81 * Math.sin(angle) + .19 * Math.sin(angle * 2 + t);
      const shift = .12 * h * a * wave;
      // Compress all five lines together at crests and troughs.
      const size = .90 * h * (1 - a * (.12 + .17 * wave * wave));
      ctx.drawImage(canvas, x, 0, 1, canvas.height, x0 + x, (h - size) / 2 + shift, 1, size);
    }
  };
}

export function createKinetic() {
  let cached, draw;
  return {render(canvas, settings, phase) {
    const {width:w, height:h} = canvas;
    if (!w || !h) return;
    const ctx = canvas.getContext('2d', {willReadFrequently:false});
    const {text, font, color, background, transparent, mode, amount} = settings;
    ctx.save();
    ctx.resetTransform();
    ctx.clearRect(0, 0, w, h);
    if (!transparent) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, w, h);
    }
    if (text.trim()) {
      ctx.font = (settings.weight || 900) + ' 180px ' + font;
      if ('letterSpacing' in ctx && ['wave', 'twist', 'echo', 'shutters'].includes(mode)) {
        ctx.letterSpacing = '8px';
      }
      const metrics = ctx.measureText(text);
      const key = JSON.stringify([w, h, text, ctx.font, color, mode, metrics.width, metrics.actualBoundingBoxAscent]);
      if (key !== cached) {
        draw = compose(ctx, text, color, mode, w, h, metrics);
        cached = key;
      }
      draw(ctx, tau * (phase - Math.floor(phase)), clamp(amount / 100));
    }
    ctx.restore();
  }};
}
