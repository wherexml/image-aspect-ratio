import { describe, expect, it } from "vitest";
import { V2_RATIO_PRESETS } from "@/components/v2/StudioFrameEditorV2";
import { frac } from "@/lib/ratio";
import {
  SOCIAL_PACK_DEFAULT_IDS,
  SOCIAL_PACK_PRESETS,
  exportSocialPackZip,
  formatByteSize,
  socialPackEntryFilename,
  socialPackLayout,
  socialPackZipFilename,
  type SocialPackPreset,
} from "@/lib/social-pack";
import { EDGE_MAX, EDGE_MIN, FRAME_FORMAT_MIME, type FrameFormat, type FrameLayout } from "@/lib/square";

const FORMATS: readonly FrameFormat[] = ["png", "jpeg", "webp"];
const EPS = 1e-6;

function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === "function") return blob.arrayBuffer().then(b => new Uint8Array(b));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) resolve(new Uint8Array(reader.result));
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
  expect(view.getUint32(eocd, true)).toBe(0x06054b50);
  expect(view.getUint16(eocd + 10, true)).toBe(entries.length);
  return entries;
}

function payloadFor(preset: SocialPackPreset) {
  const text = `${preset.id}:${preset.width}x${preset.height}`;
  return new Uint8Array(Array.from(text, ch => ch.charCodeAt(0)));
}

const okEncoder = (format: FrameFormat) => async (preset: SocialPackPreset) =>
  new Blob([payloadFor(preset)], { type: FRAME_FORMAT_MIME[format] });

function expectAspectPreserved(layout: FrameLayout, srcW: number, srcH: number) {
  expect(layout.sx).toBe(0);
  expect(layout.sy).toBe(0);
  expect(layout.sw).toBe(srcW);
  expect(layout.sh).toBe(srcH);
  for (const v of [layout.dx, layout.dy, layout.dw, layout.dh]) expect(Number.isFinite(v)).toBe(true);
  expect(layout.dw).toBeGreaterThan(0);
  expect(layout.dh).toBeGreaterThan(0);
  expect(Math.abs(layout.dw / layout.dh - srcW / srcH) / (srcW / srcH)).toBeLessThan(1e-9);
}

describe("V2 ratio width chips", () => {
  it("every width chip yields an exact whole-pixel height within 1..4096 px", () => {
    let checked = 0;
    for (const preset of V2_RATIO_PRESETS) {
      if (preset.id === "custom") {
        expect(preset.widthChips).toEqual([]);
        continue;
      }
      expect(preset.widthChips.length, `${preset.id} chips`).toBe(4);
      expect(preset.widthChips, `${preset.id} includes default width`).toContain(preset.defaultWidth);
      expect(preset.scenario.length).toBeGreaterThan(0);
      for (const px of preset.widthChips) {
        expect(Number.isInteger(px)).toBe(true);
        expect(px).toBeGreaterThanOrEqual(EDGE_MIN);
        expect(px).toBeLessThanOrEqual(EDGE_MAX);
        const height = frac(BigInt(px) * BigInt(preset.h), BigInt(preset.w));
        expect(height.d, `${preset.id} @ ${px}px`).toBe(1n);
        expect(height.n >= BigInt(EDGE_MIN) && height.n <= BigInt(EDGE_MAX), `${preset.id} @ ${px}px height ${height.n}`).toBe(true);
        checked++;
      }
    }
    expect(checked).toBe(36);
  });

  it("keeps the ten presets with their scenario labels in order", () => {
    expect(V2_RATIO_PRESETS.map(r => `${r.label} ${r.scenario}`)).toEqual([
      "1:1 IG Square",
      "4:5 IG Portrait",
      "3:4 IG Grid",
      "9:16 Reels / Story",
      "16:9 YouTube / HD",
      "4:3 Slides / iPad",
      "3:2 Photo / 3:2",
      "21:9 Cinema / Wide",
      "Wallpaper 1179 × 2556",
      "Custom Any W : H",
    ]);
  });
});

describe("Social pack presets and layout", () => {
  it("defines exactly the six social sizes in canonical order, all selected by default", () => {
    expect(SOCIAL_PACK_PRESETS.map(p => `${p.width}x${p.height}`)).toEqual([
      "1080x1350",
      "1080x1080",
      "1080x1920",
      "1920x1080",
      "1200x630",
      "1600x1200",
    ]);
    expect(SOCIAL_PACK_DEFAULT_IDS).toEqual(SOCIAL_PACK_PRESETS.map(p => p.id));
    expect(new Set(SOCIAL_PACK_PRESETS.map(p => p.suffix)).size).toBe(6);
    for (const p of SOCIAL_PACK_PRESETS) {
      expect(p.width).toBeLessThanOrEqual(EDGE_MAX);
      expect(p.height).toBeLessThanOrEqual(EDGE_MAX);
    }
  });

  const SOURCES: readonly [number, number][] = [
    [1, 1],
    [10000, 5000],
    [8000, 400],
    [3000, 4000],
  ];

  it("Fit contains the whole source, touches one frame side and is centered", () => {
    for (const [w, h] of SOURCES) {
      for (const preset of SOCIAL_PACK_PRESETS) {
        const layout = socialPackLayout(w, h, preset, "fit");
        const label = `${w}x${h} -> ${preset.id}`;
        expectAspectPreserved(layout, w, h);
        expect(layout.dw, label).toBeLessThanOrEqual(preset.width + EPS);
        expect(layout.dh, label).toBeLessThanOrEqual(preset.height + EPS);
        const touches =
          Math.abs(layout.dw - preset.width) < EPS * preset.width ||
          Math.abs(layout.dh - preset.height) < EPS * preset.height;
        expect(touches, label).toBe(true);
        expect(layout.dx, label).toBeCloseTo((preset.width - layout.dw) / 2, 6);
        expect(layout.dy, label).toBeCloseTo((preset.height - layout.dh) / 2, 6);
        expect(layout.dx, label).toBeGreaterThanOrEqual(-EPS);
        expect(layout.dy, label).toBeGreaterThanOrEqual(-EPS);
      }
    }
  });

  it("Fill covers the frame, touches one frame side and is centered", () => {
    for (const [w, h] of SOURCES) {
      for (const preset of SOCIAL_PACK_PRESETS) {
        const layout = socialPackLayout(w, h, preset, "fill");
        const label = `${w}x${h} -> ${preset.id}`;
        expectAspectPreserved(layout, w, h);
        expect(layout.dw, label).toBeGreaterThanOrEqual(preset.width - EPS * preset.width);
        expect(layout.dh, label).toBeGreaterThanOrEqual(preset.height - EPS * preset.height);
        const touches =
          Math.abs(layout.dw - preset.width) < EPS * preset.width ||
          Math.abs(layout.dh - preset.height) < EPS * preset.height;
        expect(touches, label).toBe(true);
        expect(layout.dx, label).toBeCloseTo((preset.width - layout.dw) / 2, 6);
        expect(layout.dy, label).toBeCloseTo((preset.height - layout.dh) / 2, 6);
        expect(layout.dx, label).toBeLessThanOrEqual(EPS);
        expect(layout.dy, label).toBeLessThanOrEqual(EPS);
      }
    }
  });

  it("gives exact numbers for a 3000x4000 portrait Fit and an extreme 8000x400 panorama Fill", () => {
    const portrait = SOCIAL_PACK_PRESETS[0];
    const story = SOCIAL_PACK_PRESETS[2];
    if (!portrait || !story) throw new Error("presets missing");
    // 3:4 into 4:5 Fit: height-limited, 1012.5 wide, centered.
    const fit = socialPackLayout(3000, 4000, portrait, "fit");
    expect(fit.dh).toBeCloseTo(1350, 9);
    expect(fit.dw).toBeCloseTo(1012.5, 9);
    expect(fit.dx).toBeCloseTo(33.75, 9);
    // Panorama Fill into 9:16 needs a cover zoom far above the usual 10x slider range.
    const fill = socialPackLayout(8000, 400, story, "fill");
    expect(fill.dh).toBeCloseTo(1920, 6);
    expect(fill.dw).toBeCloseTo(38400, 6);
  });
});

describe("Social pack filenames", () => {
  it("creates unique, sanitized, ASCII-safe entry names with the right extension", () => {
    const awkward = [
      "photo.final.JPG",
      "../../etc/passwd",
      "..\\..\\windows\\system32.png",
      "照片 假期.jpeg",
      "",
      "   ",
      ".hidden",
      "My Photo (final) #2!.PNG",
      `${"a".repeat(200)}.png`,
    ];
    const ext: Record<FrameFormat, string> = { png: ".png", jpeg: ".jpg", webp: ".webp" };
    for (const source of awkward) {
      for (const format of FORMATS) {
        const names = SOCIAL_PACK_PRESETS.map(p => socialPackEntryFilename(source, p, format));
        expect(new Set(names).size, `${source} ${format}`).toBe(6);
        for (const name of names) {
          expect(name).toMatch(/^[A-Za-z0-9_-]+\.(png|jpg|webp)$/);
          expect(name.endsWith(ext[format])).toBe(true);
          expect(name).not.toContain("/");
          expect(name).not.toContain("\\");
          expect(name).not.toContain("..");
          expect(name.length).toBeLessThanOrEqual(80 + 1 + 21 + 5);
        }
      }
    }
    const first = SOCIAL_PACK_PRESETS[0];
    if (!first) throw new Error("presets missing");
    expect(socialPackEntryFilename("photo.final.JPG", first, "png")).toBe("photo-final-ig-portrait-1080x1350.png");
    expect(socialPackEntryFilename("../../etc/passwd", first, "jpeg")).toBe("image-ig-portrait-1080x1350.jpg");
    expect(socialPackEntryFilename("照片.jpg", first, "webp")).toBe("image-ig-portrait-1080x1350.webp");
    expect(socialPackEntryFilename("", first, "png")).toBe("image-ig-portrait-1080x1350.png");
    expect(socialPackEntryFilename("My Photo (final) #2!.PNG", first, "png")).toBe("My-Photo-final-2-ig-portrait-1080x1350.png");
  });

  it("names the ZIP after the sanitized source and the size count", () => {
    expect(socialPackZipFilename("beach day.jpg", 6)).toBe("beach-day-social-pack-6.zip");
    expect(socialPackZipFilename("../../secret", 1)).toBe("image-social-pack-1.zip");
    expect(socialPackZipFilename("", 3)).toBe("image-social-pack-3.zip");
  });

  it("formats byte sizes", () => {
    expect(formatByteSize(0)).toBe("0 B");
    expect(formatByteSize(1023)).toBe("1023 B");
    expect(formatByteSize(1024)).toBe("1.0 KB");
    expect(formatByteSize(1536)).toBe("1.5 KB");
    expect(formatByteSize(1024 * 1024)).toBe("1.00 MB");
    expect(formatByteSize(5.25 * 1024 * 1024)).toBe("5.25 MB");
  });
});

describe("exportSocialPackZip", () => {
  it("encodes sequentially in canonical order and builds a valid store ZIP", async () => {
    const events: string[] = [];
    let active = 0;
    let maxActive = 0;
    const res = await exportSocialPackZip({
      // Out-of-order and duplicate ids still produce canonical order without duplicates.
      selectedIds: ["slide-4x3", "ig-portrait", "og-card", "ig-portrait", "story-reel", "ig-square", "youtube-hd"],
      sourceName: "Beach Day.jpg",
      format: "webp",
      encodePreset: async preset => {
        active++;
        maxActive = Math.max(maxActive, active);
        events.push(`start:${preset.id}`);
        await new Promise(r => setTimeout(r, 2));
        events.push(`end:${preset.id}`);
        active--;
        return new Blob([payloadFor(preset)], { type: "image/webp" });
      },
    });
    expect(res).not.toBeNull();
    if (!res) return;
    expect(maxActive).toBe(1);
    const ids = SOCIAL_PACK_PRESETS.map(p => p.id);
    expect(events).toEqual(ids.flatMap(id => [`start:${id}`, `end:${id}`]));
    expect(res.count).toBe(6);
    expect(res.filename).toBe("Beach-Day-social-pack-6.zip");
    expect(res.blob.type).toBe("application/zip");
    expect(res.entryNames).toEqual(SOCIAL_PACK_PRESETS.map(p => `Beach-Day-${p.suffix}.webp`));

    const entries = parseStoreZip(await readBlobBytes(res.blob));
    expect(entries.map(e => e.name)).toEqual(res.entryNames);
    SOCIAL_PACK_PRESETS.forEach((p, i) => {
      const entry = entries[i];
      expect(entry, p.id).toBeDefined();
      if (entry) expect(Array.from(entry.data)).toEqual(Array.from(payloadFor(p)));
    });
  });

  it("packs a single selected size", async () => {
    const res = await exportSocialPackZip({
      selectedIds: ["og-card"],
      sourceName: "card.png",
      format: "png",
      encodePreset: okEncoder("png"),
    });
    expect(res?.count).toBe(1);
    expect(res?.entryNames).toEqual(["card-og-card-1200x630.png"]);
    expect(res?.filename).toBe("card-social-pack-1.zip");
    if (res) expect(parseStoreZip(await readBlobBytes(res.blob))).toHaveLength(1);
  });

  it("rejects when no sizes are selected and never calls the encoder", async () => {
    let calls = 0;
    await expect(
      exportSocialPackZip({
        selectedIds: [],
        sourceName: "x.png",
        format: "png",
        encodePreset: async preset => {
          calls++;
          return okEncoder("png")(preset);
        },
      }),
    ).rejects.toThrow();
    expect(calls).toBe(0);
  });

  it("returns null on a mid-export abort and does not encode presets 3..6", async () => {
    let aborted = false;
    const encoded: string[] = [];
    const res = await exportSocialPackZip({
      selectedIds: SOCIAL_PACK_DEFAULT_IDS,
      sourceName: "x.png",
      format: "png",
      isAborted: () => aborted,
      encodePreset: async preset => {
        encoded.push(preset.id);
        // The image is replaced while preset 2 is encoding (after preset 1 finished).
        if (encoded.length === 2) aborted = true;
        return okEncoder("png")(preset);
      },
    });
    expect(res).toBeNull();
    expect(encoded).toEqual(["ig-portrait", "ig-square"]);
  });

  it("returns null without encoding when already aborted", async () => {
    let calls = 0;
    const res = await exportSocialPackZip({
      selectedIds: SOCIAL_PACK_DEFAULT_IDS,
      sourceName: "x.png",
      format: "png",
      isAborted: () => true,
      encodePreset: async preset => {
        calls++;
        return okEncoder("png")(preset);
      },
    });
    expect(res).toBeNull();
    expect(calls).toBe(0);
  });

  it("rejects the whole pack when one encode fails, without encoding later sizes", async () => {
    const encoded: string[] = [];
    await expect(
      exportSocialPackZip({
        selectedIds: SOCIAL_PACK_DEFAULT_IDS,
        sourceName: "x.png",
        format: "jpeg",
        encodePreset: async preset => {
          encoded.push(preset.id);
          if (preset.id === "story-reel") throw new Error("encode");
          return okEncoder("jpeg")(preset);
        },
      }),
    ).rejects.toThrow("encode");
    expect(encoded).toEqual(["ig-portrait", "ig-square", "story-reel"]);
  });

  it("rejects a browser PNG fallback when WebP was requested, and empty blobs", async () => {
    await expect(
      exportSocialPackZip({
        selectedIds: ["ig-portrait", "ig-square"],
        sourceName: "x.png",
        format: "webp",
        encodePreset: async preset =>
          preset.id === "ig-square" ? new Blob([payloadFor(preset)], { type: "image/png" }) : okEncoder("webp")(preset),
      }),
    ).rejects.toThrow(/image\/webp/);

    await expect(
      exportSocialPackZip({
        selectedIds: ["ig-portrait"],
        sourceName: "x.png",
        format: "png",
        encodePreset: async () => new Blob([], { type: "image/png" }),
      }),
    ).rejects.toThrow();
  });
});
