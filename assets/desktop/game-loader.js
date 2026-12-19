// Insert at the original cascade position, once per stylesheet even across concurrent games.
const loaded = new Map();
export function gameStyles(group) {
  const template = document.getElementById('styles-' + group);
  if (!template) return Promise.resolve(); // Older documents already include the styles.
  return Promise.all(Array.from(template.content.querySelectorAll('link'), source => {
    const href = source.getAttribute('href');
    if (!loaded.has(href)) {
      const link = source.cloneNode();
      loaded.set(href, new Promise((resolve, reject) => {
        link.onload = () => resolve();
        link.onerror = () => {
          loaded.delete(href);
          link.remove();
          reject(new Error(href));
        };
        template.before(link);
      }));
    }
    return loaded.get(href);
  }));
}

// The album and the arcade share the code, but either host can disappear during the request.
export function mountPetGame(host, options) {
  let disposed = false, destroy;
  host.setAttribute('aria-busy', 'true');
  Promise.all([import('./pet-game.js'), gameStyles('pets')]).then(([module]) => {
    if (!disposed) destroy = module.mountGame(host, options);
  }).catch(() => {
    if (!disposed) host.textContent = 'Не удалось открыть игру. Закройте окно и попробуйте ещё раз.';
  }).finally(() => {
    if (!disposed) host.removeAttribute('aria-busy');
  });
  return () => {
    disposed = true;
    destroy?.();
    host.removeAttribute('aria-busy');
    host.replaceChildren();
  };
}
