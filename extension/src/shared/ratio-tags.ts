// Extension-only ratio metadata: the platform hint table and the 1.91:1 link-preview check
// (spec §3.6). This never imports from src/lib; it is additive data that the website does not
// need. The hint describes a familiar use for a simplified ratio label such as "16:9".

import { getMessages } from "./i18n";
import type { Locale } from "./types";

/** Returns the localized platform hint for a simplified ratio label, or null. */
export function platformHint(ratioLabel: string, locale: Locale = "en"): string | null {
  const hints = getMessages(locale).platformHints;
  return Object.prototype.hasOwnProperty.call(hints, ratioLabel)
    ? (hints[ratioLabel] ?? null)
    : null;
}

/** The fixed English text shown for the 1.91:1 link-preview range. */
export const LINK_PREVIEW_HINT = "About 1.91:1 · link preview size";

/** Localized link-preview hint for ~1.91:1 images. */
export function linkPreviewHint(locale: Locale = "en"): string {
  return getMessages(locale).linkPreviewHint;
}

/**
 * True when w/h is within 1% of 1.91. Integer pixels only; the caller only uses this when no
 * standard ratio match exists.
 */
export function isLinkPreviewRatio(w: number, h: number): boolean {
  if (!(h > 0)) return false;
  const value = w / h;
  return Math.abs(value - 1.91) / 1.91 <= 0.01;
}
