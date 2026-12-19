(() => {
  const carousel = document.querySelector('.work-carousel');
  if (!carousel) return;

  const track = carousel.querySelector('.work-carousel__track');
  const cards = Array.from(track.children);
  const arrows = carousel.querySelector('.work-carousel__arrows');
  const buttons = Array.from(arrows.querySelectorAll('button'));
  const narrow = matchMedia('(max-width: 991px)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let pending = null;
  let settleTimer;
  let drag;

  const maxLeft = () => track.scrollWidth - track.clientWidth;
  const cardLeft = card => card.offsetLeft - cards[0].offsetLeft;
  function stops() {
    // The final stop is the scroll limit, even when fractional card widths round differently.
    const visible = narrow.matches ? 1 : 2;
    return cards.slice(0, cards.length - visible).map(cardLeft).concat(maxLeft());
  }
  const nearest = (positions, left = track.scrollLeft) => positions.reduce(
    (best, position, index) =>
      Math.abs(position - left) < Math.abs(positions[best] - left) ? index : best,
    0,
  );

  function updateButtons() {
    const focused = buttons.indexOf(document.activeElement);
    const left = pending ?? track.scrollLeft;
    buttons[0].setAttribute('aria-disabled', String(left <= 1));
    buttons[1].setAttribute('aria-disabled', String(left >= maxLeft() - 1));
    if (focused !== -1 && buttons[focused].getAttribute('aria-disabled') === 'true') {
      buttons[1 - focused].focus({preventScroll: true});
    }
  }

  function fitCard() {
    if (!narrow.matches) {
      track.style.removeProperty('--work-card-height');
      return;
    }
    const card = cards[nearest(stops())];
    const height = Math.ceil(card.getBoundingClientRect().height) + 'px';
    if (track.style.getPropertyValue('--work-card-height') !== height) {
      track.style.setProperty('--work-card-height', height);
    }
    track.scrollTop = 0;
  }

  function settle() {
    clearTimeout(settleTimer);
    if (drag?.active) return;
    pending = null;
    updateButtons();
    fitCard();
  }

  function scrollTo(left, instant = false) {
    pending = left;
    track.scrollTo({left, behavior: instant || reducedMotion.matches ? 'instant' : 'smooth'});
    updateButtons();
    clearTimeout(settleTimer);
    settleTimer = setTimeout(settle, 160);
  }

  function step(direction) {
    const positions = stops();
    const current = nearest(positions, pending ?? track.scrollLeft);
    scrollTo(positions[Math.max(0, Math.min(positions.length - 1, current + direction))]);
  }

  buttons.forEach(button => button.addEventListener('click', () => {
    if (button.getAttribute('aria-disabled') === 'false') step(Number(button.dataset.workStep));
  }));

  carousel.addEventListener('keydown', event => {
    if (event.target !== track && !buttons.includes(event.target)) return;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Home' || event.key === 'End') {
      scrollTo(event.key === 'Home' ? 0 : maxLeft());
    } else {
      step(event.key === 'ArrowRight' ? 1 : -1);
    }
  });

  track.addEventListener('scroll', () => {
    if (drag?.active) return;
    updateButtons();
    clearTimeout(settleTimer);
    settleTimer = setTimeout(settle, 130);
  }, {passive: true});

  // Keep a tabbed-to link fully visible, including on a previously hidden card.
  track.addEventListener('focusin', event => {
    const card = event.target.closest('.expirence-item');
    if (!card) return;
    const left = cardLeft(card);
    if (narrow.matches) {
      const positions = stops();
      const index = cards.indexOf(card);
      if (nearest(positions) !== index) scrollTo(positions[index], true);
    } else if (left < track.scrollLeft - 1 || left + card.offsetWidth > track.scrollLeft + track.clientWidth + 1) {
      scrollTo(Math.min(left, maxLeft()), true);
    }
    fitCard();
  });

  track.addEventListener('pointerdown', event => {
    pending = null;
    if (event.pointerType !== 'mouse' || event.button !== 0 || !event.isPrimary ||
        !event.target.closest('.expirence-item') ||
        event.target.closest('a, button, [role="button"], input, select, textarea')) return;
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, active: false};
    // Keep the mouse gesture on the card rather than selecting text or dragging its image.
    event.preventDefault();
  });

  track.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.x;
    if (!drag.active) {
      if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(event.clientY - drag.y)) return;
      drag.active = true;
      drag.left = track.scrollLeft;
      track.setAttribute('data-work-dragging', '');
      track.setPointerCapture(event.pointerId);
    }
    track.scrollLeft = drag.left - dx;
  });

  function endDrag(event, cancelled = false) {
    if (event.pointerId !== drag?.id) return;
    const gesture = drag;
    drag = null;
    if (!gesture.active) return;
    const positions = stops();
    const start = nearest(positions, gesture.left);
    let next = nearest(positions);
    const dx = event.clientX - gesture.x;
    if (cancelled || Math.abs(dx) < 32) {
      next = start;
    } else {
      next = dx < 0 ? Math.max(next, start + 1) : Math.min(next, start - 1);
    }
    track.removeAttribute('data-work-dragging');
    scrollTo(positions[Math.max(0, Math.min(positions.length - 1, next))]);
  }

  track.addEventListener('pointerup', event => endDrag(event));
  track.addEventListener('pointercancel', event => endDrag(event, true));
  track.addEventListener('lostpointercapture', event => endDrag(event, true));
  track.addEventListener('pointerleave', event => {
    if (!drag?.active) endDrag(event, true);
  });
  track.addEventListener('dragstart', event => {
    if (drag) event.preventDefault();
  });

  const resize = new ResizeObserver(() => {
    requestAnimationFrame(() => {
      updateButtons();
      fitCard();
    });
  });
  cards.forEach(card => resize.observe(card));
  resize.observe(track);
  narrow.addEventListener('change', settle);
  track.setAttribute('data-work-ready', '');
  arrows.hidden = false;
  settle();
})();
