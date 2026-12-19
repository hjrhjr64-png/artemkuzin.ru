(() => {
  if (new URLSearchParams(location.hash.slice(1)).get('file')) return;

  const lock = document.querySelector('.desktop-lock');
  if (!lock?.showModal || getComputedStyle(lock).position !== 'fixed') return;

  const intro = document.querySelector('.desktop-intro');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const style = getComputedStyle(intro);
  const playIntro = intro.showModal && !reducedMotion.matches && !document.hidden && style.position === 'fixed';
  const date = lock.querySelector('.desktop-lock-date');
  const time = lock.querySelector('.desktop-lock-time');
  const openDesktop = lock.querySelector('.desktop-lock-open');
  const hint = lock.querySelector('.desktop-lock-hint');
  const readyText = hint.textContent;
  const readyLabel = openDesktop.getAttribute('aria-label');
  const dateFormat = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  const timeFormat = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const clockEvents = new AbortController();
  let tick;

  function updateClock() {
    clearTimeout(tick);
    const now = new Date();
    date.textContent = dateFormat.format(now);
    time.textContent = timeFormat.format(now);
    date.dateTime = time.dateTime = now.toISOString();
    tick = setTimeout(updateClock, 60_000 - (now.getTime() % 60_000));
  }

  let markIconsReady;
  const iconsReady = new Promise(resolve => { markIconsReady = resolve; });
  let loadingTimeout;
  lock.setAttribute('data-loading', '');
  hint.textContent = 'Загружаю…';
  openDesktop.setAttribute('aria-busy', 'true');
  openDesktop.setAttribute('aria-label', 'Открыть рабочий стол после загрузки');

  function finishLoading() {
    if (!lock.hasAttribute('data-loading')) return;
    clearTimeout(loadingTimeout);
    lock.removeAttribute('data-loading');
    hint.style.removeProperty('--lock-progress');
    openDesktop.removeAttribute('aria-busy');
    openDesktop.setAttribute('aria-label', readyLabel);
    if (lock.hasAttribute('data-pending')) return unlock();
    hint.textContent = readyText;
    startPortraitDelay();
  }

  // The intro only waits for the catalogue. Decode the actual responsive
  // shortcuts and first folder previews in parallel, even without the intro.
  document.addEventListener('desktop-ready', event => {
    if (!lock.hasAttribute('data-loading')) return;
    const previews = Array.from(new Set(event.detail?.previews), src => {
      const image = new Image();
      image.fetchPriority = 'low';
      image.src = src;
      return image;
    });
    // Keep decoded previews alive across unlock and the first folder visits.
    if (previews.length) setTimeout(() => { previews.length = 0; }, 60_000);
    const images = [...document.querySelectorAll('.objects img, .dock img'), ...previews];
    let done = 0;
    function advance() {
      if (!lock.hasAttribute('data-loading')) return;
      done++;
      hint.style.setProperty('--lock-progress', (100 * done / images.length) + '%');
      if (done === images.length) markIconsReady();
    }
    if (!images.length) return markIconsReady();
    for (const image of images) image.decode().then(advance, advance);
  }, { once: true, signal: clockEvents.signal });

  async function unlock() {
    if (lock.hasAttribute('data-unlocking')) return;
    if (lock.hasAttribute('data-loading')) {
      lock.setAttribute('data-pending', '');
      hint.textContent = 'Открываю…';
      openDesktop.setAttribute('aria-label', 'Рабочий стол откроется после загрузки');
      return;
    }
    lock.setAttribute('data-unlocking', '');
    clockEvents.abort();
    clearTimeout(tick);
    const fade = lock.getAnimations?.().find(animation => animation.animationName === 'desktop-lock-fade');
    await fade?.finished.catch(() => {});
    lock.close();
    lock.remove();
    document.querySelector('.identity')?.focus({ preventScroll: true });
  }

  let startPortraitDelay;
  const revealed = new Promise(resolve => { startPortraitDelay = resolve; });
  import('./avatar-motion.js').then(({watchPortrait}) => {
    if (clockEvents.signal.aborted) return;
    const avatar = lock.querySelector('.desktop-lock-avatar');
    const stop = watchPortrait(avatar, avatar, revealed);
    if (stop) lock.addEventListener('close', stop, {once:true});
  }).catch(() => {});

  function revealLock() {
    lock.removeAttribute('data-waiting');
    if (playIntro && !reducedMotion.matches) lock.setAttribute('data-entering', '');
    // Let the button fill once after the logo, even on a warm cache.
    const buttonShown = new Promise(resolve => setTimeout(resolve, 1200));
    Promise.all([iconsReady, buttonShown]).then(finishLoading);
    loadingTimeout = setTimeout(finishLoading, 2200);
  }

  let swipe;
  lock.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Tab') {
      event.preventDefault();
      lock.setAttribute('data-keyboard', '');
      openDesktop.focus({ preventScroll: true });
    }
  });
  lock.addEventListener('wheel', event => {
    if (event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    unlock();
  }, { passive: false });
  openDesktop.addEventListener('pointerdown', event => {
    lock.removeAttribute('data-keyboard');
    if (event.pointerType === 'touch' && event.isPrimary) {
      swipe = { id: event.pointerId, y: event.clientY };
    }
  });
  openDesktop.addEventListener('pointerup', event => {
    if (swipe?.id !== event.pointerId) return;
    if (Math.abs(event.clientY - swipe.y) > 24) unlock();
    swipe = undefined;
  });
  openDesktop.addEventListener('pointercancel', () => { swipe = undefined; });
  lock.addEventListener('cancel', event => {
    event.preventDefault();
    unlock();
  });
  openDesktop.addEventListener('click', unlock);
  document.addEventListener('visibilitychange', updateClock, { signal: clockEvents.signal });
  updateClock();
  if (playIntro) lock.setAttribute('data-waiting', '');
  lock.showModal();
  if (!playIntro) return revealLock();

  const background = style.getPropertyValue('--intro-bg').trim();
  const controller = new AbortController();
  const { signal } = controller;

  intro.showModal();
  const deadline = setTimeout(reveal, 2800);
  let closeFallback;

  function close() {
    controller.abort();
    clearTimeout(deadline);
    clearTimeout(closeFallback);
    intro.close();
    intro.remove();
    revealLock();
    openDesktop.focus({ preventScroll: true });
  }

  function reveal() {
    if (signal.aborted || intro.hasAttribute('data-revealing')) return;
    clearTimeout(deadline);
    intro.addEventListener('transitionend', event => {
      if (event.target === intro && event.propertyName === 'opacity') close();
    }, { signal });
    intro.setAttribute('data-revealing', '');
    closeFallback = setTimeout(close, 550);
  }

  intro.addEventListener('keydown', event => event.stopPropagation(), { signal });
  intro.addEventListener('cancel', event => {
    event.preventDefault();
    close();
  }, { signal });
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) close();
  }, { signal });

  const desktopReady = new Promise(resolve => {
    document.addEventListener('desktop-ready', resolve, { once: true, signal });
  });

  const logo = intro.querySelector('img');
  const canvas = intro.querySelector('canvas');
  const motion = import('./startup-glass.js')
    .then(({ play }) => play(canvas, logo, background, signal))
    .catch(() => {});
  const minimum = new Promise(resolve => {
    const timer = setTimeout(resolve, 680);
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  });

  Promise.all([desktopReady, motion, minimum]).then(reveal);
})();
