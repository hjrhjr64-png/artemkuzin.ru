// Start secondary scenes shortly before their original sections enter view.
const scenes = document.querySelectorAll('spline-viewer[data-deferred-scene]');

function loadScene(scene) {
  scene.setAttribute('loading', 'eager');
  scene.setAttribute('url', scene.dataset.deferredScene);
  delete scene.dataset.deferredScene;

  const module = scene.dataset.deferredModule;
  if (module) import(module).catch(error => console.error('Could not load the 3D viewer', error));
}

function observeScenes() {
  if (!('IntersectionObserver' in window)) {
    for (const scene of scenes) loadScene(scene);
    return;
  }

  const viewportOnly = document.body.hasAttribute('data-deferred-scene-viewport');
  const byContainer = new Map();
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      loadScene(byContainer.get(entry.target));
      byContainer.delete(entry.target);
    }
  }, { rootMargin: viewportOnly ? '0px' : '450px 0px' });

  for (const scene of scenes) {
    const container = viewportOnly ? scene.parentElement : scene.closest('section') ?? scene.parentElement;
    byContainer.set(container, scene);
    observer.observe(container);
  }
}

// The gallery tabs can briefly collapse while their scripts initialize.
const loader = document.querySelector('.taptop-loader');
if (loader) {
  const startup = new MutationObserver(() => {
    if (loader.isConnected) return;
    startup.disconnect();
    observeScenes();
  });
  startup.observe(document.body, { childList: true });
} else {
  observeScenes();
}
