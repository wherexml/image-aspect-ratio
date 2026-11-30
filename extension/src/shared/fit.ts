// Pure fit classification (spec §3.5). Floats are allowed here: this is a rendering measurement.
// The exact ratio always comes from BigInt math on natural integers (analyze.ts), never here.
//
// fitText() rebuilds the card line from a structured diagnosis so the in-page card and the popup
// (reconstructing from a stored InspectRecord) produce identical wording.

import { formatFitDiagnosis } from "./i18n";
import type {
  FitDiagnosis,
  FitDirection,
  FitMode,
  FitState,
  Locale,
  MediaFacts,
  MediaKind,
} from "./types";

/** Builds the card line from a structured diagnosis. Pure; no page-derived strings. */
export function fitText(
  input: {
    state: FitState;
    kind: MediaKind;
    fit: FitMode | "custom";
    stretchPct: number | null;
    visiblePct: number | null;
    direction: FitDirection | null;
  },
  locale: Locale = "en",
): string {
  return formatFitDiagnosis(input, locale);
}

function diagnose(
  facts: MediaFacts,
  state: FitState,
  parts: {
    stretchPct?: number | null;
    visiblePct?: number | null;
    direction?: FitDirection | null;
  } = {},
): FitDiagnosis {
  const stretchPct = parts.stretchPct ?? null;
  const visiblePct = parts.visiblePct ?? null;
  const direction = parts.direction ?? null;
  return {
    state,
    destructive: state === "stretched",
    stretchPct,
    visiblePct,
    direction,
    text: fitText({ state, kind: facts.kind, fit: facts.fit, stretchPct, visiblePct, direction }),
  };
}

/** Relative tolerance for fractional CSS sizes when comparing the 2% threshold. */
const THRESHOLD_EPSILON = 1e-9;

/**
 * True when the shape deviation is at least 2%. Compares the aspect cross-products
 * (`cw × nh` against `nw × ch`) as `100 × larger ≥ 102 × smaller` instead of a floating quotient
 * minus one, so exactly 2% (for example natural 2 × 5 in a 204 × 500 box) counts as stretched.
 * A tiny relative epsilon absorbs binary rounding of fractional CSS sizes.
 */
export function reachesStretchThreshold(nw: number, nh: number, cw: number, ch: number): boolean {
  const a = cw * nh;
  const b = nw * ch;
  const larger = Math.max(a, b);
  const smaller = Math.min(a, b);
  return 100 * larger >= 102 * smaller - THRESHOLD_EPSILON * larger;
}

/** Classifies how a natural size is displayed in its box (spec §3.5). */
export function classifyFit(facts: MediaFacts): FitDiagnosis {
  const { natural, box, fit } = facts;
  if (natural === null || box.w <= 0 || box.h <= 0) {
    return diagnose(facts, "unknown");
  }
  if (fit === "custom") {
    return diagnose(facts, "unknown");
  }

  const nw = natural.w;
  const nh = natural.h;
  if (!(nw > 0) || !(nh > 0)) {
    return diagnose(facts, "unknown");
  }

  const cw = box.w;
  const ch = box.h;
  const Rn = nw / nh;
  const Rb = cw / ch;

  if (fit === "none") {
    return nw > cw || nh > ch ? diagnose(facts, "cropped") : diagnose(facts, "unscaled");
  }

  let effectiveFit: FitMode = fit;
  if (fit === "scale-down") {
    if (nw <= cw && nh <= ch) return diagnose(facts, "unscaled");
    effectiveFit = "contain";
  }

  const aspectMatch = Math.abs(cw - ch * Rn) <= 1 || Math.abs(ch - cw / Rn) <= 1;
  if (aspectMatch) {
    return diagnose(facts, "exact");
  }

  const s = Math.max(Rb / Rn, Rn / Rb) - 1;

  if (effectiveFit === "fill") {
    if (!reachesStretchThreshold(nw, nh, cw, ch)) {
      return diagnose(facts, "exact", { stretchPct: s * 100 });
    }
    const direction: FitDirection = Rb > Rn ? "wider" : "taller";
    return diagnose(facts, "stretched", { stretchPct: s * 100, direction });
  }

  if (effectiveFit === "cover") {
    const visiblePct = (Math.min(Rn, Rb) / Math.max(Rn, Rb)) * 100;
    const direction: FitDirection = Rn > Rb ? "sides" : "top-bottom";
    return diagnose(facts, "cropped", { visiblePct, direction });
  }

  // contain (and scale-down behaving as contain).
  const direction: FitDirection = Rn > Rb ? "top-bottom" : "left-right";
  return diagnose(facts, "letterboxed", { direction });
}
