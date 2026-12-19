import {dismiss, forgetWindow, present, raise, registerWindow, zoom} from './windows.js';
import {interrupt} from './window-motion.js';
import {populateIcons} from './toolbar-icons.js';

export function connectPrototype(launch, signal) {
  const reader = launch.closest('.os-window');
  const scroller = launch.closest('.paper') || document.scrollingElement;
  const template = launch.parentElement.querySelector('[data-prototype-window]');
  let panel, restore, returnScroll;
  launch.setAttribute('aria-haspopup', 'dialog');

  function back() {
    dismiss(panel);
    if (reader) present(reader);
    launch.focus({preventScroll:true});
    scroller.scrollTop = returnScroll;
  }

  function escape(event) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    back();
  }

  function createWindow() {
    const content = template.content.cloneNode(true);
    panel = content.querySelector('.prototype-preview');
    restore = content.querySelector('.prototype-restore');
    populateIcons(panel);
    panel.querySelector('.prototype-back').addEventListener('click', back);
    panel.querySelector('.prototype-tab').href = launch.href;
    panel.addEventListener('keydown', escape);
    const frame = panel.querySelector('iframe');
    frame.addEventListener('load', () => {
      const doc = frame.contentDocument;
      doc?.addEventListener('keydown', escape);
      doc?.addEventListener('pointerdown', () => raise(panel), {capture:true});
      doc?.addEventListener('focusin', () => raise(panel));
    });
    frame.src = launch.href;
    document.body.append(panel);
    if (reader) {
      document.querySelector('[data-restore="reader"]').after(restore);
    } else {
      document.body.append(restore);
      panel.querySelector('[data-action="close"]').addEventListener('click', back);
      panel.querySelector('[data-action="minimize"]').addEventListener('click', () => dismiss(panel, true));
      panel.querySelector('[data-action="zoom"]').addEventListener('click', () => zoom(panel));
      restore.addEventListener('click', () => present(panel, launch));
    }
    registerWindow(panel);
  }

  launch.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    returnScroll = scroller.scrollTop;
    if (!panel) createWindow();
    present(panel, launch);
  }, {signal});

  signal?.addEventListener('abort', () => {
    if (!panel) return;
    interrupt(panel);
    forgetWindow(panel);
    panel.remove();
    restore.remove();
  }, {once:true});
}
