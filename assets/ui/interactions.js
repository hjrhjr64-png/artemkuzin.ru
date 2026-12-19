/* Keyboard access for the constructor's div-based buttons and category tabs. */
const controls = document.querySelectorAll('.menu__burger-button, .menu__close-button, .tabs__item');
for (const el of controls) {
  el.tabIndex = 0;
  el.setAttribute('role', 'button');
  if (el.matches('.menu__burger-button')) el.setAttribute('aria-label', 'Открыть меню');
  if (el.matches('.menu__close-button')) el.setAttribute('aria-label', 'Закрыть меню');
  el.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (el.matches('.tabs__item')) {
      // Taptop's tabs subscribe to pointerdown, not click.
      el.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, pointerType: 'mouse', button: 0}));
    } else el.click(); }
  });
}

import('./typography.js').then(({applyTypography}) => applyTypography(document));
