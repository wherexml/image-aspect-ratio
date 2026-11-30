// Pure ratio facts for a natural size (spec §3.6). The only runtime imports from the website
// source are the two exact-math modules below, so the extension and the site never disagree.
// Megapixels use the same formula as deriveLadderRow (a test asserts the two agree).

import { frac, roundFrac, simplifyRatio, type Frac } from "../../../src/lib/ratio";
import { matchImageRatio } from "../../../src/lib/image-ratio-match";
import { isLinkPreviewRatio, linkPreviewHint, platformHint } from "./ratio-tags";
import type { Locale, NaturalSource, Orientation, RatioAnalysis } from "./types";

/** SVG / CSS number syntax: optional sign, digits with an optional fraction, optional exponent. */
const NUMBER_SYNTAX = /^([+-]?)(\d+\.?\d*|\.\d+)(?:[eE]([+-]?\d+))?$/;

/** Exponents beyond this are rejected rather than building enormous BigInts. */
const MAX_EXPONENT = 400;

/**
 * Parses a number written in SVG/CSS syntax (including exponents such as `1e-7` or `2.5E3`)
 * into an exact fraction from its mantissa and decimal exponent. Returns null for anything
 * else. Unlike the calculator's parsePositive, no input-length or magnitude limit applies.
 */
export function decimalToFrac(text: string): Frac | null {
  const match = NUMBER_SYNTAX.exec(text.trim());
  if (!match) return null;
  const sign = match[1] === "-" ? -1n : 1n;
  const [intPart = "", decPart = ""] = (match[2] ?? "").split(".");
  const exponent = Number.parseInt(match[3] ?? "0", 10);
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > MAX_EXPONENT) return null;
  const digits = BigInt((intPart || "0") + decPart);
  const scale = exponent - decPart.length;
  if (scale >= 0) return frac(sign * digits * 10n ** BigInt(scale));
  return frac(sign * digits, 10n ** BigInt(-scale));
}

/** Converts a finite number to an exact fraction via its shortest decimal string. */
export function numberToFrac(value: number): Frac {
  if (Number.isSafeInteger(value)) return frac(BigInt(value));
  return decimalToFrac(String(value)) ?? frac(0n);
}

function ratioLabel(wf: Frac, hf: Frac): string {
  const [a, b] = simplifyRatio(wf, hf);
  return `${a}:${b}`;
}

/** Three-decimal, half-up value of w/h, as `1.778:1`. */
function decimalLabel(wf: Frac, hf: Frac): string {
  // roundFrac(frac(w * 1000, h)) gives thousandths, half up.
  const thousandths = roundFrac(frac(wf.n * 1000n * hf.d, wf.d * hf.n));
  const whole = thousandths / 1000n;
  const fractional = (thousandths % 1000n).toString().padStart(3, "0");
  return `${whole}.${fractional}:1`;
}

function orientationOf(wf: Frac, hf: Frac): Orientation {
  const left = wf.n * hf.d;
  const right = hf.n * wf.d;
  if (left > right) return "Landscape";
  if (left < right) return "Portrait";
  return "Square";
}

/** Megapixels with two decimals (`2.07`), matching deriveLadderRow. */
function megapixelsLabel(w: bigint, h: bigint): string {
  const hundredths = roundFrac(frac(w * h * 100n, 1_000_000n));
  return `${hundredths / 100n}.${(hundredths % 100n).toString().padStart(2, "0")}`;
}

/**
 * Exact rational facts for an SVG viewBox size (decimals allowed). No megapixels and no ratio
 * match: matchImageRatio throws on non-integers, so it is never called here.
 */
export function analyzeRational(wf: Frac, hf: Frac): RatioAnalysis {
  if (wf.n <= 0n || hf.n <= 0n) {
    return {
      ratio: null,
      decimal: null,
      megapixels: null,
      orientation: null,
      match: null,
      hint: null,
    };
  }
  return {
    ratio: ratioLabel(wf, hf),
    decimal: decimalLabel(wf, hf),
    megapixels: null,
    orientation: orientationOf(wf, hf),
    match: null,
    hint: null,
  };
}

/**
 * Facts for a natural size. Integer pixels take the full path (ratio match, megapixels, hint);
 * any non-integer input is routed to the exact rational path and never reaches matchImageRatio.
 */
export function analyzeNatural(w: number, h: number, locale: Locale = "en"): RatioAnalysis {
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return {
      ratio: null,
      decimal: null,
      megapixels: null,
      orientation: null,
      match: null,
      hint: null,
    };
  }

  if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h)) {
    return analyzeRational(numberToFrac(w), numberToFrac(h));
  }

  const wi = BigInt(w);
  const hi = BigInt(h);
  const wf = frac(wi);
  const hf = frac(hi);
  const ratio = ratioLabel(wf, hf);
  const match = matchImageRatio(w, h);
  const platform = platformHint(ratio, locale);
  const hint =
    platform ?? (match === null && isLinkPreviewRatio(w, h) ? linkPreviewHint(locale) : null);

  return {
    ratio,
    decimal: decimalLabel(wf, hf),
    megapixels: megapixelsLabel(wi, hi),
    orientation: orientationOf(wf, hf),
    match,
    hint,
  };
}

/**
 * Facts for a measured size, branching on its provenance. A viewBox is in user units, not
 * pixels: it takes the exact rational path (no megapixels, no raster ratio match) even when its
 * numbers happen to be integers.
 */
export function analyzeMeasured(
  w: number,
  h: number,
  source: NaturalSource,
  locale: Locale = "en",
): RatioAnalysis {
  if (source === "viewBox") {
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
      return analyzeRational(frac(0n), frac(1n));
    }
    return analyzeRational(numberToFrac(w), numberToFrac(h));
  }
  return analyzeNatural(w, h, locale);
}
