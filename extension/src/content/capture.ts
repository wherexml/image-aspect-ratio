// On-demand local media capture for transferring an inspected image (or video frame) into
// imageaspectratio.com tools. Runs ONLY when the user explicitly clicks a web-tool action.
// Never sends data to any third party, and generates privacy-safe filenames without page URLs.

import type {
  CapturedImagePayload,
  CaptureFallbackRect,
  MediaFacts,
  MediaKind,
} from "../shared/types";

/** Maximum raw binary size (~8 MiB) kept safely under MV3 & web limits. */
export const MAX_CAPTURE_BYTES = 8 * 1024 * 1024;
/** Maximum fetched blob size before refusing to decode into memory (matches web 20 MB cap). */
const MAX_FETCH_BYTES = 20 * 1024 * 1024;
/** Maximum pixel edge when rasterising SVG/canvas/video (matches web EDGE_MAX = 4096). */
const MAX_RASTER_EDGE = 4096;
/** Raster formats accepted directly by imageaspectratio.com editors without re-encoding. */
const DIRECT_RASTER_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
]);

export type CaptureResult =
  | { ok: true; payload: CapturedImagePayload }
  | { ok: false; fallbackCapture: CaptureFallbackRect | null };

function extForMime(mime: string): string {
  switch (mime) {
    case "image/jpeg":
      return "jpg";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    case "image/avif":
      return "avif";
    default:
      return "png";
  }
}

/** Privacy-safe filename containing only measured dimensions (never URLs or page titles). */
export function buildSafeFilename(facts: MediaFacts, mimeType: string): string {
  const ext = extForMime(mimeType);
  if (facts.natural && facts.natural.w > 0 && facts.natural.h > 0) {
    const w = Math.round(facts.natural.w);
    const h = Math.round(facts.natural.h);
    return `inspected-${w}x${h}.${ext}`;
  }
  return `inspected-media.${ext}`;
}

/**
 * Computes the element's top-viewport crop rect for captureVisibleTab fallback when CORS blocks.
 * Disabled in child frames (window.top !== window) because frame-local coordinates do not map
 * cleanly to the full-tab screenshot bitmap.
 */
export function buildFallbackRect(element: Element): CaptureFallbackRect | null {
  if (window.top !== window) return null;
  if (!element.isConnected) return null;
  const rect = element.getBoundingClientRect();
  const viewportW = window.innerWidth;
  const viewportH = window.innerHeight;
  if (viewportW <= 0 || viewportH <= 0) return null;
  const left = Math.max(0, rect.left);
  const top = Math.max(0, rect.top);
  const right = Math.min(viewportW, rect.right);
  const bottom = Math.min(viewportH, rect.bottom);
  const width = right - left;
  const height = bottom - top;
  if (width < 16 || height < 16) return null;
  const dpr =
    Number.isFinite(window.devicePixelRatio) && window.devicePixelRatio > 0
      ? window.devicePixelRatio
      : 1;
  return { left, top, width, height, viewportW, viewportH, dpr };
}

function blobToDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mime, quality);
    } catch {
      resolve(null);
    }
  });
}

function scaledSize(
  w: number,
  h: number,
  maxEdge: number = MAX_RASTER_EDGE,
): { w: number; h: number } {
  if (w <= maxEdge && h <= maxEdge)
    return { w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) };
  const scale = maxEdge / Math.max(w, h);
  return {
    w: Math.max(1, Math.round(w * scale)),
    h: Math.max(1, Math.round(h * scale)),
  };
}

async function encodeCanvas(
  canvas: HTMLCanvasElement,
  facts: MediaFacts,
): Promise<CapturedImagePayload | null> {
  let blob = await canvasToBlob(canvas, "image/png");
  let mimeType = "image/png";
  if (!blob || blob.size > MAX_CAPTURE_BYTES) {
    blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
    mimeType = "image/jpeg";
  }
  if (!blob || blob.size === 0 || blob.size > MAX_CAPTURE_BYTES) return null;
  const dataUrl = await blobToDataUrl(blob);
  if (!dataUrl) return null;
  return {
    dataUrl,
    mimeType,
    filename: buildSafeFilename(facts, mimeType),
  };
}

async function drawImageSourceToPayload(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  facts: MediaFacts,
): Promise<CapturedImagePayload | null> {
  if (!(srcW > 0) || !(srcH > 0)) return null;
  const { w, h } = scaledSize(srcW, srcH);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  try {
    ctx.drawImage(source, 0, 0, w, h);
    return await encodeCanvas(canvas, facts);
  } catch {
    return null;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

async function rasterizeBlob(blob: Blob, facts: MediaFacts): Promise<CapturedImagePayload | null> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = objectUrl;
    await img.decode();
    const w = img.naturalWidth || Math.round(facts.box.w) || 1080;
    const h = img.naturalHeight || Math.round(facts.box.h) || 1080;
    return await drawImageSourceToPayload(img, w, h, facts);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function fetchUrlAsPayload(
  url: string,
  facts: MediaFacts,
): Promise<CapturedImagePayload | null> {
  if (!url || !/^(https?:|data:|blob:)/i.test(url)) return null;
  try {
    const res = await fetch(url, { credentials: "same-origin" });
    if (!res.ok) return null;
    const clHeader = res.headers.get("content-length");
    if (clHeader !== null) {
      const declared = Number(clHeader);
      if (Number.isFinite(declared) && declared > MAX_FETCH_BYTES) return null;
    }
    const blob = await res.blob();
    if (!blob || blob.size === 0 || blob.size > MAX_FETCH_BYTES) return null;
    const mime = (blob.type || "").split(";")[0]?.trim().toLowerCase() ?? "";
    if (DIRECT_RASTER_MIMES.has(mime) && blob.size <= MAX_CAPTURE_BYTES) {
      const dataUrl = await blobToDataUrl(blob);
      if (!dataUrl) return null;
      return {
        dataUrl,
        mimeType: mime,
        filename: buildSafeFilename(facts, mime),
      };
    }
    if (mime.startsWith("image/") || mime === "" || mime === "application/octet-stream") {
      return await rasterizeBlob(blob, facts);
    }
    return null;
  } catch {
    return null;
  }
}

async function captureSvgElement(
  svg: SVGSVGElement,
  facts: MediaFacts,
): Promise<CapturedImagePayload | null> {
  try {
    const clone = svg.cloneNode(true) as SVGSVGElement;
    if (!clone.getAttribute("xmlns")) {
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    }
    const baseW = facts.natural?.w ?? Math.max(1, facts.box.w);
    const baseH = facts.natural?.h ?? Math.max(1, facts.box.h);
    // Upscale tiny vector viewBoxes (e.g. 24x24) so they remain crisp in pixel editors.
    const maxDim = Math.max(baseW, baseH);
    const scale = maxDim > 0 && maxDim < 1024 ? 1024 / maxDim : 1;
    const target = scaledSize(baseW * scale, baseH * scale, 2048);
    clone.setAttribute("width", String(target.w));
    clone.setAttribute("height", String(target.h));
    const serialized = new XMLSerializer().serializeToString(clone);
    const blob = new Blob([serialized], { type: "image/svg+xml;charset=utf-8" });
    return await rasterizeBlob(blob, facts);
  } catch {
    return null;
  }
}

/**
 * Captures the locked element as a data URL image when possible; otherwise returns a viewport
 * crop rect so the service worker can attempt a local captureVisibleTab crop fallback.
 */
export async function captureElementImage(input: {
  element: Element;
  kind: MediaKind;
  facts: MediaFacts;
  probeUrl: string | null;
}): Promise<CaptureResult> {
  const { element, kind, facts, probeUrl } = input;
  let payload: CapturedImagePayload | null = null;

  if (kind === "canvas" && element instanceof HTMLCanvasElement) {
    payload = await drawImageSourceToPayload(element, element.width, element.height, facts);
  } else if (kind === "svg" && element instanceof SVGSVGElement) {
    payload = await captureSvgElement(element, facts);
  } else if (kind === "video" && element instanceof HTMLVideoElement) {
    if (element.videoWidth > 0 && element.videoHeight > 0) {
      payload = await drawImageSourceToPayload(
        element,
        element.videoWidth,
        element.videoHeight,
        facts,
      );
    }
  } else if (kind === "image") {
    const srcUrl =
      probeUrl ||
      (element instanceof HTMLImageElement
        ? element.currentSrc || element.src
        : element instanceof HTMLInputElement
          ? element.src
          : "");
    if (srcUrl) {
      payload = await fetchUrlAsPayload(srcUrl, facts);
    }
    if (
      !payload &&
      element instanceof HTMLImageElement &&
      element.complete &&
      element.naturalWidth > 0
    ) {
      payload = await drawImageSourceToPayload(
        element,
        element.naturalWidth,
        element.naturalHeight,
        facts,
      );
    }
  } else if (kind === "background" && probeUrl) {
    payload = await fetchUrlAsPayload(probeUrl, facts);
  }

  if (payload) return { ok: true, payload };
  return { ok: false, fallbackCapture: buildFallbackRect(element) };
}
