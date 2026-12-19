/* Optics and motion adapted from https://github.com/zanwei/glass-icon-reveal
MIT License

Copyright (c) 2026 Zanwei Guo

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

const VERTEX = `#version 300 es
void main() {
  vec2 position = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(position * 2.0 - 1.0, 0.0, 1.0);
}
`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uLogo;
uniform vec3 uBackground;
uniform float uResolution;
uniform float uTime;
out vec4 outColor;

float spring(float time, float response) {
  float phase = max(time, 0.0) * 6.283185 / response;
  return 1.0 - exp(-phase) * (1.0 + phase);
}

// The round droplet and the rounded tile share the same superellipse field.
float glassDistance(vec2 point, float radius, float exponent, out vec2 normal) {
  vec2 absolute = max(abs(point / radius), vec2(0.00001));
  float field = pow(pow(absolute.x, exponent) + pow(absolute.y, exponent), 1.0 / exponent);
  vec2 gradient = sign(point) * pow(absolute, vec2(exponent - 1.0))
    * pow(max(field, 0.00001), 1.0 - exponent);
  float slope = max(length(gradient), 0.00001);
  normal = gradient / slope;
  return (field - 1.0) * radius / slope;
}

// Snell's law on a rounded edge. The nearly flat centre leaves the mark straight.
float bend(float slope, float indexRatio) {
  float angle = asin(slope) - asin(slope * indexRatio);
  return tan(angle);
}

vec3 logoAt(vec2 point, float halfSize, float softness, vec3 ground) {
  vec2 uv = vec2(point.x, -point.y) / (2.0 * halfSize) + 0.5;
  vec4 color = texture(uLogo, uv, softness);
  float inside = step(max(abs(uv.x - 0.5), abs(uv.y - 0.5)), 0.5);
  return ground * (1.0 - color.a * inside) + color.rgb * inside;
}

float highlight(float distance, float centre, float width) {
  float delta = (distance - centre) / width;
  return exp(-delta * delta);
}

void main() {
  float time = uTime;
  vec2 point = (gl_FragCoord.xy / uResolution - 0.5) * 2.75;
  float pixel = 2.75 / uResolution;
  float grow = spring(time + 0.01, 0.42);
  float spread = spring(time - 0.21, 0.35);
  float zoom = spring(time, 0.80);
  float release = spring(time - 0.88, 0.61);
  float appear = smoothstep(0.0, 0.11, time);
  float drop = 1.0 - smoothstep(0.04, 0.98, spread);
  float glass = appear * (1.0 - smoothstep(0.36, 0.98, release));
  float bare = smoothstep(0.77, 1.06, time);
  float radius = mix(0.15, 0.99, grow) * (1.0 - 0.065 * release);
  float halfSize = mix(0.74, 0.87, 1.0 - release);
  float lensZoom = mix(2.2, 1.0, zoom);
  vec2 local = point - vec2(0.0, 0.15 * (1.0 - grow));
  vec2 normal;
  float distance = glassDistance(local, radius, mix(2.0, 4.9, spread), normal);
  float coverage = 1.0 - smoothstep(-pixel, pixel, distance);
  vec3 ground = uBackground;
  vec3 clearLogo = logoAt(point, halfSize, 0.0, ground);
  vec3 base = mix(ground, clearLogo, bare);

  float spill = max(distance, 0.0);
  float lightScene = step(0.5, dot(ground, vec3(0.2126, 0.7152, 0.0722)));
  float shadow = exp(-14.0 * spill * spill) * drop * smoothstep(0.5, 0.98, grow);
  float waveRadius = 0.91 + 0.68 * max(0.0, time - 0.22);
  float wave = highlight(length(local), waveRadius, 0.055) * smoothstep(0.19, 0.25, time)
    * exp(-6.0 * max(0.0, time - 0.24));
  base *= 1.0 - glass * (0.055 * shadow + 0.018 * wave);
  if (coverage * glass > 0.0001) {
    float depth = max(-distance, 0.0);
    float band = mix(0.16, 0.66, drop) * radius * (1.0 - 0.62 * release);
    float edge = 1.0 - smoothstep(0.0, band, depth);
    float slope = min(edge * 0.99, 0.99);
    float corner = abs(normal.x * normal.y) * 2.0;
    float opticalDepth = (0.32 + 0.29 * corner * spread + 0.22 * drop) * (1.0 - 0.52 * release);
    vec2 logoPoint = mix(point, local, drop) / lensZoom + vec2(0.12, -0.15) * drop;
    float softness = drop * (1.8 + edge);
    vec2 ray = normal * opticalDepth;
    float red = logoAt(logoPoint - ray * bend(slope, 0.63), halfSize, softness, ground).r;
    float green = logoAt(logoPoint - ray * bend(slope, 0.67), halfSize, softness, ground).g;
    float blue = logoAt(logoPoint - ray * bend(slope, 0.73), halfSize, softness, ground).b;
    vec3 refracted = vec3(red, green, blue);
    float incidence = dot(normal, normalize(vec2(-0.55, 0.83)));
    float reflection = 0.42 + 0.58 * pow(abs(incidence), 2.0);
    float rim = highlight(depth, pixel * 1.2, 0.018 + 0.029 * drop);
    float lip = highlight(depth, band * 0.55, 0.019) * (1.0 - drop);
    float frost = 0.2 * drop * (1.0 - smoothstep(0.38, 0.98, grow));
    float glow = frost + edge * reflection * mix(0.25, 0.32, lightScene)
      + rim * mix(0.29, 0.21, lightScene) + 0.08 * lip;
    vec3 reflectedLight = mix(vec3(0.79, 0.83, 0.94), vec3(1.0), lightScene);
    vec3 material = mix(refracted, reflectedLight, clamp(glow, 0.0, 0.75));
    base = mix(base, material, coverage * glass);
  }
  outColor = vec4(base, 1.0);
}
`;

function buildProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const shaderLogs = gl.getAttachedShaders(program).map(shader => gl.getShaderInfoLog(shader));
    throw new Error([gl.getProgramInfoLog(program), ...shaderLogs].filter(Boolean).join('\n'));
  }
  gl.useProgram(program);
  return program;
}

export async function play(canvas, logo, background, signal) {
  if (signal.aborted) return;
  await logo.decode();
  if (signal.aborted) return;

  // Keep the CSS fallback when the browser flags a slow graphics path.
  const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true, alpha: false, antialias: false });
  if (!gl) return;
  let frame;
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }, { once: true });

  const side = Math.min(480, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 1.5)));
  canvas.width = canvas.height = side;
  gl.viewport(0, 0, side, side);
  const program = buildProgram(gl);
  const uniform = name => gl.getUniformLocation(program, name);
  const channels = background.slice(1).match(/.{2}/g).map(channel => parseInt(channel, 16) / 255);
  gl.uniform3fv(uniform('uBackground'), channels);
  gl.uniform1f(uniform('uResolution'), side);
  gl.uniform1i(uniform('uLogo'), 0);
  const timeUniform = uniform('uTime');

  const logoTexture = document.createElement('canvas');
  logoTexture.width = logoTexture.height = 384;
  logoTexture.getContext('2d').drawImage(logo, 0, 0, logoTexture.width, logoTexture.height);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, logoTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.generateMipmap(gl.TEXTURE_2D);

  const intro = canvas.closest('.desktop-intro');
  return new Promise(resolve => {
    canvas.addEventListener('webglcontextlost', () => {
      cancelAnimationFrame(frame);
      intro.removeAttribute('data-glass');
      resolve();
    }, { once: true, signal });
    signal.addEventListener('abort', () => resolve(), { once: true });

    let startedAt;
    function draw(now) {
      startedAt ??= now;
      const elapsed = (now - startedAt) / 1000;
      gl.uniform1f(timeUniform, Math.min(elapsed, 1.4));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (elapsed === 0) intro.setAttribute('data-glass', '');
      if (elapsed < 1.4) frame = requestAnimationFrame(draw);
      else {
        intro.removeAttribute('data-glass');
        resolve();
      }
    }
    frame = requestAnimationFrame(draw);
  });
}
