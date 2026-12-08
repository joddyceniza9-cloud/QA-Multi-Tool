(function (root) {
  'use strict';

  function create() {
    let undo = [];
    let redo = [];

    function record(action) {
      undo.push(action);
      redo = [];
    }

    function add(pair, side, box) {
      const index = pair[side].length;
      pair[side].push(box);
      record({ pair, side, box, index, type: 'add' });
    }

    function remove(pair, side, index) {
      if (index < 0 || index >= pair[side].length) throw new RangeError('Invalid comparison box index.');
      const [box] = pair[side].splice(index, 1);
      record({ pair, side, box, index, type: 'remove' });
    }

    function step(isRedo) {
      const source = isRedo ? redo : undo;
      const destination = isRedo ? undo : redo;
      if (!source.length) return null;
      const action = source[source.length - 1];
      const boxes = action.pair[action.side];
      const removing = (action.type === 'add') !== isRedo;
      if (removing) {
        if (boxes[action.index] !== action.box) throw new Error('Comparison box history is inconsistent.');
        boxes.splice(action.index, 1);
      } else {
        if (action.index > boxes.length) throw new Error('Comparison box history is inconsistent.');
        boxes.splice(action.index, 0, action.box);
      }
      source.pop();
      destination.push(action);
      return action;
    }

    function discard(predicate) {
      undo = undo.filter(action => !predicate(action));
      redo = redo.filter(action => !predicate(action));
    }

    return {
      add, remove,
      undo: () => step(false),
      redo: () => step(true),
      discardPair: pair => discard(action => action.pair === pair),
      discardSide: side => discard(action => action.side === side),
      clear: () => { undo = []; redo = []; }
    };
  }

  root.filesBoxHistory = { create };
  if (typeof module !== 'undefined') module.exports = root.filesBoxHistory;
})(typeof window !== 'undefined' ? window : globalThis);
