// The lock screen, showcase and article share the queue across window changes.
const scenes = ['sip', 'glance', 'hello', 'planet'];
let remaining = [];
let lastScene;
function nextScene() {
  if (!remaining.length) remaining = scenes.slice();
  const choices = remaining.filter(scene => scene !== lastScene);
  return choices[Math.floor(Math.random() * choices.length)] ?? remaining[0];
}

const firstDelayMs = 2000;
const retryDelayMs = 5000;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const connection = navigator.connection;

export function watchPortrait(host, visibleArea = host, revealed = Promise.resolve()) {
  if (!host || !('IntersectionObserver' in window)) return;
  // Only the lock portrait is capped at 92 CSS px. Keep full resolution in the profile.
  const folder = host.classList.contains('desktop-lock-avatar') ? 'lock/' : '';
  const controller = new AbortController();
  const { signal } = controller;
  let visible = false, enabled = false;
  let timer, clip, still, upcoming;

  function active() {
    return visible && host.isConnected && !signal.aborted && !document.hidden &&
      !reducedMotion.matches && !connection?.saveData;
  }

  function release(video) {
    if (!video) return;
    video.onloadeddata = video.onplaying = video.onended = video.onerror = video.ontimeupdate = null;
    video.pause();
    video.remove();
    video.removeAttribute('src');
    video.load();
  }

  function clearStill() {
    release(still);
    still = null;
  }

  function reset() {
    clearTimeout(timer);
    release(clip);
    clip = null;
    release(upcoming);
    upcoming = null;
    clearStill();
  }

  function prepare(scene) {
    const video = document.createElement('video');
    video.className = 'portrait-clip';
    video.setAttribute('aria-hidden', 'true');
    video.dataset.scene = scene;
    video.muted = true;
    video.playsInline = true;
    video.disablePictureInPicture = true;
    video.draggable = false;
    video.preload = 'auto';
    // WebKit can report "playing" at time zero indefinitely for a detached preload.
    host.append(video);
    video.src = '/assets/desktop/media/avatars/' + folder + scene + '.mp4';
    return video;
  }

  function play(blink = false) {
    if (!active() || host.closest('[data-unlocking]')) return;
    const video = upcoming || prepare(blink ? 'blink' : nextScene());
    upcoming = null;
    clip = video;
    if (!blink) {
      // Only consume a story when it starts, since a window can close during preload.
      lastScene = video.dataset.scene;
      remaining.splice(remaining.indexOf(lastScene), 1);
    }

    function failed() {
      if (clip !== video) return;
      clearTimeout(timer);
      release(upcoming);
      upcoming = null;
      release(clip);
      clip = null;
      timer = setTimeout(play, retryDelayMs);
    }

    // Warm up just one successor near the end, while the portrait is on screen.
    video.ontimeupdate = () => {
      if (active() && !upcoming && video.duration - video.currentTime < 1.25) {
        upcoming = prepare(blink ? nextScene() : 'blink');
      }
    };
    // Keep the previous frame underneath until the new clip is fully opaque.
    video.onplaying = async () => {
      video.classList.add('is-playing');
      video.classList.remove('is-primed');
      if (!still) return;
      const fade = video.getAnimations?.().find(a => a.transitionProperty === 'opacity');
      await fade?.finished.catch(() => {});
      if (clip === video) clearStill();
    };
    video.onended = () => {
      clearTimeout(timer);
      clearStill();
      // The neutral end pose stays in place even during a slow network handoff.
      video.onplaying = video.onended = video.onerror = video.ontimeupdate = null;
      video.classList.replace('is-playing', 'is-still');
      still = video;
      clip = null;
      play(!blink);
    };
    video.onerror = failed;
    timer = setTimeout(failed, 15000);
    video.play().catch(error => {
      if (clip !== video) return;
      if (error.name === 'NotAllowedError') reset();
      else failed();
    });
  }

  function refresh() {
    // A connection change can signal a new bandwidth estimate during playback.
    const allowed = active();
    if (enabled === allowed) return;
    enabled = allowed;
    if (!enabled) return reset();

    // Decode at t=0 while the intro is still up. The delay and the action share
    // one video surface, including its colour conversion and object-fit crop.
    const first = upcoming = prepare(nextScene());
    first.onloadeddata = () => {
      first.onloadeddata = null;
      if (first.paused && first === upcoming) first.classList.add('is-primed');
    };
    revealed.then(() => {
      if (first === upcoming && active()) timer = setTimeout(play, firstDelayMs);
    });
  }
  // Keep the eyes in view when the top of the portrait scrolls under the toolbar.
  const threshold = 0.75;
  const observer = new IntersectionObserver(entries => {
    visible = entries[entries.length - 1].intersectionRatio >= threshold;
    refresh();
  }, {threshold});
  observer.observe(visibleArea);
  document.addEventListener('visibilitychange', refresh, {signal});
  reducedMotion.addEventListener('change', refresh, {signal});
  connection?.addEventListener('change', refresh, {signal});
  return () => {
    controller.abort();
    observer.disconnect();
    reset();
  };
}
