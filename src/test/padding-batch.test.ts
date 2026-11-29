// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const trackingMock = vi.hoisted(() => ({
  changed: vi.fn(),
  preset: vi.fn(),
  cancel: vi.fn(),
  imageRead: vi.fn(),
  imageExport: vi.fn(),
  copy: vi.fn(),
}));

vi.mock("@/lib/tool-analytics", async importOriginal => {
  const actual = await importOriginal<typeof import("@/lib/tool-analytics")>();
  return { ...actual, useToolTracking: () => trackingMock };
});

import { ImagePaddingEditorV3 } from "@/components/v3/tools/ImagePaddingEditorV3";
import {
  PADDING_BATCH_MAX_FILES,
  PADDING_THUMB_MAX_EDGE,
  createPaddingSceneEncoder,
  createSequentialThumbnailer,
  encodePaddingScene,
  exportPaddingBatchZip,
  ingestPaddingBatchFiles,
  paddingBatchEntryFilename,
  paddingBatchTelemetryKey,
  paddingBatchZipFilename,
  type PaddingDecodedImage,
  type PaddingEncodeCanvas,
  type PaddingRenderSettings,
  type PaddingThumbResult,
} from "@/lib/padding-batch";
import { computePaddingScene, type PaddingMargins } from "@/lib/padding-scene";

// ---------- shared helpers ----------

/** Reads blob bytes without `instanceof ArrayBuffer` (jsdom FileReader results live in another realm). */
function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === "function") return blob.arrayBuffer().then(b => new Uint8Array(b));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (result && typeof result !== "string") resolve(new Uint8Array(result));
      else reject(new Error("read"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("read"));
    reader.readAsArrayBuffer(blob);
  });
}

/** Walks local file headers of a store-only PKZIP archive and cross-checks the EOCD entry count. */
function parseStoreZip(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const entries: { name: string; data: Uint8Array }[] = [];
  expect(view.getUint32(0, true), "PK\\x03\\x04 local header").toBe(0x04034b50);
  let pos = 0;
  while (pos + 4 <= bytes.length && view.getUint32(pos, true) === 0x04034b50) {
    expect(view.getUint16(pos + 8, true), "store method").toBe(0);
    const size = view.getUint32(pos + 18, true);
    const nameLen = view.getUint16(pos + 26, true);
    const extraLen = view.getUint16(pos + 28, true);
    const nameStart = pos + 30;
    const dataStart = nameStart + nameLen + extraLen;
    entries.push({
      name: decoder.decode(bytes.subarray(nameStart, nameStart + nameLen)),
      data: bytes.subarray(dataStart, dataStart + size),
    });
    pos = dataStart + size;
  }
  expect(view.getUint32(pos, true), "central directory follows entries").toBe(0x02014b50);
  const eocd = bytes.length - 22;
  expect(view.getUint32(eocd, true), "PK\\x05\\x06 end of central directory").toBe(0x06054b50);
  expect(view.getUint16(eocd + 8, true)).toBe(entries.length);
  expect(view.getUint16(eocd + 10, true)).toBe(entries.length);
  return entries;
}

type RecordedCall = unknown[];

/**
 * Stand-in canvas: every 2D call and property write is recorded, and `toBlob` encodes the
 * recording as JSON, so two renders produce identical bytes exactly when they draw identically.
 */
function createRecordingCanvas(): PaddingEncodeCanvas & { zeroed: () => boolean } {
  let calls: RecordedCall[] = [];
  const canvas = {
    width: 300,
    height: 150,
    getContext() {
      calls = [];
      const log = calls;
      const store: Record<string, unknown> = {};
      return new Proxy(store, {
        get(target, key) {
          if (typeof key === "symbol") return undefined;
          if (key in target) return target[key];
          return (...args: unknown[]) => {
            log.push([key, ...args]);
          };
        },
        set(target, key, value) {
          if (typeof key === "string") {
            target[key] = value;
            log.push(["set", key, value]);
          }
          return true;
        },
      });
    },
    toBlob(callback: BlobCallback, type?: string, quality?: number) {
      const payload = JSON.stringify({ w: canvas.width, h: canvas.height, type, quality, calls });
      const bytes = new TextEncoder().encode(payload);
      const blob = new Blob([bytes], { type: type ?? "image/png" });
      Object.defineProperty(blob, "arrayBuffer", {
        value: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      });
      setTimeout(() => callback(blob), 0);
    },
    zeroed: () => canvas.width === 0 && canvas.height === 0,
  };
  return canvas as unknown as PaddingEncodeCanvas & { zeroed: () => boolean };
}

const fakeImg = (tag: string) => ({ tag }) as unknown as CanvasImageSource;

const WHITE: PaddingRenderSettings = {
  fillKind: "white",
  resolvedFillHex: "#FFFFFF",
  photoRadius: 0,
  photoShadow: 0,
};
const MARGINS: PaddingMargins = { top: 80, right: 80, bottom: 80, left: 80 };

const makeFile = (name: string, opts: { size?: number; type?: string; empty?: boolean } = {}) => {
  const file = new File(opts.empty ? [] : [new Uint8Array([137, 80, 78, 71])], name, {
    type: opts.type ?? "image/jpeg",
  });
  if (opts.size !== undefined) Object.defineProperty(file, "size", { value: opts.size });
  return file;
};

function trackingDecoder(dims: (file: File) => [number, number]) {
  const state = { active: 0, maxActive: 0, released: [] as string[] };
  const decodeFile = vi.fn(async (file: File): Promise<PaddingDecodedImage> => {
    state.active++;
    state.maxActive = Math.max(state.maxActive, state.active);
    await Promise.resolve();
    const [width, height] = dims(file);
    let released = false;
    return {
      img: fakeImg(file.name),
      width,
      height,
      release: () => {
        if (released) return;
        released = true;
        state.active--;
        state.released.push(file.name);
      },
    };
  });
  return { state, decodeFile };
}

const plainBlob = (type: string) => {
  const bytes = new Uint8Array([1, 2, 3, 4]);
  const blob = new Blob([bytes], { type });
  Object.defineProperty(blob, "arrayBuffer", { value: async () => bytes.buffer.slice(0) });
  return blob;
};

// ---------- pure module ----------

describe("padding-batch naming and telemetry", () => {
  it("prefixes entries so duplicate names stay unique and sanitizes Unicode and path traversal", () => {
    const a = paddingBatchEntryFilename(1, "photo.jpg", 1080, 1350, "png");
    const b = paddingBatchEntryFilename(2, "photo.jpg", 1080, 1350, "png");
    expect(a).toBe("01-photo-1080x1350.png");
    expect(b).toBe("02-photo-1080x1350.png");
    expect(a).not.toBe(b);

    const traversal = paddingBatchEntryFilename(3, "../secret/img.png", 1080, 1350, "jpeg");
    expect(traversal).toBe("03-secret-img-1080x1350.jpg");
    expect(traversal).not.toContain("/");
    expect(traversal).not.toContain("..");

    expect(paddingBatchEntryFilename(4, "café 照片.jpeg", 1080, 1080, "png")).toBe("04-caf-1080x1080.png");
    expect(paddingBatchEntryFilename(5, "照片.png", 1080, 1440, "png")).toBe("05-image-1080x1440.png");
    expect(paddingBatchEntryFilename(12, "a\\b:c.webp", 1920, 1080, "jpeg")).toBe("12-a-b-c-1920x1080.jpg");
  });

  it("names the ZIP after the locked ratio and count", () => {
    expect(paddingBatchZipFilename("4:5", 12)).toBe("padded-4x5-12-photos.zip");
    expect(paddingBatchZipFilename("16:9", 3)).toBe("padded-16x9-3-photos.zip");
    expect(paddingBatchZipFilename("1:1", 20)).toBe("padded-1x1-20-photos.zip");
  });

  it("buckets batch sizes into three bounded telemetry keys", () => {
    expect(PADDING_BATCH_MAX_FILES).toBe(20);
    expect(PADDING_THUMB_MAX_EDGE).toBe(96);
    expect([2, 5].map(paddingBatchTelemetryKey)).toEqual(["batch_zip_2_5", "batch_zip_2_5"]);
    expect([6, 10].map(paddingBatchTelemetryKey)).toEqual(["batch_zip_6_10", "batch_zip_6_10"]);
    expect([11, 20].map(paddingBatchTelemetryKey)).toEqual(["batch_zip_11_20", "batch_zip_11_20"]);
  });
});

describe("ingestPaddingBatchFiles", () => {
  const okThumbs = () => {
    let n = 0;
    const state = { active: 0, maxActive: 0 };
    const decodeAndThumb = vi.fn(async (): Promise<PaddingThumbResult> => {
      state.active++;
      state.maxActive = Math.max(state.maxActive, state.active);
      await new Promise(r => setTimeout(r, 0));
      state.active--;
      return { ok: true, thumbUrl: `blob:thumb-${++n}` };
    });
    return { state, decodeAndThumb };
  };

  it("caps 21 photos at 20 with one exact notice and decodes sequentially", async () => {
    const files = Array.from({ length: 21 }, (_, i) => makeFile(`p-${i + 1}.jpg`));
    const { state, decodeAndThumb } = okThumbs();
    const res = await ingestPaddingBatchFiles({ incoming: files, existingCount: 0, decodeAndThumb });
    expect(res).not.toBeNull();
    expect(res!.accepted).toHaveLength(20);
    expect(res!.accepted.map(a => a.file.name)).toEqual(files.slice(0, 20).map(f => f.name));
    expect(res!.notice).toBe("Added 20 of 21 — limit is 20 photos.");
    expect(decodeAndThumb).toHaveBeenCalledTimes(20);
    expect(state.maxActive).toBe(1);
  });

  it("counts against photos already in the queue", async () => {
    const files = Array.from({ length: 5 }, (_, i) => makeFile(`more-${i}.jpg`));
    const { decodeAndThumb } = okThumbs();
    const res = await ingestPaddingBatchFiles({ incoming: files, existingCount: 18, decodeAndThumb });
    expect(res!.accepted).toHaveLength(2);
    expect(res!.notice).toBe("Added 2 of 5 — limit is 20 photos.");
    const full = await ingestPaddingBatchFiles({ incoming: files, existingCount: 20, decodeAndThumb });
    expect(full!.accepted).toHaveLength(0);
    expect(full!.notice).toBe("Added 0 of 5 — limit is 20 photos.");
  });

  const rejectCases = [
    { label: "25 MB file", file: () => makeFile("big.jpg", { size: 25 * 1024 * 1024 }), notice: "Skipped 1 file over 20 MB." },
    { label: "60 MP file", file: () => makeFile("huge-60mp.jpg"), notice: "Skipped 1 file over 50 MP." },
    { label: ".txt file", file: () => makeFile("notes.txt", { type: "text/plain" }), notice: "Skipped 1 unsupported file." },
    { label: "0-byte file", file: () => makeFile("zero.jpg", { empty: true }), notice: "Skipped 1 empty file." },
    { label: "unreadable file", file: () => makeFile("broken.jpg"), notice: "Skipped 1 unreadable image." },
  ];

  const decodeByName = async (file: File): Promise<PaddingThumbResult> => {
    if (file.name === "huge-60mp.jpg") return { ok: false, reason: "pixels" };
    if (file.name.startsWith("broken")) return { ok: false, reason: "decode" };
    return { ok: true, thumbUrl: `blob:thumb-${file.name}` };
  };

  for (const c of rejectCases) {
    it(`skips a ${c.label} with a clear notice and still adds the valid photos`, async () => {
      const incoming = [makeFile("keep-1.jpg"), c.file(), makeFile("keep-2.jpg")];
      const res = await ingestPaddingBatchFiles({ incoming, existingCount: 0, decodeAndThumb: decodeByName });
      expect(res!.accepted.map(a => a.file.name)).toEqual(["keep-1.jpg", "keep-2.jpg"]);
      expect(res!.notice).toBe(c.notice);
    });
  }

  it("checks bytes, type and emptiness before decoding, and joins every reason into one notice", async () => {
    const decodeAndThumb = vi.fn(decodeByName);
    const incoming = [
      makeFile("keep-1.jpg"),
      makeFile("big.jpg", { size: 25 * 1024 * 1024 }),
      makeFile("huge-60mp.jpg"),
      makeFile("notes.txt", { type: "text/plain" }),
      makeFile("zero.jpg", { empty: true }),
      makeFile("broken-1.jpg"),
      makeFile("broken-2.jpg"),
      makeFile("keep-2.jpg"),
    ];
    const res = await ingestPaddingBatchFiles({ incoming, existingCount: 0, decodeAndThumb });
    expect(res!.accepted.map(a => a.file.name)).toEqual(["keep-1.jpg", "keep-2.jpg"]);
    expect(decodeAndThumb.mock.calls.map(([f]) => f.name)).toEqual([
      "keep-1.jpg",
      "huge-60mp.jpg",
      "broken-1.jpg",
      "broken-2.jpg",
      "keep-2.jpg",
    ]);
    expect(res!.notice).toBe(
      "Skipped 1 unsupported file. Skipped 1 file over 20 MB. Skipped 1 file over 50 MP. Skipped 1 empty file. Skipped 2 unreadable images.",
    );
  });

  it("returns null and revokes every new thumbnail URL when aborted", async () => {
    const origRevoke = URL.revokeObjectURL;
    const revoked: string[] = [];
    URL.revokeObjectURL = vi.fn((u: string) => {
      revoked.push(u);
    });
    try {
      let aborted = false;
      let n = 0;
      const decodeAndThumb = async (): Promise<PaddingThumbResult> => {
        n++;
        if (n === 3) aborted = true;
        return { ok: true, thumbUrl: `blob:t-${n}` };
      };
      const incoming = Array.from({ length: 6 }, (_, i) => makeFile(`a-${i}.jpg`));
      const res = await ingestPaddingBatchFiles({
        incoming,
        existingCount: 0,
        decodeAndThumb,
        isAborted: () => aborted,
      });
      expect(res).toBeNull();
      expect(n).toBe(3);
      expect(revoked.sort()).toEqual(["blob:t-1", "blob:t-2", "blob:t-3"]);
    } finally {
      URL.revokeObjectURL = origRevoke;
    }
  });
});

describe("exportPaddingBatchZip", () => {
  it("rejects Auto expand because batch frames need one locked ratio", async () => {
    await expect(
      exportPaddingBatchZip({
        items: [{ file: makeFile("a.jpg") }, { file: makeFile("b.jpg") }],
        canvasTarget: "expand",
        margins: MARGINS,
        settings: WHITE,
        format: "png",
        decodeFile: async () => ({ img: fakeImg("x"), width: 1, height: 1, release: () => {} }),
        encodeScene: async () => plainBlob("image/png"),
      }),
    ).rejects.toThrow("Batch ZIP export requires a locked aspect ratio (4:5, 3:4, 1:1, or 16:9).");
  });

  it(
    "keeps one 24 MP decode and one export canvas alive across 20 photos",
    async () => {
      const files = Array.from({ length: 20 }, (_, i) => makeFile(`shot-${i + 1}.jpg`));
      const { state, decodeFile } = trackingDecoder(() => [6000, 4000]);
      const canvases: ReturnType<typeof createRecordingCanvas>[] = [];
      const encoder = createPaddingSceneEncoder(() => {
        const canvas = createRecordingCanvas();
        canvases.push(canvas);
        return canvas;
      });
      const progress: number[] = [];
      const result = await exportPaddingBatchZip({
        items: files.map(file => ({ file })),
        canvasTarget: "4:5",
        margins: MARGINS,
        settings: WHITE,
        format: "png",
        decodeFile,
        encodeScene: encoder.encodeScene,
        onProgress: current => progress.push(current),
      });
      encoder.dispose();

      expect(result).not.toBeNull();
      expect(state.maxActive).toBe(1);
      expect(state.active).toBe(0);
      expect(state.released).toHaveLength(20);
      // maxActiveCanvases: the encoder created exactly one canvas and reused it for every photo.
      expect(canvases).toHaveLength(1);
      expect(canvases[0]!.zeroed()).toBe(true);
      expect(progress).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
      expect(result!.count).toBe(20);
      expect(result!.filename).toBe("padded-4x5-20-photos.zip");
      expect(result!.entryNames[0]).toBe("01-shot-1-1080x1350.png");
      expect(result!.entryNames[19]).toBe("20-shot-20-1080x1350.png");
      const entries = parseStoreZip(await readBlobBytes(result!.blob));
      expect(entries).toHaveLength(20);
      expect(entries.map(e => e.name)).toEqual(result!.entryNames);
    },
    20000,
  );

  it("matches single-export bytes for mixed portrait and landscape photos at 4:5", async () => {
    const dims: Record<string, [number, number]> = {
      "portrait.jpg": [3000, 4000],
      "landscape.jpg": [4000, 3000],
    };
    const settings: PaddingRenderSettings = {
      fillKind: "cream",
      resolvedFillHex: "#FAF8F5",
      photoRadius: 16,
      photoShadow: 30,
    };
    const margins: PaddingMargins = { top: 60, right: 60, bottom: 168, left: 60 };
    const files = [makeFile("portrait.jpg"), makeFile("landscape.jpg"), makeFile("portrait.jpg")];
    const { decodeFile } = trackingDecoder(f => dims[f.name]!);
    const encoder = createPaddingSceneEncoder(createRecordingCanvas);
    const result = await exportPaddingBatchZip({
      items: files.map(file => ({ file })),
      canvasTarget: "4:5",
      margins,
      settings,
      format: "png",
      decodeFile,
      encodeScene: encoder.encodeScene,
    });
    encoder.dispose();

    expect(result!.entryNames).toEqual([
      "01-portrait-1080x1350.png",
      "02-landscape-1080x1350.png",
      "03-portrait-1080x1350.png",
    ]);
    const entries = parseStoreZip(await readBlobBytes(result!.blob));
    for (let i = 0; i < files.length; i++) {
      const file = files[i]!;
      const [w, h] = dims[file.name]!;
      const scene = computePaddingScene(w, h, margins, "4:5");
      const single = await encodePaddingScene(createRecordingCanvas(), fakeImg(file.name), scene, settings, "png");
      expect(single).not.toBeNull();
      const singleBytes = await readBlobBytes(single!);
      expect(entries[i]!.data).toEqual(singleBytes);
      const parsed = JSON.parse(new TextDecoder().decode(entries[i]!.data)) as { w: number; h: number; type: string };
      expect([parsed.w, parsed.h]).toEqual([1080, 1350]);
      expect(parsed.type).toBe("image/png");
    }
    // The two orientations really draw different photo slots.
    expect(entries[0]!.data).not.toEqual(entries[1]!.data);
  });

  it("fills Transparent with white (#FFFFFF), never black, when exporting JPG", async () => {
    const settings: PaddingRenderSettings = {
      fillKind: "transparent",
      resolvedFillHex: "#DBEAFE",
      photoRadius: 0,
      photoShadow: 0,
    };
    const { decodeFile } = trackingDecoder(() => [4000, 3000]);
    const encoder = createPaddingSceneEncoder(createRecordingCanvas);
    const result = await exportPaddingBatchZip({
      items: [{ file: makeFile("a.png") }, { file: makeFile("b.png") }],
      canvasTarget: "1:1",
      margins: MARGINS,
      settings,
      format: "jpeg",
      decodeFile,
      encodeScene: encoder.encodeScene,
    });
    expect(result!.entryNames).toEqual(["01-a-1080x1080.jpg", "02-b-1080x1080.jpg"]);
    for (const entry of parseStoreZip(await readBlobBytes(result!.blob))) {
      const parsed = JSON.parse(new TextDecoder().decode(entry.data)) as {
        type: string;
        quality: number;
        calls: unknown[][];
      };
      expect(parsed.type).toBe("image/jpeg");
      expect(parsed.quality).toBe(0.92);
      expect(parsed.calls[0]).toEqual(["clearRect", 0, 0, 1080, 1080]);
      expect(parsed.calls[1]).toEqual(["set", "fillStyle", "#FFFFFF"]);
      expect(parsed.calls[2]).toEqual(["fillRect", 0, 0, 1080, 1080]);
      const fills = parsed.calls.filter(c => c[0] === "set" && c[1] === "fillStyle").map(c => c[2]);
      expect(fills).toEqual(["#FFFFFF"]);
    }
  });

  it("fails the whole ZIP on a MIME fallback and names the photo", async () => {
    const { state, decodeFile } = trackingDecoder(() => [1200, 900]);
    let n = 0;
    const encodeScene = async () => {
      n++;
      // The browser silently returns PNG for the second photo even though JPG was requested.
      return plainBlob(n === 2 ? "image/png" : "image/jpeg");
    };
    await expect(
      exportPaddingBatchZip({
        items: [{ file: makeFile("a.jpg") }, { file: makeFile("b.jpg") }, { file: makeFile("c.jpg") }],
        canvasTarget: "4:5",
        margins: MARGINS,
        settings: WHITE,
        format: "jpeg",
        decodeFile,
        encodeScene,
      }),
    ).rejects.toThrow("Could not export photo #2 (b.jpg). No ZIP was created.");
    expect(n).toBe(2);
    expect(state.released).toEqual(["a.jpg", "b.jpg"]);
    expect(state.active).toBe(0);
  });

  it("fails on a null or empty encode", async () => {
    const { decodeFile } = trackingDecoder(() => [1200, 900]);
    await expect(
      exportPaddingBatchZip({
        items: [{ file: makeFile("a.jpg") }, { file: makeFile("b.jpg") }],
        canvasTarget: "3:4",
        margins: MARGINS,
        settings: WHITE,
        format: "png",
        decodeFile,
        encodeScene: async () => null,
      }),
    ).rejects.toThrow("Could not export photo #1 (a.jpg). No ZIP was created.");
    await expect(
      exportPaddingBatchZip({
        items: [{ file: makeFile("a.jpg") }, { file: makeFile("b.jpg") }],
        canvasTarget: "3:4",
        margins: MARGINS,
        settings: WHITE,
        format: "png",
        decodeFile,
        encodeScene: async () => new Blob([], { type: "image/png" }),
      }),
    ).rejects.toThrow("Could not export photo #1 (a.jpg). No ZIP was created.");
  });

  it("returns null at item 3 of 12, releasing the decoded image and building no ZIP", async () => {
    const files = Array.from({ length: 12 }, (_, i) => makeFile(`p-${String(i + 1).padStart(2, "0")}.png`));
    const { state, decodeFile } = trackingDecoder(() => [3000, 2000]);
    let aborted = false;
    let encodes = 0;
    const onProgress = vi.fn();
    const result = await exportPaddingBatchZip({
      items: files.map(file => ({ file })),
      canvasTarget: "4:5",
      margins: MARGINS,
      settings: WHITE,
      format: "png",
      decodeFile,
      encodeScene: async () => {
        encodes++;
        if (encodes === 3) aborted = true;
        return plainBlob("image/png");
      },
      isAborted: () => aborted,
      onProgress,
    });
    expect(result).toBeNull();
    expect(decodeFile).toHaveBeenCalledTimes(3);
    expect(state.released).toEqual(["p-01.png", "p-02.png", "p-03.png"]);
    expect(state.active).toBe(0);
    expect(onProgress.mock.calls.at(-1)).toEqual([3, 12]);
  });

  it("releases a decode that finishes after an abort", async () => {
    const { state, decodeFile } = trackingDecoder(() => [3000, 2000]);
    let aborted = false;
    const encodeScene = vi.fn(async () => plainBlob("image/png"));
    const result = await exportPaddingBatchZip({
      items: [{ file: makeFile("a.png") }, { file: makeFile("b.png") }],
      canvasTarget: "16:9",
      margins: MARGINS,
      settings: WHITE,
      format: "png",
      decodeFile: async file => {
        const d = await decodeFile(file);
        aborted = true;
        return d;
      },
      encodeScene,
      isAborted: () => aborted,
    });
    expect(result).toBeNull();
    expect(encodeScene).not.toHaveBeenCalled();
    expect(state.released).toEqual(["a.png"]);
  });
});

// ---------- browser helpers and ImagePaddingEditorV3 (jsdom) ----------

type Env = {
  dimsByName: Map<string, [number, number]>;
  created: string[];
  revoked: Set<string>;
  thumbUrls: string[];
  downloads: string[];
  blobMode: "auto" | "manual";
  pending: Array<() => void>;
  canvasCreates: number;
};

const env: Env = {
  dimsByName: new Map(),
  created: [],
  revoked: new Set(),
  thumbUrls: [],
  downloads: [],
  blobMode: "auto",
  pending: [],
  canvasCreates: 0,
};
const restorers: Array<() => void> = [];

function installBrowserMocks() {
  env.dimsByName = new Map();
  env.created = [];
  env.revoked = new Set();
  env.thumbUrls = [];
  env.downloads = [];
  env.blobMode = "auto";
  env.pending = [];
  env.canvasCreates = 0;
  for (const fn of Object.values(trackingMock)) fn.mockClear();

  const origGetContext = HTMLCanvasElement.prototype.getContext;
  const origToBlob = HTMLCanvasElement.prototype.toBlob;
  const origCreateObjectURL = URL.createObjectURL;
  const origRevokeObjectURL = URL.revokeObjectURL;
  const origDecode = HTMLImageElement.prototype.decode;
  const origCreateElement = document.createElement.bind(document);
  const thumbBlobs = new WeakSet<Blob>();
  const urlDims = new Map<string, [number, number]>();

  HTMLCanvasElement.prototype.getContext = vi.fn(function () {
    const store: Record<string | symbol, unknown> = {};
    return new Proxy(store, {
      get(target, key) {
        if (key in target) return target[key];
        if (key === "measureText") return () => ({ width: 10 });
        return () => {};
      },
      set(target, key, value) {
        target[key] = value;
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;
  }) as unknown as typeof HTMLCanvasElement.prototype.getContext;

  HTMLCanvasElement.prototype.toBlob = function (callback: BlobCallback, type?: string, quality?: number) {
    const isThumb = type === "image/jpeg" && quality === 0.75;
    const make = () => {
      const blob = new Blob([new Uint8Array(16)], { type: type ?? "image/png" });
      Object.defineProperty(blob, "arrayBuffer", { value: async () => new ArrayBuffer(16) });
      if (isThumb) thumbBlobs.add(blob);
      return blob;
    };
    if (env.blobMode === "manual" && !isThumb) env.pending.push(() => callback(make()));
    else setTimeout(() => callback(make()), 0);
  };

  let seq = 0;
  URL.createObjectURL = vi.fn((obj: Blob | MediaSource) => {
    const url = `blob:pb-${++seq}`;
    env.created.push(url);
    if (obj instanceof Blob && thumbBlobs.has(obj)) env.thumbUrls.push(url);
    if (obj instanceof File) urlDims.set(url, env.dimsByName.get(obj.name) ?? [1200, 900]);
    return url;
  }) as unknown as typeof URL.createObjectURL;
  URL.revokeObjectURL = vi.fn((url: string) => {
    env.revoked.add(url);
  });
  HTMLImageElement.prototype.decode = vi.fn(function (this: HTMLImageElement) {
    const [w, h] = urlDims.get(this.getAttribute("src") ?? "") ?? [1200, 900];
    Object.defineProperty(this, "naturalWidth", { value: w, configurable: true });
    Object.defineProperty(this, "naturalHeight", { value: h, configurable: true });
    return Promise.resolve();
  });
  const createSpy = vi.spyOn(document, "createElement").mockImplementation(((
    tag: string,
    options?: ElementCreationOptions,
  ) => {
    if (tag.toLowerCase() === "canvas") env.canvasCreates++;
    return origCreateElement(tag, options);
  }) as typeof document.createElement);
  const clickSpy = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(function (this: HTMLAnchorElement) {
      env.downloads.push(this.download);
    });

  restorers.push(() => {
    clickSpy.mockRestore();
    createSpy.mockRestore();
    HTMLCanvasElement.prototype.getContext = origGetContext;
    HTMLCanvasElement.prototype.toBlob = origToBlob;
    URL.createObjectURL = origCreateObjectURL;
    // Downloads schedule a delayed revoke; keep a harmless function.
    URL.revokeObjectURL = origRevokeObjectURL ?? (() => {});
    HTMLImageElement.prototype.decode = origDecode;
  });
}

const tick = (ms = 0) =>
  act(async () => {
    await new Promise(r => setTimeout(r, ms));
  });

const releaseNextBlob = () =>
  act(async () => {
    env.pending.shift()?.();
    await new Promise(r => setTimeout(r, 0));
  });

const zipDownloads = () => env.downloads.filter(name => name.endsWith(".zip"));

function photo(name: string, w = 1200, h = 900) {
  env.dimsByName.set(name, [w, h]);
  return new File([new Uint8Array([137, 80, 78, 71])], name, { type: "image/png" });
}

function fileInput(container: HTMLElement) {
  const input = container.querySelector('input[type="file"]');
  if (!(input instanceof HTMLInputElement)) throw new Error("file input missing");
  return input;
}

function pick(container: HTMLElement, files: File[]) {
  fireEvent.change(fileInput(container), { target: { files } });
}

async function pickBatch(container: HTMLElement, files: File[]) {
  pick(container, files);
  await waitFor(() => expect(screen.getAllByTestId(/^batch-thumb-\d+$/)).toHaveLength(files.length));
  await screen.findByTestId("padding-canvas");
  await tick();
}

const statusText = () => screen.getByTestId("padding-batch-status").textContent ?? "";

describe("createSequentialThumbnailer (jsdom)", () => {
  beforeEach(installBrowserMocks);
  afterEach(() => {
    for (const restore of restorers.splice(0)) restore();
  });

  it("reuses one canvas of at most 96 px, revokes every full-size source URL and zeroes on dispose", async () => {
    const thumbnailer = createSequentialThumbnailer();
    const big = photo("big.jpg", 6000, 4000);
    const tall = photo("tall.jpg", 1000, 3000);
    const huge = photo("huge.jpg", 10000, 6000);

    const r1 = await thumbnailer.decodeAndThumb(big);
    const r2 = await thumbnailer.decodeAndThumb(tall);
    const r3 = await thumbnailer.decodeAndThumb(huge);
    expect(r1.ok && r1.thumbUrl).toBeTruthy();
    expect(r2.ok && r2.thumbUrl).toBeTruthy();
    expect(r3).toEqual({ ok: false, reason: "pixels" });
    expect(env.canvasCreates).toBe(1);
    expect(env.thumbUrls).toHaveLength(2);

    const sources = env.created.filter(u => !env.thumbUrls.includes(u));
    expect(sources).toHaveLength(3);
    expect(sources.every(u => env.revoked.has(u))).toBe(true);
    thumbnailer.dispose();
  });
});

describe("ImagePaddingEditorV3 batch matting", () => {
  beforeEach(installBrowserMocks);
  afterEach(() => {
    cleanup();
    for (const restore of restorers.splice(0)) restore();
  });

  it("keeps single-photo mode for one file on an empty queue", async () => {
    const { container } = render(createElement(ImagePaddingEditorV3));
    expect(fileInput(container).multiple).toBe(true);
    pick(container, [photo("solo.png", 1600, 1200)]);
    await screen.findByTestId("padding-canvas");
    await tick();

    expect(screen.queryByTestId("padding-batch-strip")).toBeNull();
    expect(screen.queryByTestId("padding-batch-zip-btn")).toBeNull();
    expect(screen.getByTestId("pad-target-expand")).toHaveAttribute("aria-pressed", "true");
    expect(trackingMock.imageRead).toHaveBeenCalledTimes(1);
    expect(trackingMock.imageRead).toHaveBeenCalledWith("1600x1200");
    expect(trackingMock.preset).not.toHaveBeenCalled();
    expect(env.thumbUrls).toEqual([]);
  });

  it("switches Auto to 4:5 on multi-add, shows the strip, and tracks batch_add once per mount", async () => {
    const { container } = render(createElement(ImagePaddingEditorV3));
    await pickBatch(container, [photo("a.png"), photo("b.png"), photo("c.png")]);

    expect(screen.getByTestId("padding-batch-strip")).toHaveTextContent("Batch queue (3 / 20 photos)");
    expect(screen.getByTestId("pad-target-4:5")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("batch-thumb-1")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("batch-thumb-2")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("batch-remove-3")).toHaveAttribute("aria-label", "Remove c.png");
    expect(screen.getByTestId("padding-batch-zip-btn")).toHaveTextContent("Download All 3 Photos (.zip)");
    await waitFor(() => expect(trackingMock.imageRead).toHaveBeenCalledTimes(1));
    expect(trackingMock.preset.mock.calls.filter(c => c[0] === "batch_add")).toHaveLength(1);

    const firstThumbs = [...env.thumbUrls];
    expect(firstThumbs).toHaveLength(3);
    await pickBatch(container, [photo("d.png"), photo("e.png")]);
    expect(trackingMock.preset.mock.calls.filter(c => c[0] === "batch_add")).toHaveLength(1);
    expect(trackingMock.imageRead).toHaveBeenCalledTimes(2);
    expect(firstThumbs.every(u => env.revoked.has(u))).toBe(true);
  });

  it("emits no tool_complete or imageRead while switching across 10 thumbnails", async () => {
    const { container } = render(createElement(ImagePaddingEditorV3));
    const files = Array.from({ length: 10 }, (_, i) => photo(`shot-${i + 1}.png`, 1001 + i, 800));
    await pickBatch(container, files);
    await waitFor(() => expect(trackingMock.imageRead).toHaveBeenCalledTimes(1));
    trackingMock.imageRead.mockClear();
    trackingMock.imageExport.mockClear();
    trackingMock.preset.mockClear();

    for (const n of [2, 3, 4, 5, 6, 7, 8, 9, 10, 1]) {
      fireEvent.click(screen.getByTestId(`batch-thumb-${n}`));
      await tick();
      expect(screen.getByTestId(`batch-thumb-${n}`)).toHaveAttribute("aria-pressed", "true");
      expect(screen.getAllByText(`${1000 + n} × 800 px`).length).toBeGreaterThan(0);
    }
    expect(trackingMock.imageRead).not.toHaveBeenCalled();
    expect(trackingMock.imageExport).not.toHaveBeenCalled();
    expect(trackingMock.copy).not.toHaveBeenCalled();
    expect(trackingMock.preset).not.toHaveBeenCalled();
  });

  it("disables Batch ZIP on Auto with a reason while single Download stays enabled", async () => {
    const { container } = render(createElement(ImagePaddingEditorV3));
    await pickBatch(container, [photo("a.png"), photo("b.png")]);
    expect(screen.getByTestId("padding-batch-zip-btn")).not.toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByTestId("padding-batch-auto-hint")).toBeNull();

    fireEvent.click(screen.getByTestId("pad-target-expand"));
    await tick();
    expect(screen.getByTestId("padding-batch-zip-btn")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByTestId("padding-batch-auto-hint")).toHaveTextContent(
      "Batch ZIP requires a locked aspect ratio (4:5, 3:4, 1:1, or 16:9). Single Download still works.",
    );
    expect(screen.getByTestId("padding-download-btn")).not.toHaveAttribute("aria-disabled", "true");
  });

  it("selects a neighbor when the active photo is removed and hides the strip at one photo", async () => {
    const { container } = render(createElement(ImagePaddingEditorV3));
    await pickBatch(container, [photo("a.png", 1200, 900), photo("b.png", 1500, 1000), photo("c.png", 900, 1200)]);
    await waitFor(() => expect(trackingMock.imageRead).toHaveBeenCalledTimes(1));
    const thumbs = [...env.thumbUrls];
    expect(thumbs).toHaveLength(3);

    fireEvent.click(screen.getByTestId("batch-remove-1"));
    await tick();
    expect(env.revoked.has(thumbs[0]!)).toBe(true);
    expect(screen.getAllByTestId(/^batch-thumb-\d+$/)).toHaveLength(2);
    expect(screen.getByTestId("batch-thumb-1")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("batch-remove-1")).toHaveAttribute("aria-label", "Remove b.png");
    await waitFor(() => expect(screen.getAllByText("1500 × 1000 px").length).toBeGreaterThan(0));
    expect(trackingMock.imageRead).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId("batch-remove-2"));
    await tick();
    expect(screen.queryByTestId("padding-batch-strip")).toBeNull();
    expect(screen.queryByTestId("padding-batch-zip-btn")).toBeNull();
    expect(screen.getByTestId("padding-canvas")).toBeInTheDocument();
    expect(screen.getAllByText("1500 × 1000 px").length).toBeGreaterThan(0);
    expect(thumbs.every(u => env.revoked.has(u))).toBe(true);
  });

  it("aborts silently when Clear is clicked at item 3 of 12, and balances every object URL", async () => {
    const { container } = render(createElement(ImagePaddingEditorV3));
    const files = Array.from({ length: 12 }, (_, i) => photo(`p-${i + 1}.png`, 3000, 2000));
    await pickBatch(container, files);
    await waitFor(() => expect(trackingMock.imageRead).toHaveBeenCalledTimes(1));

    env.blobMode = "manual";
    fireEvent.click(screen.getByTestId("padding-batch-zip-btn"));
    await tick();
    expect(env.pending).toHaveLength(1);
    expect(statusText()).toBe("Encoding 1 / 12…");
    expect(screen.getByTestId("padding-batch-zip-btn")).toHaveAttribute("aria-disabled", "true");
    await releaseNextBlob();
    await releaseNextBlob();
    await waitFor(() => expect(env.pending).toHaveLength(1));
    expect(statusText()).toBe("Encoding 3 / 12…");

    fireEvent.click(screen.getByRole("button", { name: "Remove image" }));
    await tick();
    while (env.pending.length > 0) await releaseNextBlob();
    await tick();
    await tick();

    expect(zipDownloads()).toEqual([]);
    expect(screen.queryByTestId("padding-batch-error")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByTestId("padding-batch-strip")).toBeNull();
    expect(env.created.length).toBeGreaterThan(0);
    expect(env.created.filter(u => !env.revoked.has(u))).toEqual([]);
    expect(trackingMock.imageExport).not.toHaveBeenCalled();

    env.blobMode = "auto";
    await pickBatch(container, [photo("x.png"), photo("y.png")]);
    const btn = screen.getByTestId("padding-batch-zip-btn");
    expect(btn).not.toHaveAttribute("aria-disabled", "true");
    expect(btn).toHaveTextContent("Download All 2 Photos (.zip)");
  });

  it("aborts silently when a photo is removed mid-export and re-enables the button at once", async () => {
    const { container } = render(createElement(ImagePaddingEditorV3));
    await pickBatch(container, [photo("a.png"), photo("b.png"), photo("c.png"), photo("d.png")]);

    env.blobMode = "manual";
    fireEvent.click(screen.getByTestId("padding-batch-zip-btn"));
    await tick();
    expect(env.pending).toHaveLength(1);

    fireEvent.click(screen.getByTestId("batch-remove-4"));
    await tick();
    const btn = screen.getByTestId("padding-batch-zip-btn");
    expect(btn).not.toHaveAttribute("aria-disabled", "true");
    expect(btn).toHaveTextContent("Download All 3 Photos (.zip)");

    while (env.pending.length > 0) await releaseNextBlob();
    await tick();
    expect(zipDownloads()).toEqual([]);
    expect(screen.queryByTestId("padding-batch-error")).toBeNull();
    expect(statusText()).not.toContain("Encoding");
  });

  for (const [count, key] of [
    [3, "batch_zip_2_5"],
    [7, "batch_zip_6_10"],
    [12, "batch_zip_11_20"],
  ] as const) {
    it(
      `downloads padded-4x5-${count}-photos.zip with live progress and emits ${key}`,
      async () => {
        const { container } = render(createElement(ImagePaddingEditorV3));
        const files = Array.from({ length: count }, (_, i) => photo(`img-${i + 1}.jpg`, 4000, 3000));
        await pickBatch(container, files);

        env.blobMode = "manual";
        fireEvent.click(screen.getByTestId("padding-batch-zip-btn"));
        const status = screen.getByTestId("padding-batch-status");
        expect(status).toHaveAttribute("aria-live", "polite");
        for (let i = 1; i <= count; i++) {
          await waitFor(() => expect(env.pending).toHaveLength(1));
          expect(status.textContent).toBe(`Encoding ${i} / ${count}…`);
          await releaseNextBlob();
        }
        await waitFor(() => expect(zipDownloads()).toEqual([`padded-4x5-${count}-photos.zip`]));
        await tick();

        expect(trackingMock.preset).toHaveBeenCalledWith(key);
        expect(trackingMock.imageExport).toHaveBeenCalledWith("zip:batch:png");
        expect(trackingMock.imageExport).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("padding-batch-error")).toBeNull();
        expect(statusText()).not.toContain("Encoding");
        expect(screen.getByTestId("padding-batch-zip-btn")).toHaveTextContent(
          `Download All ${count} Photos (.zip)`,
        );
      },
      20000,
    );
  }

  it("keeps the existing batch queue intact when the picker selects a single invalid file", async () => {
    const { container } = render(createElement(ImagePaddingEditorV3));
    await pickBatch(container, [
      photo("one.jpg", 4000, 3000),
      photo("two.jpg", 4000, 3000),
      photo("three.jpg", 4000, 3000),
    ]);
    expect(screen.getByTestId("padding-batch-strip")).toBeInTheDocument();

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const bad = new File(["plain text"], "notes.txt", { type: "text/plain" });
    fireEvent.change(input, { target: { files: [bad] } });
    await waitFor(() =>
      expect(screen.getByTestId("padding-batch-error")).toHaveTextContent("Skipped 1 unsupported file."),
    );

    expect(screen.getByTestId("padding-batch-strip")).toBeInTheDocument();
    expect(screen.getByTestId("batch-thumb-1")).toBeInTheDocument();
    expect(screen.getByTestId("batch-thumb-2")).toBeInTheDocument();
    expect(screen.getByTestId("batch-thumb-3")).toBeInTheDocument();
  });

  it("preserves both drops when two rapid consecutive drops arrive back to back", async () => {
    const { container } = render(createElement(ImagePaddingEditorV3));
    await pickBatch(container, [photo("base-1.jpg", 4000, 3000), photo("base-2.jpg", 4000, 3000)]);

    const section = screen.getByTestId("padding-editor");
    const dropA = photo("rapid-a.jpg", 4000, 3000);
    const dropB = photo("rapid-b.jpg", 4000, 3000);
    fireEvent.drop(section, { dataTransfer: { files: [dropA] } });
    fireEvent.drop(section, { dataTransfer: { files: [dropB] } });

    await waitFor(() => expect(screen.getByTestId("batch-thumb-4")).toBeInTheDocument());
    expect(screen.getByTestId("padding-batch-strip").textContent).toContain("rapid-a.jpg");
    expect(screen.getByTestId("padding-batch-strip").textContent).toContain("rapid-b.jpg");
  });

  it("blocks single Download while a batch ZIP export is active", async () => {
    const { container } = render(createElement(ImagePaddingEditorV3));
    await pickBatch(container, [photo("a.jpg", 4000, 3000), photo("b.jpg", 4000, 3000)]);

    env.blobMode = "manual";
    fireEvent.click(screen.getByTestId("padding-batch-zip-btn"));
    await waitFor(() => expect(env.pending).toHaveLength(1));

    const singleBtn = screen.getByTestId("padding-download-btn");
    expect(singleBtn).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(singleBtn);
    expect(env.pending).toHaveLength(1);

    await releaseNextBlob();
    await waitFor(() => expect(env.pending).toHaveLength(1));
    await releaseNextBlob();
    await waitFor(() => expect(zipDownloads()).toEqual(["padded-4x5-2-photos.zip"]));
    expect(env.downloads.filter(d => !d.endsWith(".zip"))).toHaveLength(0);
  });
});
