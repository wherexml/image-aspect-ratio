// Pure placement maths (spec §3.7). No DOM: the picker and the right-click path both use these,
// and they are unit-tested without a browser.

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Viewport {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

const GAP = 8;
const MARGIN = 8;
const HUD_OFFSET_X = 14;
const HUD_OFFSET_Y = 18;

function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(value, hi));
}

/**
 * Places the card right of the anchor when 336 px is free, else left, else inside the anchor's
 * top-right corner with an 8 px inset. The result is always clamped 8 px from every edge.
 */
export function placeCard(anchor: Rect, card: Size, viewport: Viewport): Point {
  const threshold = card.width + GAP + MARGIN;
  const rightFree = viewport.width - (anchor.x + anchor.width);
  const leftFree = anchor.x;

  let left: number;
  let top = anchor.y;
  if (rightFree >= threshold) {
    left = anchor.x + anchor.width + GAP;
  } else if (leftFree >= threshold) {
    left = anchor.x - GAP - card.width;
  } else {
    left = anchor.x + anchor.width - card.width - MARGIN;
    top = anchor.y + MARGIN;
  }

  return {
    x: clamp(left, MARGIN, viewport.width - card.width - MARGIN),
    y: clamp(top, MARGIN, viewport.height - card.height - MARGIN),
  };
}

/** Places the HUD at a cursor offset, flipping to the other side near a viewport edge. */
export function placeHud(cursor: Point, hud: Size, viewport: Viewport): Point {
  let left = cursor.x + HUD_OFFSET_X;
  let top = cursor.y + HUD_OFFSET_Y;
  if (left + hud.width > viewport.width - MARGIN) {
    left = cursor.x - HUD_OFFSET_X - hud.width;
  }
  if (top + hud.height > viewport.height - MARGIN) {
    top = cursor.y - HUD_OFFSET_Y - hud.height;
  }
  return {
    x: clamp(left, MARGIN, viewport.width - hud.width - MARGIN),
    y: clamp(top, MARGIN, viewport.height - hud.height - MARGIN),
  };
}
