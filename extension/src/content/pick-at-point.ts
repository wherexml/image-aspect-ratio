// Picker hit testing (spec §3.3). Resolves a viewport point to the media under the cursor,
// descending into open shadow roots and skipping the extension's own host. Priority walks top to
// bottom: video, loaded img, canvas, owning svg, background-image, then iframe (a notice).

import { parseBackgroundImage } from "./css-background";

export type PickMediaKind = "image" | "video" | "canvas" | "svg" | "background";

export type PickResult =
  { kind: PickMediaKind; element: Element } | { kind: "iframe" } | { kind: "none" };

/** A cached rect used to recover media with `pointer-events: none`, which hit testing skips. */
export interface RectEntry {
  element: Element;
  kind: PickMediaKind;
  rect: DOMRect;
}

interface Candidate {
  kind: PickMediaKind | "iframe";
  element: Element;
}

const ICON_LIMIT = 24;

/** elementsFromPoint, descending into open shadow roots, with the extension host removed. */
function deepElementsFromPoint(x: number, y: number, host: Element): Element[] {
  const out: Element[] = [];
  const seen = new Set<Element>();
  const queue: Element[] = [...document.elementsFromPoint(x, y)];
  while (queue.length > 0) {
    const element = queue.shift();
    if (!element || seen.has(element)) continue;
    seen.add(element);
    if (element === host || host.contains(element)) continue;
    out.push(element);
    const shadow = element.shadowRoot;
    if (shadow) {
      queue.unshift(...shadow.elementsFromPoint(x, y));
    }
  }
  return out;
}

/** The outermost owning <svg> for an element inside an SVG, or null. */
function outermostSvg(element: Element): SVGSVGElement | null {
  let svg = element.closest("svg");
  while (svg?.parentElement) {
    const ancestor = svg.parentElement.closest("svg");
    if (!ancestor) break;
    svg = ancestor;
  }
  return svg as SVGSVGElement | null;
}

function hasBackgroundImage(element: Element): boolean {
  const dpr = window.devicePixelRatio || 1;
  return parseBackgroundImage(getComputedStyle(element).backgroundImage, dpr) !== null;
}

/** Classifies one element against the §3.3 rules, or null if it is not a candidate. */
function classify(element: Element): Candidate | null {
  if (element instanceof HTMLVideoElement) return { kind: "video", element };
  if (element instanceof HTMLImageElement && element.naturalWidth > 0) {
    return { kind: "image", element };
  }
  if (element instanceof HTMLCanvasElement) return { kind: "canvas", element };
  const svg = outermostSvg(element);
  if (svg) return { kind: "svg", element: svg };
  if (hasBackgroundImage(element)) return { kind: "background", element };
  if (element instanceof HTMLIFrameElement) return { kind: "iframe", element };
  return null;
}

function toResult(candidate: Candidate): PickResult {
  return candidate.kind === "iframe"
    ? { kind: "iframe" }
    : { kind: candidate.kind, element: candidate.element };
}

function area(rect: DOMRect): number {
  return rect.width * rect.height;
}

/** Resolves a point to the media under it (spec §3.3). */
export function pickAtPoint(
  x: number,
  y: number,
  context: { host: Element; rectCache?: RectEntry[] },
): PickResult {
  const stack = deepElementsFromPoint(x, y, context.host);

  const candidates: { candidate: Candidate; rect: DOMRect }[] = [];
  const seen = new Set<Element>();
  for (const element of stack) {
    const candidate = classify(element);
    if (!candidate || seen.has(candidate.element)) continue;
    seen.add(candidate.element);
    candidates.push({ candidate, rect: candidate.element.getBoundingClientRect() });
  }

  for (let i = 0; i < candidates.length; i += 1) {
    const current = candidates[i];
    if (!current) continue;
    const tiny = current.rect.width < ICON_LIMIT && current.rect.height < ICON_LIMIT;
    if (tiny) {
      const largerBeneath = candidates
        .slice(i + 1)
        .some((other) => area(other.rect) > area(current.rect));
      if (largerBeneath) continue;
    }
    return toResult(current.candidate);
  }

  // Fallback for pointer-events: none media, which hit testing skips (spec §3.3). Entries whose
  // element has since been removed are ignored.
  const cache = (context.rectCache ?? []).filter((entry) => entry.element.isConnected);
  let smallest: RectEntry | null = null;
  for (const entry of cache) {
    const r = entry.rect;
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
      if (smallest === null || area(r) < area(smallest.rect)) smallest = entry;
    }
  }
  if (smallest) return { kind: smallest.kind, element: smallest.element };

  return { kind: "none" };
}

const MEDIA_SELECTOR = "img, video, canvas, svg";

function rectKind(node: Element): PickMediaKind {
  if (node instanceof HTMLVideoElement) return "video";
  if (node instanceof HTMLImageElement) return "image";
  if (node instanceof HTMLCanvasElement) return "canvas";
  return "svg";
}

function isMeasurable(node: Element, rect: DOMRect): boolean {
  if (!node.isConnected || rect.width <= 0 || rect.height <= 0) return false;
  const style = getComputedStyle(node);
  return style.display !== "none" && style.visibility !== "hidden";
}

/**
 * Builds the fallback rect cache for `pointer-events: none` media (spec §3.3). Descends into
 * open shadow roots, skips the extension host, nested `<svg>` children of an outer svg, and
 * hidden, zero-size or disconnected nodes. Rebuild it whenever geometry may have changed
 * (scroll, resize) before hit testing against it.
 */
export function buildRectCache(
  root: Document | ShadowRoot = document,
  host?: Element,
): RectEntry[] {
  const entries: RectEntry[] = [];
  const walk = (scope: Document | ShadowRoot): void => {
    for (const node of scope.querySelectorAll("*")) {
      if (host && (node === host || host.contains(node))) continue;
      if (node.matches(MEDIA_SELECTOR)) {
        const nestedSvg =
          node.tagName.toLowerCase() === "svg" && Boolean(node.parentElement?.closest("svg"));
        if (!nestedSvg) {
          const rect = node.getBoundingClientRect();
          if (isMeasurable(node, rect)) entries.push({ element: node, kind: rectKind(node), rect });
        }
      }
      const shadow = node.shadowRoot;
      if (shadow) walk(shadow);
    }
  };
  walk(root);
  return entries;
}
