// Read the saved preference before painting the desktop. Without a choice the OS leads.
(() => {
  const key = 'portfolio-appearance';
  const root = document.documentElement;
  let tint = document.querySelector('meta[name="theme-color"]');
  const system = matchMedia('(prefers-color-scheme: dark)');
  let choice;
  try { choice = localStorage.getItem(key); } catch {}
  let control;
  function syncTint() {
    if (!tint) return;
    const style = getComputedStyle(document.body);
    const edge = style.getPropertyValue('--surface-edge').trim();
    if (root.style.getPropertyValue('--browser-edge') !== edge) root.style.setProperty('--browser-edge', edge);
    if (document.body.matches('.case-standalone')) root.style.backgroundColor = style.backgroundColor;
    const color = (style.getPropertyValue('--lock-edge') || edge ||
      style.getPropertyValue('--wallpaper-base') || style.backgroundColor).trim();
    if (color && tint.content !== color) tint.content = color;
  }
  function apply() {
    const dark = choice === 'dark' || (choice !== 'light' && system.matches);
    root.dataset.theme = dark ? 'dark' : 'light';
    if (!control) return;
    syncTint();
    control.setAttribute('aria-pressed', String(dark));
    control.title = dark ? 'Включить светлую тему' : 'Включить тёмную тему';
  }
  apply();
  system.addEventListener('change', apply);
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    choice = event.newValue;
    apply();
  });
  function mount() {
    const slot = document.querySelector('.theme-slot, .case-page-header nav');
    if (!slot) return;
    control = document.createElement('button');
    control.type = 'button';
    control.className = 'theme-toggle';
    control.setAttribute('aria-label','Тёмная тема');
    const icon = (name, shape) => '<svg class="theme-'+name+'" viewBox="0 0 24 24">'+shape+'</svg>';
    const sun = icon('sun','<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>');
    const moon = icon('moon','<path d="M20.4 14a8.8 8.8 0 0 1-10.5-11 8.7 8.7 0 1 0 10.5 11Z"/>');
    control.innerHTML = '<span aria-hidden="true" class="theme-track">'+sun+moon+'</span><span aria-hidden="true" class="theme-thumb">'+sun+moon+'</span>';
    function choose(dark) {
      choice = dark ? 'dark' : 'light';
      try { localStorage.setItem(key,choice); } catch {}
      apply();
    }
    let gesture = null, suppressClick = false;
    function finish(event,commit) {
      if (!gesture || (event.pointerId != null && event.pointerId !== gesture.id)) return;
      const g=gesture;
      gesture=null;
      if (control.hasPointerCapture(g.id)) control.releasePointerCapture(g.id);
      delete control.dataset.held;
      control.style.removeProperty('--theme-position');
      if (commit && g.moved) choose(g.position >= .5);
      suppressClick = g.moved || !commit;
    }
    control.addEventListener('pointerdown',event=>{
      if (gesture || event.button !== 0 || !event.isPrimary) return;
      const dark=root.dataset.theme==='dark';
      suppressClick=false;
      gesture={id:event.pointerId,x:event.clientX,start:Number(dark),position:Number(dark),moved:false,
        travel:Math.max(1,control.clientWidth-control.querySelector('.theme-thumb').offsetWidth-2*parseFloat(getComputedStyle(control).paddingLeft))};
      control.setPointerCapture(event.pointerId);
      control.dataset.held='';
    });
    control.addEventListener('pointermove',event=>{
      if (!gesture || event.pointerId!==gesture.id) return;
      const delta=event.clientX-gesture.x;
      if (!gesture.moved && Math.abs(delta)<3) return;
      gesture.moved=true;
      gesture.position=Math.max(0,Math.min(1,gesture.start+delta/gesture.travel));
      control.style.setProperty('--theme-position',gesture.position*gesture.travel+'px');
    });
    control.addEventListener('pointerup',e=>finish(e,true));
    control.addEventListener('pointercancel',e=>finish(e,false));
    control.addEventListener('lostpointercapture',e=>finish(e,false));
    window.addEventListener('keydown',event=>{
      if (gesture && event.key==='Escape') {
        event.preventDefault();
        event.stopPropagation();
        finish(event,false);
      }
    },true);
    control.addEventListener('click',e=>{
      if (!suppressClick || e.detail===0) choose(root.dataset.theme!=='dark');
      suppressClick=false;
    });

    slot.append(control);
    if (!tint && document.body.matches('.case-standalone')) {
      tint = document.createElement('meta');
      tint.name = 'theme-color';
      document.head.append(tint);
    }
    apply();
    if (!document.body.matches('.desktop')) return;

    // Watch only the entry dialog, root sheet and front window, never the document contents.
    const mobile = matchMedia('(pointer: coarse), (max-width: 680px)');
    const observer = new MutationObserver(syncTint);
    function watchSurface() {
      observer.disconnect();
      if (mobile.matches) {
        observer.observe(document.body, {attributeFilter:['data-studio-glass']});
        for (const dialog of document.querySelectorAll('.desktop-lock, #mobile-sheet')) {
          observer.observe(dialog, {attributeFilter:['open']});
        }
        const front = document.querySelector('body > .front');
        if (front) observer.observe(front, {attributeFilter:['class','hidden','inert','open']});
      }
      syncTint();
    }
    mobile.addEventListener('change', watchSurface);
    document.addEventListener('windowfrontchange', () => {
      if (mobile.matches) queueMicrotask(watchSurface);
    }, true);
    watchSurface();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, {once:true});
  else mount();
})();
