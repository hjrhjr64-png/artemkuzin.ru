// Runs in the public Pages checkout. Publish a complete snapshot or leave Git untouched.
import {readFile, writeFile, mkdir, rename} from 'node:fs/promises';
import {fetchChannelPosts, fetchPhoto, feedJSON} from './channel-feed.mjs';

const file = 'assets/desktop/channel-posts.json';
const current = await readFile(file, 'utf8');
const posts = await fetchChannelPosts();
const next = feedJSON(posts);
if (next === current) {
  console.log('Feed unchanged at post ' + posts[0].id);
} else {
  if (posts.some(p => !p.date || !Number.isFinite(Date.parse(p.date))) ||
      !posts.some(p => p.runs.length || p.photos.length)) {
    throw new Error('Incomplete Telegram response');
  }
  await mkdir('assets/desktop/channel-media', {recursive:true});
  for (const post of posts) {
    for (const photo of post.photos) {
      // Only local filenames derived from numeric post IDs are written.
      if (!/^\/assets\/desktop\/channel-media\/\d+-\d+\.jpg$/.test(photo.src)) {
        throw new Error('Unexpected image name');
      }
      const bytes = await fetchPhoto(photo.source);
      if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error('Invalid JPEG');
      await writeFile(photo.src.slice(1), bytes);
    }
  }
  await writeFile(file + '.tmp', next);
  await rename(file + '.tmp', file);
  console.log('Prepared ' + posts.length + ' posts, newest ' + posts[0].id);
}
