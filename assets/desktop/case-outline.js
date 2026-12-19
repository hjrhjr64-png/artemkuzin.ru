import {showSurface} from './panel-motion.js';
export function connectCaseOutline(root) {
  const trigger = root.querySelector('.case-toc-trigger');
  const panel = root.querySelector('.case-toc-panel');
  const pin = root.querySelector('.case-toc-pin');
  const lines = [...root.querySelectorAll('.case-toc-indicator > span')];
  const storageKey = 'desktop-case-toc-pinned';
  let preferred = false, pinned = false;
  let activeLine, activeChapter;
  try { preferred = localStorage.getItem(storageKey) === 'true'; } catch {}

  function revealChapter() {
    if (panel.hidden || !activeChapter?.isConnected) return;
    const list = activeChapter.parentElement;
    if (list.scrollHeight <= list.clientHeight) return;
    // Scroll only the outline, keeping keyboard focus and the reading position intact.
    const item = activeChapter.getBoundingClientRect();
    const view = list.getBoundingClientRect();
    if (item.bottom > view.bottom) list.scrollTop += item.bottom - view.bottom;
    else if (item.top < view.top) list.scrollTop += item.top - view.top;
  }

  function setState(state) {
    root.dataset.state = state;
    showSurface(panel, state !== 'closed');
    trigger.setAttribute('aria-expanded', String(!panel.hidden));
    pin.setAttribute('aria-pressed', String(state === 'pinned'));
    pin.setAttribute('aria-label', state === 'pinned' ? 'Открепить оглавление' : 'Закрепить оглавление');
    revealChapter();
  }

  function adaptPin() {
    const wide = root.parentElement.clientWidth >= 880;
    pin.hidden = !wide;
    const next = wide && preferred;
    if (next === pinned) return revealChapter();
    pinned = next;
    setState(!root.hidden && pinned ? 'pinned' : 'closed');
  }
  new ResizeObserver(adaptPin).observe(root.parentElement);

  function close(restoreFocus = false) {
    if (panel.hidden) return false;
    setState('closed');
    if (restoreFocus) trigger.focus();
    return true;
  }

  root.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse' && panel.hidden && !trigger.disabled) setState('hover');
  });
  root.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && root.dataset.state === 'hover' && !panel.contains(document.activeElement)) close();
  });
  // WebKit's mouse default can focus the enclosing window before dispatching the click.
  root.addEventListener('mousedown', event => {
    const button = event.target.closest('button');
    if (event.button !== 0 || !button) return;
    event.preventDefault();
    button.focus({preventScroll:true});
  });
  root.addEventListener('focusout', event => {
    if (!pinned && event.relatedTarget && !root.contains(event.relatedTarget)) close();
  });
  document.addEventListener('pointerdown', event => {
    if (!pinned && !root.contains(event.target)) close(panel.contains(document.activeElement));
  });

  trigger.addEventListener('click', () => {
    if (pinned) {
      pin.focus();
      return;
    }
    if (panel.hidden || root.dataset.state === 'hover') setState('open');
    else close();
  });
  pin.addEventListener('click', () => {
    if (pin.hidden) return;
    preferred = pinned = !pinned;
    try { localStorage.setItem(storageKey, String(pinned)); } catch {}
    setState(pinned ? 'pinned' : 'open');
    pin.focus({preventScroll:true});
  });
  panel.addEventListener('click', event => {
    if (!pinned && event.target.closest('.chapter-link')) close(true);
  });

  return {
    reset(enabled) {
      activeChapter = undefined;
      root.hidden = !enabled;
      adaptPin();
      setState(enabled && pinned ? 'pinned' : 'closed');
      trigger.disabled = true;
      activeLine?.removeAttribute('aria-current');
      activeLine = undefined;
    },
    mark(count, active) {
      trigger.disabled = count === 0;
      const chapter = panel.querySelector('.case-toc-links')?.children[active];
      if (chapter !== activeChapter) {
        activeChapter = chapter;
        revealChapter();
      }
      const lineIndex = Math.round((lines.length - 1) * active / Math.max(count - 1, 1));
      const next = count ? lines[lineIndex] : undefined;
      if (activeLine === next) return;
      activeLine?.removeAttribute('aria-current');
      next?.setAttribute('aria-current', 'true');
      activeLine = next;
    },
    closeFromKeyboard() {
      if (root.hidden) return false;
      if (!pinned) return close(root.contains(document.activeElement));
      if (!root.contains(document.activeElement)) return false;
      root.parentElement.querySelector('.paper').focus({preventScroll:true});
      return true;
    }
  };
}
