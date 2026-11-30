// Parses computed `background-image` and `background-size` values (spec §3.4). Pure string work:
// no DOM access, so it is unit-testable without a browser. Handles url(), image-set() and
// -webkit-image-set() with quoted, unquoted and escaped-parenthesis URLs (escapes are honoured
// inside and outside quotes), gradients, and multiple layers. The selected layer's index is
// returned so the matching entry of a repeated `background-size` list can be used.

import type { FitMode } from "../shared/types";

/** The chosen background image and where it came from. */
export interface BackgroundSelection {
  url: string;
  /** Zero-based index of the background layer the URL came from. */
  layer: number;
  /** Resolution of the chosen candidate in dppx (1 for a plain url()). */
  res: number;
  /** True when the URL is an image-set() candidate chosen by device pixel ratio (a best guess). */
  fromImageSet: boolean;
}

/**
 * Splits a CSS value on top-level separators, respecting parentheses, quotes and backslash
 * escapes. `separator` is "," for lists or "space" for whitespace-separated tokens.
 */
function splitTopLevel(value: string, separator: "," | "space" = ","): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let current = "";
  const isSeparator = (ch: string): boolean => (separator === "," ? ch === "," : /\s/.test(ch));
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i] ?? "";
    if (ch === "\\" && i + 1 < value.length) {
      // An escaped character never opens or closes anything.
      current += ch + (value[i + 1] ?? "");
      i += 1;
      continue;
    }
    if (quote !== null) {
      current += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
    } else if (ch === "(") {
      depth += 1;
      current += ch;
    } else if (ch === ")") {
      depth = Math.max(0, depth - 1);
      current += ch;
    } else if (depth === 0 && isSeparator(ch)) {
      if (current.trim() !== "") parts.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim() !== "") parts.push(current.trim());
  return parts;
}

/**
 * Parses `name(inner)` where the closing parenthesis matches the opening one and nothing
 * follows it. Returns null otherwise.
 */
function parseFunction(token: string): { name: string; inner: string } | null {
  const open = token.indexOf("(");
  if (open <= 0) return null;
  const name = token.slice(0, open).trim().toLowerCase();
  if (!/^-?[a-z][a-z0-9-]*$/.test(name)) return null;
  let depth = 0;
  let quote: string | null = null;
  for (let i = open; i < token.length; i += 1) {
    const ch = token[i] ?? "";
    if (ch === "\\") {
      i += 1;
      continue;
    }
    if (quote !== null) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(") depth += 1;
    else if (ch === ")") {
      depth -= 1;
      if (depth === 0) {
        if (token.slice(i + 1).trim() !== "") return null;
        return { name, inner: token.slice(open + 1, i) };
      }
    }
  }
  return null;
}

/** Resolves backslash escapes (CSS escapes, including hex escapes) in a string. */
function unescapeCss(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i] ?? "";
    if (ch !== "\\") {
      out += ch;
      continue;
    }
    const hex = /^[0-9a-fA-F]{1,6}/.exec(raw.slice(i + 1));
    if (hex) {
      const code = Number.parseInt(hex[0], 16);
      out += code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "�";
      i += hex[0].length;
      if (/\s/.test(raw[i + 1] ?? "")) i += 1;
    } else {
      out += raw[i + 1] ?? "";
      i += 1;
    }
  }
  return out;
}

/** Reads a quoted CSS string, or null if the text is not exactly one quoted string. */
function readString(text: string): string | null {
  const s = text.trim();
  const first = s[0];
  if (first !== '"' && first !== "'") return null;
  for (let i = 1; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === "\\") {
      i += 1;
    } else if (ch === first) {
      return i === s.length - 1 ? unescapeCss(s.slice(1, i)) : null;
    }
  }
  return null;
}

/** Reads the URL from a `url(...)` token's inner text (quoted or unquoted). */
function readUrlInner(inner: string): string | null {
  const trimmed = inner.trim();
  if (trimmed === "") return null;
  const quoted = readString(trimmed);
  if (quoted !== null) return quoted === "" ? null : quoted;
  if (trimmed[0] === '"' || trimmed[0] === "'") return null;
  const url = unescapeCss(trimmed).trim();
  return url === "" ? null : url;
}

/** Image types an image-set() `type()` may name for a candidate to be considered. */
const SUPPORTED_TYPES: ReadonlySet<string> = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/svg+xml",
]);

const RESOLUTION = /^(\d*\.?\d+(?:e[+-]?\d+)?)(x|dppx|dpi|dpcm)$/i;

function resolutionToDppx(value: number, unit: string): number {
  switch (unit.toLowerCase()) {
    case "dpi":
      return value / 96;
    case "dpcm":
      return (value * 2.54) / 96;
    default:
      return value;
  }
}

interface SetCandidate {
  url: string;
  res: number;
}

/**
 * Parses one image-set() entry: a url() or string image, then at most one resolution and at
 * most one type(). Anything else (a gradient image, an unknown descriptor or type) is unknown
 * and yields null, so it is never probed.
 */
function parseCandidate(entry: string): SetCandidate | null {
  const [image, ...descriptors] = splitTopLevel(entry, "space");
  if (image === undefined) return null;

  let url = readString(image);
  if (url === null) {
    const fn = parseFunction(image);
    if (fn === null || fn.name !== "url") return null;
    url = readUrlInner(fn.inner);
  }
  if (url === null || url === "") return null;

  let res: number | null = null;
  let typed = false;
  for (const descriptor of descriptors) {
    const resolution = RESOLUTION.exec(descriptor);
    if (resolution && res === null) {
      const value = resolutionToDppx(Number.parseFloat(resolution[1] ?? ""), resolution[2] ?? "");
      if (!Number.isFinite(value) || value <= 0) return null;
      res = value;
      continue;
    }
    const fn = parseFunction(descriptor);
    if (fn && fn.name === "type" && !typed) {
      const mime = readString(fn.inner);
      if (mime === null || !SUPPORTED_TYPES.has(mime.toLowerCase())) return null;
      typed = true;
      continue;
    }
    return null;
  }
  return { url, res: res ?? 1 };
}

/** Chooses the smallest candidate at or above the DPR, else the largest (spec §3.4). */
function chooseFromImageSet(inner: string, dpr: number): SetCandidate | null {
  const candidates = splitTopLevel(inner)
    .map(parseCandidate)
    .filter((candidate): candidate is SetCandidate => candidate !== null);

  let atOrAbove: SetCandidate | null = null;
  let largest: SetCandidate | null = null;
  for (const candidate of candidates) {
    if (largest === null || candidate.res > largest.res) largest = candidate;
    if (candidate.res >= dpr && (atOrAbove === null || candidate.res < atOrAbove.res)) {
      atOrAbove = candidate;
    }
  }
  return atOrAbove ?? largest;
}

/**
 * Returns the first measurable background layer (url() or image-set()) with its layer index
 * and candidate metadata, or null for `none` or gradient-only values.
 */
export function selectBackgroundImage(value: string, dpr: number): BackgroundSelection | null {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.toLowerCase() === "none") return null;
  const ratio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;

  const layers = splitTopLevel(trimmed);
  for (let layer = 0; layer < layers.length; layer += 1) {
    const fn = parseFunction(layers[layer] ?? "");
    if (fn === null) continue;
    if (fn.name === "url") {
      const url = readUrlInner(fn.inner);
      if (url !== null) return { url, layer, res: 1, fromImageSet: false };
    } else if (fn.name === "image-set" || fn.name === "-webkit-image-set") {
      const candidate = chooseFromImageSet(fn.inner, ratio);
      if (candidate !== null) {
        return { url: candidate.url, layer, res: candidate.res, fromImageSet: true };
      }
    }
    // Gradients and other functions carry no measurable image; skip them.
  }
  return null;
}

/** The chosen background image URL, or null (see selectBackgroundImage). */
export function parseBackgroundImage(value: string, dpr: number): string | null {
  return selectBackgroundImage(value, dpr)?.url ?? null;
}

/**
 * Maps the `background-size` entry for one layer to a fit mode, or `custom` for anything
 * unmapped (§3.4). A shorter size list repeats, as in CSS.
 */
export function parseBackgroundSize(value: string, layer = 0): FitMode | "custom" {
  const entries = splitTopLevel(value.trim().toLowerCase());
  if (entries.length === 0) return "custom";
  const v = (entries[layer % entries.length] ?? "").replace(/\s+/g, " ");
  if (v === "cover") return "cover";
  if (v === "contain") return "contain";
  if (v === "auto" || v === "auto auto") return "none";
  if (v === "100% 100%") return "fill";
  return "custom";
}
