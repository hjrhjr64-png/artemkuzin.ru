// Read public message captions and media. Remote markup is never rendered as HTML.
const channel = 'habar_designer';
const preview = 'https://t.me/s/' + channel;
const entities = {amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' '};

function plainText(html) {
  return decodeText(html.replace(/<br\s*\/?\s*>/gi, '\n').replace(/<[^>]+>/g, '')).trim();
}
function decodeText(text) {
  return text.replace(/&(\w+|#\d+|#x[\da-f]+);/gi, (match, name) => {
      if (name[0] !== '#') return entities[name] ?? match;
      const code = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    });
}

// Keep typography and links as data. Clients create only text nodes and known elements.
function captionRuns(html) {
  const runs = [];
  let bold = false, href = '';
  for (const part of html.split(/(<[^>]*>)/)) {
    if (!part) continue;
    if (part.startsWith('<')) {
      if (/^<(b|strong)(?:\s|>)/i.test(part)) bold = true;
      else if (/^<\/(b|strong)>/i.test(part)) bold = false;
      else if (/^<a\s/i.test(part)) {
        const url = part.match(/\bhref="(https?:\/\/[^"]+)"/i);
        href = url ? plainText(url[1]) : '';
      } else if (/^<\/a>/i.test(part)) href = '';
      else if (/^<br\b/i.test(part)) runs.push({text:'\n'});
    } else {
      const text = decodeText(part);
      runs.push({text, ...(bold ? {bold:true} : {}), ...(href ? {href} : {})});
    }
  }
  return runs;
}

function isPhotoURL(source) {
  try {
    const url = new URL(source);
    return url.protocol === 'https:' && /^cdn\d*\.telesco\.pe$/.test(url.hostname);
  } catch { return false; }
}

export async function fetchPhoto(source) {
  if (!isPhotoURL(source)) throw new Error('Некорректный адрес фото');
  const response = await fetch(source, {signal:AbortSignal.timeout(8500), redirect:'error'});
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/jpeg')) throw new Error('Фото недоступно');
  return Buffer.from(await response.arrayBuffer());
}

export function feedJSON(posts) {
  return JSON.stringify(posts.map(post => ({...post, photos:post.photos.map(({src,ratio}) => ({src,ratio}))})));
}

export async function fetchChannelPosts() {
  const response = await fetch(preview, {signal:AbortSignal.timeout(6000)});
  if (!response.ok) throw new Error('Telegram HTTP ' + response.status);
  const html = await response.text();
  const posts = new Map();
  const blocks = html.split(/\bdata-post="habar_designer\/(\d+)"/);
  for (let i = 1; i < blocks.length; i += 2) {
    const id = blocks[i];
    const caption = blocks[i+1].match(/<div\b[^>]*class="[^"]*\bjs-message_text\b[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    const body = blocks[i+1];
    const photos = [];
    for (const match of body.matchAll(/<a\b[^>]*class="[^"]*\btgme_widget_message_photo_wrap\b[^"]*"[^>]*>[\s\S]*?<\/a>/g)) {
      const source = match[0].match(/background-image:\s*url\('([^']+)'\)/)?.[1];
      if (!source || !isPhotoURL(source)) continue;
      const percent = Number(match[0].match(/padding-top:\s*([\d.]+)%/)?.[1]);
      const ratio = percent > 0 ? 100 / percent : null;
      const src = '/assets/desktop/channel-media/' + id + '-' + photos.length + '.jpg';
      photos.push({src, source, ratio});
    }
    const date = body.match(/class="tgme_widget_message_date"[^>]*>\s*<time datetime="([^"]+)"/)?.[1];
    const quoted = body.match(/<a class="tgme_widget_message_reply [^"]*" href="https:\/\/t\.me\/habar_designer\/(\d+)"[^>]*>[\s\S]*?class="[^"]*js-message_reply_text[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    const reply = quoted && {id:quoted[1], text:plainText(quoted[2])};
    posts.set(id, {id, runs:caption ? captionRuns(caption[1]) : [], date, photos, reply});
  }
  if (!posts.size) throw new Error('Не удалось прочитать публикации Telegram');
  return [...posts.values()].sort((a,b) => Number(b.id) - Number(a.id)).slice(0,12);
}

// Coalesce parallel requests and back off briefly if Telegram is unavailable.
let cache = [], nextCheck = 0, pending;
export function currentChannelPosts() {
  if (Date.now() < nextCheck) return cache;
  if (!pending) pending = fetchChannelPosts().then(posts => {
    cache = posts;
    nextCheck = Date.now() + 5 * 60_000;
  }, () => {
    nextCheck = Date.now() + 60_000;
  }).finally(() => { pending = null; });
  return pending.then(() => cache);
}
