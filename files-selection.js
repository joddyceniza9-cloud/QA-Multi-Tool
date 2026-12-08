(function (root) {
  'use strict';

  function inside(item, box) {
    const x = item.x + item.width / 2;
    const y = item.y + item.height / 2;
    return x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;
  }

  function select(words, box) {
    const selected = [];
    let uncertain = false;
    words.forEach(word => {
      if (word.characters && word.characters.length) {
        let run = [];
        const flush = () => {
          if (!run.length) return;
          const x = Math.min(...run.map(char => char.x));
          const y = Math.min(...run.map(char => char.y));
          const right = Math.max(...run.map(char => char.x + char.width));
          const bottom = Math.max(...run.map(char => char.y + char.height));
          selected.push({ ...word, text: run.map(char => char.text).join(''),
            x, y, width: right - x, height: bottom - y });
          run = [];
        };
        word.characters.forEach(char => {
          if (inside(char, box)) run.push(char);
          else flush();
        });
        flush();
      } else {
        const overlaps = word.x < box.x + box.width && word.x + word.width > box.x &&
          word.y < box.y + box.height && word.y + word.height > box.y;
        const contained = word.x >= box.x && word.x + word.width <= box.x + box.width &&
          word.y >= box.y && word.y + word.height <= box.y + box.height;
        if (contained) selected.push(word);
        else if (overlaps) uncertain = true;
      }
    });
    return { words: selected, uncertain };
  }

  root.filesSelection = { select };
  if (typeof module !== 'undefined') module.exports = root.filesSelection;
})(typeof window !== 'undefined' ? window : globalThis);
