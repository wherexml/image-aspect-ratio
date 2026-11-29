// Batch matting for /add-padding-to-image: one shared renderer for the live preview, single
// Download/Copy and the batch ZIP, plus sequential intake and export helpers that keep at most
// one full-size decode and one export canvas alive at a time.
import { isCandidateType } from "./image-input";
import {
  computePaddingScene,
  LOCKED_CANVAS_SIZES,
  type PaddingCanvasTargetId,
  type PaddingMargins,
  type PaddingScene,
} from "./padding-scene";
import { INPUT_MAX_BYTES, INPUT_MAX_PIXELS, sanitizeFilenameBase } from "./square";
import { buildStoreZip, type ZipFileEntry } from "./zip-store";

export const PADDING_BATCH_MAX_FILES = 20;
export const PADDING_THUMB_MAX_EDGE = 96;

export type PaddingFillKind = "white" | "cream" | "black" | "transparent" | "custom";
export type PaddingExportFormat = "png" | "jpeg";

export type PaddingRenderSettings = {
  fillKind: PaddingFillKind;
  resolvedFillHex: string;
  photoRadius: number;
  photoShadow: number;
};

export type PaddingBatchQueueItem = { id: string; file: File; thumbUrl: string | null };

export type PaddingBatchTelemetryKey = "batch_zip_2_5" | "batch_zip_6_10" | "batch_zip_11_20";

export type PaddingDecodedImage = {
  img: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
};

export type PaddingLockedTarget = Exclude<PaddingCanvasTargetId, "expand">;

export const PADDING_BATCH_LOCKED_TARGETS = Object.keys(LOCKED_CANVAS_SIZES) as PaddingLockedTarget[];

const MIME: Record<PaddingExportFormat, string> = { png: "image/png", jpeg: "image/jpeg" };

/**
 * Draws one padded frame. `transparent` fills white for JPG (never black), shows a checkerboard only
 * in the PNG preview, and stays alpha in PNG exports. `img === null` draws the empty drop placeholder.
 */
export function renderPaddingCanvas(
  ctx: CanvasRenderingContext2D,
  scene: PaddingScene,
  img: CanvasImageSource | null,
  settings: PaddingRenderSettings,
  previewCheckerboard: boolean,
  exportFmt: PaddingExportFormat,
): void {
  const { fillKind, resolvedFillHex, photoRadius, photoShadow } = settings;
  const { outW, outH, imgX, imgY, imgW, imgH } = scene;
  ctx.clearRect(0, 0, outW, outH);

  if (fillKind === "transparent") {
    if (exportFmt === "jpeg") {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, outW, outH);
    } else if (previewCheckerboard) {
      const tile = Math.max(12, Math.round(Math.min(outW, outH) / 42));
      ctx.fillStyle = "#FAFAFA";
      ctx.fillRect(0, 0, outW, outH);
      ctx.fillStyle = "#E4E4E7";
      for (let y = 0; y < outH; y += tile) {
        for (let x = (Math.floor(y / tile) % 2) * tile; x < outW; x += tile * 2) {
          ctx.fillRect(x, y, tile, tile);
        }
      }
    }
  } else {
    ctx.fillStyle = resolvedFillHex;
    ctx.fillRect(0, 0, outW, outH);
  }

  if (img) {
    const r = Math.min(photoRadius, imgW / 2, imgH / 2);
    if (photoShadow > 0) {
      ctx.save();
      ctx.shadowColor = `rgba(15, 23, 42, ${(0.08 + (photoShadow / 100) * 0.28).toFixed(2)})`;
      ctx.shadowBlur = (photoShadow / 100) * 48;
      ctx.shadowOffsetY = (photoShadow / 100) * 16;
      ctx.fillStyle = "#000000";
      ctx.beginPath();
      ctx.roundRect(imgX, imgY, imgW, imgH, r);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(imgX, imgY, imgW, imgH, r);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, imgX, imgY, imgW, imgH);
    ctx.restore();
  } else {
    ctx.save();
    ctx.fillStyle = "rgba(148, 163, 184, 0.22)";
    ctx.strokeStyle = "rgba(100, 116, 139, 0.5)";
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.roundRect(imgX, imgY, imgW, imgH, Math.min(photoRadius, 24));
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = fillKind === "black" ? "#FAFAFA" : "#334155";
    ctx.textAlign = "center";
    ctx.font = "700 34px system-ui, -apple-system, sans-serif";
    ctx.fillText("Drop or Paste Photo Here (Cmd+V)", outW / 2, outH / 2);
    ctx.restore();
  }
}

/** Minimal canvas surface used by the encoder, so tests can supply a recording stand-in. */
export type PaddingEncodeCanvas = Pick<HTMLCanvasElement, "width" | "height" | "getContext" | "toBlob">;

/**
 * Sizes `canvas` to the scene, renders with `previewCheckerboard = false` and encodes PNG or JPG@0.92.
 * Single Download/Copy and every batch ZIP entry go through this function.
 */
export async function encodePaddingScene(
  canvas: PaddingEncodeCanvas,
  img: CanvasImageSource | null,
  scene: PaddingScene,
  settings: PaddingRenderSettings,
  format: PaddingExportFormat,
): Promise<Blob | null> {
  canvas.width = scene.outW;
  canvas.height = scene.outH;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D | null;
  if (!ctx) return null;
  renderPaddingCanvas(ctx, scene, img, settings, false, format);
  return new Promise<Blob | null>(r => canvas.toBlob(r, MIME[format], format === "jpeg" ? 0.92 : undefined));
}

/** One reused export canvas for a whole batch; `dispose()` zeroes it. */
export function createPaddingSceneEncoder(
  createCanvas: () => PaddingEncodeCanvas = () => document.createElement("canvas"),
) {
  let canvas: PaddingEncodeCanvas | null = null;
  return {
    encodeScene(
      img: CanvasImageSource,
      scene: PaddingScene,
      settings: PaddingRenderSettings,
      format: PaddingExportFormat,
    ): Promise<Blob | null> {
      canvas ??= createCanvas();
      return encodePaddingScene(canvas, img, scene, settings, format);
    },
    dispose() {
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
        canvas = null;
      }
    },
  };
}

/** `3` + `photo.jpg` + 1080×1350 + PNG → `03-photo-1080x1350.png`; the prefix keeps duplicate names unique. */
export function paddingBatchEntryFilename(
  position1Based: number,
  sourceName: string,
  outW: number,
  outH: number,
  format: PaddingExportFormat,
): string {
  const ext = format === "jpeg" ? "jpg" : "png";
  return `${String(position1Based).padStart(2, "0")}-${sanitizeFilenameBase(sourceName)}-${outW}x${outH}.${ext}`;
}

/** `4:5` + 12 → `padded-4x5-12-photos.zip`. */
export function paddingBatchZipFilename(target: PaddingLockedTarget, count: number): string {
  return `padded-${target.replace(":", "x")}-${count}-photos.zip`;
}

export function paddingBatchTelemetryKey(count: number): PaddingBatchTelemetryKey {
  if (count <= 5) return "batch_zip_2_5";
  if (count <= 10) return "batch_zip_6_10";
  return "batch_zip_11_20";
}

export type PaddingThumbResult =
  | { ok: true; thumbUrl: string | null }
  | { ok: false; reason: "pixels" | "decode" };

export type PaddingBatchRejectCounts = {
  overflow: number;
  unsupported: number;
  tooLarge: number;
  tooManyPixels: number;
  empty: number;
  unreadable: number;
};

export type PaddingBatchIngestResult = {
  accepted: { file: File; thumbUrl: string | null }[];
  notice: string;
  counts: PaddingBatchRejectCounts;
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function buildIngestNotice(counts: PaddingBatchRejectCounts, acceptedCount: number, cap: number): string {
  const parts: string[] = [];
  if (counts.overflow > 0) {
    parts.push(`Added ${acceptedCount} of ${acceptedCount + counts.overflow} — limit is ${cap} photos.`);
  }
  const maxMb = Math.round(INPUT_MAX_BYTES / (1024 * 1024));
  const maxMp = Math.round(INPUT_MAX_PIXELS / 1_000_000);
  if (counts.unsupported > 0) parts.push(`Skipped ${plural(counts.unsupported, "unsupported file")}.`);
  if (counts.tooLarge > 0) parts.push(`Skipped ${plural(counts.tooLarge, "file")} over ${maxMb} MB.`);
  if (counts.tooManyPixels > 0) parts.push(`Skipped ${plural(counts.tooManyPixels, "file")} over ${maxMp} MP.`);
  if (counts.empty > 0) parts.push(`Skipped ${plural(counts.empty, "empty file")}.`);
  if (counts.unreadable > 0) parts.push(`Skipped ${plural(counts.unreadable, "unreadable image")}.`);
  return parts.join(" ");
}

export type PaddingBatchIngestOptions = {
  incoming: readonly File[];
  existingCount: number;
  maxFiles?: number;
  decodeAndThumb: (file: File) => Promise<PaddingThumbResult>;
  isAborted?: () => boolean;
};

/**
 * Validates and thumbnails files one at a time. Cheap checks (empty, type, bytes) run before any decode;
 * files beyond the remaining slots are counted, not decoded. Returns null when aborted, after revoking
 * every thumbnail URL it created.
 */
export async function ingestPaddingBatchFiles(
  options: PaddingBatchIngestOptions,
): Promise<PaddingBatchIngestResult | null> {
  const { incoming, existingCount, decodeAndThumb, isAborted } = options;
  const cap = options.maxFiles ?? PADDING_BATCH_MAX_FILES;
  const remainingSlots = Math.max(0, cap - existingCount);
  const counts: PaddingBatchRejectCounts = {
    overflow: 0,
    unsupported: 0,
    tooLarge: 0,
    tooManyPixels: 0,
    empty: 0,
    unreadable: 0,
  };
  const accepted: { file: File; thumbUrl: string | null }[] = [];
  const abort = (extraUrl?: string | null) => {
    if (extraUrl) URL.revokeObjectURL(extraUrl);
    for (const a of accepted) if (a.thumbUrl) URL.revokeObjectURL(a.thumbUrl);
    return null;
  };

  for (const file of incoming) {
    if (file.size <= 0) {
      counts.empty++;
      continue;
    }
    if (!isCandidateType(file.type)) {
      counts.unsupported++;
      continue;
    }
    if (file.size > INPUT_MAX_BYTES) {
      counts.tooLarge++;
      continue;
    }
    if (accepted.length >= remainingSlots) {
      counts.overflow++;
      continue;
    }
    if (isAborted?.()) return abort();
    let res: PaddingThumbResult;
    try {
      res = await decodeAndThumb(file);
    } catch {
      res = { ok: false, reason: "decode" };
    }
    if (isAborted?.()) return abort(res.ok ? res.thumbUrl : null);
    if (!res.ok) {
      if (res.reason === "pixels") counts.tooManyPixels++;
      else counts.unreadable++;
      continue;
    }
    accepted.push({ file, thumbUrl: res.thumbUrl });
  }

  return { accepted, notice: buildIngestNotice(counts, accepted.length, cap), counts };
}

/** Decodes a local file through an object URL and enforces the shared 50 MP and non-zero size limits. */
async function decodeLocalImage(file: File): Promise<
  | { ok: true; img: HTMLImageElement; width: number; height: number; url: string }
  | { ok: false; reason: "pixels" | "decode" }
> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  try {
    img.src = url;
    await img.decode();
  } catch {
    URL.revokeObjectURL(url);
    return { ok: false, reason: "decode" };
  }
  const width = img.naturalWidth;
  const height = img.naturalHeight;
  if (!(width > 0 && height > 0)) {
    URL.revokeObjectURL(url);
    return { ok: false, reason: "decode" };
  }
  if (width * height > INPUT_MAX_PIXELS) {
    URL.revokeObjectURL(url);
    return { ok: false, reason: "pixels" };
  }
  return { ok: true, img, width, height, url };
}

/**
 * Browser thumbnailer for the batch strip: one reused canvas (longest edge <= 96 px), JPEG@0.75 blob URLs.
 * The full-size source URL is always revoked before the next file is decoded.
 */
export function createSequentialThumbnailer(maxEdge: number = PADDING_THUMB_MAX_EDGE) {
  let canvas: HTMLCanvasElement | null = null;
  return {
    async decodeAndThumb(file: File): Promise<PaddingThumbResult> {
      const decoded = await decodeLocalImage(file);
      if (!decoded.ok) return decoded;
      try {
        const scale = Math.min(1, maxEdge / Math.max(decoded.width, decoded.height));
        const tw = Math.max(1, Math.round(decoded.width * scale));
        const th = Math.max(1, Math.round(decoded.height * scale));
        canvas ??= document.createElement("canvas");
        const target = canvas;
        target.width = tw;
        target.height = th;
        const ctx = target.getContext("2d");
        if (!ctx) return { ok: true, thumbUrl: null };
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, tw, th);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(decoded.img, 0, 0, tw, th);
        const blob = await new Promise<Blob | null>(r => target.toBlob(r, "image/jpeg", 0.75));
        return { ok: true, thumbUrl: blob && blob.size > 0 ? URL.createObjectURL(blob) : null };
      } finally {
        decoded.img.removeAttribute("src");
        URL.revokeObjectURL(decoded.url);
      }
    },
    dispose() {
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
        canvas = null;
      }
    },
  };
}

/** Default batch decoder: `release()` revokes the object URL and drops the image source. */
export async function decodePaddingBatchFile(file: File): Promise<PaddingDecodedImage> {
  const decoded = await decodeLocalImage(file);
  if (!decoded.ok) throw new Error(decoded.reason);
  let released = false;
  return {
    img: decoded.img,
    width: decoded.width,
    height: decoded.height,
    release: () => {
      if (released) return;
      released = true;
      decoded.img.removeAttribute("src");
      URL.revokeObjectURL(decoded.url);
    },
  };
}

/** Blob bytes; falls back to FileReader where `Blob.prototype.arrayBuffer` is unavailable. */
function readBlobBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === "function") return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      // No `instanceof ArrayBuffer`: the result may come from another realm (iframes, DOM shims).
      const result = reader.result;
      if (result && typeof result !== "string") resolve(result);
      else reject(new Error("read"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("read"));
    reader.readAsArrayBuffer(blob);
  });
}

export type PaddingBatchZipOptions = {
  items: readonly { file: File }[];
  canvasTarget: PaddingCanvasTargetId;
  margins: PaddingMargins;
  settings: PaddingRenderSettings;
  format: PaddingExportFormat;
  decodeFile?: (file: File) => Promise<PaddingDecodedImage>;
  encodeScene?: (
    img: CanvasImageSource,
    scene: PaddingScene,
    settings: PaddingRenderSettings,
    format: PaddingExportFormat,
  ) => Promise<Blob | null>;
  isAborted?: () => boolean;
  onProgress?: (current: number, total: number) => void;
};

export type PaddingBatchZipResult = {
  blob: Blob;
  filename: string;
  count: number;
  entryNames: string[];
};

const exportFailure = (index: number, file: File) =>
  new Error(`Could not export photo #${index + 1} (${file.name}). No ZIP was created.`);

/**
 * Decodes, renders and encodes each photo in order, releasing every decode before the next one starts.
 * Returns null when aborted. Any failed, empty or MIME-mismatched encode rejects, so no partial ZIP exists.
 */
export async function exportPaddingBatchZip(
  options: PaddingBatchZipOptions,
): Promise<PaddingBatchZipResult | null> {
  const { items, canvasTarget, margins, settings, format, isAborted, onProgress } = options;
  if (canvasTarget === "expand") {
    throw new Error("Batch ZIP export requires a locked aspect ratio (4:5, 3:4, 1:1, or 16:9).");
  }
  const decodeFile = options.decodeFile ?? decodePaddingBatchFile;
  const ownEncoder = options.encodeScene ? null : createPaddingSceneEncoder();
  const encodeScene = options.encodeScene ?? ownEncoder!.encodeScene;
  const expectedMime = MIME[format];
  const entries: ZipFileEntry[] = [];

  try {
    for (let i = 0; i < items.length; i++) {
      const file = items[i]!.file;
      if (isAborted?.()) return null;
      onProgress?.(i + 1, items.length);

      const decoded = await decodeFile(file).catch(() => null);
      if (isAborted?.()) {
        decoded?.release();
        return null;
      }
      if (!decoded) throw exportFailure(i, file);

      const scene = computePaddingScene(decoded.width, decoded.height, margins, canvasTarget);
      let blob: Blob | null = null;
      let encodeFailed = false;
      try {
        blob = await encodeScene(decoded.img, scene, settings, format);
      } catch {
        encodeFailed = true;
      } finally {
        decoded.release();
      }
      if (isAborted?.()) return null;

      // Browsers silently fall back to PNG for unsupported types; treat that as a failure.
      if (encodeFailed || !(blob && blob.size > 0 && blob.type === expectedMime)) {
        throw exportFailure(i, file);
      }

      const buffer = await readBlobBuffer(blob);
      if (isAborted?.()) return null;
      entries.push({
        name: paddingBatchEntryFilename(i + 1, file.name, scene.outW, scene.outH, format),
        bytes: new Uint8Array(buffer),
      });
    }
  } finally {
    ownEncoder?.dispose();
  }

  return {
    blob: buildStoreZip(entries),
    filename: paddingBatchZipFilename(canvasTarget, items.length),
    count: items.length,
    entryNames: entries.map(e => e.name),
  };
}
