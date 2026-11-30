// Pure fit classification (spec §3.5). Floats are allowed here: this is a rendering measurement.
// The exact ratio always comes from BigInt math on natural integers (analyze.ts), never here.
//
// fitText() rebuilds the card line from a structured diagnosis so the in-page card and the popup
// (reconstructing from a stored InspectRecord) produce identical wording.

import type { FitDiagnosis, FitDirection, FitMode, FitState, MediaFacts, MediaKind } from "./types";

/** One-decimal percentage, e.g. 33.3. */
function pct1(value: number): string {
  return value.toFixed(1);
}

function property(kind: MediaKind): string {
  return kind === "background" ? "background-size" : "object-fit";
}

/** Builds the card line from a structured diagnosis. Pure; no page-derived strings. */
export function fitText(input: {
  state: FitState;
  kind: MediaKind;
  fit: FitMode | "custom";
  stretchPct: number | null;
  visiblePct: number | null;
  direction: FitDirection | null;
}): string {
  const { state, kind, fit, stretchPct, visiblePct, direction } = input;
  switch (state) {
    case "unknown":
      return fit === "custom" ? "Custom background size" : "Display fit can't be measured";
    case "exact":
      return fit === "fill" && stretchPct !== null ? "Exact fit (within 2%)" : "Exact fit";
    case "stretched": {
      const pct = stretchPct === null ? "0.0" : pct1(stretchPct);
      const way = direction === "taller" ? "taller" : "wider";
      return `Stretched ${pct}% ${way} than its natural shape`;
    }
    case "cropped": {
      if (visiblePct === null) return "Shown at natural size, cropped by its box";
      const trim = direction === "top-bottom" ? "top and bottom trimmed" : "sides trimmed";
      return `Cropped by ${property(kind)}: cover · ${pct1(visiblePct)}% visible · ${trim}`;
    }
    case "letterboxed": {
      const bars = direction === "left-right" ? "bars left and right" : "bars top and bottom";
      return `Letterboxed by ${property(kind)}: contain · ${bars}`;
    }
    case "unscaled":
      return "Shown at natural size, not scaled";
    default:
      return "Display fit can't be measured";
  }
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
