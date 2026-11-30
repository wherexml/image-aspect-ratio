// The only module that reads layout (spec §3.4). It turns a chosen element into serialisable
// MediaFacts; everything downstream (analyze, classifyFit, formatting, links) is pure. Natural
// sizes are integer pixels for raster media; an SVG may carry a fractional viewBox size in user
// units. A probe request is returned for responsive images, image inputs and backgrounds, to be
// resolved on lock (never on hover). `facts.natural` is always the intrinsic CSS size used for
// fit; probed file pixels are kept separately by the controller.

import type { Frac } from "../../../src/lib/ratio";
import { analyzeRational, decimalToFrac } from "../shared/analyze";
import type { FitMode, MediaFacts, MediaKind, NaturalSource } from "../shared/types";
import { parseBackgroundSize, selectBackgroundImage } from "./css-background";

/** Where a probed URL came from; bounded, never page text. */
export type ProbeOrigin = "responsive" | "input" | "url" | "image-set";

export interface ProbeRequest {
  url: string;
  origin: ProbeOrigin;
  /**
   * Candidate resolution in dppx for backgrounds (1 for url(), the image-set() descriptor
   * otherwise), used to turn file pixels into the intrinsic CSS size. Null for images, whose
   * intrinsic size the browser already reports.
   */
  res: number | null;
}

export interface CollectResult {
  facts: MediaFacts;
  /** What to probe on lock for file pixels, or null. */
  probe: ProbeRequest | null;
}

function readPx(style: CSSStyleDeclaration, property: string): number {
  const value = Number.parseFloat(style.getPropertyValue(property));
  return Number.isFinite(value) ? value : 0;
}

/** Content box in CSS px, subtracting padding and border under box-sizing: border-box (§3.4). */
function contentBox(element: Element): { w: number; h: number } {
  const style = getComputedStyle(element);
  let w = readPx(style, "width");
  let h = readPx(style, "height");
  if (style.boxSizing === "border-box") {
    w -=
      readPx(style, "padding-left") +
      readPx(style, "padding-right") +
      readPx(style, "border-left-width") +
      readPx(style, "border-right-width");
    h -=
      readPx(style, "padding-top") +
      readPx(style, "padding-bottom") +
      readPx(style, "border-top-width") +
      readPx(style, "border-bottom-width");
  }
  return { w: Math.max(0, w), h: Math.max(0, h) };
}

/** Padding box in CSS px, used for backgrounds (§3.4). */
function paddingBox(element: Element): { w: number; h: number } {
  const style = getComputedStyle(element);
  let w = readPx(style, "width");
  let h = readPx(style, "height");
  if (style.boxSizing === "border-box") {
    w -= readPx(style, "border-left-width") + readPx(style, "border-right-width");
    h -= readPx(style, "border-top-width") + readPx(style, "border-bottom-width");
  } else {
    w += readPx(style, "padding-left") + readPx(style, "padding-right");
    h += readPx(style, "padding-top") + readPx(style, "padding-bottom");
  }
  return { w: Math.max(0, w), h: Math.max(0, h) };
}

function toFitMode(value: string): FitMode {
  return isFitMode(value) ? value : "fill";
}

function imageFit(element: Element): FitMode {
  return toFitMode(getComputedStyle(element).objectFit);
}

function isFitMode(value: string): value is FitMode {
  return (
    value === "fill" ||
    value === "contain" ||
    value === "cover" ||
    value === "none" ||
    value === "scale-down"
  );
}

/**
 * The UA stylesheet gives video `object-fit: contain`, so a computed `fill` is an explicit
 * author choice and is preserved (an explicitly stretched video must be diagnosed as stretched).
 * The contain default applies only when no usable computed value exists (§3.4).
 */
export function videoFit(element: Element): FitMode {
  const value = getComputedStyle(element).objectFit.trim();
  return isFitMode(value) ? value : "contain";
}

/** preserveAspectRatio → fit: none → fill, slice → cover, meet/default → contain (§3.4). */
function svgFit(svg: SVGSVGElement): FitMode {
  const value = (svg.getAttribute("preserveAspectRatio") ?? "").toLowerCase();
  if (value.includes("none")) return "fill";
  if (value.includes("slice")) return "cover";
  return "contain";
}

/** Detailed viewBox result carrying both exact rational fractions and finite user-unit numbers. */
export interface ParsedViewBox {
  w: number;
  h: number;
  wf: Frac;
  hf: Frac;
  wText: string;
  hText: string;
}

/**
 * Parses all four viewBox tokens with SVG number syntax (exponents allowed, no calculator input
 * limits). Validates minX and minY as well as positive width and height, and preserves exact
 * fractions so high-precision decimals (such as `1.0000000000000001`) are not lost to `Number()`.
 */
export function parseViewBoxDetailed(raw: string | null): ParsedViewBox | null {
  if (!raw) return null;
  const parts = raw.trim().split(/(?:\s*,\s*|\s+)/);
  if (parts.length !== 4) return null;
  const wText = parts[2] ?? "";
  const hText = parts[3] ?? "";
  const minX = decimalToFrac(parts[0] ?? "");
  const minY = decimalToFrac(parts[1] ?? "");
  const wf = decimalToFrac(wText);
  const hf = decimalToFrac(hText);
  if (minX === null || minY === null || wf === null || hf === null || wf.n <= 0n || hf.n <= 0n) {
    return null;
  }
  const width = Number(wText);
  const height = Number(hText);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  if (analyzeRational(wf, hf).ratio === null) return null;
  return { w: width, h: height, wf, hf, wText, hText };
}

/** Parses viewBox user-unit width and height, returning null for missing or invalid viewBoxes. */
export function parseViewBox(raw: string | null): { w: number; h: number } | null {
  const parsed = parseViewBoxDetailed(raw);
  return parsed ? { w: parsed.w, h: parsed.h } : null;
}

function facts(
  kind: MediaKind,
  natural: { w: number; h: number } | null,
  naturalSource: NaturalSource,
  box: { w: number; h: number },
  fit: FitMode | "custom",
  naturalFrac?: { w: Frac; h: Frac; wText?: string; hText?: string },
): MediaFacts {
  return {
    kind,
    natural,
    naturalFrac,
    naturalSource,
    box,
    fit,
    dpr: window.devicePixelRatio || 1,
  };
}

/** Builds MediaFacts for a chosen element of a known kind (spec §3.4). */
export function collectFacts(element: Element, kind: MediaKind): CollectResult {
  if (kind === "image" && element instanceof HTMLImageElement) {
    const box = contentBox(element);
    const fit = imageFit(element);
    const responsive = element.hasAttribute("srcset") || element.closest("picture") !== null;
    if (element.naturalWidth === 0) {
      return { facts: facts("image", null, "none", box, fit), probe: null };
    }
    const natural = { w: element.naturalWidth, h: element.naturalHeight };
    if (responsive) {
      const url = element.currentSrc || element.src || "";
      const probe: ProbeRequest | null = url ? { url, origin: "responsive", res: null } : null;
      return { facts: facts("image", natural, "density-corrected", box, fit), probe };
    }
    return { facts: facts("image", natural, "file", box, fit), probe: null };
  }

  if (kind === "image" && element instanceof HTMLInputElement) {
    // An image button exposes no natural size: probe its src on lock.
    const box = contentBox(element);
    const url = element.type === "image" ? element.src : "";
    const probe: ProbeRequest | null = url ? { url, origin: "input", res: null } : null;
    return { facts: facts("image", null, "none", box, imageFit(element)), probe };
  }

  if (kind === "video" && element instanceof HTMLVideoElement) {
    const box = contentBox(element);
    const fit = videoFit(element);
    if (element.videoWidth === 0) {
      return { facts: facts("video", null, "none", box, fit), probe: null };
    }
    const natural = { w: element.videoWidth, h: element.videoHeight };
    return { facts: facts("video", natural, "stream", box, fit), probe: null };
  }

  if (kind === "canvas" && element instanceof HTMLCanvasElement) {
    const box = contentBox(element);
    const natural = { w: element.width, h: element.height };
    return { facts: facts("canvas", natural, "bitmap", box, imageFit(element)), probe: null };
  }

  if (kind === "svg" && element instanceof SVGSVGElement) {
    const box = contentBox(element);
    const fit = svgFit(element);
    const viewBox = parseViewBoxDetailed(element.getAttribute("viewBox"));
    if (viewBox === null) {
      return { facts: facts("svg", null, "none", box, fit), probe: null };
    }
    return {
      facts: facts("svg", { w: viewBox.w, h: viewBox.h }, "viewBox", box, fit, {
        w: viewBox.wf,
        h: viewBox.hf,
        wText: viewBox.wText,
        hText: viewBox.hText,
      }),
      probe: null,
    };
  }

  if (kind === "background") {
    const box = paddingBox(element);
    const style = getComputedStyle(element);
    const dpr = window.devicePixelRatio || 1;
    const selection = selectBackgroundImage(style.backgroundImage, dpr);
    // Use the background-size entry of the same layer the image came from.
    const fit = parseBackgroundSize(style.backgroundSize, selection?.layer ?? 0);
    const probe: ProbeRequest | null = selection
      ? {
          url: selection.url,
          origin: selection.fromImageSet ? "image-set" : "url",
          res: selection.res,
        }
      : null;
    return { facts: facts("background", null, "none", box, fit), probe };
  }

  // Unexpected pairing: report a box-only, unmeasurable result.
  return {
    facts: facts(kind, null, "none", contentBox(element), "custom"),
    probe: null,
  };
}
