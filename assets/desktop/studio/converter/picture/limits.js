import {checkSize} from '../../compressor/limits.js';
export function check(width,height) {
  checkSize(width,height);
  if (width*height>16000000) throw new Error('Для этого формата уменьшите изображение до 16 Мп.');
}
