// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ImagePaddingEditorV3 } from "@/components/v3/tools/ImagePaddingEditorV3";
import {
  LOCKED_CANVAS_SIZES,
  MIN_PHOTO_SPAN,
  computePaddingScene,
  parseValidHexColor,
  type PaddingCanvasTargetId,
  type PaddingMargins,
} from "@/lib/padding-scene";

/** Verbatim copy of the inline scene math in ImagePaddingEditorV3 at 6ed8e4f. */
function legacyScene(srcW: number, srcH: number, m: PaddingMargins, target: PaddingCanvasTargetId) {
  const { top, right, bottom, left } = m;
  if (target === "expand") {
    const rawW = srcW + left + right;
    const rawH = srcH + top + bottom;
    const cap = Math.min(1, 4096 / Math.max(rawW, rawH));
    return {
      outW: Math.max(1, Math.round(rawW * cap)),
      outH: Math.max(1, Math.round(rawH * cap)),
      imgX: left * cap,
      imgY: top * cap,
      imgW: srcW * cap,
      imgH: srcH * cap,
      scale: cap,
    };
  }
  const ratioMap: Record<Exclude<PaddingCanvasTargetId, "expand">, [number, number]> = {
    "4:5": [1080, 1350],
    "3:4": [1080, 1440],
    "1:1": [1080, 1080],
    "16:9": [1920, 1080],
  };
  const [outW, outH] = ratioMap[target];
  const availW = Math.max(40, outW - left - right);
  const availH = Math.max(40, outH - top - bottom);
  const fitScale = Math.min(availW / srcW, availH / srcH);
  const imgW = srcW * fitScale;
  const imgH = srcH * fitScale;
  const imgX = left + (availW - imgW) / 2;
  const imgY = top + (availH - imgH) / 2;
  return { outW, outH, imgX, imgY, imgW, imgH, scale: fitScale };
}

describe("computePaddingScene locked-ratio overflow", () => {
  it("exports the locked canvas sizes and minimum photo span", () => {
    expect(MIN_PHOTO_SPAN).toBe(40);
    expect(LOCKED_CANVAS_SIZES).toEqual({
      "4:5": [1080, 1350],
      "3:4": [1080, 1440],
      "1:1": [1080, 1080],
      "16:9": [1920, 1080],
    });
  });

  it("scales left = right = 600 on 1:1 to 520 each and centers a 40 px photo at 520–560", () => {
    const s = computePaddingScene(1000, 1000, { top: 0, right: 600, bottom: 0, left: 600 }, "1:1");
    expect(s.outW).toBe(1080);
    expect(s.outH).toBe(1080);
    expect(s.margins.left).toBeCloseTo(520, 9);
    expect(s.margins.right).toBeCloseTo(520, 9);
    expect(s.margins.top).toBe(0);
    expect(s.margins.bottom).toBe(0);
    expect(s.imgX).toBeCloseTo(520, 9);
    expect(s.imgW).toBeCloseTo(40, 9);
    expect(s.imgX + s.imgW).toBeCloseTo(560, 9);
    // Centered horizontally and vertically.
    expect(s.imgX + s.imgW / 2).toBeCloseTo(540, 9);
    expect(s.imgY + s.imgH / 2).toBeCloseTo(540, 9);
  });

  it.each([
    [1200, 900],
    [1000, 1000],
  ])("scales Polaroid 320 margins on 1:1 by one shared vertical factor (%i×%i)", (srcW, srcH) => {
    const margins = { top: 320, right: 320, bottom: 896, left: 320 };
    const s = computePaddingScene(srcW, srcH, margins, "1:1");
    const ky = 1040 / 1216;
    expect(s.margins.top / margins.top).toBeCloseTo(ky, 12);
    expect(s.margins.bottom / margins.bottom).toBeCloseTo(ky, 12);
    expect(s.margins.top / margins.top).toBeCloseTo(s.margins.bottom / margins.bottom, 12);
    // Horizontal margins fit, so they stay exact.
    expect(s.margins.left).toBe(320);
    expect(s.margins.right).toBe(320);
    expect(s.imgH).toBeGreaterThanOrEqual(40 - 1e-9);
    expect(s.imgH).toBeCloseTo(40, 9);
    expect(s.imgY).toBeGreaterThanOrEqual(s.margins.top - 1e-9);
    expect(s.imgY + s.imgH).toBeLessThanOrEqual(s.outH - s.margins.bottom + 1e-9);
    expect(s.imgX).toBeGreaterThanOrEqual(s.margins.left);
    expect(s.imgX + s.imgW).toBeLessThanOrEqual(s.outW - s.margins.right + 1e-9);
  });

  it.each<[number, number, PaddingMargins, PaddingCanvasTargetId]>([
    [1200, 900, { top: 80, right: 80, bottom: 80, left: 80 }, "1:1"],
    [1200, 900, { top: 320, right: 320, bottom: 320, left: 320 }, "1:1"],
    [1200, 900, { top: 60, right: 60, bottom: 180, left: 60 }, "4:5"],
    [3000, 4000, { top: 600, right: 500, bottom: 600, left: 500 }, "4:5"],
    [1200, 900, { top: 80, right: 80, bottom: 224, left: 80 }, "16:9"],
    [1920, 1080, { top: 0, right: 940, bottom: 0, left: 940 }, "16:9"],
    [1080, 1440, { top: 700, right: 0, bottom: 700, left: 0 }, "3:4"],
  ])("keeps fitting margins pixel-identical to 6ed8e4f (%i×%i %o %s)", (w, h, m, target) => {
    const { margins, ...coords } = computePaddingScene(w, h, m, target);
    expect(coords).toEqual(legacyScene(w, h, m, target));
    expect(margins).toEqual(m);
  });

  it.each<[number, number, PaddingMargins]>([
    [1200, 900, { top: 80, right: 80, bottom: 80, left: 80 }],
    [1200, 900, { top: 60, right: 60, bottom: 180, left: 60 }],
    [4000, 3000, { top: 600, right: 600, bottom: 600, left: 600 }],
    [6000, 1000, { top: 0, right: 0, bottom: 0, left: 0 }],
  ])("leaves expand mode unchanged, including the 4096 cap (%i×%i %o)", (w, h, m) => {
    const s = computePaddingScene(w, h, m, "expand");
    const { margins, ...coords } = s;
    expect(coords).toEqual(legacyScene(w, h, m, "expand"));
    expect(margins).toEqual(m);
    expect(Math.max(s.outW, s.outH)).toBeLessThanOrEqual(4096);
  });

  it("caps 4000×3000 + 600 px margins to 4096 wide", () => {
    const s = computePaddingScene(4000, 3000, { top: 600, right: 600, bottom: 600, left: 600 }, "expand");
    expect(s.outW).toBe(4096);
    expect(s.scale).toBeCloseTo(4096 / 5200, 12);
  });

  it("fits an extreme 20:1 panorama inside the reserved 440×40 Polaroid slot without distorting aspect ratio", () => {
    const margins = { top: 320, right: 320, bottom: 896, left: 320 };
    const s = computePaddingScene(2000, 100, margins, "1:1");
    const ky = 1040 / 1216;
    expect(s.margins.top / margins.top).toBeCloseTo(ky, 12);
    expect(s.margins.bottom / margins.bottom).toBeCloseTo(ky, 12);
    expect(s.outW - s.margins.left - s.margins.right).toBeCloseTo(440, 9);
    expect(s.outH - s.margins.top - s.margins.bottom).toBeCloseTo(40, 9);
    expect(s.imgW).toBeCloseTo(440, 9);
    expect(s.imgH).toBeCloseTo(22, 9);
    expect(s.imgX).toBeGreaterThanOrEqual(s.margins.left - 1e-9);
    expect(s.imgY).toBeGreaterThanOrEqual(s.margins.top - 1e-9);
    expect(s.imgX + s.imgW).toBeLessThanOrEqual(s.outW - s.margins.right + 1e-9);
    expect(s.imgY + s.imgH).toBeLessThanOrEqual(s.outH - s.margins.bottom + 1e-9);
  });

  it("sanitizes negative, NaN, infinite, and zero geometry inputs into finite in-bounds scenes", () => {
    for (const target of ["expand", "1:1", "16:9"] as const) {
      const s = computePaddingScene(
        0,
        Number.NaN,
        { top: -50, right: Number.NaN, bottom: Number.POSITIVE_INFINITY, left: -120 },
        target,
      );
      expect(Number.isFinite(s.outW)).toBe(true);
      expect(Number.isFinite(s.outH)).toBe(true);
      expect(Number.isFinite(s.imgX)).toBe(true);
      expect(Number.isFinite(s.imgY)).toBe(true);
      expect(Number.isFinite(s.imgW)).toBe(true);
      expect(Number.isFinite(s.imgH)).toBe(true);
      expect(Number.isFinite(s.scale)).toBe(true);
      expect(s.margins).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
      expect(s.imgX).toBeGreaterThanOrEqual(0);
      expect(s.imgY).toBeGreaterThanOrEqual(0);
      expect(s.imgX + s.imgW).toBeLessThanOrEqual(s.outW + 1e-9);
      expect(s.imgY + s.imgH).toBeLessThanOrEqual(s.outH + 1e-9);
    }
  });
});

describe("parseValidHexColor", () => {
  it.each([
    ["#fff", "#FFFFFF"],
    ["#0F08", "#00FF0088"],
    ["#dbeafe", "#DBEAFE"],
    [" #1a2b3c ", "#1A2B3C"],
    ["#00FF0080", "#00FF0080"],
    ["#ABC", "#AABBCC"],
  ])("accepts %j as %s", (input, expected) => {
    expect(parseValidHexColor(input)).toBe(expected);
  });

  it.each(["#12", "red;", "", "#12345", "#GGGGGG", "rgb(0,0,0)", "fff", "#1234567", "#123456789"])(
    "rejects %j",
    input => {
      expect(parseValidHexColor(input)).toBeNull();
    },
  );
});

type ContextCall = { canvas: HTMLCanvasElement };
type FillCall = { canvas: HTMLCanvasElement; fillStyle: unknown };

describe("ImagePaddingEditorV3 preview repaint and custom hex", () => {
  const state = { srcW: 1200, srcH: 900 };
  let contextCalls: ContextCall[] = [];
  let fillCalls: FillCall[] = [];
  const restorers: Array<() => void> = [];

  beforeEach(() => {
    contextCalls = [];
    fillCalls = [];
    state.srcW = 1200;
    state.srcH = 900;

    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const origToBlob = HTMLCanvasElement.prototype.toBlob;
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    const origDecode = HTMLImageElement.prototype.decode;
    const origSecure = Object.getOwnPropertyDescriptor(window, "isSecureContext");
    const origClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    const origClipboardItem = (globalThis as Record<string, unknown>)["ClipboardItem"];

    HTMLCanvasElement.prototype.getContext = vi.fn(function (this: HTMLCanvasElement) {
      const canvas = this;
      contextCalls.push({ canvas });
      const ctx: Record<string, unknown> = {
        fillStyle: "#000000",
        strokeStyle: "#000000",
        save: () => {},
        restore: () => {},
        clearRect: () => {},
        fillRect: () => {
          fillCalls.push({ canvas, fillStyle: ctx["fillStyle"] });
        },
        beginPath: () => {},
        roundRect: () => {},
        clip: () => {},
        fill: () => {},
        stroke: () => {},
        setLineDash: () => {},
        fillText: () => {},
        drawImage: () => {},
      };
      return ctx as unknown as CanvasRenderingContext2D;
    }) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.toBlob = function (callback: BlobCallback, type?: string) {
      setTimeout(() => callback(new Blob([new Uint8Array(16)], { type: type ?? "image/png" })), 0);
    };
    let seq = 0;
    URL.createObjectURL = vi.fn(() => `blob:padding-${++seq}`);
    URL.revokeObjectURL = vi.fn();
    HTMLImageElement.prototype.decode = vi.fn(function (this: HTMLImageElement) {
      Object.defineProperty(this, "naturalWidth", { value: state.srcW, configurable: true });
      Object.defineProperty(this, "naturalHeight", { value: state.srcH, configurable: true });
      return Promise.resolve();
    });

    class MockClipboardItem {
      data: Record<string, Promise<Blob>>;
      constructor(data: Record<string, Promise<Blob>>) {
        this.data = data;
      }
    }
    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        write: vi.fn(async (items: MockClipboardItem[]) => {
          await items[0]?.data["image/png"];
        }),
      },
      configurable: true,
    });
    (globalThis as Record<string, unknown>)["ClipboardItem"] = MockClipboardItem;

    restorers.push(() => {
      HTMLCanvasElement.prototype.getContext = origGetContext;
      HTMLCanvasElement.prototype.toBlob = origToBlob;
      URL.createObjectURL = origCreateObjectURL;
      // Downloads/copies may schedule a delayed revoke; keep a harmless function.
      URL.revokeObjectURL = origRevokeObjectURL ?? (() => {});
      HTMLImageElement.prototype.decode = origDecode;
      if (origSecure) Object.defineProperty(window, "isSecureContext", origSecure);
      else delete (window as unknown as Record<string, unknown>)["isSecureContext"];
      if (origClipboard) Object.defineProperty(navigator, "clipboard", origClipboard);
      else delete (navigator as unknown as Record<string, unknown>)["clipboard"];
      if (origClipboardItem === undefined) delete (globalThis as Record<string, unknown>)["ClipboardItem"];
      else (globalThis as Record<string, unknown>)["ClipboardItem"] = origClipboardItem;
    });
  });

  afterEach(() => {
    for (const restore of restorers.splice(0)) restore();
  });

  const tick = (ms = 0) =>
    act(async () => {
      await new Promise(r => setTimeout(r, ms));
    });

  async function loadImage(container: HTMLElement, name = "photo.png") {
    const input = container.querySelector('input[type="file"]');
    if (!(input instanceof HTMLInputElement)) throw new Error("file input missing");
    const file = new File([new Uint8Array([137, 80, 78, 71])], name, { type: "image/png" });
    fireEvent.change(input, { target: { files: [file] } });
    const canvas = await screen.findByTestId("padding-canvas");
    await tick();
    return canvas as HTMLCanvasElement;
  }

  const previewDraws = (canvas: HTMLCanvasElement) =>
    contextCalls.filter(c => c.canvas === canvas).length;
  const previewFills = (canvas: HTMLCanvasElement) =>
    fillCalls.filter(c => c.canvas === canvas).map(c => c.fillStyle);

  it(
    "does not repaint the preview when Copy toggles, but repaints on control changes and image replacement",
    async () => {
      const { container } = render(createElement(ImagePaddingEditorV3));
      const canvas = await loadImage(container);
      const afterLoad = previewDraws(canvas);
      expect(afterLoad).toBeGreaterThanOrEqual(1);

      fireEvent.click(screen.getByRole("button", { name: /Copy PNG/ }));
      await screen.findByText("Copied");
      await tick();
      // The export path uses an offscreen canvas; the preview canvas is untouched.
      expect(contextCalls.length).toBeGreaterThan(afterLoad);
      expect(previewDraws(canvas)).toBe(afterLoad);

      await waitFor(() => expect(screen.getByText("Copy PNG")).toBeTruthy(), { timeout: 3000 });
      await tick();
      expect(previewDraws(canvas)).toBe(afterLoad);

      fireEvent.click(screen.getByTestId("pad-target-1:1"));
      await tick();
      const afterControl = previewDraws(canvas);
      expect(afterControl).toBeGreaterThan(afterLoad);

      state.srcW = 800;
      state.srcH = 800;
      await loadImage(container, "replacement.png");
      await screen.findByText("replacement.png");
      await tick();
      expect(previewDraws(canvas)).toBeGreaterThan(afterControl);
    },
    10000,
  );

  it("keeps the last valid custom hex when the text input holds an invalid value", async () => {
    const { container } = render(createElement(ImagePaddingEditorV3));
    const canvas = await loadImage(container);

    fireEvent.click(screen.getByTestId("pad-fill-custom"));
    await tick();
    expect(previewFills(canvas).at(-1)).toBe("#DBEAFE");

    const hexInput = screen.getByPlaceholderText("#DBEAFE") as HTMLInputElement;

    fireEvent.change(hexInput, { target: { value: "#12" } });
    await tick();
    expect(hexInput.value).toBe("#12");
    expect(previewFills(canvas).at(-1)).toBe("#DBEAFE");

    fireEvent.change(hexInput, { target: { value: "#fff" } });
    await tick();
    expect(previewFills(canvas).at(-1)).toBe("#FFFFFF");

    fireEvent.change(hexInput, { target: { value: "red;" } });
    await tick();
    expect(hexInput.value).toBe("red;");
    expect(previewFills(canvas).at(-1)).toBe("#FFFFFF");

    fireEvent.change(hexInput, { target: { value: "#0F08" } });
    await tick();
    expect(previewFills(canvas).at(-1)).toBe("#00FF0088");

    fireEvent.change(hexInput, { target: { value: "#00FF0080" } });
    await tick();
    expect(previewFills(canvas).at(-1)).toBe("#00FF0080");

    fireEvent.change(hexInput, { target: { value: "#112233" } });
    await tick();
    expect(hexInput.value).toBe("#112233");
    expect(previewFills(canvas).at(-1)).toBe("#112233");

    const painted = previewFills(canvas);
    expect(painted).not.toContain("#12");
    expect(painted).not.toContain("red;");
    expect(painted).not.toContain("#000000");
  });

  it(
    "resets the Copied timeout on repeated clicks instead of letting an earlier timer clear it early",
    async () => {
      const { container } = render(createElement(ImagePaddingEditorV3));
      await loadImage(container);

      const copyBtn = screen.getByRole("button", { name: /Copy PNG/ });
      fireEvent.click(copyBtn);
      await screen.findByText("Copied");

      await tick(1100);
      expect(screen.getByText("Copied")).toBeTruthy();

      fireEvent.click(screen.getByRole("button", { name: /Copied/ }));
      await tick(1000);
      // 2100 ms after first click, 1000 ms after second click: still Copied because first timer was cleared.
      expect(screen.getByText("Copied")).toBeTruthy();

      await waitFor(() => expect(screen.getByText("Copy PNG")).toBeTruthy(), { timeout: 2000 });
    },
    10000,
  );
});
