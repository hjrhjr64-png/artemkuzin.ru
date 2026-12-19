import {watchPortrait} from './avatar-motion.js';

export function observeProfileChapters(article, signal) {
  const reader = article.closest('.reader');
  const portrait = article.querySelector('.profile-portrait .work-cover-image');
  let stopPortrait;
  function syncPortrait() {
    stopPortrait?.();
    // Observe the scrollport, so scrolling the portrait out of view doesn't reset its sequence.
    stopPortrait = reader.classList.contains('front')
      ? watchPortrait(portrait, article)
      : null;
  }
  reader.addEventListener('windowfrontchange', syncPortrait, {signal});
  syncPortrait();
  const observer = new IntersectionObserver(changes => {
    for (const change of changes) {
      if (!change.isIntersecting) continue;
      change.target.classList.add('profile-arrived');
      observer.unobserve(change.target);
    }
  }, {root:article, threshold:.12});
  for (const block of article.querySelectorAll('.profile-job')) observer.observe(block);
  const reel = article.querySelector('.profile-reel video');
  const visibility = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) reel.pause();
  });
  if (reel) visibility.observe(reel);
  signal.addEventListener('abort', () => {
    stopPortrait?.();
    observer.disconnect();
    visibility.disconnect();
    reel?.pause();
  }, {once:true});
}
