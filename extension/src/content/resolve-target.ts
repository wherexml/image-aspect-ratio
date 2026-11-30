// Right-click target resolution (spec §3.2). A context-menu click gives no DOM node and no
// coordinates, so this matches candidates by URL and is honest when it cannot be sure. It is the
// only safe way to find the clicked element without a pre-installed listener (which would need
// host permissions).

const SVG_NS = "http://www.w3.org/2000/svg";

export type ResolveMediaKind = "image" | "video" | "svg";

export type ResolveOutcome =
  | { kind: "element"; element: Element; mediaKind: ResolveMediaKind; duplicates: number }
  | { kind: "picker"; notice: string };

interface Scored {
  element: Element;
  mediaKind: ResolveMediaKind;
  score: number;
}

/** Normalises a URL against the document base; returns the input unchanged on failure. */
function normalise(value: string): string {
  try {
    return new URL(value, document.baseURI).href;
  } catch {
    return value;
  }
}

/** Collects every element, descending into open shadow roots. */
function allElements(root: Document | ShadowRoot): Element[] {
  const out: Element[] = [];
  const walk = (node: Document | ShadowRoot): void => {
    for (const element of node.querySelectorAll("*")) {
      out.push(element);
      const shadow = element.shadowRoot;
      if (shadow) walk(shadow);
    }
  };
  walk(root);
  return out;
}

/**
 * The candidate URLs of a srcset, tokenised as the HTML specification does: a URL runs to the
 * next whitespace, so commas inside a URL (for example a CDN transform such as
 * `w_400,h_300`) are kept; trailing commas end a candidate that has no descriptors; and
 * descriptors run to the next comma outside parentheses.
 */
export function srcsetUrls(srcset: string | null): string[] {
  if (!srcset) return [];
  const urls: string[] = [];
  let i = 0;
  const length = srcset.length;
  const isSpace = (ch: string | undefined): boolean => ch !== undefined && /\s/.test(ch);
  while (i < length) {
    while (i < length && (isSpace(srcset[i]) || srcset[i] === ",")) i += 1;
    if (i >= length) break;
    let url = "";
    while (i < length && !isSpace(srcset[i])) {
      url += srcset[i];
      i += 1;
    }
    if (url.endsWith(",")) {
      url = url.replace(/,+$/, "");
    } else {
      let depth = 0;
      while (i < length) {
        const ch = srcset[i];
        if (ch === "(") depth += 1;
        else if (ch === ")") depth = Math.max(0, depth - 1);
        else if (ch === "," && depth === 0) break;
        i += 1;
      }
    }
    if (url !== "") urls.push(url);
  }
  return urls;
}

function scoreImage(image: HTMLImageElement, target: string): number {
  let score = 0;
  if (image.currentSrc && normalise(image.currentSrc) === target) score = Math.max(score, 3);
  const srcAttr = image.getAttribute("src");
  if (srcAttr && normalise(srcAttr) === target) score = Math.max(score, 2);
  for (const url of srcsetUrls(image.getAttribute("srcset"))) {
    if (normalise(url) === target) score = Math.max(score, 1);
  }
  const picture = image.closest("picture");
  if (picture) {
    for (const source of picture.querySelectorAll("source")) {
      for (const url of srcsetUrls(source.getAttribute("srcset"))) {
        if (normalise(url) === target) score = Math.max(score, 1);
      }
    }
  }
  return score;
}

function scoreInputImage(input: HTMLInputElement, target: string): number {
  const srcAttr = input.getAttribute("src");
  return srcAttr && normalise(srcAttr) === target ? 2 : 0;
}

function scoreSvg(svg: SVGSVGElement, target: string): number {
  let score = 0;
  for (const image of svg.querySelectorAll("image")) {
    const href = image.getAttribute("href") ?? image.getAttribute("xlink:href");
    if (href && normalise(href) === target) score = Math.max(score, 2);
  }
  return score;
}

function scoreVideo(video: HTMLVideoElement, target: string): number {
  let score = 0;
  const loaded = video.currentSrc !== "";
  if (loaded && normalise(video.currentSrc) === target) score = Math.max(score, 3);
  const srcAttr = video.getAttribute("src");
  if (srcAttr && normalise(srcAttr) === target) score = Math.max(score, 2);
  if (!loaded) {
    const poster = video.getAttribute("poster");
    if (poster && normalise(poster) === target) score = Math.max(score, 2);
  }
  for (const source of video.querySelectorAll("source")) {
    const src = source.getAttribute("src");
    if (src && normalise(src) === target) score = Math.max(score, 1);
  }
  return score;
}

function isRendered(element: Element): boolean {
  const style = getComputedStyle(element);
  if (style.display === "none" || style.visibility === "hidden") return false;
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function intersectsViewport(element: Element): boolean {
  const rect = element.getBoundingClientRect();
  return (
    rect.bottom > 0 &&
    rect.right > 0 &&
    rect.top < window.innerHeight &&
    rect.left < window.innerWidth
  );
}

function visibleArea(element: Element): number {
  const rect = element.getBoundingClientRect();
  const w = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
  const h = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
  return w * h;
}

function naturalSignature(scored: Scored): string {
  const element = scored.element;
  if (element instanceof HTMLImageElement)
    return `${element.naturalWidth}x${element.naturalHeight}`;
  if (element instanceof HTMLVideoElement) return `${element.videoWidth}x${element.videoHeight}`;
  return "svg";
}

function signature(scored: Scored): string {
  const rect = scored.element.getBoundingClientRect();
  const fit = getComputedStyle(scored.element).objectFit;
  return `${naturalSignature(scored)}|${Math.round(rect.width)}x${Math.round(rect.height)}|${fit}`;
}

function collectScored(elements: Element[], target: string): Scored[] {
  const scored: Scored[] = [];
  const seenSvg = new Set<Element>();
  for (const element of elements) {
    if (element instanceof HTMLImageElement) {
      const score = scoreImage(element, target);
      if (score > 0) scored.push({ element, mediaKind: "image", score });
    } else if (element instanceof HTMLInputElement && element.type === "image") {
      const score = scoreInputImage(element, target);
      if (score > 0) scored.push({ element, mediaKind: "image", score });
    } else if (element instanceof HTMLVideoElement) {
      const score = scoreVideo(element, target);
      if (score > 0) scored.push({ element, mediaKind: "video", score });
    } else if (element.namespaceURI === SVG_NS && element.tagName.toLowerCase() === "image") {
      const owner = (element as SVGImageElement).ownerSVGElement;
      if (owner && !seenSvg.has(owner)) {
        const score = scoreSvg(owner, target);
        if (score > 0) {
          seenSvg.add(owner);
          scored.push({ element: owner, mediaKind: "svg", score });
        }
      }
    }
  }
  return scored;
}

const PICKER_NOTICE = "Couldn't find that item automatically. Click it to check.";

/** Resolves a right-click to a target element, a duplicate group, or a picker fallback. */
export function resolveTarget(options: {
  mediaType: "image" | "video" | "audio" | undefined;
  srcUrl: string | undefined;
  root?: Document | ShadowRoot;
}): ResolveOutcome {
  const root = options.root ?? document;
  const elements = allElements(root);

  if (options.srcUrl) {
    const target = normalise(options.srcUrl);
    const scored = collectScored(elements, target);
    if (scored.length > 0) {
      const topScore = Math.max(...scored.map((candidate) => candidate.score));
      const group = scored.filter((candidate) => candidate.score === topScore);
      // Hidden candidates are never selected: if every top-scoring candidate is hidden, fall
      // through to the video and picker fallbacks below instead of locking an unmeasurable node.
      const rendered = group.filter((candidate) => isRendered(candidate.element));
      const inView = rendered.filter((candidate) => intersectsViewport(candidate.element));
      const kept = inView.length > 0 ? inView : rendered;

      const first = kept[0];
      if (first) {
        if (kept.length === 1) {
          return {
            kind: "element",
            element: first.element,
            mediaKind: first.mediaKind,
            duplicates: 1,
          };
        }
        const signatures = new Set(kept.map(signature));
        if (signatures.size === 1) {
          return {
            kind: "element",
            element: first.element,
            mediaKind: first.mediaKind,
            duplicates: 1,
          };
        }
        const largest = kept.reduce((best, candidate) =>
          visibleArea(candidate.element) > visibleArea(best.element) ? candidate : best,
        );
        return {
          kind: "element",
          element: largest.element,
          mediaKind: largest.mediaKind,
          duplicates: kept.length,
        };
      }
    }
  }

  if (options.mediaType === "video") {
    const videos = elements.filter(
      (element): element is HTMLVideoElement =>
        element instanceof HTMLVideoElement && isRendered(element) && intersectsViewport(element),
    );
    const only = videos[0];
    if (videos.length === 1 && only) {
      return { kind: "element", element: only, mediaKind: "video", duplicates: 1 };
    }
  }

  return { kind: "picker", notice: PICKER_NOTICE };
}
