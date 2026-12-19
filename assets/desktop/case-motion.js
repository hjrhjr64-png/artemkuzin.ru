import {element} from './library.js';
import {toolbarIcon} from './toolbar-icons.js';

const enteringBlocks = [
  '.work-overview > :not(.case-page-back, .case-opening-pair)',
  ':is(.case-opening-pair, .work-gallery) .work-grid > *',
  ':is(.work-row, .work-gallery) > :is(h2, .work-heading)',
  '.work-body > :not(:is(.case-rows, .case-decisions, .work-steps, .snapa-scene, .snapa-handoff, .zavod-step))',
  ':is(.case-rows, .case-decisions, .work-steps, .snapa-handoff, .snapa-scene, .zavod-step) > *',
  '.work-more > :is(.work-more-header, .related-grid)'
].join(', ');
const dividers = '.case-rows > div + div, .case-decision + .case-decision, .snapa-scene + .snapa-scene, .zavod-step + .zavod-step';

export function connectCaseMotion(root, signal) {
  if (!('IntersectionObserver' in window)) return;
  const scope = root === document ? root.querySelector('.case-document') : root;
  const reveal = (target, animate = true) => {
    const state = animate ? 'shown' : 'visible';
    const {caseEnter, caseDivider} = target.dataset;
    if (caseEnter === 'pending' || !animate && caseEnter === 'shown') target.dataset.caseEnter = state;
    if (caseDivider === 'pending' || !animate && caseDivider === 'shown') target.dataset.caseDivider = state;
    observer.unobserve(target);
  };
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) reveal(entry.target);
    }
  }, {root: root === document ? null : root, rootMargin: '0px 0px -12px'});

  for (const block of scope.querySelectorAll(enteringBlocks)) {
    block.dataset.caseEnter = 'pending';
    observer.observe(block);
  }
  for (const divider of scope.querySelectorAll(dividers)) {
    divider.dataset.caseDivider = 'pending';
    observer.observe(divider);
  }
  scope.addEventListener('focusin', event => {
    for (let node = event.target; node && node !== scope; node = node.parentElement) {
      if (node.matches('[data-case-enter], [data-case-divider]')) reveal(node, false);
    }
  }, {signal});
  signal?.addEventListener('abort', () => observer.disconnect(), {once: true});
}

export function connectCaseLoop(video, root, reduced, signal) {
  if (!('IntersectionObserver' in window)) return;
  const frame = element('div', 'case-loop');
  const toggle = element('button', 'case-loop-toggle');
  toggle.type = 'button';
  const label = video.getAttribute('aria-label');
  let mode = 'auto';
  let visible = false;
  let autoVisible = false;

  function updateControl() {
    const action = video.paused ? 'Воспроизвести' : 'Приостановить';
    toggle.setAttribute('aria-label', action + ': ' + label);
    toggle.replaceChildren(toolbarIcon(video.paused ? 'play' : 'pause'));
  }
  function updatePlayback() {
    const shouldPlay = !document.hidden && (mode === 'play' && visible || mode === 'auto' && autoVisible && !reduced.matches);
    if (shouldPlay && video.paused) video.play().catch(updateControl);
    else if (!shouldPlay) video.pause();
  }
  toggle.addEventListener('click', () => {
    mode = video.paused ? 'play' : 'pause';
    updatePlayback();
  }, {signal});
  for (const event of ['play', 'pause']) video.addEventListener(event, updateControl, {signal});
  document.addEventListener('visibilitychange', updatePlayback, {signal});
  reduced.addEventListener('change', updatePlayback, {signal});

  video.before(frame);
  frame.append(video, toggle);
  video.muted = true;
  video.controls = false;
  updateControl();

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    autoVisible = visible && entry.intersectionRatio >= .25;
    updatePlayback();
  }, {root: root === document ? null : root, threshold: [0, .25]});
  observer.observe(video);
  signal?.addEventListener('abort', () => {
    observer.disconnect();
    video.pause();
  }, {once: true});
}
