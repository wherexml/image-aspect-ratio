// Display and clipboard strings (spec §4.3). The multiplication sign is U+00D7 with a space on
// each side, matching image-ratio-match.ts. Pure functions; no DOM, no page-derived strings.

import { getMessages } from "./i18n";
import type { Locale, NaturalSource, RatioMatch } from "./types";

/** U+00D7 multiplication sign, spaced, as used across the website. */
export const TIMES = "\u00D7";

/** `1920 × 1080`. */
export function dimensions(w: number, h: number): string {
  return `${w} ${TIMES} ${h}`;
}

/** One-decimal percentage with sign, e.g. `33.3%`. */
export function percent(value: number): string {
  return `${value.toFixed(1)}%`;
}

/** Converts a ratio label `16:9` to the CSS shorthand value `16 / 9`. */
function ratioToCss(ratio: string): string {
  const [a = "", b = ""] = ratio.split(":");
  return `${a} / ${b}`;
}

/** Clipboard text for the size button: `1920 × 1080`. */
export function copySize(w: number, h: number): string {
  return dimensions(w, h);
}

/** Clipboard text for the ratio button: `16:9`. */
export function copyRatio(ratio: string): string {
  return ratio;
}

/** Clipboard text for the CSS button: `aspect-ratio: 16 / 9;`. */
export function copyCss(ratio: string): string {
  return `aspect-ratio: ${ratioToCss(ratio)};`;
}

/** Clipboard text for the summary button: `1920 × 1080 px · 16:9 (1.778:1) · 2.07 MP`. */
export function copySummary(input: {
  w: number;
  h: number;
  ratio: string;
  decimal: string;
  megapixels: string;
}): string {
  return (
    `${dimensions(input.w, input.h)} px · ${input.ratio} ` +
    `(${input.decimal}) · ${input.megapixels} MP`
  );
}

/** Formats a device-pixel-ratio multiplier without a trailing zero, e.g. `2`, `1.5`. */
export function dprLabel(dpr: number): string {
  return Number.isInteger(dpr) ? String(dpr) : String(Number(dpr.toFixed(2)));
}

/**
 * Rendered size with device pixels when DPR ≠ 1 (spec §3.5). Floats are rounded to whole CSS px;
 * a simplified integer ratio is never shown for rendered floats.
 */
export function renderedText(w: number, h: number, dpr: number, locale: Locale = "en"): string {
  const m = getMessages(locale);
  const cssW = Math.round(w);
  const cssH = Math.round(h);
  const cssDims = dimensions(cssW, cssH);
  if (!Number.isFinite(dpr) || dpr === 1) {
    return m.renderedCssOnly(cssDims);
  }
  const devW = Math.round(w * dpr);
  const devH = Math.round(h * dpr);
  return m.renderedWithDpr(cssDims, dimensions(devW, devH), dprLabel(dpr));
}

/** `1.778:1 · Landscape` (with optional localized orientation). */
export function decimalOrientation(decimal: string | null, orientation: string | null): string {
  if (decimal && orientation) return `${decimal} · ${orientation}`;
  return decimal ?? orientation ?? "";
}

/** `1920 × 1080 px · 2.07 MP`, or just the size when megapixels are unavailable. */
export function naturalLine(w: number, h: number, megapixels: string | null): string {
  return megapixels ? `${dimensions(w, h)} px · ${megapixels} MP` : `${dimensions(w, h)} px`;
}

/** `24 × 24 viewBox units`: SVG user units, never presented as raster pixels. */
export function viewBoxLine(w: number, h: number, locale: Locale = "en"): string {
  return `${dimensions(w, h)} ${getMessages(locale).viewBoxUnits}`;
}

/** Formats an exact or near standard ratio match in the chosen locale. */
export function matchText(match: RatioMatch, locale: Locale = "en"): string {
  const m = getMessages(locale);
  if (match.kind === "exact") return m.matchExact(match.label);
  const target = dimensions(match.targetWidth, match.targetHeight);
  return match.action === "crop"
    ? m.matchNearCrop(match.label, target)
    : m.matchNearPad(match.label, target);
}

/**
 * The provenance note under the natural size, shared by the card and the popup:
 * - a video stream: `Current stream`
 * - an SVG: `viewBox units, not pixels`
 * - a responsive image whose probe failed: `density-corrected`
 * - a probed file at another density: `served at 1.5x` (any measured density, not only 2x)
 * - an image-set() candidate chosen by device pixel ratio: `image-set() estimate`
 */
export function sourceNote(
  input: {
    naturalSource: NaturalSource;
    density: number | null;
    estimate: boolean;
  },
  locale: Locale = "en",
): string | null {
  const m = getMessages(locale);
  const parts: string[] = [];
  switch (input.naturalSource) {
    case "stream":
      parts.push(m.noteCurrentStream);
      break;
    case "viewBox":
      parts.push(m.noteViewBoxNotPixels);
      break;
    case "density-corrected":
      parts.push(m.noteDensityCorrected);
      break;
    default:
      break;
  }
  if (
    input.naturalSource === "file" &&
    input.density !== null &&
    Number.isFinite(input.density) &&
    input.density !== 1
  ) {
    parts.push(m.noteServedAt(dprLabel(input.density)));
  }
  if (input.estimate) parts.push(m.noteImageSetEstimate);
  return parts.length > 0 ? parts.join(" · ") : null;
}
