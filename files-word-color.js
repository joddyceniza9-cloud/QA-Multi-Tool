(function (root) {
  'use strict';

  function classifyPixels(data) {
    let colored = 0;
    let other = 0;
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3] / 255;
      const red = 255 - (255 - data[i]) * alpha;
      const green = 255 - (255 - data[i + 1]) * alpha;
      const blue = 255 - (255 - data[i + 2]) * alpha;
      const darkest = Math.min(red, green, blue);
      if (darkest >= 235) continue;
      const weight = 255 - darkest;
      if ((red - green >= 24 && red - blue >= 24) ||
          (blue - red >= 24 && blue - green >= 24)) colored += weight;
      else other += weight;
    }
    if (!colored && !other) return 'unknown';
    const fraction = colored / (colored + other);
    if (fraction >= 0.65) return 'excluded';
    return fraction <= 0.2 ? 'included' : 'unknown';
  }

  function fromHex(color) {
    if (!/^#[0-9a-f]{6}$/i.test(color)) return 'unknown';
    return classifyPixels([
      parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16),
      parseInt(color.slice(5, 7), 16), 255
    ]);
  }

  function fromCanvas(canvas, word) {
    const left = Math.max(0, Math.floor(word.x * canvas.width));
    const top = Math.max(0, Math.floor(word.y * canvas.height));
    const right = Math.min(canvas.width, Math.ceil((word.x + word.width) * canvas.width));
    const bottom = Math.min(canvas.height, Math.ceil((word.y + word.height) * canvas.height));
    if (right <= left || bottom <= top) return 'unknown';
    return classifyPixels(canvas.getContext('2d').getImageData(left, top, right - left, bottom - top).data);
  }

  root.filesWordColor = { classifyPixels, fromHex, fromCanvas };
  if (typeof module !== 'undefined') module.exports = root.filesWordColor;
})(typeof window !== 'undefined' ? window : globalThis);
