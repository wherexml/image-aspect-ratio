// Social pack: one local image exported at several fixed social sizes and bundled into a store-only ZIP.
// Geometry reuses placement.ts (centered Fit or Fill); encoding is supplied by the caller so this module
// stays free of canvas code and can be tested without a browser.
import { FIT, clampPlacement, fillPlacement, placementLayout } from "./placement";
import { FRAME_FORMAT_MIME, frameFilename, sanitizeFilenameBase, type FrameFormat, type FrameLayout } from "./square";
import { buildStoreZip, type ZipFileEntry } from "./zip-store";

type SocialPackPresetShape = {
  readonly id: string;
  readonly label: string;
  readonly ratio: string;
  readonly width: number;
  readonly height: number;
  readonly suffix: string;
};

/** Canonical order: portrait to wide. Every suffix is unique, so ZIP entry names never collide. */
export const SOCIAL_PACK_PRESETS = [
  { id: "ig-portrait", label: "IG Portrait", ratio: "4:5", width: 1080, height: 1350, suffix: "ig-portrait-1080x1350" },
  { id: "ig-square", label: "Square Post", ratio: "1:1", width: 1080, height: 1080, suffix: "square-1080x1080" },
  { id: "story-reel", label: "Story / Reel", ratio: "9:16", width: 1080, height: 1920, suffix: "story-reel-1080x1920" },
  { id: "youtube-hd", label: "YouTube / HD", ratio: "16:9", width: 1920, height: 1080, suffix: "youtube-1920x1080" },
  { id: "og-card", label: "OG / Link Card", ratio: "≈1.91:1", width: 1200, height: 630, suffix: "og-card-1200x630" },
  { id: "slide-4x3", label: "Slide / Tablet", ratio: "4:3", width: 1600, height: 1200, suffix: "slide-1600x1200" },
] as const satisfies readonly SocialPackPresetShape[];

export type SocialPackPresetId = (typeof SOCIAL_PACK_PRESETS)[number]["id"];
export type SocialPackPreset = SocialPackPresetShape & { readonly id: SocialPackPresetId };

export const SOCIAL_PACK_DEFAULT_IDS: readonly SocialPackPresetId[] = SOCIAL_PACK_PRESETS.map(p => p.id);

/** Centered Fit (contain) or Fill (cover) layout for one preset; custom pan/zoom is intentionally not applied. */
export function socialPackLayout(
  srcW: number,
  srcH: number,
  preset: Pick<SocialPackPreset, "width" | "height">,
  framing: "fit" | "fill",
): FrameLayout {
  const placement =
    framing === "fill"
      ? fillPlacement(srcW, srcH, preset.width, preset.height)
      : clampPlacement(srcW, srcH, preset.width, preset.height, FIT);
  return placementLayout(srcW, srcH, preset.width, preset.height, placement);
}

/** `photo.jpg` + IG Portrait + PNG → `photo-ig-portrait-1080x1350.png` (sanitized, ASCII-safe, no path separators). */
export function socialPackEntryFilename(
  sourceName: string,
  preset: Pick<SocialPackPreset, "suffix">,
  format: FrameFormat,
): string {
  return frameFilename(sourceName, format, preset.suffix);
}

/** `photo.jpg` + 6 → `photo-social-pack-6.zip`. */
export function socialPackZipFilename(sourceName: string, count: number): string {
  return `${sanitizeFilenameBase(sourceName)}-social-pack-${count}.zip`;
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Blob bytes; falls back to FileReader where `Blob.prototype.arrayBuffer` is unavailable (older DOM shims). */
function readBlobBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === "function") return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) resolve(reader.result);
      else reject(new Error("read"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("read"));
    reader.readAsArrayBuffer(blob);
  });
}

export type SocialPackZipOptions = {
  selectedIds: readonly SocialPackPresetId[];
  sourceName: string;
  format: FrameFormat;
  encodePreset: (preset: SocialPackPreset) => Promise<Blob>;
  isAborted?: () => boolean;
};

export type SocialPackZipResult = {
  blob: Blob;
  filename: string;
  count: number;
  entryNames: string[];
};

/**
 * Encodes the selected presets one at a time (bounded memory: one full-size canvas alive at once) and
 * bundles them. Returns null when aborted. Any failed or mismatched encode rejects, so no partial ZIP exists.
 */
export async function exportSocialPackZip(options: SocialPackZipOptions): Promise<SocialPackZipResult | null> {
  const { selectedIds, sourceName, format, encodePreset, isAborted } = options;
  const wanted = new Set<SocialPackPresetId>(selectedIds);
  const presets: SocialPackPreset[] = SOCIAL_PACK_PRESETS.filter(p => wanted.has(p.id));
  if (presets.length === 0) throw new Error("No social pack sizes selected");

  const mime = FRAME_FORMAT_MIME[format];
  const entries: ZipFileEntry[] = [];
  for (const preset of presets) {
    if (isAborted?.()) return null;
    const blob = await encodePreset(preset);
    if (isAborted?.()) return null;
    // Browsers silently fall back to PNG for unsupported types; treat that as a failure.
    if (!(blob.size > 0 && blob.type === mime)) {
      throw new Error(`Encoded ${preset.id} as ${blob.type || "empty"} instead of ${mime}`);
    }
    const buffer = await readBlobBuffer(blob);
    if (isAborted?.()) return null;
    entries.push({ name: socialPackEntryFilename(sourceName, preset, format), bytes: new Uint8Array(buffer) });
  }

  return {
    blob: buildStoreZip(entries),
    filename: socialPackZipFilename(sourceName, presets.length),
    count: presets.length,
    entryNames: entries.map(e => e.name),
  };
}
