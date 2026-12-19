export function updateCarouselEdges(track) {
  const {left, right} = track.getBoundingClientRect();
  let start = 0;
  let end = 0;

  if (track.scrollWidth > track.clientWidth + 1) {
    for (const card of track.children) {
      const bounds = card.getBoundingClientRect();
      if (bounds.left < left - 1 && bounds.right > left + 1) {
        start = Math.min(28, bounds.right - left);
      }
      if (bounds.left < right - 1 && bounds.right > right + 1) {
        end = Math.min(28, right - bounds.left);
      }
      if (start && end) break;
    }
  }

  for (const [edge, width] of [['left', start], ['right', end]]) {
    track.toggleAttribute('data-carousel-edge-' + edge, width > 0);
    if (width > 0) track.style.setProperty('--carousel-edge-' + edge, width + 'px');
    else track.style.removeProperty('--carousel-edge-' + edge);
  }
}

for (const track of document.querySelectorAll('[data-carousel-edges]')) {
  const update = () => updateCarouselEdges(track);
  track.addEventListener('scroll', update, {passive: true});
  new ResizeObserver(update).observe(track);
  update();
}
