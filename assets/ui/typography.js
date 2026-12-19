const prose = 'p,h1,h2,h3,h4,h5,h6,li,dt,dd,blockquote,figcaption,summary,td,th,.text-block-wrap-div,.related-meta,.related-grid strong,.case-byline strong';
const inlineLabel = 'a,button,label,legend,small';
const excluded = 'script,style,template,svg,noscript,pre,code,textarea,select,[contenteditable]:not([contenteditable="false"]),[data-no-typography]';

// Match the spaces only. Authored punctuation and explicit line breaks stay intact.
const patterns = [
  /(?<![\p{L}\p{N}_@./-])(?:я|в|во|к|ко|с|со|у|о|об|обо|от|ото|до|за|из|изо|на|над|надо|по|под|подо|при|про|для|без|безо|и|а|но|да|или|что|как|не|ни|№)([ \t\r\n]+)(?=[«„“"(]*[\p{L}\p{N}])/giu,
  /(?<=[\p{L}\p{N}»”])([ \t\r\n]+)(?=(?:бы|б|же|ж|ли|ль)(?![\p{L}\p{N}_]))/giu,
  /(?<=\d)([ \t\r\n]+)(?=(?:\d{3}(?!\d)|[%₽€$]|°[CСF]|(?:px|rem|км|м|см|мм|кг|г|л|мл|тыс\.?|млн|млрд|мин|ч|сек)(?![\p{L}\p{N}_])))/giu,
  /(?<=т\.)([ \t\r\n]+)(?=[дпек]\.)/giu,
];

function bindSpaces(nodes) {
  const text = nodes.map(node => node.data).join('');
  const spans = new Map();
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const end = match.index + match[0].length;
      spans.set(end - match[1].length, end);
    }
  }
  if (!spans.size) return;
  const edits = [...spans].sort(([left], [right]) => left - right);
  let offset = 0;
  let editIndex = 0;
  for (const node of nodes) {
    const end = offset + node.length;
    let cursor = offset;
    let value = '';
    while (edits[editIndex]?.[0] < end) {
      const [start, stop] = edits[editIndex];
      if (start >= offset) value += text.slice(cursor, start) + '\u00a0';
      cursor = Math.min(stop, end);
      if (stop > end) break;
      editIndex++;
    }
    value += text.slice(cursor, end);
    if (node.data !== value) node.data = value;
    offset = end;
  }
}

export function applyTypography(root) {
  const doc = root.ownerDocument || root;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let owner;
  let nodes = [];
  function flush() {
    if (nodes.length) bindSpaces(nodes);
    nodes = [];
  }
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.matches('br,hr')) flush();
      continue;
    }
    const parent = node.parentElement;
    if (parent?.closest(excluded)) {
      flush();
      continue;
    }
    const block = parent?.closest(prose) || parent?.closest(inlineLabel);
    if (block !== owner) {
      flush();
      owner = block;
    }
    if (block) nodes.push(node);
  }
  flush();
}
