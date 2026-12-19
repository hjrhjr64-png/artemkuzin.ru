(() => {
  const header = document.querySelector('.header');
  const menu = header.querySelector('.menu');
  const opener = menu.querySelector('.menu__burger-button');
  const closer = menu.querySelector('.menu__close-button');

  menu.addEventListener('keydown', event => {
    const widget = window.dojs?.widgets?.[menu.id];
    if (!widget) return;
    const activate = event.key === 'Enter' || event.key === ' ';
    const open = activate && event.target === opener;
    const close = (activate && event.target === closer) ||
      (event.key === 'Escape' && menu.classList.contains('is-opened'));
    if (!open && !close) return;
    event.preventDefault();
    event.stopPropagation();
    if (open) {
      widget.open();
      closer.focus();
    } else {
      widget.close();
      opener.focus();
    }
  }, true);

  let previousY = Math.max(0, scrollY);
  window.addEventListener('scroll', () => {
    const y = Math.max(0, scrollY);
    if (y === previousY) return;
    header.classList.toggle('snapa-header-away', y > previousY);
    previousY = y;
  }, { passive: true });

  const story = document.querySelector('[data-snapa-story]');
  const panel = story.querySelector('[data-story-pin]');
  const steps = story.querySelector('[data-story-steps]');
  const controls = panel.querySelector('.snapa-story-controls');
  const buttons = [...controls.querySelectorAll('button')];
  const title = panel.querySelector('[data-story-title]');
  const note = panel.querySelector('[data-story-note]');
  const count = controls.querySelector('[data-story-count]');
  const bar = controls.querySelector('[data-story-progress]');
  const status = controls.querySelector('[data-story-status]');
  const chapters = [...steps.children].map(step => ({
    title: step.querySelector('h3').textContent,
    note: step.querySelector('p').textContent,
  }));

  const motion = matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 560px)');
  const duration = 1000;
  const chapterStops = [0, .37, .58, .96];
  const chapterEdges = [.205, .51, .83];
  const ease = 'cubic-bezier(.4, 0, .2, 1)';
  const finiteProgress = value => Math.min(1, Math.max(0, value));
  let animations;
  let mediaPromise;
  let activeChapter = -1;
  let frameRequest = 0;
  let nearStory = false;
  let requestedChapter = null;

  // All the physical layers share one playhead. No playback runs on its own.
  function createTimeline() {
    const layers = new Map([...panel.querySelectorAll('[data-story-layer]')]
      .map(layer => [layer.dataset.storyLayer, layer]));

    function track(name, keyframes) {
      const layer = layers.get(name);
      const animation = layer.animate(keyframes, { duration, fill: 'both' });
      animation.pause();
      animation.currentTime = 0;
      return animation;
    }

    function move(name, rows) {
      return track(name, rows.map(([offset, transform, opacity]) => ({
        offset, transform, opacity, easing: ease,
      })));
    }

    return [
      move('camera', [
        [0, 'scale(1)', 1],
        [.20, 'scale(1.055) translateY(1%)', .96],
        [.39, 'scale(1.075) translateY(3%)', .48],
        [.65, 'scale(1.10) translateY(4%)', .22],
        [.9, 'scale(1.10) translateY(4%)', 0],
        [1, 'scale(1.10) translateY(4%)', 0],
      ]),
      move('lens', [
        [0, 'translate(-50%, -50%) scale(1)', 1],
        [.18, 'translate(-58%, -53%) scale(1.06)', 1],
        [.26, 'translate(-53%, -61%) scale(.93)', 1],
        [.36, 'translate(-48%, -74%) scale(.58)', 0],
        [1, 'translate(-48%, -74%) scale(.58)', 0],
      ]),
      track('shutter', [
        { offset: 0, opacity: 0 },
        { offset: .13, opacity: 0, easing: ease },
        { offset: .23, opacity: 1 },
        { offset: 1, opacity: 1 },
      ]),
      move('paperBack', [
        [0, 'translate(-7%, 48%) rotate(13deg) scale(.63)', 0],
        [.26, 'translate(-7%, 48%) rotate(13deg) scale(.63)', 0],
        [.43, 'translate(6%, -62%) rotate(10deg) scale(1)', 1],
        [.61, 'translate(3%, -63%) rotate(8deg) scale(1)', 1],
        [.77, 'translate(-18%, -52%) rotate(3deg) scale(.72)', 0],
        [1, 'translate(-18%, -52%) rotate(3deg) scale(.72)', 0],
      ]),
      move('paper', [
        [0, 'translate(-50%, 39%) rotate(-10deg) scale(.7)', 0],
        [.24, 'translate(-50%, 39%) rotate(-10deg) scale(.7)', 0],
        [.38, 'translate(-50%, -49%) rotate(-5deg) scale(1)', 1],
        [.59, 'translate(-52%, -50%) rotate(-4deg) scale(1)', 1],
        [.69, 'translate(-28%, -53%) rotate(-2deg) scale(.82)', 1],
        [.78, 'translate(-3%, -43%) rotate(0) scale(.34)', 0],
        [1, 'translate(-3%, -43%) rotate(0) scale(.34)', 0],
      ]),
      track('mask', [
        { offset: 0, clipPath: 'circle(0% at var(--snapa-mask-origin))' },
        { offset: .41, clipPath: 'circle(0% at var(--snapa-mask-origin))', easing: 'cubic-bezier(.32, .02, .65, .8)' },
        { offset: .70, clipPath: 'circle(145% at var(--snapa-mask-origin))' },
        { offset: 1, clipPath: 'circle(145% at var(--snapa-mask-origin))' },
      ]),
      move('task', [
        [0, 'translateY(12px)', 0],
        [.27, 'translateY(12px)', 0],
        [.37, 'translateY(0)', 1],
        [.46, 'translateY(0)', 1],
        [.52, 'translateY(-8px)', 0],
        [1, 'translateY(-8px)', 0],
      ]),
      move('loading', [
        [0, 'translateY(12px)', 0],
        [.50, 'translateY(12px)', 0],
        [.59, 'translateY(0)', 1],
        [.72, 'translateY(0)', 1],
        [.82, 'translateY(-8px)', 0],
        [1, 'translateY(-8px)', 0],
      ]),
      move('phone', [
        [0, 'translate(-132%, -32%) scale(.66)', 0],
        [.64, 'translate(-132%, -32%) scale(.66)', 0],
        [.76, 'translate(-132%, -50%) scale(1)', 1],
        [.83, 'translate(-110%, -50%) scale(1)', 1],
        [.96, 'translate(-16%, -47%) scale(.88)', 1],
        [1, 'translate(-16%, -47%) scale(.88)', 1],
      ]),
      track('phoneOrder', [
        { offset: 0, opacity: 0 },
        { offset: .83, opacity: 0, easing: ease },
        { offset: .93, opacity: 1 },
        { offset: 1, opacity: 1 },
      ]),
      move('order', [
        [0, 'translateY(7%) scale(.96)', 0],
        [.81, 'translateY(7%) scale(.96)', 0],
        [.96, 'translateY(0) scale(1)', 1],
        [1, 'translateY(0) scale(1)', 1],
      ]),
    ];
  }

  function draw(progress) {
    for (const animation of animations) animation.currentTime = duration * progress;
    bar.style.transform = `scaleX(${progress})`;

    const edge = chapterEdges.findIndex(boundary => progress < boundary);
    const index = edge === -1 ? chapters.length - 1 : edge;
    if (activeChapter === index) return;
    activeChapter = index;
    story.dataset.chapter = String(index);
    title.textContent = chapters[index].title;
    note.textContent = chapters[index].note;
    count.textContent = `Этап ${index + 1} из ${chapters.length}`;
    buttons[0].setAttribute('aria-disabled', String(index === 0));
    buttons[1].setAttribute('aria-disabled', String(index === chapters.length - 1));
  }

  function scrollGeometry() {
    return {
      offset: Number.parseFloat(getComputedStyle(panel).top) - story.getBoundingClientRect().top,
      travel: Math.max(1, story.offsetHeight - panel.offsetHeight),
    };
  }

  function syncScroll() {
    frameRequest = 0;
    if (!story.hasAttribute('data-ready')) return;
    const { offset, travel } = scrollGeometry();
    const progress = finiteProgress(offset / travel);
    draw(progress);
    if (requestedChapter !== null && Math.abs(progress - chapterStops[requestedChapter]) < .012) requestedChapter = null;
  }

  function queueScroll() {
    if (!frameRequest && story.hasAttribute('data-ready')) frameRequest = requestAnimationFrame(syncScroll);
  }

  function goToChapter(index, behavior = 'smooth') {
    if (!story.hasAttribute('data-ready')) return;
    const next = Math.max(0, Math.min(chapters.length - 1, index));
    const { offset, travel } = scrollGeometry();
    requestedChapter = next;
    status.textContent = chapters[next].title;
    scrollTo({ top: scrollY - offset + travel * chapterStops[next], behavior });
  }

  function moveBy(direction) {
    const current = requestedChapter ?? activeChapter;
    const next = current + direction;
    if (next >= 0 && next < chapters.length) goToChapter(next);
  }

  function followHash() {
    if (location.hash === '#snapa-responsive') goToChapter(chapters.length - 1, 'instant');
  }

  async function updateLayout() {
    if (!motion.matches || !nearStory || !Element.prototype.animate) {
      if (story.hasAttribute('data-ready') && !motion.matches) {
        const restoreFocus = panel.contains(document.activeElement);
        delete story.dataset.ready;
        panel.hidden = true;
        steps.hidden = false;
        if (restoreFocus) {
          steps.tabIndex = -1;
          steps.focus();
        }
      }
      return;
    }

    mediaPromise ??= Promise.all([...panel.querySelectorAll('img')].map(image => {
      image.loading = 'eager';
      return image.decode();
    }));
    try {
      await mediaPromise;
    } catch {
      return; // Keep the illustrated linear version if a shared layer is unavailable.
    }
    if (!motion.matches || story.hasAttribute('data-ready')) return;

    animations ??= createTimeline();
    draw(0);
    panel.hidden = false;
    steps.hidden = true;
    story.dataset.ready = '';
    syncScroll();
    followHash();
  }

  controls.addEventListener('click', event => {
    const button = event.target.closest('[data-story-step]');
    if (button) moveBy(Number(button.dataset.storyStep));
  });

  controls.addEventListener('keydown', event => {
    if (event.key === 'Home') goToChapter(0);
    else if (event.key === 'End') goToChapter(chapters.length - 1);
    else if (event.key === 'ArrowLeft') moveBy(-1);
    else if (event.key === 'ArrowRight') moveBy(1);
    else return;
    event.preventDefault();
  });

  const observer = new IntersectionObserver(([entry]) => {
    nearStory = entry.isIntersecting;
    updateLayout();
    queueScroll();
  }, { rootMargin: '900px 0px' });

  observer.observe(story);
  window.addEventListener('scroll', () => { if (nearStory) queueScroll(); }, { passive: true });
  window.addEventListener('resize', queueScroll, { passive: true });
  window.addEventListener('wheel', () => { requestedChapter = null; }, { passive: true });
  window.addEventListener('touchstart', () => { requestedChapter = null; }, { passive: true });
  window.addEventListener('hashchange', followHash);
  motion.addEventListener('change', updateLayout);
})();
