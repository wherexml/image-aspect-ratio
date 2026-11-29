export type PaddingCanvasTargetId = "expand" | "4:5" | "3:4" | "1:1" | "16:9";

export type PaddingMargins = { top: number; right: number; bottom: number; left: number };

export type PaddingScene = {
  outW: number;
  outH: number;
  imgX: number;
  imgY: number;
  imgW: number;
  imgH: number;
  scale: number;
  margins: PaddingMargins;
};

/** Smallest inner photo slot (px) reserved on each axis of a locked-ratio canvas. */
export const MIN_PHOTO_SPAN = 40;

export const LOCKED_CANVAS_SIZES: Record<
  Exclude<PaddingCanvasTargetId, "expand">,
  readonly [number, number]
> = {
  "4:5": [1080, 1350],
  "3:4": [1080, 1440],
  "1:1": [1080, 1080],
  "16:9": [1920, 1080],
};

function sanitizeMargin(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function computePaddingScene(
  srcW: number,
  srcH: number,
  margins: PaddingMargins,
  canvasTarget: PaddingCanvasTargetId,
): PaddingScene {
  const safeSrcW = Number.isFinite(srcW) && srcW > 0 ? srcW : 1;
  const safeSrcH = Number.isFinite(srcH) && srcH > 0 ? srcH : 1;
  const top = sanitizeMargin(margins.top);
  const right = sanitizeMargin(margins.right);
  const bottom = sanitizeMargin(margins.bottom);
  const left = sanitizeMargin(margins.left);
  const cleanMargins: PaddingMargins = { top, right, bottom, left };

  if (canvasTarget === "expand") {
    const rawW = safeSrcW + left + right;
    const rawH = safeSrcH + top + bottom;
    const cap = Math.min(1, 4096 / Math.max(rawW, rawH));
    return {
      outW: Math.max(1, Math.round(rawW * cap)),
      outH: Math.max(1, Math.round(rawH * cap)),
      imgX: left * cap,
      imgY: top * cap,
      imgW: safeSrcW * cap,
      imgH: safeSrcH * cap,
      scale: cap,
      margins: cleanMargins,
    };
  }

  const [outW, outH] = LOCKED_CANVAS_SIZES[canvasTarget];

  // Shrink opposing margins by one shared factor only when they would leave less than
  // MIN_PHOTO_SPAN for the inner photo slot, keeping the photo centered inside the canvas.
  let effLeft = left;
  let effRight = right;
  if (left + right > outW - MIN_PHOTO_SPAN) {
    const kx = (outW - MIN_PHOTO_SPAN) / (left + right);
    effLeft = left * kx;
    effRight = right * kx;
  }

  let effTop = top;
  let effBottom = bottom;
  if (top + bottom > outH - MIN_PHOTO_SPAN) {
    const ky = (outH - MIN_PHOTO_SPAN) / (top + bottom);
    effTop = top * ky;
    effBottom = bottom * ky;
  }

  const availW = outW - effLeft - effRight;
  const availH = outH - effTop - effBottom;
  const fitScale = Math.min(availW / safeSrcW, availH / safeSrcH);
  const imgW = safeSrcW * fitScale;
  const imgH = safeSrcH * fitScale;
  const imgX = effLeft + (availW - imgW) / 2;
  const imgY = effTop + (availH - imgH) / 2;

  return {
    outW,
    outH,
    imgX,
    imgY,
    imgW,
    imgH,
    scale: fitScale,
    margins: { top: effTop, right: effRight, bottom: effBottom, left: effLeft },
  };
}

const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** Returns an uppercase `#RRGGBB` or `#RRGGBBAA` color, or null for invalid hex strings. */
export function parseValidHexColor(input: string): string | null {
  const match = HEX_COLOR_RE.exec(input.trim());
  if (!match) return null;
  const digits = match[1]!;
  const full =
    digits.length === 3 || digits.length === 4
      ? digits
          .split("")
          .map(ch => ch + ch)
          .join("")
      : digits;
  return `#${full.toUpperCase()}`;
}
