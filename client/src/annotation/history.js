// Undo and redo over lists of boxes. Boxes are replaced, never edited in place.
const LIMIT = 100;

export function emptyHistory() {
  return { past: [], future: [] };
}

// Call with the boxes as they were before a change.
export function record(history, boxes) {
  return { past: [...history.past, boxes].slice(-LIMIT), future: [] };
}

export function undo(history, boxes) {
  if (!history.past.length) return null;
  return {
    boxes: history.past[history.past.length - 1],
    history: { past: history.past.slice(0, -1), future: [boxes, ...history.future] },
  };
}

export function redo(history, boxes) {
  if (!history.future.length) return null;
  return {
    boxes: history.future[0],
    history: { past: [...history.past, boxes], future: history.future.slice(1) },
  };
}
