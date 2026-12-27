// Bound the RGBA allocations on both sides, before drawing or resizing.
export function checkSize(w, h) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 ||
      w > 16384 || h > 16384 || w * h > 32000000) {
    throw new Error('Допустимо до 32 Мп и 16 384 пикселей по каждой стороне.');
  }
}
