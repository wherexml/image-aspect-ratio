// Extension-only ratio metadata: the platform hint table and the 1.91:1 link-preview check
// (spec §3.6). This never imports from src/lib; it is additive data that the website does not
// need. The hint describes a familiar use for a simplified ratio label such as "16:9".

/** Platform hints keyed by simplified ratio label (spec §3.6). */
const PLATFORM_HINTS: Readonly<Record<string, string>> = {
  "16:9": "YouTube, HD video",
  "9:16": "Reels, TikTok, Shorts, Stories",
  "4:5": "Instagram portrait",
  "1:1": "Square post",
  "3:4": "Portrait photo",
  "4:3": "Classic photo, tablet",
  "3:2": "Camera photo",
  "2:3": "Portrait print",
  "21:9": "Ultrawide",
  "32:9": "Ultrawide",
  "16:10": "Laptop display",
  "2:1": "Wide banner",
};

/** Returns the platform hint for a simplified ratio label, or null. */
export function platformHint(ratioLabel: string): string | null {
  return Object.prototype.hasOwnProperty.call(PLATFORM_HINTS, ratioLabel)
    ? (PLATFORM_HINTS[ratioLabel] ?? null)
    : null;
}

/** The fixed text shown for the 1.91:1 link-preview range. */
export const LINK_PREVIEW_HINT = "About 1.91:1 · link preview size";

/**
 * True when w/h is within 1% of 1.91. Integer pixels only; the caller only uses this when no
 * standard ratio match exists.
 */
export function isLinkPreviewRatio(w: number, h: number): boolean {
  if (!(h > 0)) return false;
  const value = w / h;
  return Math.abs(value - 1.91) / 1.91 <= 0.01;
}
