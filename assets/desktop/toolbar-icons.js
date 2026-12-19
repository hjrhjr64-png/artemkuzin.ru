// All shell toolbar symbols share a 24-unit grid and rounded strokes.
const shapes = {
  star:'m12 2 3.1 6.35 7 .99-5.06 4.93 1.2 6.97L12 17.95l-6.24 3.29 1.2-6.97L1.9 9.34l7-.99Z',
  showcase:'M3 4h18v16H3z M11 4v16',
  broom:'M20 3 12 11M6 13l5-3 4 4-3 6H2l4-7ZM6 20l2-4m2 4 1-3M16 20h5',
  windows:'M7 5h11a3 3 0 0 1 3 3v8M5 9h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z',
  certificate:'M8 15l-1 6 5-2 5 2-1-6M18 9a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
  people:'M3 20v-2a5 5 0 0 1 10 0v2M11.5 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM15 4a3 3 0 0 1 0 6m2 3a5 5 0 0 1 4 5v2',
  menu:'M4 6h16M4 12h16M4 18h16',
  more:'M5 12h.5M11.75 12h.5M18.5 12h.5',
  huge:'M3 3h18v18H3z M4 17l6-7 5 6 2-2 3 4',
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  table:'M3 4h18v16H3z M3 9h18M3 14h18M14 9v11',
  small:'M3 3h4v4H3z M10 3h4v4h-4z M17 3h4v4h-4z M3 10h4v4H3z M10 10h4v4h-4z M17 10h4v4h-4z M3 17h4v4H3z M10 17h4v4h-4z M17 17h4v4h-4z',
  sort:'M4 6h10M4 11h7M4 16h4M18 4v16m-4-4 4 4 4-4',
  down:'m6 9 6 6 6-6', picture:'M3 4h18v16H3z M4 17l5-6 4 4 3-3 4 5 M16 8h.01',
  check:'m5 12 4 4L19 6',
  previous:'m14.5 5-7 7 7 7', next:'m9.5 5 7 7-7 7', close:'m6 6 12 12M18 6 6 18',
  minus:'M5 12h14', plus:'M5 12h14M12 5v14', search:'M20 20l-5-5M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
  calendar:'M3 5h18v16H3z M3 10h18M8 3v4m8-4v4M7 14h3m3 0h3',
  bell:'M9.5 20a2.5 2.5 0 0 0 5 0M18 9a6 6 0 0 0-12 0c0 5-2 6-2 8h16c0-2-2-3-2-8Z',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  print:'M7 8V3h10v5M7 16H4V9h16v7h-3M7 14h10v7H7z',
  notes:'M5 3h14v15l-3 3H5z M8 8h8M8 12h8M8 16h4',
  send:'M3 11 21 3l-7 18-3-7Z M11 14 21 3',
  copy:'M9 8h11v13H9z M15 8V3H4v13h5',
  monitor:'M3 4h18v13H3z M12 17v4 M8 21h8',
  sidebar:'M3 4h18v16H3z M9 4v16',
  pin:'M8 3h8l-1 2v4l3.5 3v2h-13v-2L9 9V5z M12 14v7',
  reload:'M20 10a8 8 0 1 0-.9 6M20 4v6h-6',
  play:'M9 5v14l11-7z', pause:'M9 5v14M16 5v14',
  external:'M13 4h7v7M20 4l-10 10M10 5H4v15h15v-6'
};
export function toolbarIcon(name) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('class','toolbar-icon'); svg.setAttribute('aria-hidden','true');
  svg.setAttribute('viewBox','0 0 24 24');
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',shapes[name]); svg.append(path);
  return svg;
}
export function populateIcons(root) {
  for(const slot of root.querySelectorAll('[data-icon]')) slot.replaceWith(toolbarIcon(slot.dataset.icon));
}
