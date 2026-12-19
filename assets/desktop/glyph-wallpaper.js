/* Glyph Background by Elliot Sutton, adapted for the portfolio desktop.
   https://animate-ui.com/r/backgrounds-glyph.json

MIT + Commons Clause License Condition

Copyright (c) 2025 Elliot Sutton

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, and distribute the Software as part of an application, website, or product, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

Commons Clause Restriction

You may use this Software, including for any commercial purpose, so long as you do not sell or redistribute the components themselves in their original form—whether alone or in a bundle.

No Warranty

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

// Compute the original glow, trail and wave field per cell. Only the atlas
// lookup and ink compositing have to run at the full display resolution.
const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const waveCount = 8;
const trailCount = 12;
const vertex = `#version 300 es
precision highp float;
uniform int columns;
uniform vec2 size, cell;
uniform float time, count, activity;
uniform vec4 waves[${waveCount * 2}], trail[${trailCount}];
flat out float character, glow, ripple;
out vec2 local;
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float smoothNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float outline(float kind, float angle, float phase) {
  if (kind < 0.5) return 1.0;
  if (kind < 1.5) {
    float s = sin(angle);
    float c = cos(angle);
    return (2.0 - 2.0 * s + s * sqrt(abs(c)) / (s + 1.4)) * 0.42;
  }
  return 1.0 + 0.14 * sin(3.0 * angle + phase) + 0.08 * sin(5.0 * angle - phase * 1.3);
}


void main() {
  vec2 index = vec2(gl_InstanceID % columns, gl_InstanceID / columns);
  vec2 point = (index + 0.5) * cell;
  local = vec2(gl_VertexID % 2, gl_VertexID / 2);
  vec2 clip = (index + local) * cell / size * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  float ring = 0.0;
  for (int i = 0; i < ${waveCount}; i++) {
    vec4 a = waves[i * 2];
    vec4 b = waves[i * 2 + 1];
    if (a.w <= 0.0) continue;
    vec2 v = point - a.xy;
    float angle = atan(-v.y, v.x);
    float shape = mix(1.0, outline(b.x, angle, b.z), b.y);
    shape *= 1.0 + 0.07 * sin(3.0 * angle + b.z + b.w) + 0.05 * sin(5.0 * angle - b.z * 1.7 - b.w * 1.3) + 0.03 * sin(9.0 * angle + b.w * 2.1);
    float d = length(v) - a.z * shape;
    float k = d > 0.0 ? d / 10.0 : d / 30.0;
    ring = max(ring, exp(-k * k) * a.w);
  }

  float hover = 0.0;
  for (int i = 0; i < ${trailCount}; i++) {
    vec4 t = trail[i];
    if (t.w <= 0.0) continue;
    vec2 v = point - t.xy;
    hover += t.w * exp(-dot(v, v) / (2.0 * t.z * t.z));
  }
  hover = min(hover, 1.0);

  mat2 turn = mat2(0.82, 0.57, -0.57, 0.82);
  vec2 q = turn * (point - vec2(-30.0, 12.0) * time);
  float blob = smoothNoise(vec2(q.x / 140.0, q.y / 80.0) + vec2(time * 0.04, 0.0)) * 0.62
    + smoothNoise(vec2(q.x / 62.0, q.y / 36.0) + vec2(3.7, time * 0.06)) * 0.38;
  float grain = smoothNoise(vec2(q.x / 30.0, q.y / 14.0) + vec2(time * 0.2, 7.3));
  float cloud = blob * (0.82 + 0.24 * grain);
  float mask = pow(smoothstep(0.47 - 0.2 * activity, 0.84, cloud), 2.6);

  float seed = hash(index);
  float epoch = floor(time * 0.08 * (0.4 + seed) + seed * 97.0);
  character = floor(hash(index + epoch * 0.137) * count);

  glow = clamp(0.018 + 0.43 * mask * (1.0 + 0.3 * activity) + 0.54 * hover, 0.0, 1.0);
  ripple = ring * 0.82;
}
`;

const fragment = `#version 300 es
precision highp float;
uniform sampler2D atlas;
uniform vec3 inkColor, waveColor;
uniform float count;
flat in float character, glow, ripple;
in vec2 local;
out vec4 result;
void main() {
  float ink = texture(atlas, vec2((character + local.x) / count, local.y)).a;
  float base = ink * glow;
  float wave = ink * ripple;
  result = vec4(inkColor * base * (1.0 - wave) + waveColor * wave, base + wave - base * wave);
}
`;

function createRenderer(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);

  // A fixed, high-resolution glyph atlas stays crisp when resizing or changing displays.
  const image = document.createElement('canvas');
  image.width = alphabet.length * 18;
  image.height = 32;
  const ctx = image.getContext('2d');
  ctx.font = '24px Menlo, Consolas, monospace';
  ctx.fillStyle = 'white';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  Array.from(alphabet).forEach((letter, i) => ctx.fillText(letter, (i + 0.5) * 18, 16));

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  const names = ['size', 'columns', 'cell', 'time', 'count', 'activity', 'waves[0]', 'trail[0]', 'inkColor', 'waveColor'];
  const u = Object.fromEntries(names.map(name => [name, gl.getUniformLocation(program, name)]));
  const cellWidth = 9, cellHeight = 16;
  gl.uniform2f(u.cell, cellWidth, cellHeight);
  gl.uniform1f(u.count, alphabet.length);
  let cells = 0;
  return {
    resize(width, height) {
      // Cap the full-screen framebuffer on high-density monitors.
      const scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3200000 / (width * height)));
      const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
      if (gl.canvas.width !== w) gl.canvas.width = w;
      if (gl.canvas.height !== h) gl.canvas.height = h;
      gl.viewport(0, 0, w, h);
      const columns = Math.ceil(width / cellWidth);
      cells = columns * Math.ceil(height / cellHeight);
      gl.uniform1i(u.columns, columns);
      gl.uniform2f(u.size, width, height);
    },
    palette(style) {
      for (const [token, uniform] of [['--glyph-ink', u.inkColor], ['--glyph-wave', u.waveColor]]) {
        const hex = style.getPropertyValue(token).trim().slice(1);
        gl.uniform3fv(uniform, hex.match(/../g).map(pair => parseInt(pair, 16) / 255));
      }
    },
    draw(time, activity, waves, trail) {
      gl.uniform1f(u.time, time);
      gl.uniform1f(u.activity, activity);
      gl.uniform4fv(u['waves[0]'], waves);
      gl.uniform4fv(u['trail[0]'], trail);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cells);
    },
  };
}

function mount(wallpaper, workspace) {
  const canvas = wallpaper.querySelector('canvas');
  // Keep the CSS fallback when the browser flags a slow graphics path.
  const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true, alpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const waveData = new Float32Array(waveCount * 8), trailData = new Float32Array(trailCount * 4);
  const waves = [], trail = [];
  let renderer, frame = 0, previous = 0, time = 0, activity = 0;

  function draw() {
    waveData.fill(0);
    trailData.fill(0);
    while (waves.length && time - waves[0].start > 4) waves.shift();
    while (trail.length && time - trail[0].start > 0.7) trail.shift();
    waves.forEach(({x, y, start, kind, phase, strength}, i) => {
      const age = time - start;
      if (age <= 0 || age >= 4) return;
      const radius = 560 * age / (1 + 0.66 * age);
      const fade = Math.min(1, age / 0.05, (4 - age) / 0.5) * Math.exp(-Math.max(0, age - 0.4) / 1.3);
      waveData.set([x, y, radius, fade * strength, kind, 0.12 + 0.5 * Math.min(1, age / 2.2), phase, age * 3], i * 8);
    });
    trail.forEach(({x, y, start}, i) => {
      const age = (time - start) / 0.7;
      trailData.set([x, y, 40 + 25 * age, 0.3 * (1 - age) ** 2], i * 4);
    });
    renderer.draw(time, activity, waveData, trailData);
  }

  const moving = document.getElementsByClassName('in-flight');
  function tick(now) {
    const elapsed = now - previous;
    const interactive = waves.length || trail.length;
    const interval = interactive ? 1000 / 60 : 1000 / 24;
    // Keep ripples and pointer trails live. Reuse the idle frame during a window flight.
    if (!interactive && moving.length) previous = now;
    else if (elapsed >= interval - 0.5) {
      previous = now;
      const dt = Math.min(elapsed / 1000, 0.12);
      time += dt;
      activity *= Math.exp(-dt / 0.9);
      draw();
    }
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(frame);
    if (!renderer || document.hidden) return;
    if (reduced.matches) {
      waves.length = trail.length = 0;
      activity = 0;
    }
    renderer.resize(canvas.clientWidth, canvas.clientHeight);
    renderer.palette(getComputedStyle(wallpaper));
    draw();
    wallpaper.dataset.renderer = 'webgl';
    previous = performance.now();
    if (!reduced.matches) frame = requestAnimationFrame(tick);
  }

  // The canvas never receives hit tests. Only bare desktop gestures add light.
  function bare(event) {
    return !reduced.matches && renderer && event.isPrimary &&
      (event.target === workspace || event.target.classList.contains('objects'));
  }
  workspace.addEventListener('pointermove', event => {
    if (!bare(event) || event.buttons || event.pointerType === 'touch') return;
    const x = event.clientX, y = event.clientY, last = trail[trail.length - 1];
    const distance = last ? Math.hypot(x - last.x, y - last.y) : 20;
    if (distance < 12) return;
    activity = Math.min(1, activity + distance / 500);
    if (trail.length === trailCount) trail.shift();
    trail.push({x, y, start:time});
  }, {passive:true});
  // Pointer capture during marquee selection retargets click to .workspace.
  // Check the travel so finishing a selection or a swipe cannot start a wave.
  let press;
  workspace.addEventListener('pointerdown', event => {
    if (event.isPrimary) press = bare(event) && event.button === 0 ? {x:event.clientX, y:event.clientY, id:event.pointerId} : null;
  }, {passive:true});
  workspace.addEventListener('pointercancel', () => { press = null; });
  workspace.addEventListener('pointerup', event => {
    const start = press;
    press = null;
    if (!start || start.id !== event.pointerId || !bare(event) || Math.hypot(event.clientX - start.x, event.clientY - start.y) >= 5) return;
    const kind = Math.random() < 0.5 ? 1 : 2, phase = Math.random() * Math.PI * 2;
    for (const [delay, strength] of [[0, 1], [0.3, 0.55]]) {
      if (waves.length === waveCount) waves.shift();
      waves.push({x:start.x, y:start.y, start:time + delay, kind, phase, strength});
    }
  }, {passive:true});

  function initialize() {
    renderer = createRenderer(gl);
    sync();
  }
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    renderer = null;
    delete wallpaper.dataset.renderer;
  });
  canvas.addEventListener('webglcontextrestored', initialize);
  new ResizeObserver(sync).observe(wallpaper);
  new MutationObserver(sync).observe(document.documentElement, {attributes:true, attributeFilter:['data-theme']});
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  initialize();
}

mount(document.querySelector('.wallpaper'), document.querySelector('.workspace'));
