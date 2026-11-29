// Pure geometry, budgeted JPG encoding and the single shared draw path for /og-image-safe-zone.
// The preview canvas, the preview-card data URL, the size probe and both downloads all draw through
// drawOgCleanCanvas, so what the user sees is exactly what gets measured and exported.
import { FIT, clampPlacement, fillPlacement, movePlacement, placementLayout, type Placement } from "./placement";
import type { FrameLayout } from "./square";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/** WhatsApp link previews are unreliable above roughly 300 KB; 280 KB leaves headroom. */
export const OG_JPG_BUDGET_BYTES = 280 * 1024;
/** JPEG quality search order, from Q90 down to the Q30 floor. */
export const OG_JPG_QUALITY_STEPS = [0.9, 0.82, 0.74, 0.66, 0.58, 0.5, 0.42, 0.36, 0.3] as const;

export const OG_WHATSAPP_SAFE_FILENAME = "og-image-1200x630-whatsapp-safe.jpg";
export const OG_OVER_BUDGET_FILENAME = "og-image-1200x630.jpg";
export const OG_PNG_FILENAME = "og-image-1200x630.png";

export type OgFitMode = "cover" | "contain";
export type OgEncoder = (quality: number) => Promise<Blob | null>;
export type OgBudgetEncodeResult = {
  blob: Blob;
  quality: number;
  bytes: number;
  underBudget: boolean;
  filename: string;
};

/**
 * Encode at each quality step until the blob fits the budget.
 * Null or empty blobs are skipped. If no step fits, the last non-empty (lowest-quality) result is
 * returned with `underBudget: false` and a filename that does not claim WhatsApp safety.
 * Returns null when aborted or when every step fails.
 */
export async function encodeBudgetedOgJpg(
  encodeJpg: OgEncoder,
  options: { budgetBytes?: number; steps?: readonly number[]; isAborted?: () => boolean } = {},
): Promise<OgBudgetEncodeResult | null> {
  const budget = options.budgetBytes ?? OG_JPG_BUDGET_BYTES;
  const steps = options.steps ?? OG_JPG_QUALITY_STEPS;
  const isAborted = options.isAborted;
  let last: { blob: Blob; quality: number } | null = null;
  for (const quality of steps) {
    if (isAborted?.()) return null;
    const blob = await encodeJpg(quality);
    if (isAborted?.()) return null;
    if (!blob || !(blob.size > 0)) continue;
    last = { blob, quality };
    if (blob.size <= budget) {
      return { blob, quality, bytes: blob.size, underBudget: true, filename: OG_WHATSAPP_SAFE_FILENAME };
    }
  }
  if (!last) return null;
  return {
    blob: last.blob,
    quality: last.quality,
    bytes: last.blob.size,
    underBudget: false,
    filename: OG_OVER_BUDGET_FILENAME,
  };
}

const dim = (v: number, fallback: number) => (Number.isFinite(v) && v > 0 ? v : fallback);

/** Centered Fit (contain) or centered Fill (cover). */
export function ogInitialPlacement(srcW: number, srcH: number, fitMode: OgFitMode): Placement {
  const w = dim(srcW, OG_WIDTH), h = dim(srcH, OG_HEIGHT);
  return fitMode === "cover"
    ? fillPlacement(w, h, OG_WIDTH, OG_HEIGHT)
    : clampPlacement(w, h, OG_WIDTH, OG_HEIGHT, FIT);
}

/**
 * Fit: always the centered whole image (no pan).
 * Fill: zoom is pinned to the cover scale and the centre is clamped, so the frame never shows bars.
 */
export function clampOgPlacement(srcW: number, srcH: number, fitMode: OgFitMode, placement: Placement): Placement {
  const w = dim(srcW, OG_WIDTH), h = dim(srcH, OG_HEIGHT);
  if (fitMode === "contain") return clampPlacement(w, h, OG_WIDTH, OG_HEIGHT, FIT);
  const zoom = fillPlacement(w, h, OG_WIDTH, OG_HEIGHT).zoom;
  return clampPlacement(w, h, OG_WIDTH, OG_HEIGHT, { zoom, cx: placement.cx, cy: placement.cy });
}

/** Move the focal point by output pixels (positive = image moves right/down). No-op in Fit. */
export function moveOgPlacement(
  srcW: number,
  srcH: number,
  fitMode: OgFitMode,
  placement: Placement,
  dx: number,
  dy: number,
): Placement {
  const w = dim(srcW, OG_WIDTH), h = dim(srcH, OG_HEIGHT);
  if (fitMode === "contain") return clampOgPlacement(w, h, "contain", placement);
  const clamped = clampOgPlacement(w, h, "cover", placement);
  return clampOgPlacement(w, h, "cover", movePlacement(w, h, OG_WIDTH, OG_HEIGHT, clamped, dx, dy));
}

/** True when Fill crops at least half an output pixel on some axis, so there is something to pan. */
export function canPanOgPlacement(srcW: number, srcH: number, fitMode: OgFitMode): boolean {
  if (fitMode !== "cover") return false;
  const w = dim(srcW, OG_WIDTH), h = dim(srcH, OG_HEIGHT);
  const layout = placementLayout(w, h, OG_WIDTH, OG_HEIGHT, fillPlacement(w, h, OG_WIDTH, OG_HEIGHT));
  return layout.dw - OG_WIDTH > 0.5 || layout.dh - OG_HEIGHT > 0.5;
}

export function isOgPlacementCentered(srcW: number, srcH: number, fitMode: OgFitMode, placement: Placement): boolean {
  const a = clampOgPlacement(srcW, srcH, fitMode, placement);
  const b = ogInitialPlacement(srcW, srcH, fitMode);
  const eps = 1e-5;
  return Math.abs(a.zoom - b.zoom) <= eps && Math.abs(a.cx - b.cx) <= eps && Math.abs(a.cy - b.cy) <= eps;
}

export function ogFrameLayout(srcW: number, srcH: number, fitMode: OgFitMode, placement: Placement): FrameLayout {
  const w = dim(srcW, OG_WIDTH), h = dim(srcH, OG_HEIGHT);
  return placementLayout(w, h, OG_WIDTH, OG_HEIGHT, clampOgPlacement(w, h, fitMode, placement));
}

/** Draw the clean 1200×630 card (no guides). The caller owns canvas sizing. */
export function drawOgCleanCanvas(
  ctx: CanvasRenderingContext2D,
  source: { img: CanvasImageSource; width: number; height: number } | null,
  fitMode: OgFitMode,
  placement: Placement,
): void {
  ctx.fillStyle = "#09090B";
  ctx.fillRect(0, 0, OG_WIDTH, OG_HEIGHT);
  if (source) {
    const layout = ogFrameLayout(source.width, source.height, fitMode, placement);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source.img, layout.dx, layout.dy, layout.dw, layout.dh);
    return;
  }
  const grad = ctx.createLinearGradient(0, 0, OG_WIDTH, OG_HEIGHT);
  grad.addColorStop(0, "#0F172A");
  grad.addColorStop(0.55, "#1E3A8A");
  grad.addColorStop(1, "#0F766E");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, OG_WIDTH, OG_HEIGHT);
  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "center";
  ctx.font = "800 54px system-ui, -apple-system, sans-serif";
  ctx.fillText("1200 × 630 Open Graph Canvas", 600, 295);
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.font = "500 28px system-ui, -apple-system, sans-serif";
  ctx.fillText("Keep logos & headlines inside the center 630×630 square", 600, 355);
}
