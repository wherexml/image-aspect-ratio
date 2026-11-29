// Exact Fit (letterbox/pillarbox) and Fill (center crop) math for the video aspect ratio simulator.
// Every pixel value is an exact BigInt fraction from ./ratio; floats are never used here.
import { div, frac, isInteger, mul, roundFrac, type Frac } from "./ratio";
import { divisibilityLabel, type DivisibilityLabel } from "./sixteen-nine-specs";

/** Fixed simulator canvases in pixels. */
export const SIM_CANVASES = {
  display: { w: 1920n, h: 1080n },
  phone: { w: 1080n, h: 1920n },
} as const;

export type SimCanvasId = keyof typeof SIM_CANVASES;

export type ExactPx = { text: string; exact: boolean };

const ZERO = frac(0n);
const TWO = frac(2n);
const HUNDRED = frac(100n);

const sub = (a: Frac, b: Frac): Frac => frac(a.n * b.d - b.n * a.d, a.d * b.d);

/** Positive fraction rounded half up to `digits` decimals; trailing zeros kept. BigInt only. */
function fixedDecimals(f: Frac, digits: number): { int: bigint; dec: bigint; scale: bigint } {
  const scale = 10n ** BigInt(digits);
  const r = roundFrac(mul(f, frac(scale)));
  return { int: r / scale, dec: r % scale, scale };
}

function trimDecimal(int: bigint, dec: bigint, digits: number): string {
  if (dec === 0n) return int.toString();
  return `${int}.${dec.toString().padStart(digits, "0").replace(/0+$/, "")}`;
}

/**
 * Pixel value for display.
 * Whole pixels: "1920" (exact). Terminating decimals with at most two places: "1012.5" (not whole).
 * Anything else: half-up two decimals with an approximation sign, "≈ 1037.84".
 */
export function formatExactPx(f: Frac): ExactPx {
  if (f.d === 1n) return { text: f.n.toString(), exact: true };
  if ((f.n * 100n) % f.d === 0n) {
    const hundredths = (f.n * 100n) / f.d;
    return { text: trimDecimal(hundredths / 100n, hundredths % 100n, 2), exact: false };
  }
  const { int, dec } = fixedDecimals(f, 2);
  return { text: `≈ ${int}.${dec.toString().padStart(2, "0")}`, exact: false };
}

/** Share (0..1) as a percentage, half up to two decimals without trailing zeros: 81/256 → "31.64%". */
export function formatPercent(f: Frac): string {
  const { int, dec } = fixedDecimals(mul(f, HUNDRED), 2);
  return `${trimDecimal(int, dec, 2)}%`;
}

/** Nearest even whole pixel (half up on the half value), never below 2. */
export function nearestEven(f: Frac): bigint {
  const even = roundFrac(div(f, TWO)) * 2n;
  return even < 2n ? 2n : even;
}

const isEvenWhole = (f: Frac) => isInteger(f) && f.n % 2n === 0n;

function sameRatio(sourceW: Frac, sourceH: Frac, w: bigint, h: bigint): boolean {
  return sourceW.n * sourceH.d * h === sourceH.n * sourceW.d * w;
}

/** True when the source is wider than w:h. */
function isWider(sourceW: Frac, sourceH: Frac, w: bigint, h: bigint): boolean {
  return sourceW.n * sourceH.d * h > sourceH.n * sourceW.d * w;
}

export type FitMetrics = {
  kind: "exact" | "letterbox" | "pillarbox";
  /** Scaled source size on the screen, in screen pixels. */
  contentW: Frac;
  contentH: Frac;
  barSide: "none" | "top-bottom" | "left-right";
  /** Empty bar thickness on each of the two sides. */
  barEachSide: Frac;
  /** True when any content or bar value is not a whole pixel. */
  rounded: boolean;
  nearestEvenContentW?: bigint;
  nearestEvenContentH?: bigint;
  /** Share of the screen area covered by the video. */
  visiblePercent: string;
};

/** Fit (contain): the whole source is scaled into the screen, leaving bars on two sides. */
export function computeFitMetrics(sourceW: Frac, sourceH: Frac, screenW: bigint, screenH: bigint): FitMetrics {
  const sw = frac(screenW);
  const sh = frac(screenH);
  if (sameRatio(sourceW, sourceH, screenW, screenH)) {
    return {
      kind: "exact",
      contentW: sw,
      contentH: sh,
      barSide: "none",
      barEachSide: ZERO,
      rounded: false,
      visiblePercent: "100%",
    };
  }
  const wider = isWider(sourceW, sourceH, screenW, screenH);
  const contentW = wider ? sw : div(mul(sh, sourceW), sourceH);
  const contentH = wider ? div(mul(sw, sourceH), sourceW) : sh;
  const barEachSide = div(wider ? sub(sh, contentH) : sub(sw, contentW), TWO);
  const rounded = !isInteger(contentW) || !isInteger(contentH) || !isInteger(barEachSide);
  return {
    kind: wider ? "letterbox" : "pillarbox",
    contentW,
    contentH,
    barSide: wider ? "top-bottom" : "left-right",
    barEachSide,
    rounded,
    ...(rounded ? { nearestEvenContentW: nearestEven(contentW), nearestEvenContentH: nearestEven(contentH) } : {}),
    visiblePercent: formatPercent(div(mul(contentW, contentH), mul(sw, sh))),
  };
}

export type FillMetrics = {
  kind: "exact" | "crop-sides" | "crop-top-bottom";
  /** Source region that stays visible, in source pixels. */
  keptW: Frac;
  keptH: Frac;
  cropSide: "none" | "left-right" | "top-bottom";
  /** Source pixels removed from each of the two cropped sides. */
  cropEachSide: Frac;
  /** True when any kept or cropped value is not a whole pixel. */
  rounded: boolean;
  nearestEvenKeptW?: bigint;
  nearestEvenKeptH?: bigint;
  /** Share of the source area that stays visible. */
  visiblePercent: string;
};

/** Fill (cover): the screen is filled and the source is center-cropped. Values are in source pixels. */
export function computeFillMetrics(sourceW: Frac, sourceH: Frac, screenW: bigint, screenH: bigint): FillMetrics {
  if (sameRatio(sourceW, sourceH, screenW, screenH)) {
    const rounded = !isInteger(sourceW) || !isInteger(sourceH);
    return {
      kind: "exact",
      keptW: sourceW,
      keptH: sourceH,
      cropSide: "none",
      cropEachSide: ZERO,
      rounded,
      ...(isEvenWhole(sourceW) ? {} : { nearestEvenKeptW: nearestEven(sourceW) }),
      ...(isEvenWhole(sourceH) ? {} : { nearestEvenKeptH: nearestEven(sourceH) }),
      visiblePercent: "100%",
    };
  }
  const sw = frac(screenW);
  const sh = frac(screenH);
  const wider = isWider(sourceW, sourceH, screenW, screenH);
  const keptW = wider ? div(mul(sourceH, sw), sh) : sourceW;
  const keptH = wider ? sourceH : div(mul(sourceW, sh), sw);
  const cropEachSide = div(wider ? sub(sourceW, keptW) : sub(sourceH, keptH), TWO);
  const rounded = !isInteger(keptW) || !isInteger(keptH) || !isInteger(cropEachSide);
  return {
    kind: wider ? "crop-sides" : "crop-top-bottom",
    keptW,
    keptH,
    cropSide: wider ? "left-right" : "top-bottom",
    cropEachSide,
    rounded,
    ...(isEvenWhole(keptW) ? {} : { nearestEvenKeptW: nearestEven(keptW) }),
    ...(isEvenWhole(keptH) ? {} : { nearestEvenKeptH: nearestEven(keptH) }),
    visiblePercent: formatPercent(div(mul(keptW, keptH), mul(sourceW, sourceH))),
  };
}

const px = (f: Frac) => formatExactPx(f).text;

function noteText(rounded: boolean, even: bigint | undefined): string {
  const parts = [rounded ? "rounded" : null, even !== undefined ? `${even} px even` : null].filter(Boolean);
  return parts.length ? ` (${parts.join(" · ")})` : "";
}

/** One-line Fit readout, e.g. "1920 × 804 px · 138 px bars top & bottom". */
export function describeFit(m: FitMetrics): string {
  if (m.kind === "exact") return `${px(m.contentW)} × ${px(m.contentH)} px · exact fit (no bars)`;
  const where = m.barSide === "top-bottom" ? "top & bottom" : "left & right";
  // The scaled axis is the one that can be non-whole; the other axis equals the screen size.
  const scaled = m.barSide === "top-bottom" ? m.contentH : m.contentW;
  const even = m.barSide === "top-bottom" ? m.nearestEvenContentH : m.nearestEvenContentW;
  const showEven = even !== undefined && !isEvenWhole(scaled) ? even : undefined;
  return `${px(m.contentW)} × ${px(m.contentH)} px · ${px(m.barEachSide)} px bars ${where}${noteText(m.rounded, showEven)}`;
}

/** One-line Fill readout in source pixels, e.g. "2250 × 4000 px kept · 1875 px cropped each side". */
export function describeFill(m: FillMetrics): string {
  if (m.kind === "exact") return "Full source kept · no crop";
  const even = m.cropSide === "left-right" ? m.nearestEvenKeptW : m.nearestEvenKeptH;
  return `${px(m.keptW)} × ${px(m.keptH)} px kept · ${px(m.cropEachSide)} px cropped each side${noteText(m.rounded, even)}`;
}

export type ExportDivisibility = {
  widthLabel: DivisibilityLabel | null;
  heightLabel: DivisibilityLabel | null;
  /** Display-only nearest even frame when the rounded export has an odd side. */
  evenSuggestion: { width: bigint; height: bigint } | null;
};

/**
 * Power-of-two divisibility of a whole-pixel export frame plus a nearest-even suggestion.
 * Returns all nulls for non-whole source or target dimensions such as 1920.5.
 */
export function computeExportDivisibility(
  srcW: Frac,
  srcH: Frac,
  exactOutW: Frac,
  exactOutH: Frac,
  roundedOutW: bigint,
  roundedOutH: bigint,
  enteredTarget?: Frac,
): ExportDivisibility {
  if (!isInteger(srcW) || !isInteger(srcH) || (enteredTarget !== undefined && !isInteger(enteredTarget))) {
    return { widthLabel: null, heightLabel: null, evenSuggestion: null };
  }
  const widthLabel = isInteger(exactOutW) && exactOutW.n > 0n ? divisibilityLabel(exactOutW.n) : null;
  const heightLabel = isInteger(exactOutH) && exactOutH.n > 0n ? divisibilityLabel(exactOutH.n) : null;
  const oddW = roundedOutW % 2n !== 0n;
  const oddH = roundedOutH % 2n !== 0n;
  const evenSuggestion =
    oddW || oddH
      ? { width: oddW ? nearestEven(exactOutW) : roundedOutW, height: oddH ? nearestEven(exactOutH) : roundedOutH }
      : null;
  return { widthLabel, heightLabel, evenSuggestion };
}
