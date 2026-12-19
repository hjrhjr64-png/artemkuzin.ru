// The static HTML is the reading version. Motion starts only with an observer
// and the user's motion preference. Returning via history preserves revealed rows.
import { applyTypography } from './typography.js';

applyTypography(document);
const body = document.body;
const preference = matchMedia("(prefers-reduced-motion: reduce)");
const title = document.querySelector("[data-letters]");
const cover = document.querySelector(".parallax");
let observer;
let frame = 0;

if (title) {
  const text = title.textContent;
  title.setAttribute("aria-label", text);
  title.replaceChildren(
    ...Array.from(text, (letter, index) => {
      const span = document.createElement("span");
      span.textContent = letter;
      span.setAttribute("aria-hidden", "true");
      span.style.setProperty("--delay", 40 + 50 * index + "ms");
      return span;
    }),
  );
}

function draw() {
  frame = 0;
  const y = Math.max(0, window.scrollY);
  if (cover && !preference.matches) {
    cover.style.transform = "translateY(" + Math.min(y, cover.offsetHeight) * 0.3 + "px)";
  }
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(draw);
}

function setupMotion() {
  observer?.disconnect();
  body.classList.remove("motion-ready");
  if (cover) cover.style.removeProperty("transform");
  if (!preference.matches && !body.classList.contains("pulse") && "IntersectionObserver" in window) {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("seen");
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.025 },
    );
    for (const element of document.querySelectorAll("[data-enter]:not(.seen)")) observer.observe(element);
    body.classList.add("motion-ready");
  }
  schedule();
}

if (cover) {
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  window.addEventListener("pageshow", schedule);
}
preference.addEventListener("change", setupMotion);
setupMotion();

// Orbit shows the dimensions of the hovered gallery panel on a fine pointer.
for (const [index, figure] of [...document.querySelectorAll(".phone")].entries()) {
  const ring = document.createElement("span");
  ring.className = "selection-ring";
  ring.setAttribute("aria-hidden", "true");
  ring.dataset.name = "Галерея / " + String(index + 1).padStart(2, "0");
  for (const [x, y] of [
    [0, 0],
    [50, 0],
    [100, 0],
    [100, 50],
    [100, 100],
    [50, 100],
    [0, 100],
    [0, 50],
  ]) {
    const handle = document.createElement("i");
    handle.style.left = x + "%";
    handle.style.top = y + "%";
    ring.append(handle);
  }
  figure.append(ring);
  const panel = figure.querySelector("div");
  function measure() {
    ring.dataset.size = panel.clientWidth + " × " + panel.clientHeight;
  }
  figure.addEventListener("pointerenter", measure);
  if ("ResizeObserver" in window) new ResizeObserver(measure).observe(panel);
}

if ("IntersectionObserver" in window) {
  const counters = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        counters.unobserve(target);
        if (preference.matches) continue;
        const value = Number(target.dataset.number);
        const display = target.querySelector("[aria-hidden]");
        const start = performance.now();
        function tick(now) {
          const elapsed = preference.matches ? 1 : Math.min(1, (now - start) / 800);
          display.textContent = String(Math.round(value * (1 - (1 - elapsed) ** 3)));
          if (elapsed < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      }
    },
    { threshold: 0.5 },
  );
  document.querySelectorAll("[data-number]").forEach((el) => counters.observe(el));
}

const zoom = document.querySelector(".zoom-level");
if (zoom && window.visualViewport) {
  const updateZoom = () => {
    zoom.textContent = Math.round(100 * visualViewport.scale) + "%";
  };
  visualViewport.addEventListener("resize", updateZoom);
  updateZoom();
}

const menu = document.querySelector(".mobile-menu");
if (menu) {
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !menu.open) return;
    menu.open = false;
    menu.querySelector("summary").focus();
  });
  document.addEventListener("pointerdown", (event) => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
}
