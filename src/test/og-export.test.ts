import { act, fireEvent, render as renderElement, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  OG_HEIGHT,
  OG_JPG_BUDGET_BYTES,
  OG_JPG_QUALITY_STEPS,
  OG_OVER_BUDGET_FILENAME,
  OG_PNG_FILENAME,
  OG_WHATSAPP_SAFE_FILENAME,
  OG_WIDTH,
  canPanOgPlacement,
  clampOgPlacement,
  drawOgCleanCanvas,
  encodeBudgetedOgJpg,
  isOgPlacementCentered,
  moveOgPlacement,
  ogFrameLayout,
  ogInitialPlacement,
} from "@/lib/og-export";
import { FIT, fillPlacement } from "@/lib/placement";
import { formatByteSize } from "@/lib/social-pack";

const tracking = vi.hoisted(() => ({
  changed: vi.fn(),
  preset: vi.fn(),
  cancel: vi.fn(),
  imageRead: vi.fn(),
  imageExport: vi.fn(),
  copy: vi.fn(),
}));

vi.mock("@/lib/tool-analytics", () => ({
  useToolTracking: () => tracking,
}));

vi.mock("@/components/v3/tools/useLocalToolImage", async importOriginal => {
  const actual = await importOriginal<typeof import("@/components/v3/tools/useLocalToolImage")>();
  return {
    ...actual,
    createSyntheticSampleFile: vi.fn(
      async () => new File([new Uint8Array([137, 80, 78, 71])], "demo-og.png", { type: "image/png" }),
    ),
  };
});

import { OgSafeZonePreviewerV3 } from "@/components/v3/tools/OgSafeZonePreviewerV3";

// This suite is a .ts file, so the component is rendered without JSX.
const renderPreviewer = () => renderElement(createElement(OgSafeZonePreviewerV3));

const EPS = 1e-6;
const blobOf = (bytes: number) => new Blob([new Uint8Array(bytes)], { type: "image/jpeg" });

function sizedEncoder(sizes: Record<number, number | null>) {
  const calls: number[] = [];
  const encode = vi.fn(async (q: number) => {
    calls.push(q);
    const size = sizes[q];
    return size === null || size === undefined ? null : blobOf(size);
  });
  return { encode, calls };
}

describe("encodeBudgetedOgJpg", () => {
  it("exposes the budget, quality steps and filenames", () => {
    expect(OG_WIDTH).toBe(1200);
    expect(OG_HEIGHT).toBe(630);
    expect(OG_JPG_BUDGET_BYTES).toBe(286720);
    expect([...OG_JPG_QUALITY_STEPS]).toEqual([0.9, 0.82, 0.74, 0.66, 0.58, 0.5, 0.42, 0.36, 0.3]);
    expect(OG_WHATSAPP_SAFE_FILENAME).toBe("og-image-1200x630-whatsapp-safe.jpg");
    expect(OG_OVER_BUDGET_FILENAME).toBe("og-image-1200x630.jpg");
    expect(OG_PNG_FILENAME).toBe("og-image-1200x630.png");
  });

  it("returns Q90 after one call when the first encode is under budget", async () => {
    const { encode, calls } = sizedEncoder({ 0.9: 120_000 });
    const result = await encodeBudgetedOgJpg(encode);
    expect(calls).toEqual([0.9]);
    expect(result).toMatchObject({
      quality: 0.9,
      bytes: 120_000,
      underBudget: true,
      filename: "og-image-1200x630-whatsapp-safe.jpg",
    });
    expect(result!.blob.size).toBe(120_000);
  });

  it("steps down until the blob is at most 286,720 bytes and returns that exact step", async () => {
    const { encode, calls } = sizedEncoder({
      0.9: 400_000,
      0.82: 320_000,
      0.74: 286_721,
      0.66: 286_720,
      0.58: 1000,
    });
    const result = await encodeBudgetedOgJpg(encode);
    expect(calls).toEqual([0.9, 0.82, 0.74, 0.66]);
    expect(result).toMatchObject({ quality: 0.66, bytes: 286_720, underBudget: true });
    expect(result!.filename).toBe(OG_WHATSAPP_SAFE_FILENAME);
  });

  it("returns the Q30 floor as a plain JPG when every step is over budget", async () => {
    const sizes = Object.fromEntries(OG_JPG_QUALITY_STEPS.map((q, i) => [q, 900_000 - i * 1000]));
    const { encode, calls } = sizedEncoder(sizes);
    const result = await encodeBudgetedOgJpg(encode);
    expect(calls).toEqual([...OG_JPG_QUALITY_STEPS]);
    expect(result).toMatchObject({ quality: 0.3, bytes: 892_000, underBudget: false });
    expect(result!.filename).toBe("og-image-1200x630.jpg");
    expect(result!.filename).not.toContain("whatsapp-safe");
  });

  it("skips null and empty blobs without throwing", async () => {
    const encode = vi.fn(async (q: number) => {
      if (q === 0.9) return null;
      if (q === 0.82) return new Blob([], { type: "image/jpeg" });
      return blobOf(q === 0.74 ? 300_000 : 200_000);
    });
    const result = await encodeBudgetedOgJpg(encode);
    expect(encode).toHaveBeenCalledTimes(4);
    expect(result).toMatchObject({ quality: 0.66, bytes: 200_000, underBudget: true });

    const overWithNullFloor = await encodeBudgetedOgJpg(async q => (q === 0.3 ? null : blobOf(500_000)));
    expect(overWithNullFloor).toMatchObject({ quality: 0.36, underBudget: false, filename: OG_OVER_BUDGET_FILENAME });

    const allNull = vi.fn(async () => null);
    await expect(encodeBudgetedOgJpg(allNull)).resolves.toBeNull();
    expect(allNull).toHaveBeenCalledTimes(OG_JPG_QUALITY_STEPS.length);
  });

  it("returns null as soon as isAborted reports true", async () => {
    const encode = vi.fn(async () => blobOf(500_000));
    await expect(encodeBudgetedOgJpg(encode, { isAborted: () => true })).resolves.toBeNull();
    expect(encode).not.toHaveBeenCalled();

    let aborted = false;
    const abortingEncode = vi.fn(async () => {
      aborted = true;
      return blobOf(100);
    });
    await expect(encodeBudgetedOgJpg(abortingEncode, { isAborted: () => aborted })).resolves.toBeNull();
    expect(abortingEncode).toHaveBeenCalledTimes(1);
  });

  it("honours custom budgets and steps", async () => {
    const result = await encodeBudgetedOgJpg(async q => blobOf(Math.round(q * 1000)), {
      budgetBytes: 500,
      steps: [0.8, 0.6, 0.4],
    });
    expect(result).toMatchObject({ quality: 0.4, bytes: 400, underBudget: true });
  });
});

describe("OG placement and layout", () => {
  const sources: Array<[number, number]> = [
    [800, 2400],
    [3600, 600],
    [1000, 1000],
    [1200, 630],
  ];
  const deltas: Array<[number, number]> = [
    [100000, 0],
    [-100000, 0],
    [0, 100000],
    [0, -100000],
    [100000, 100000],
    [-100000, -100000],
    [100000, -100000],
  ];

  it("keeps Fill covering the whole 1200×630 frame for any pan delta", () => {
    for (const [w, h] of sources) {
      const start = ogInitialPlacement(w, h, "cover");
      const fillZoom = fillPlacement(w, h, OG_WIDTH, OG_HEIGHT).zoom;
      for (const [dx, dy] of deltas) {
        const moved = moveOgPlacement(w, h, "cover", start, dx, dy);
        expect(moved.zoom).toBeCloseTo(fillZoom, 9);
        const l = ogFrameLayout(w, h, "cover", moved);
        expect(l.dx, `${w}x${h} ${dx},${dy}`).toBeLessThanOrEqual(EPS);
        expect(l.dy, `${w}x${h} ${dx},${dy}`).toBeLessThanOrEqual(EPS);
        expect(l.dx + l.dw).toBeGreaterThanOrEqual(OG_WIDTH - EPS);
        expect(l.dy + l.dh).toBeGreaterThanOrEqual(OG_HEIGHT - EPS);
      }
    }
  });

  it("pins Fill zoom and clamps out-of-range centres", () => {
    const p = clampOgPlacement(3600, 600, "cover", { zoom: 9, cx: 50, cy: -50 });
    expect(p.zoom).toBeCloseTo(fillPlacement(3600, 600, OG_WIDTH, OG_HEIGHT).zoom, 9);
    const l = ogFrameLayout(3600, 600, "cover", p);
    expect(l.dx).toBeCloseTo(0, 6);
    expect(l.dy).toBeCloseTo(0, 6);
    expect(l.dw).toBeCloseTo(3780, 6);
    expect(l.dh).toBeCloseTo(630, 6);
  });

  it("maps output-pixel moves to the layout and pans only the cropped axis", () => {
    const start = ogInitialPlacement(3600, 600, "cover");
    expect(ogFrameLayout(3600, 600, "cover", start).dx).toBeCloseTo(-1290, 6);
    const left = moveOgPlacement(3600, 600, "cover", start, -24, 0);
    expect(ogFrameLayout(3600, 600, "cover", left).dx).toBeCloseTo(-1314, 6);
    const down = moveOgPlacement(3600, 600, "cover", start, 0, 80);
    expect(ogFrameLayout(3600, 600, "cover", down).dy).toBeCloseTo(0, 6);

    const tall = ogInitialPlacement(800, 2400, "cover");
    const tallLayout = ogFrameLayout(800, 2400, "cover", tall);
    expect(tallLayout.dw).toBeCloseTo(1200, 6);
    expect(tallLayout.dh).toBeCloseTo(3600, 6);
    expect(tallLayout.dy).toBeCloseTo(-1485, 6);
    const up = moveOgPlacement(800, 2400, "cover", tall, 0, 100);
    expect(ogFrameLayout(800, 2400, "cover", up).dy).toBeCloseTo(-1385, 6);
  });

  it("draws an exact 1200×630 source edge to edge", () => {
    expect(ogFrameLayout(1200, 630, "cover", ogInitialPlacement(1200, 630, "cover"))).toEqual({
      sx: 0,
      sy: 0,
      sw: 1200,
      sh: 630,
      dx: 0,
      dy: 0,
      dw: 1200,
      dh: 630,
    });
    const fit = ogFrameLayout(1200, 630, "contain", FIT);
    expect(fit.dx).toBeCloseTo(0, 9);
    expect(fit.dy).toBeCloseTo(0, 9);
    expect(fit.dw).toBeCloseTo(1200, 9);
    expect(fit.dh).toBeCloseTo(630, 9);
  });

  it("reports pan availability only for Fill with real overflow", () => {
    expect(canPanOgPlacement(800, 2400, "cover")).toBe(true);
    expect(canPanOgPlacement(3600, 600, "cover")).toBe(true);
    expect(canPanOgPlacement(1000, 1000, "cover")).toBe(true);
    expect(canPanOgPlacement(1200, 630, "cover")).toBe(false);
    expect(canPanOgPlacement(2400, 1260, "cover")).toBe(false);
    for (const [w, h] of sources) expect(canPanOgPlacement(w, h, "contain")).toBe(false);
  });

  it("disables pan in Fit and keeps the whole image centered", () => {
    for (const [w, h] of sources) {
      const initial = ogInitialPlacement(w, h, "contain");
      const moved = moveOgPlacement(w, h, "contain", { zoom: 3, cx: 0.1, cy: 0.9 }, 5000, -5000);
      expect(moved).toEqual(initial);
      expect(isOgPlacementCentered(w, h, "contain", moved)).toBe(true);
      const l = ogFrameLayout(w, h, "contain", moved);
      expect(l.dx).toBeGreaterThanOrEqual(-EPS);
      expect(l.dy).toBeGreaterThanOrEqual(-EPS);
      expect(l.dx + l.dw).toBeLessThanOrEqual(OG_WIDTH + EPS);
      expect(l.dy + l.dh).toBeLessThanOrEqual(OG_HEIGHT + EPS);
    }
    const wideFit = ogFrameLayout(3600, 600, "contain", FIT);
    expect(wideFit.dx).toBeCloseTo(0, 6);
    expect(wideFit.dw).toBeCloseTo(1200, 6);
    expect(wideFit.dy).toBeCloseTo(215, 6);
  });

  it("detects centered placements and sanitizes invalid dimensions", () => {
    const start = ogInitialPlacement(3600, 600, "cover");
    expect(isOgPlacementCentered(3600, 600, "cover", start)).toBe(true);
    expect(isOgPlacementCentered(3600, 600, "cover", moveOgPlacement(3600, 600, "cover", start, 10, 0))).toBe(false);
    for (const [w, h] of [
      [Number.NaN, 630],
      [0, -5],
      [Number.POSITIVE_INFINITY, 100],
    ]) {
      const l = ogFrameLayout(w!, h!, "cover", { zoom: Number.NaN, cx: Number.NaN, cy: 0.5 });
      for (const v of [l.dx, l.dy, l.dw, l.dh]) expect(Number.isFinite(v)).toBe(true);
    }
  });

  it("drawOgCleanCanvas fills the background then draws the shared layout", () => {
    const calls: Array<[string, unknown[]]> = [];
    const ctx = {
      fillStyle: "",
      imageSmoothingEnabled: false,
      imageSmoothingQuality: "low",
      textAlign: "left",
      font: "",
      fillRect: (...a: unknown[]) => calls.push(["fillRect", a]),
      drawImage: (...a: unknown[]) => calls.push(["drawImage", a]),
      fillText: (...a: unknown[]) => calls.push(["fillText", a]),
      createLinearGradient: () => ({ addColorStop: () => {} }),
    };
    const img = {} as CanvasImageSource;
    const placement = moveOgPlacement(3600, 600, "cover", FIT, -24, 0);
    drawOgCleanCanvas(ctx as unknown as CanvasRenderingContext2D, { img, width: 3600, height: 600 }, "cover", placement);
    expect(calls[0]).toEqual(["fillRect", [0, 0, 1200, 630]]);
    const l = ogFrameLayout(3600, 600, "cover", placement);
    expect(calls[1]).toEqual(["drawImage", [img, l.dx, l.dy, l.dw, l.dh]]);
    expect(ctx.imageSmoothingEnabled).toBe(true);
    expect(ctx.imageSmoothingQuality).toBe("high");

    calls.length = 0;
    drawOgCleanCanvas(ctx as unknown as CanvasRenderingContext2D, null, "cover", FIT);
    expect(calls.filter(c => c[0] === "drawImage")).toEqual([]);
    expect(calls.filter(c => c[0] === "fillText").length).toBe(2);
  });
});

// ---------------------------------------------------------------------------------------------
// Component tests
// ---------------------------------------------------------------------------------------------

type DrawCall = { canvas: HTMLCanvasElement; args: unknown[] };
type PendingEncode = { deliver: () => void };

function installOgStubs(options: { width: number; height: number }) {
  const state = {
    srcW: options.width,
    srcH: options.height,
    hold: false,
    sizeFor: (_quality: number | undefined, _type: string): number | null => 150_000,
  };
  const drawCalls: DrawCall[] = [];
  const blobCalls: Array<{ type: string; quality: number | undefined }> = [];
  const pending: PendingEncode[] = [];
  const downloads: Array<{ filename: string; blob: Blob | undefined }> = [];
  const urlBlobs = new Map<string, Blob>();
  const rafQueue = new Map<number, FrameRequestCallback>();
  const encodeStats = { active: 0, maxActive: 0 };
  let toDataUrlCalls = 0;
  let urlSeq = 0;
  let rafSeq = 0;

  const origGetContext = HTMLCanvasElement.prototype.getContext;
  const origToBlob = HTMLCanvasElement.prototype.toBlob;
  const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
  const origCreateObjectURL = URL.createObjectURL;
  const origRevokeObjectURL = URL.revokeObjectURL;
  const origDecode = HTMLImageElement.prototype.decode;
  const origPointerEvent = window.PointerEvent;
  const origRaf = window.requestAnimationFrame;
  const origCaf = window.cancelAnimationFrame;

  if (typeof window.PointerEvent === "undefined") {
    class PointerEventShim extends MouseEvent {
      readonly pointerId: number;
      constructor(type: string, params: PointerEventInit = {}) {
        super(type, params);
        this.pointerId = params.pointerId ?? 0;
      }
    }
    window.PointerEvent = PointerEventShim as unknown as typeof PointerEvent;
  }

  const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push({ filename: this.download, blob: urlBlobs.get(this.href) ?? urlBlobs.get(this.getAttribute("href") ?? "") });
  });

  HTMLCanvasElement.prototype.getContext = vi.fn(function (this: HTMLCanvasElement) {
    return {
      save: () => {},
      restore: () => {},
      fillRect: () => {},
      strokeRect: () => {},
      setLineDash: () => {},
      beginPath: () => {},
      roundRect: () => {},
      fill: () => {},
      fillText: () => {},
      createLinearGradient: () => ({ addColorStop: () => {} }),
      drawImage: (...args: unknown[]) => {
        drawCalls.push({ canvas: this, args });
      },
      fillStyle: "#000000",
      strokeStyle: "#000000",
      lineWidth: 1,
      font: "",
      textAlign: "left",
      textBaseline: "alphabetic",
      imageSmoothingEnabled: true,
      imageSmoothingQuality: "low",
    } as unknown as CanvasRenderingContext2D;
  }) as unknown as typeof HTMLCanvasElement.prototype.getContext;

  HTMLCanvasElement.prototype.toBlob = function (
    this: HTMLCanvasElement,
    callback: BlobCallback,
    type?: string,
    quality?: number,
  ) {
    const requested = type ?? "image/png";
    blobCalls.push({ type: requested, quality });
    encodeStats.active++;
    encodeStats.maxActive = Math.max(encodeStats.maxActive, encodeStats.active);
    const size = state.sizeFor(quality, requested);
    const deliver = () => {
      encodeStats.active--;
      callback(size === null ? null : new Blob([new Uint8Array(size)], { type: requested }));
    };
    if (state.hold) pending.push({ deliver });
    else setTimeout(deliver, 0);
  };

  HTMLCanvasElement.prototype.toDataURL = function () {
    toDataUrlCalls++;
    return `data:image/jpeg;base64,stub${toDataUrlCalls}`;
  };

  URL.createObjectURL = vi.fn((obj: Blob | MediaSource) => {
    const url = `blob:og-test-${++urlSeq}`;
    if (obj instanceof Blob) urlBlobs.set(url, obj);
    return url;
  });
  URL.revokeObjectURL = vi.fn();
  HTMLImageElement.prototype.decode = vi.fn(function (this: HTMLImageElement) {
    Object.defineProperty(this, "naturalWidth", { value: state.srcW, configurable: true });
    Object.defineProperty(this, "naturalHeight", { value: state.srcH, configurable: true });
    return Promise.resolve();
  });

  const raf = vi.fn((cb: FrameRequestCallback) => {
    const id = ++rafSeq;
    rafQueue.set(id, cb);
    return id;
  });
  const caf = vi.fn((id: number) => {
    rafQueue.delete(id);
  });
  window.requestAnimationFrame = raf as unknown as typeof window.requestAnimationFrame;
  window.cancelAnimationFrame = caf as unknown as typeof window.cancelAnimationFrame;

  return {
    state,
    drawCalls,
    blobCalls,
    pending,
    downloads,
    encodeStats,
    raf,
    caf,
    rafQueue,
    get toDataUrlCalls() {
      return toDataUrlCalls;
    },
    runFrames() {
      const callbacks = [...rafQueue.values()];
      rafQueue.clear();
      for (const cb of callbacks) cb(performance.now());
    },
    flush() {
      for (const job of pending.splice(0)) job.deliver();
    },
    restore() {
      clickSpy.mockRestore();
      HTMLCanvasElement.prototype.getContext = origGetContext;
      HTMLCanvasElement.prototype.toBlob = origToBlob;
      HTMLCanvasElement.prototype.toDataURL = origToDataURL;
      URL.createObjectURL = origCreateObjectURL;
      // Downloads schedule a delayed revoke; keep a harmless function for timers that outlive the test.
      URL.revokeObjectURL = origRevokeObjectURL ?? (() => {});
      HTMLImageElement.prototype.decode = origDecode;
      window.PointerEvent = origPointerEvent;
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCaf;
    },
  };
}

type OgStubs = ReturnType<typeof installOgStubs>;

async function loadOgImage(container: HTMLElement, stubs: OgStubs, w: number, h: number, name = "card.png") {
  stubs.state.srcW = w;
  stubs.state.srcH = h;
  const input = container.querySelector('input[type="file"]');
  if (!(input instanceof HTMLInputElement)) throw new Error("file input missing");
  const file = new File([new Uint8Array(512_000)], name, { type: "image/png" });
  fireEvent.change(input, { target: { files: [file] } });
  await waitFor(() => {
    expect(container.textContent).toContain(name);
    expect(container.textContent).toContain(`${w} × ${h} px`);
  });
  return screen.getByTestId("og-master-canvas") as HTMLCanvasElement;
}

const readout = () => screen.getByTestId("og-export-readout").textContent ?? "";

async function waitForReadyReadout() {
  await waitFor(() => expect(readout()).toMatch(/Exported JPG: \d/), { timeout: 2000 });
}

function lastMasterDraw(stubs: OgStubs, master: HTMLCanvasElement) {
  const calls = stubs.drawCalls.filter(c => c.canvas === master);
  const last = calls[calls.length - 1];
  if (!last) throw new Error("master canvas was never drawn");
  const [, dx, dy, dw, dh] = last.args as [unknown, number, number, number, number];
  return { dx, dy, dw, dh };
}

function stubPointerCapture(canvas: HTMLCanvasElement) {
  const captured = new Set<number>();
  const set = vi.fn((id: number) => {
    captured.add(id);
  });
  const release = vi.fn((id: number) => {
    captured.delete(id);
  });
  Object.assign(canvas, {
    setPointerCapture: set,
    releasePointerCapture: release,
    hasPointerCapture: (id: number) => captured.has(id),
  });
  return { set, release };
}

function presetKeys() {
  return tracking.preset.mock.calls.map(c => c[0]);
}

describe("OgSafeZonePreviewerV3 budgeted export and focal point", () => {
  let stubs: OgStubs;

  beforeEach(() => {
    for (const fn of Object.values(tracking)) fn.mockClear();
  });

  afterEach(() => {
    stubs?.restore();
  });

  it("labels the source size, shows the real encoded size and downloads that exact blob", async () => {
    stubs = installOgStubs({ width: 1200, height: 630 });
    stubs.state.sizeFor = (q, type) => (type === "image/png" ? 700_000 : q !== undefined && q >= 0.74 ? 300_000 : 250_000);
    const { container } = renderPreviewer();
    await loadOgImage(container, stubs, 1200, 630);

    expect(container.textContent).toContain(`Source file: ${formatByteSize(512_000)}`);
    expect(container.textContent).not.toContain("File weight");
    expect(readout()).toBe("Exported JPG: Measuring…");

    await waitForReadyReadout();
    expect(readout()).toBe(`Exported JPG: ${formatByteSize(250_000)} · Q66 (Under 280 KB)`);
    const probeEncodes = stubs.blobCalls.length;
    expect(stubs.blobCalls.map(c => c.quality)).toEqual([0.9, 0.82, 0.74, 0.66]);

    const button = screen.getByTestId("og-export-whatsapp-jpg");
    expect(button.textContent).toBe("Export WhatsApp-Safe JPG (<280 KB)");
    fireEvent.click(button);
    await waitFor(() => expect(stubs.downloads.length).toBe(1));
    expect(stubs.downloads[0]!.filename).toBe("og-image-1200x630-whatsapp-safe.jpg");
    expect(stubs.downloads[0]!.blob?.size).toBe(250_000);
    expect(stubs.blobCalls.length).toBe(probeEncodes);
    expect(tracking.imageExport).toHaveBeenCalledWith("jpg");

    fireEvent.click(screen.getByText("Export Crisp 1200×630 PNG"));
    await waitFor(() => expect(stubs.downloads.length).toBe(2));
    expect(stubs.downloads[1]!.filename).toBe("og-image-1200x630.png");
    expect(stubs.downloads[1]!.blob?.size).toBe(700_000);
    expect(tracking.imageExport).toHaveBeenCalledWith("png");
    expect(stubs.encodeStats.maxActive).toBe(1);
  });

  it("warns and exports a plain JPG when Q30 is still over 280 KB", async () => {
    stubs = installOgStubs({ width: 1200, height: 630 });
    stubs.state.sizeFor = () => 409_600;
    const { container } = renderPreviewer();
    await loadOgImage(container, stubs, 1200, 630);
    await waitForReadyReadout();

    expect(readout()).toBe("Exported JPG: 400.0 KB · Q30 (Over 280 KB — exports as plain JPG)");
    const bytesNode = screen.getByTestId("og-export-readout").querySelector("[data-export-bytes]");
    expect(bytesNode?.getAttribute("data-export-bytes")).toBe("409600");
    expect(bytesNode?.getAttribute("title")).toBe("409,600 bytes");
    const button = screen.getByTestId("og-export-whatsapp-jpg");
    expect(button.textContent).toBe("Export 1200×630 JPG (400.0 KB)");
    fireEvent.click(button);
    await waitFor(() => expect(stubs.downloads.length).toBe(1));
    expect(stubs.downloads[0]!.filename).toBe("og-image-1200x630.jpg");
    expect(stubs.downloads[0]!.filename).not.toContain("whatsapp-safe");
    expect(stubs.downloads[0]!.blob?.size).toBe(409_600);
  });

  it("reports the actual lowest non-null quality step when Q30 returns null", async () => {
    stubs = installOgStubs({ width: 1200, height: 630 });
    stubs.state.sizeFor = q => (q === 0.3 ? null : 342_940);
    const { container } = renderPreviewer();
    await loadOgImage(container, stubs, 1200, 630);
    await waitForReadyReadout();

    expect(readout()).toBe(
      `Exported JPG: ${formatByteSize(342_940)} · Q36 (Over 280 KB — exports as plain JPG)`,
    );
    expect(readout()).not.toContain("Q30");
    const bytesNode = screen.getByTestId("og-export-readout").querySelector("[data-export-bytes]");
    expect(bytesNode?.getAttribute("data-export-bytes")).toBe("342940");
  });

  it("cancels an in-flight JPG or PNG export if Fit/Fill or focal point changes mid-encode", async () => {
    stubs = installOgStubs({ width: 3600, height: 600 });
    stubs.state.hold = true;
    stubs.state.sizeFor = () => 180_000;
    const { container } = renderPreviewer();
    const master = await loadOgImage(container, stubs, 3600, 600, "wide.png");

    // Trigger JPG export while readout is still Measuring…
    fireEvent.click(screen.getByTestId("og-export-whatsapp-jpg"));
    await waitFor(() => expect(stubs.pending.length).toBe(1));

    // Switch to Fit before the encode finishes: must abort without downloading the stale Fill crop.
    fireEvent.click(screen.getByTestId("og-fit-contain"));
    for (let i = 0; i < 6 && stubs.pending.length > 0; i++) {
      await act(async () => {
        stubs.flush();
        await new Promise(r => setTimeout(r, 0));
      });
    }
    expect(stubs.downloads.length).toBe(0);
    expect(tracking.imageExport).not.toHaveBeenCalled();

    // Switch back to Fill, start a PNG export, then pan before it finishes: must abort without downloading.
    fireEvent.click(screen.getByTestId("og-fit-cover"));
    fireEvent.click(screen.getByText("Export Crisp 1200×630 PNG"));
    await waitFor(() => expect(stubs.pending.length).toBe(1));

    master.focus();
    fireEvent.keyDown(master, { key: "ArrowLeft", shiftKey: true });
    for (let i = 0; i < 6 && stubs.pending.length > 0; i++) {
      await act(async () => {
        stubs.flush();
        await new Promise(r => setTimeout(r, 0));
      });
    }
    expect(stubs.downloads.length).toBe(0);
    expect(tracking.imageExport).not.toHaveBeenCalled();
  });

  it("never overlaps encodes when a download is requested during a size probe", async () => {
    stubs = installOgStubs({ width: 1200, height: 630 });
    stubs.state.hold = true;
    stubs.state.sizeFor = () => 100_000;
    const { container } = renderPreviewer();
    await loadOgImage(container, stubs, 1200, 630);
    await waitFor(() => expect(stubs.pending.length).toBe(1), { timeout: 2000 });

    fireEvent.click(screen.getByTestId("og-export-whatsapp-jpg"));
    fireEvent.click(screen.getByText("Export Crisp 1200×630 PNG"));
    expect(stubs.pending.length).toBe(1);

    for (let i = 0; i < 10 && stubs.downloads.length < 1; i++) {
      await act(async () => {
        stubs.flush();
        await new Promise(r => setTimeout(r, 0));
      });
    }
    expect(stubs.encodeStats.maxActive).toBe(1);
    expect(stubs.downloads.map(d => d.filename)).toContain("og-image-1200x630-whatsapp-safe.jpg");
    await waitForReadyReadout();
  });

  it("never shows a stale readout after panning, switching Fit/Fill, replacing or clearing", async () => {
    stubs = installOgStubs({ width: 3600, height: 600 });
    stubs.state.sizeFor = () => 150_000;
    const { container } = renderPreviewer();
    const master = await loadOgImage(container, stubs, 3600, 600, "wide.png");
    await waitForReadyReadout();

    master.focus();
    fireEvent.keyDown(master, { key: "ArrowLeft" });
    expect(readout()).toBe("Exported JPG: Measuring…");
    await waitForReadyReadout();

    fireEvent.click(screen.getByTestId("og-fit-contain"));
    expect(readout()).toBe("Exported JPG: Measuring…");
    await waitForReadyReadout();

    stubs.state.sizeFor = () => 500_000;
    await loadOgImage(container, stubs, 800, 2400, "tall.png");
    expect(readout()).toBe("Exported JPG: Measuring…");
    await waitForReadyReadout();
    expect(readout()).toContain("488.3 KB · Q30");

    fireEvent.click(screen.getByRole("button", { name: "Remove image" }));
    expect(screen.queryByTestId("og-export-readout")).toBeNull();
    await act(async () => {
      await new Promise(r => setTimeout(r, 300));
    });
    expect(screen.queryByTestId("og-export-readout")).toBeNull();
    expect(stubs.encodeStats.maxActive).toBe(1);
    expect(tracking.preset).toHaveBeenCalledTimes(1);
  });

  it("batches drags into one animation frame, releases capture on cancel and tracks focal_pan once", async () => {
    stubs = installOgStubs({ width: 3600, height: 600 });
    const { container } = renderPreviewer();
    const master = await loadOgImage(container, stubs, 3600, 600, "wide.png");
    await waitForReadyReadout();
    const { set, release } = stubPointerCapture(master);

    expect(master.className).toContain("sq-canvas--crop");
    expect(master.getAttribute("tabindex")).toBe("0");
    expect(master.style.height).toBe("auto");
    expect(master.style.touchAction).toBe("none");
    expect(lastMasterDraw(stubs, master).dx).toBeCloseTo(-1290, 4);

    const dataUrlsBefore = stubs.toDataUrlCalls;
    const rafBefore = stubs.raf.mock.calls.length;
    fireEvent.pointerDown(master, { button: 0, pointerId: 7, clientX: 600, clientY: 300 });
    expect(set).toHaveBeenCalledWith(7);
    expect(document.activeElement).toBe(master);
    fireEvent.pointerMove(master, { pointerId: 7, clientX: 610, clientY: 300 });
    fireEvent.pointerMove(master, { pointerId: 7, clientX: 620, clientY: 300 });
    fireEvent.pointerMove(master, { pointerId: 7, clientX: 650, clientY: 300 });
    expect(stubs.raf.mock.calls.length - rafBefore).toBe(1);
    expect(stubs.toDataUrlCalls).toBe(dataUrlsBefore);
    expect(lastMasterDraw(stubs, master).dx).toBeCloseTo(-1290, 4);

    act(() => stubs.runFrames());
    expect(stubs.toDataUrlCalls).toBe(dataUrlsBefore + 1);
    expect(lastMasterDraw(stubs, master).dx).toBeCloseTo(-1240, 4);
    expect(tracking.preset).not.toHaveBeenCalled();

    fireEvent.pointerUp(master, { pointerId: 7, clientX: 650, clientY: 300 });
    expect(release).toHaveBeenCalledWith(7);
    expect(presetKeys()).toEqual(["focal_pan"]);

    // A second drag on the same image does not emit again; pointerup flushes the pending frame.
    fireEvent.pointerDown(master, { button: 0, pointerId: 8, clientX: 600, clientY: 300 });
    fireEvent.pointerMove(master, { pointerId: 8, clientX: 560, clientY: 300 });
    fireEvent.pointerUp(master, { pointerId: 8, clientX: 560, clientY: 300 });
    expect(presetKeys()).toEqual(["focal_pan"]);
    expect(lastMasterDraw(stubs, master).dx).toBeCloseTo(-1280, 4);

    // Cancel: capture is released and the scheduled frame is dropped.
    const dxBeforeCancel = lastMasterDraw(stubs, master).dx;
    fireEvent.pointerDown(master, { button: 0, pointerId: 9, clientX: 600, clientY: 300 });
    const rafBeforeCancelMove = stubs.raf.mock.calls.length;
    fireEvent.pointerMove(master, { pointerId: 9, clientX: 700, clientY: 300 });
    expect(stubs.raf.mock.calls.length - rafBeforeCancelMove).toBe(1);
    const dragFrameId = stubs.raf.mock.results[stubs.raf.mock.results.length - 1]!.value as number;
    fireEvent.pointerCancel(master, { pointerId: 9 });
    expect(release).toHaveBeenCalledWith(9);
    expect(stubs.caf).toHaveBeenCalledWith(dragFrameId);
    expect(stubs.rafQueue.has(dragFrameId)).toBe(false);
    act(() => stubs.runFrames());
    expect(lastMasterDraw(stubs, master).dx).toBeCloseTo(dxBeforeCancel, 4);
    expect(presetKeys()).toEqual(["focal_pan"]);

    // Non-primary buttons do not start a drag.
    const rafBeforeRightClick = stubs.raf.mock.calls.length;
    fireEvent.pointerDown(master, { button: 2, pointerId: 10, clientX: 600, clientY: 300 });
    fireEvent.pointerMove(master, { pointerId: 10, clientX: 700, clientY: 300 });
    expect(stubs.raf.mock.calls.length).toBe(rafBeforeRightClick);

    // Reset recenters and emits focal_reset.
    const reset = screen.getByTestId("og-reset-focal");
    fireEvent.click(reset);
    expect(presetKeys()).toEqual(["focal_pan", "focal_reset"]);
    expect(lastMasterDraw(stubs, master).dx).toBeCloseTo(-1290, 4);
  });

  it("moves with arrow keys only while the canvas is focused and never in Fit mode", async () => {
    stubs = installOgStubs({ width: 3600, height: 600 });
    const { container } = renderPreviewer();
    const master = await loadOgImage(container, stubs, 3600, 600, "wide.png");
    await waitForReadyReadout();

    // Unfocused: document or another control has focus.
    fireEvent.keyDown(master, { key: "ArrowLeft" });
    expect(lastMasterDraw(stubs, master).dx).toBeCloseTo(-1290, 4);
    screen.getByTestId("og-domain-input").focus();
    fireEvent.keyDown(master, { key: "ArrowLeft" });
    expect(lastMasterDraw(stubs, master).dx).toBeCloseTo(-1290, 4);
    expect(tracking.preset).not.toHaveBeenCalled();

    master.focus();
    fireEvent.keyDown(master, { key: "ArrowLeft" });
    expect(lastMasterDraw(stubs, master).dx).toBeCloseTo(-1314, 4);
    fireEvent.keyDown(master, { key: "ArrowRight", shiftKey: true });
    expect(lastMasterDraw(stubs, master).dx).toBeCloseTo(-1234, 4);
    fireEvent.keyDown(master, { key: "ArrowLeft", ctrlKey: true });
    expect(lastMasterDraw(stubs, master).dx).toBeCloseTo(-1234, 4);
    expect(presetKeys()).toEqual(["focal_pan"]);
    const enabledReset = screen.getByTestId("og-reset-focal");
    expect(enabledReset.hasAttribute("disabled")).toBe(false);
    expect(enabledReset.getAttribute("aria-disabled")).not.toBe("true");

    fireEvent.click(screen.getByTestId("og-fit-contain"));
    expect(screen.queryByTestId("og-reset-focal")).toBeNull();
    expect(master.className).not.toContain("sq-canvas--crop");
    expect(lastMasterDraw(stubs, master).dx).toBeCloseTo(0, 4);
    expect(lastMasterDraw(stubs, master).dw).toBeCloseTo(1200, 4);
    master.focus();
    const rafBeforeFit = stubs.raf.mock.calls.length;
    fireEvent.keyDown(master, { key: "ArrowLeft" });
    fireEvent.pointerDown(master, { button: 0, pointerId: 3, clientX: 600, clientY: 300 });
    fireEvent.pointerMove(master, { pointerId: 3, clientX: 900, clientY: 300 });
    fireEvent.pointerUp(master, { pointerId: 3, clientX: 900, clientY: 300 });
    expect(stubs.raf.mock.calls.length).toBe(rafBeforeFit);
    expect(lastMasterDraw(stubs, master).dx).toBeCloseTo(0, 4);
    expect(lastMasterDraw(stubs, master).dw).toBeCloseTo(1200, 4);
    expect(presetKeys()).toEqual(["focal_pan"]);

    // Returning to Fill keeps the chosen focal point.
    fireEvent.click(screen.getByTestId("og-fit-cover"));
    expect(lastMasterDraw(stubs, master).dx).toBeCloseTo(-1234, 4);
  });

  it("resets the focal point and re-arms focal_pan when the image is replaced", async () => {
    stubs = installOgStubs({ width: 3600, height: 600 });
    const { container } = renderPreviewer();
    let master = await loadOgImage(container, stubs, 3600, 600, "wide.png");
    master.focus();
    fireEvent.keyDown(master, { key: "ArrowLeft", shiftKey: true });
    expect(lastMasterDraw(stubs, master).dx).toBeCloseTo(-1370, 4);
    expect(presetKeys()).toEqual(["focal_pan"]);

    master = await loadOgImage(container, stubs, 800, 2400, "tall.png");
    await waitFor(() => expect(lastMasterDraw(stubs, master).dh).toBeCloseTo(3600, 4));
    expect(lastMasterDraw(stubs, master).dy).toBeCloseTo(-1485, 4);
    expect(lastMasterDraw(stubs, master).dx).toBeCloseTo(0, 4);
    const reset = screen.getByTestId("og-reset-focal");
    expect(reset.hasAttribute("disabled") || reset.getAttribute("aria-disabled") === "true").toBe(true);

    master.focus();
    fireEvent.keyDown(master, { key: "ArrowDown" });
    expect(lastMasterDraw(stubs, master).dy).toBeCloseTo(-1461, 4);
    expect(presetKeys()).toEqual(["focal_pan", "focal_pan"]);
  });

  it("keeps the auto-loaded demo and background probe free of tool_complete and preset_select", async () => {
    stubs = installOgStubs({ width: 1200, height: 630 });
    const uaDesc = Object.getOwnPropertyDescriptor(window.navigator, "userAgent");
    Object.defineProperty(window.navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/131 Safari/537.36",
    });
    try {
      const { container } = renderPreviewer();
      await waitFor(() => expect(container.textContent).toContain("demo-og.png"));
      await waitForReadyReadout();
      expect(stubs.blobCalls.length).toBeGreaterThan(0);
      expect(tracking.imageRead).not.toHaveBeenCalled();
      expect(tracking.imageExport).not.toHaveBeenCalled();
      expect(tracking.preset).not.toHaveBeenCalled();

      // Fit/Fill toggles re-probe silently as well.
      fireEvent.click(screen.getByTestId("og-fit-contain"));
      await waitForReadyReadout();
      expect(tracking.imageRead).not.toHaveBeenCalled();
      expect(tracking.imageExport).not.toHaveBeenCalled();
      expect(tracking.preset).not.toHaveBeenCalled();

      // A user-chosen file still counts once.
      await loadOgImage(container, stubs, 1200, 630, "mine.png");
      expect(tracking.imageRead).toHaveBeenCalledTimes(1);
    } finally {
      if (uaDesc) Object.defineProperty(window.navigator, "userAgent", uaDesc);
      else delete (window.navigator as unknown as Record<string, unknown>)["userAgent"];
    }
  });
});
