// All coordinates are local to the Finder pane. Capture the old grid before
// refreshBins(), then use the real empty-state icon as the landing point.
const turn = Math.PI * 2;
const ease = t => t * t * (3 - 2 * t);
const active = new WeakMap();
const noop = () => {};

function capture(files) {
  // The compact table is inset. The overlay spans the whole pane, not the table.
  const pane = files.parentElement;
  const box = pane.getBoundingClientRect();
  const scale = pane.offsetWidth / box.width;
  const icons = [];
  for (const icon of files.querySelectorAll('.file-icon')) {
    const r = icon.getBoundingClientRect();
    if (!r.width || r.top >= box.bottom || r.bottom <= box.top) continue;
    const copy = icon.cloneNode(true);
    for (const img of copy.querySelectorAll('img')) img.loading = 'eager';
    icons.push({
      copy, width:r.width * scale, height:r.height * scale,
      x:(r.left + r.width / 2 - box.left) * scale,
      y:(r.top + r.height / 2 - box.top) * scale
    });
    if (icons.length === 24) break;
  }
  return icons;
}

function orbit(icons, stage, play) {
  const w = stage.clientWidth, h = stage.clientHeight;
  const radius = Math.min(290, w * .36, h * .43);
  const rx = Math.min(w * .36, radius * 1.24);
  const ry = Math.min(h * .33, radius * 1.1);
  const centerY = h / 2 - 14;
  const count = icons.length;
  for (const item of icons) {
    item.x -= w / 2;
    item.y -= centerY;
    item.angle = Math.atan2(item.y / ry, item.x / rx);
  }
  icons.sort((a, b) => a.angle - b.angle);
  // Spread even a single row of files evenly around the orbit, without crossing.
  const start = icons.reduce((sum, item, i) => sum + item.angle - i * turn / count, 0) / count;
  icons.forEach(({copy, width, height, x, y}, i) => {
    const trail = document.createElement('span');
    trail.className = 'bin-vortex-trail';
    trail.style.width = rx * 2 + 'px';
    trail.style.setProperty('--beam', i % 2 ? 'var(--ice)' : 'var(--violet)');
    copy.classList.add('bin-vortex-item');
    Object.assign(copy.style, {width:width + 'px', height:height + 'px'});
    stage.append(trail, copy);
    const frames = [], tail = [];
    const size = Math.min(.76, radius * .55 / width);
    const angle = start + i * turn / count;
    const tilt = i % 2 ? -9 : 9;
    const delay = 96 * i / Math.max(1, count - 1);
    for (let k = 0; k <= 60; k++) {
      const t = k / 60;
      const spread = ease(Math.min(1, Math.max(0, (t - .1) / .32)));
      const wind = Math.max(0, (t - .1) / .9);
      const spin = turn * 1.6 * wind * wind;
      const a = angle + spin;
      const r = 1 - wind ** 2.5;
      const lift = Math.sin(Math.PI * Math.min(1, t / .29));
      const dx = x * (1 - spread) + rx * Math.cos(a) * r * spread;
      const dy = y * (1 - spread) + ry * Math.sin(a) * r * spread - 13 * lift;
      const position = 'translate(-50%, -50%) translate(' + dx + 'px,' + dy + 'px)';
      const scale = (1 + lift * .06) * (1 + (size - 1) * spread) * r;
      frames.push({transform:position + ' rotate(' + (tilt * lift + spin * 32) + 'deg) scale(' + scale + ')'});
      tail.push({
        transform:'translate(-50%, -50%) scale(' + r + ',' + r * ry / rx + ') rotate(' + a + 'rad)',
        opacity:spread * spread * r
      });
    }
    play(copy, frames, 1020, delay);
    play(trail, tail, 1020, delay);
  });
}

function sparkle(stage, play, start = 1070, ceiling = 180) {
  const reach = Math.min(ceiling, 180, stage.clientWidth * .4, stage.clientHeight * .42);
  for (let i = 0; i < 22; i++) {
    const spark = document.createElement('span');
    spark.className = 'bin-vortex-spark';
    stage.append(spark);
    const angle = i * 137.5;
    const distance = reach * (.52 + (i * 13 % 22) / 44);
    const path = 'rotate(' + angle + 'deg) translateX(';
    play(spark, [
      {transform:path + '12px) scale(0)', opacity:0},
      {transform:path + distance * .62 + 'px) scale(1)', opacity:1, offset:.32},
      {transform:path + distance + 'px) scale(.1)', opacity:0}
    ], 380 + i % 3 * 45, start + i % 4 * 23, 'ease-out');
  }
}

// Animate the restored nodes themselves. Their grid, images and hit areas stay
// in sync, and a cancellation always leaves the real files at their destinations.
function scatter(files, stage, source, play) {
  const pane = stage.getBoundingClientRect();
  const scale = stage.clientWidth / pane.width;
  const x = source.box.left + source.box.width / 2;
  const y = source.box.top + source.box.height / 2;
  const room = Math.max(50, (y - pane.top) * scale - 36);
  const targets = [];
  for (const icon of files.querySelectorAll('.file-icon')) {
    const box = icon.getBoundingClientRect();
    if (!box.width || box.top >= pane.bottom || box.bottom <= pane.top) continue;
    targets.push({icon, box});
  }
  stage.dataset.scatter = '';
  stage.style.setProperty('--launch-x', (x - pane.left) * scale + 'px');
  stage.style.setProperty('--launch-y', (y - pane.top) * scale + 'px');
  const bin = source.copy;
  bin.className = 'bin-vortex-bin';
  const halo = document.createElement('span');
  halo.className = 'bin-vortex-halo';
  halo.style.maxWidth = Math.min(room * 2, stage.clientHeight, 335) + 'px';
  stage.append(halo, bin);
  play(bin, [
    {transform:'translateY(0) scale(1)', opacity:1},
    {transform:'translateY(8px) scale(1.09,.82)', offset:.18},
    {transform:'translateY(-21px) scale(.96,1.12) rotate(-8deg)', offset:.36},
    {transform:'translateY(6px) scale(1.07,.91) rotate(6deg)', offset:.59, opacity:1},
    {transform:'translateY(18px) scale(.5) rotate(-8deg)', opacity:0}
  ], 550);
  play(halo, [
    {transform:'scale(.1) rotate(0)', opacity:0},
    {transform:'scale(.52) rotate(24deg)', opacity:1, offset:.32},
    {transform:'scale(1.16) rotate(145deg)', opacity:0}
  ], 575, 90);
  sparkle(stage, play, 145, room);
  targets.forEach(({icon, box}, i) => {
    const dx = (x - box.left - box.width / 2) * scale;
    const dy = (y - box.top - box.height / 2) * scale;
    const side = dx > 0 ? -1 : 1;
    // The second row on a phone often sits below the bin. Keep its arc lower
    // so it doesn't sweep across the first row as the titles reappear.
    const arc = Math.max(30, Math.min(115, dy * .5 + 63));
    const peak = Math.max((pane.top - box.top) * scale + 20, dy * .55 - arc);
    const delay = 135 + Math.min(i, 5) * 44;
    const pose = (x, y, angle, size) =>
      'translate(' + x + 'px,' + y + 'px) rotate(' + angle * side + 'deg) scale(' + size + ')';
    play(icon, [
      {transform:pose(dx, dy - 36, 90, 0), easing:'ease-out'},
      {transform:pose(dx * .54 + side * 28, peak, 23, .79), offset:.42, easing:'ease-in'},
      {transform:pose(-dx * .02, 6, -4, 1.04), offset:.72, easing:'ease-out'},
      {transform:pose(0, -4, 2, .985), offset:.87},
      {transform:pose(0, 0, 0, 1)}
    ], 620, delay);
    const label = icon.parentElement.querySelector('.filename');
    const row = icon.closest('tr');
    const details = row ? [...row.cells].slice(1) : [icon.closest('.bin-entry')?.querySelector('.bin-restore')];
    for (const el of [label, ...details]) if (el) play(el, [
      {opacity:0, transform:'translateY(4px)', pointerEvents:'none'},
      {opacity:1, transform:'translateY(0)', pointerEvents:'auto'}
    ], 195, delay + 357, 'ease-out');
  });
}

export function spinBin(files) { return animateBin(files, false); }
export function scatterBin(files) { return animateBin(files, true); }

function animateBin(files, restoring) {
  const oldBin = restoring && files?.querySelector('.bin-empty > img');
  const source = oldBin && {box:oldBin.getBoundingClientRect(), copy:oldBin.cloneNode(false)};
  active.get(files)?.();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (!files?.isConnected || !files.offsetWidth || !files.offsetHeight ||
      motion.matches || document.hidden || !files.animate || (restoring && !source)) return noop;
  const icons = restoring ? null : capture(files);
  const stage = document.createElement('div');
  stage.className = 'bin-vortex';
  stage.inert = true;
  stage.setAttribute('aria-hidden', 'true');
  files.after(stage);
  const animations = [];
  const changes = new MutationObserver(cancel);
  const events = new AbortController();
  const {signal} = events;
  function cancel() {
    if (signal.aborted) return;
    events.abort();
    changes.disconnect();
    for (const animation of animations) animation.cancel();
    stage.remove();
    active.delete(files);
  }
  function play(el, frames, duration, delay = 0, easing = 'linear') {
    const animation = el.animate(frames, {duration, delay, easing, fill:'both', id:'bin-vortex'});
    animations.push(animation);
  }
  active.set(files, cancel);
  queueMicrotask(() => {
    const bin = files.querySelector('.bin-empty > img');
    if (signal.aborted || !stage.isConnected || !stage.clientWidth || !stage.clientHeight) return cancel();
    if (restoring ? bin : !bin) return cancel();
    changes.observe(files, {childList:true});
    motion.addEventListener('change', cancel, {signal});
    document.addEventListener('visibilitychange', cancel, {signal});
    window.addEventListener('resize', cancel, {signal});
    files.addEventListener('focusin', cancel, {signal});
    files.closest('.finder')?.addEventListener('windowfrontchange', cancel, {signal});

    if (restoring) scatter(files, stage, source, play);
    else collect(bin, stage, icons, play);
    Promise.all(animations.map(a => a.finished)).then(cancel, cancel);
  });
  return cancel;
}

function collect(bin, stage, icons, play) {
  const pane = stage.getBoundingClientRect(), target = bin.getBoundingClientRect();
  const dy = (pane.top + pane.height / 2 - target.top - target.height / 2) * stage.clientHeight / pane.height;
  const center = 'translateY(' + dy + 'px) ';
  // The existing icon catches the files, recoils and settles back into its layout.
  play(bin, [
    {transform:center + 'scale(0)', offset:0},
    {transform:center + 'scale(1.25) rotate(-8deg)', offset:.17},
    {transform:center + 'scale(1.1) rotate(5deg)', offset:.33},
    {transform:center + 'scale(1.16) rotate(-3deg)', offset:.57},
    {transform:center + 'scale(.85,.76)', offset:.71},
    {transform:center + 'scale(1.18,1.24)', offset:.78, easing:'ease-out'},
    {transform:'translateY(0) scale(1)', offset:1}
  ], 1570);
  const halo = document.createElement('span');
  halo.className = 'bin-vortex-halo';
  halo.style.maxWidth = stage.clientHeight + 'px';
  stage.append(halo);
  play(halo, [
    {transform:'scale(.3) rotate(0)', opacity:0},
    {transform:'scale(1) rotate(80deg)', opacity:1, offset:.31},
    {transform:'scale(.38) rotate(490deg)', opacity:1, offset:.71},
    {transform:'scale(1.12) rotate(560deg)', opacity:0}
  ], 1510);
  orbit(icons, stage, play);
  sparkle(stage, play);
  const children = [...bin.parentElement.children].filter(el => el !== bin);
  children.forEach((el, i) => play(el, [
    {opacity:0, transform:'translateY(9px)', pointerEvents:'none'},
    {opacity:1, transform:'translateY(0)', pointerEvents:'auto'}
  ], 215, 1490 + i * 35, 'ease-out'));
}
