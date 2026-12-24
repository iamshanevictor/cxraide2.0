// Box maths. A box is { x, y, w, h } in the image's own pixels; size is { width, height }.

export function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

export function percent(value, total) {
  return total ? `${(value / total) * 100}%` : "0%";
}

export function boxFromPoints(a, b) {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
}

export function moveBy(box, dx, dy, size) {
  return {
    ...box,
    x: clamp(box.x + dx, 0, size.width - box.w),
    y: clamp(box.y + dy, 0, size.height - box.h),
  };
}

// corner is "nw", "ne", "sw" or "se". The opposite corner stays put; dragging past it flips the box.
export function resizeTo(box, corner, point, size) {
  const anchor = {
    x: corner.includes("w") ? box.x + box.w : box.x,
    y: corner.includes("n") ? box.y + box.h : box.y,
  };
  const dragged = { x: clamp(point.x, 0, size.width), y: clamp(point.y, 0, size.height) };
  return { ...box, ...boxFromPoints(anchor, dragged) };
}
