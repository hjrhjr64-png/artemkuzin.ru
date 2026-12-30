import {toolbarIcon} from './toolbar-icons.js';
import {present} from './windows.js';

const panel = document.querySelector('#channel-window');
const list = panel.querySelector('.channel-posts');
const status = panel.querySelector('.channel-status');
const older = panel.querySelector('.channel-older');
const channel = panel.querySelector('.channel-link').href;
const postBase = channel.replace('/s/', '/') + '/';
const dates = new Intl.DateTimeFormat('ru', {day:'numeric', month:'long', year:'numeric'});
const scroller = panel.querySelector('.channel-scroll');
const interval = 60_000;
let timer, busy = false, signature = '';

function postCard(post, index) {
  const article = document.createElement('article');
  article.dataset.post = post.id;
  const header = document.createElement('header');
  const date = document.createElement('time');
  if (post.date && Number.isFinite(Date.parse(post.date))) {
    date.dateTime = post.date;
    date.textContent = dates.format(new Date(post.date));
  }
  const link = document.createElement('a');
  link.href = postBase + post.id;
  link.target = '_blank';
  link.rel = 'noopener';
  link.className='toolbar-action';
  link.append('Пост №' + post.id,toolbarIcon('external'));
  header.append(date,link);
  article.append(header);
  if (post.reply?.text && /^\d+$/.test(post.reply.id)) {
    const quote = document.createElement('a');
    quote.className = 'channel-quote';
    quote.href = postBase + post.reply.id;
    quote.target = '_blank';
    quote.rel = 'noopener';
    const label = document.createElement('strong');
    label.textContent = 'В ответ на пост №' + post.reply.id;
    quote.append(label,document.createTextNode(post.reply.text));
    quote.addEventListener('click', event => {
      const target = list.querySelector('[data-post="' + post.reply.id + '"]');
      if (!target || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      target.scrollIntoView({block:'start'});
      target.querySelector('header a').focus({preventScroll:true});
    });
    article.append(quote);
  }
  const photos = document.createElement('div');
  photos.className = 'channel-photos';
  for (const [i,photo] of (post.photos || []).entries()) {
    const img = new Image();
    img.alt = 'Иллюстрация ' + (i+1) + ' к посту №' + post.id;
    img.loading = index === 0 ? 'eager' : 'lazy';
    img.decoding = 'async';
    if (photo.ratio > 0) img.style.aspectRatio = String(photo.ratio);
    img.addEventListener('error', () => { img.hidden = true; }, {once:true});
    img.src = photo.src;
    photos.append(img);
  }
  if (photos.childElementCount) article.append(photos);
  if (post.runs?.length) {
    const body = document.createElement('div');
    body.className = 'channel-text';
    for (const run of post.runs) {
      let node = document.createTextNode(run.text);
      if (run.bold) {
        const strong = document.createElement('strong');
        strong.append(node);
        node = strong;
      }
      if (/^https?:\/\//i.test(run.href || '')) {
        const anchor = document.createElement('a');
        anchor.href = run.href;
        anchor.target = '_blank';
        anchor.rel = 'noopener';
        anchor.append(node);
        node = anchor;
      }
      body.append(node);
    }
    article.append(body);
  }
  return article;
}

async function refresh() {
  if (busy || document.hidden || panel.hidden || panel.inert) return;
  busy = true;
  try {
    // A minute key also refreshes the static Pages CDN after a new feed deploy.
    const url = '/assets/desktop/channel-posts.json?v=' + Math.floor(Date.now() / interval);
    const response = await fetch(url, {cache:'no-cache', signal:AbortSignal.timeout(9000)});
    if (!response.ok) throw new Error();
    const posts = (await response.json()).filter(post => /^\d+$/.test(post.id));
    if (!posts.length) throw new Error();
    const key = JSON.stringify(posts);
    if (key !== signature) {
      // A new post should not pull someone away from the one they are reading.
      const top = scroller.getBoundingClientRect().top;
      const reading = scroller.scrollTop > 0 && [...list.children].find(el => el.getBoundingClientRect().bottom > top);
      const offset = reading && reading.getBoundingClientRect().top;
      const active = list.contains(document.activeElement) && document.activeElement;
      const previous = new Map((signature ? JSON.parse(signature) : []).map((p,i) => [p.id, [p, list.children[i]]]));
      const cards = posts.map((post,i) => {
        const [old,card] = previous.get(post.id) || [];
        return card && JSON.stringify(post) === JSON.stringify(old) ? card : postCard(post,i);
      });
      list.replaceChildren(...cards);
      if (reading) {
        const current = cards.find(card => card.dataset.post === reading.dataset.post);
        if (current) scroller.scrollTop += current.getBoundingClientRect().top - offset;
      }
      if (active?.isConnected) active.focus({preventScroll:true});
      older.href = channel + '?before=' + posts.at(-1).id;
      older.hidden = false;
      signature = key;
    }
    status.hidden = true;
  } catch {
    if (signature) return;
    status.replaceChildren('Не удалось обновить ленту. ');
    const retry = document.createElement('button');
    retry.textContent = 'Повторить';
    retry.onclick = refresh;
    status.append(retry);
    status.hidden = false;
  } finally {
    busy = false;
  }
}

function followChannel() {
  clearInterval(timer);
  if (panel.hidden || panel.inert || document.hidden || !panel.classList.contains('front')) return;
  refresh();
  timer = setInterval(refresh, interval);
}

// Includes restoration from the Dock and returning to a background tab.
panel.addEventListener('windowfrontchange', followChannel);
document.addEventListener('visibilitychange', followChannel);
export function openChannel(origin) {
  const alreadyFront = panel.classList.contains('front');
  present(panel,origin);
  if (alreadyFront) followChannel();
}
