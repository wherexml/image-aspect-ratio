import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { describe, expect, it, vi } from "vitest";
import { ScreenshotStudio } from "@/components/ScreenshotStudio";
import { AspectRatioCalculatorV2 } from "@/components/v2/AspectRatioCalculatorV2";
import { ImageInspectorV2 } from "@/components/v2/ImageInspectorV2";
import { SocialMediaHubV2, SocialPlatformStudioV2 } from "@/components/v2/SocialRatioV2";
import { StudioFrameEditorV2 } from "@/components/v2/StudioFrameEditorV2";
import { VideoAspectRatioV2 } from "@/components/v2/VideoAspectRatioV2";
import {
  DEFAULT_BALANCE,
  DEFAULT_STUDIO_STYLE,
  FULL_CROP,
  computeStudioLayout,
} from "@/lib/screenshot-studio";
import { SITE_PAGES, sitemapXml } from "@/lib/site";
import { copyPngBlobSafe, copyTextSafe } from "@/lib/v2-clipboard";
import { ERR_DOWNLOAD } from "@/lib/image-input";
import { clampPlacement, fillPlacement, movePlacement, placementLayout } from "@/lib/placement";
import { SOCIAL_PACK_PRESETS } from "@/lib/social-pack";
import { routeTree } from "@/routeTree.gen";

const ALL_V2_ROUTES = [
  ["/v2", "/v2/"],
  ["/v2/image-aspect-ratio", "/v2/image-aspect-ratio"],
  ["/v2/change-image-aspect-ratio", "/v2/change-image-aspect-ratio"],
  ["/v2/make-image-square", "/v2/make-image-square"],
  ["/v2/screenshot-beautifier", "/v2/screenshot-beautifier"],
  ["/v2/calculator", "/v2/calculator"],
  ["/v2/16-9-aspect-ratio-calculator", "/v2/16-9-aspect-ratio-calculator"],
  ["/v2/video-aspect-ratio", "/v2/video-aspect-ratio"],
  ["/v2/ultrawide-aspect-ratio-calculator", "/v2/ultrawide-aspect-ratio-calculator"],
  ["/v2/social-media", "/v2/social-media"],
  ["/v2/instagram-reel-aspect-ratio", "/v2/instagram-reel-aspect-ratio"],
  ["/v2/instagram-story-aspect-ratio", "/v2/instagram-story-aspect-ratio"],
  ["/v2/youtube-aspect-ratio", "/v2/youtube-aspect-ratio"],
  ["/v2/youtube-shorts-aspect-ratio", "/v2/youtube-shorts-aspect-ratio"],
  ["/v2/tiktok-aspect-ratio", "/v2/tiktok-aspect-ratio"],
] as const;

const agent = createAgent();

function assertAllSnapshotControlsNamed() {
  const entries = agent
    .snapshot()
    .filter(entry => !entry.offPage && entry.component !== "more");
  expect(entries.length).toBeGreaterThan(0);
  for (const entry of entries) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy();
  }
  return entries;
}

describe("V2 Suite (V1 workflow preserved, controls on right, @ui-sdk/react UI)", () => {
  it("registers all 15 /v2/* routes while keeping SITE_PAGES and sitemapXml untouched", () => {
    const r = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    for (const [path, expectedId] of ALL_V2_ROUTES) {
      expect(r.matchRoutes(path).at(-1)?.routeId).toBe(expectedId);
    }

    expect(r.matchRoutes("/").at(-1)?.routeId).toBe("/");
    expect(r.matchRoutes("/change-image-aspect-ratio").at(-1)?.routeId).toBe("/change-image-aspect-ratio");
    expect(r.matchRoutes("/make-image-square").at(-1)?.routeId).toBe("/make-image-square");
    expect(r.matchRoutes("/video-aspect-ratio").at(-1)?.routeId).toBe("/video-aspect-ratio");
    expect(r.matchRoutes("/calculator").at(-1)?.routeId).toBe("/calculator");

    expect(SITE_PAGES.some(p => p.startsWith("/v2"))).toBe(false);
    expect(sitemapXml({ origin: "https://example.com", indexable: true })).not.toContain("/v2");
  });

  it("renders StudioFrameEditorV2 with stage on left, controls on right, flat SegmentedControl switches, and ColorPicker popover", async () => {
    const errorSpy = vi.spyOn(console, "error");
    const warnSpy = vi.spyOn(console, "warn");

    const { container, unmount } = render(<StudioFrameEditorV2 mode="ratio" />);
    expect(container.querySelector(".ss-shell")).toBeNull();
    expect(container.querySelector('input[type="color"]')).toBeNull();
    expect(container.querySelector('input[type="range"]:not([data-slot="slider-thumb-input"])')).toBeNull();
    expect(container.querySelector('[data-slot="slider"]')).toBeTruthy();

    const gridChildren = Array.from(container.querySelector(".grid")?.children ?? []);
    expect(gridChildren[0]?.classList.contains("v2-stage-card")).toBe(true);
    expect(gridChildren[1]?.classList.contains("v2-panel")).toBe(true);

    expect(screen.getByTestId("v2-empty-open")).toBeTruthy();
    expect(screen.getByTestId("v2-framing-control")).toBeTruthy();
    expect(screen.getByTestId("v2-format-control")).toBeTruthy();
    expect(screen.getByTestId("v2-size-summary").textContent).toContain("1920 × 1080 px");

    fireEvent.click(screen.getByTestId("v2-ratio-4:5"));
    expect(screen.getByTestId("v2-size-summary").textContent).toContain("1080 × 1350 px");

    fireEvent.click(screen.getByTestId("v2-ratio-custom"));
    fireEvent.input(screen.getByTestId("v2-custom-ratio-w"), { target: { value: "1.91" } });
    fireEvent.input(screen.getByTestId("v2-custom-ratio-h"), { target: { value: "1" } });
    fireEvent.input(screen.getByTestId("v2-width-input"), { target: { value: "1080" } });
    expect(screen.getByTestId("v2-size-summary").textContent).toContain("1080 × 565 px");

    fireEvent.click(screen.getByTestId("v2-bg-transparent"));
    fireEvent.click(screen.getByTestId("v2-format-jpeg"));
    expect(screen.getByTestId("v2-jpg-alpha-note").textContent).toContain("white");

    fireEvent.click(screen.getByTestId("v2-backdrop-spectrum"));
    expect(screen.getByTestId("v2-backdrop-hex")).toBeTruthy();

    await act(async () => {
      await new Promise(r => setTimeout(r, 0));
    });
    assertAllSnapshotControlsNamed();

    unmount();

    render(<StudioFrameEditorV2 mode="square" />);
    expect(screen.getByTestId("v2-size-summary").textContent).toContain("1080 × 1080 px");
    fireEvent.click(screen.getByTestId("v2-sq-preset-2048"));
    expect(screen.getByTestId("v2-size-summary").textContent).toContain("2048 × 2048 px");

    const strictMessages = [...errorSpy.mock.calls, ...warnSpy.mock.calls]
      .flat()
      .map(String)
      .filter(msg => msg.includes("UI-SDK") || msg.includes("accessible"));
    expect(strictMessages).toEqual([]);

    errorSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it("renders VideoAspectRatioV2 with realistic monitor/phone stage on left and controls on right", async () => {
    const { container } = render(<VideoAspectRatioV2 />);
    expect(container.querySelector(".ss-shell")).toBeNull();
    expect(container.querySelector(".mp-diag")).toBeNull();
    expect(container.querySelector(".v2-panel")).toBeTruthy();

    expect(screen.getByTestId("v2-video-ratio-badge").textContent).toBe("16:9");
    expect(screen.getByTestId("v2-video-solved-summary").textContent).toContain("1,920 × 1,080 px");

    fireEvent.click(screen.getByTestId("v2-video-opt-9:16"));
    expect(screen.getByTestId("v2-video-ratio-badge").textContent).toBe("9:16");

    fireEvent.click(screen.getByTestId("v2-video-res-4k"));
    expect(screen.getByTestId("v2-video-solved-summary").textContent).toContain("2,160 × 3,840 px");

    fireEvent.click(screen.getByTestId("v2-video-mode-fill"));
    expect(screen.getByTestId("v2-sim-display").textContent).toContain("cropped");

    await act(async () => {
      await new Promise(r => setTimeout(r, 0));
    });
    assertAllSnapshotControlsNamed();

    const isChecked = (el: HTMLElement) =>
      el.getAttribute("aria-checked") === "true" ||
      (el as HTMLInputElement).checked === true;
    const checkedPresets = () =>
      Array.from(container.querySelectorAll<HTMLElement>('[data-testid^="v2-video-opt-"]'))
        .filter(isChecked)
        .map(el => el.getAttribute("data-testid"));
    const text = (id: string) => screen.getByTestId(id).textContent ?? "";

    // Fixed and new presets: selection, exact Fit readouts and divisibility badges.
    fireEvent.click(screen.getByTestId("v2-video-mode-fit"));
    const presetCases = [
      {
        id: "2.39:1",
        badge: "160:67",
        display: "1920 × 804 px · 138 px bars top & bottom",
        summary: "1,920 × 804 px",
        chips: ["W ÷16", "H ÷4"],
      },
      {
        id: "dci-4k",
        badge: "256:135",
        display: "1920 × 1012.5 px · 33.75 px bars top & bottom (rounded · 1012 px even)",
        summary: "4,096 × 2,160 px",
        chips: ["W ÷16", "H ÷16"],
      },
      {
        id: "1.85:1",
        badge: "37:20",
        display: "1920 × ≈ 1037.84 px · ≈ 21.08 px bars top & bottom (rounded · 1038 px even)",
        summary: "1,998 × 1,080 px",
        chips: ["W ÷2", "H ÷8"],
      },
      {
        id: "3:2",
        badge: "3:2",
        display: "1620 × 1080 px · 150 px bars left & right",
        summary: "6,000 × 4,000 px",
        chips: ["W ÷16", "H ÷16"],
      },
    ];
    for (const c of presetCases) {
      fireEvent.click(screen.getByTestId(`v2-video-opt-${c.id}`));
      expect(checkedPresets()).toEqual([`v2-video-opt-${c.id}`]);
      expect(text("v2-video-ratio-badge")).toBe(c.badge);
      expect(text("v2-sim-display-readout")).toBe(c.display);
      expect(text("v2-video-solved-summary")).toContain(c.summary);
      for (const chip of c.chips) expect(text("v2-video-divisibility")).toContain(chip);
      expect(screen.queryByTestId("v2-video-even-suggestion")).toBeNull();
    }

    // Fill readouts are in source pixels with exact BigInt retention percentages.
    fireEvent.click(screen.getByTestId("v2-video-mode-fill"));
    expect(text("v2-sim-phone-readout")).toBe("2250 × 4000 px kept · 1875 px cropped each side");
    expect(text("v2-sim-phone")).toContain("37.5% of source area visible");
    fireEvent.click(screen.getByTestId("v2-video-opt-16:9"));
    expect(text("v2-sim-phone-readout")).toBe(
      "607.5 × 1080 px kept · 656.25 px cropped each side (rounded · 608 px even)",
    );
    expect(text("v2-sim-phone")).toContain("31.64% of source area visible");
    expect(text("v2-sim-display-readout")).toBe("Full source kept · no crop");
    fireEvent.click(screen.getByTestId("v2-video-mode-fit"));
    expect(text("v2-sim-display-readout")).toBe("1920 × 1080 px · exact fit (no bars)");
    expect(text("v2-sim-phone-readout")).toBe(
      "1080 × 607.5 px · 656.25 px bars top & bottom (rounded · 608 px even)",
    );
    expect(screen.getByTestId("v2-sim-display").getAttribute("aria-live")).toBeNull();
    expect(screen.getByTestId("v2-sim-phone").getAttribute("aria-live")).toBeNull();

    // Swap orientation moves the selection cleanly.
    const swap = screen.getByLabelText("Swap video orientation");
    fireEvent.click(swap);
    expect(checkedPresets()).toEqual(["v2-video-opt-9:16"]);
    fireEvent.click(screen.getByTestId("v2-video-opt-3:2"));
    fireEvent.click(swap);
    expect(checkedPresets()).toEqual([]);
    expect(text("v2-video-ratio-badge")).toBe("2:3");

    // Decimal source OR decimal target input hides badges and never renders NaN.
    fireEvent.click(screen.getByTestId("v2-video-opt-16:9"));
    fireEvent.input(screen.getByTestId("v2-video-src-w"), { target: { value: "1920.5" } });
    expect(screen.queryByTestId("v2-video-divisibility")).toBeNull();
    expect(screen.queryByTestId("v2-video-even-suggestion")).toBeNull();
    expect(text("v2-sim-display-readout")).toBe("1920 × ≈ 1079.72 px · ≈ 0.14 px bars top & bottom (rounded · 1080 px even)");
    expect(container.textContent).not.toContain("NaN");

    // 1 × 2 integer source with fractional target 1920.5 produces exact integer height 3841,
    // but must still hide divisibility badges and even suggestion.
    fireEvent.input(screen.getByTestId("v2-video-src-w"), { target: { value: "1" } });
    fireEvent.input(screen.getByTestId("v2-video-src-h"), { target: { value: "2" } });
    fireEvent.input(screen.getByTestId("v2-video-target-px"), { target: { value: "1920.5" } });
    expect(screen.queryByTestId("v2-video-divisibility")).toBeNull();
    expect(screen.queryByTestId("v2-video-even-suggestion")).toBeNull();

    // Odd scaled export: display-only nearest-even suggestion; inputs are untouched.
    fireEvent.click(screen.getByTestId("v2-video-opt-16:9"));
    fireEvent.input(screen.getByTestId("v2-video-target-px"), { target: { value: "560" } });
    expect(text("v2-video-solved-summary")).toContain("560 × 315 px");
    expect(text("v2-video-divisibility")).toContain("W ÷16");
    expect(text("v2-video-divisibility")).toContain("H odd");
    expect(text("v2-video-even-suggestion")).toBe("Nearest even frame: 560 × 316 px (for 4:2:0 encoders)");
    expect((screen.getByTestId("v2-video-target-px") as HTMLInputElement).value).toBe("560");
    expect((screen.getByTestId("v2-video-src-w") as HTMLInputElement).value).toBe("1920");
    expect((screen.getByTestId("v2-video-src-h") as HTMLInputElement).value).toBe("1080");
  });

  it("renders AspectRatioCalculatorV2 with canvas on left and flat SegmentedControl modes on right", async () => {
    const { container, unmount } = render(<AspectRatioCalculatorV2 />);
    expect(container.querySelector(".ss-shell")).toBeNull();
    expect(screen.getByTestId("v2-calc-result-summary").textContent).toContain("1,920 × 1,080 px");

    fireEvent.click(screen.getByTestId("v2-calc-preset-4:5"));
    expect(screen.getByTestId("v2-calc-result-summary").textContent).toContain("1,920 × 2,400 px");

    fireEvent.click(screen.getByTestId("v2-calc-mode-identify"));
    expect(screen.getByTestId("v2-calc-result-summary").textContent).toContain("16:9");

    fireEvent.click(screen.getByTestId("v2-calc-mode-scale"));
    expect(screen.getByTestId("v2-calc-result-summary").textContent).toContain("3,840 × 4,800 px");

    await act(async () => {
      await new Promise(r => setTimeout(r, 0));
    });
    assertAllSnapshotControlsNamed();

    unmount();

    render(<AspectRatioCalculatorV2 variant="ultrawide" />);
    expect(screen.getByTestId("v2-calc-result-summary").textContent).toContain("3,440 × 1,440 px");
  });

  it("renders SocialPlatformStudioV2, SocialMediaHubV2, ScreenshotStudio right rail + Window bar + Glass bezel, and ImageInspectorV2 cleanly", async () => {
    const { container, unmount } = render(<SocialPlatformStudioV2 path="/tiktok-aspect-ratio" />);
    expect(container.querySelector(".ss-shell")).toBeNull();
    expect(screen.getByTestId("v2-social-result").textContent).toContain("1,080 × 1,920 px");

    fireEvent.click(screen.getByTestId("v2-social-known-height"));
    fireEvent.input(screen.getByTestId("v2-social-px-input"), { target: { value: "1280" } });
    expect(screen.getByTestId("v2-social-result").textContent).toContain("720 × 1,280 px");
    assertAllSnapshotControlsNamed();
    unmount();

    const withBarLayout = computeStudioLayout(
      960,
      580,
      FULL_CROP,
      { ...DEFAULT_STUDIO_STYLE, windowBar: "dark", glassBezel: true },
      DEFAULT_BALANCE,
    );
    expect(withBarLayout.cardH).toBe(612);
    expect(withBarLayout.outH).toBe(708);

    const { container: studioContainer, unmount: unmountStudio } = render(<ScreenshotStudio />);
    expect(studioContainer.querySelector(".ss-body--right-rail")).toBeTruthy();
    const bodyKids = Array.from(studioContainer.querySelector(".ss-body")?.children ?? []);
    expect(bodyKids[0]?.classList.contains("ss-workspace")).toBe(true);
    expect(bodyKids[1]?.classList.contains("ss-sidebar--right")).toBe(true);

    fireEvent.click(screen.getByTestId("studio-windowbar-dark"));
    expect(screen.getByTestId("studio-windowbar-dark").getAttribute("aria-checked")).toBe("true");
    expect(studioContainer.querySelector(".ss-empty-windowbar--dark")).toBeTruthy();

    fireEvent.click(screen.getByTestId("studio-glass-bezel"));
    expect(screen.getByTestId("studio-glass-bezel").getAttribute("aria-checked")).toBe("true");
    expect(studioContainer.querySelector(".ss-empty-glass")).toBeTruthy();

    await act(async () => {
      await new Promise(r => setTimeout(r, 0));
    });
    assertAllSnapshotControlsNamed();
    unmountStudio();

    const r = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    expect(r).toBeTruthy();

    const { container: inspectorContainer } = render(<ImageInspectorV2 />);
    expect(inspectorContainer.querySelector(".ss-shell")).toBeNull();
    for (const id of ["1:1", "4:5", "9:16"]) {
      expect(screen.getByTestId(`v2-inspector-card-${id}`)).toBeTruthy();
    }
    expect(screen.queryByTestId("v2-inspector-card-16:9")).toBeNull();

    const components = assertAllSnapshotControlsNamed();
    const fitEntry = components.find(entry => entry.label === "Frame fitting");
    const fillChoice = fitEntry?.items?.find(item => item.label.includes("Fill"))?.value ?? "cover";
    await act(async () => {
      const actRes = await agent.act({
        steps: [{ ref: "Frame fitting", action: "setValue", args: [fillChoice] }],
      });
      expect(actRes.ok, actRes.error?.message).toBe(true);
    });
    expect(screen.getByTestId("v2-inspector-fit-cover").getAttribute("aria-checked")).toBe("true");

    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    const origDecode = HTMLImageElement.prototype.decode;
    URL.createObjectURL = vi.fn(() => "blob:v2-sample-960x600");
    URL.revokeObjectURL = vi.fn();
    HTMLImageElement.prototype.decode = vi.fn(function (this: HTMLImageElement) {
      Object.defineProperty(this, "naturalWidth", { value: 960, configurable: true });
      Object.defineProperty(this, "naturalHeight", { value: 600, configurable: true });
      return Promise.resolve();
    });

    try {
      const nativeFileInput = inspectorContainer.querySelector(
        'input[type="file"]',
      ) as HTMLInputElement;
      const sampleFile = new File([new Uint8Array([137, 80, 78, 71])], "dashboard.png", {
        type: "image/png",
      });
      fireEvent.change(nativeFileInput, { target: { files: [sampleFile] } });

      await waitFor(() => {
        expect((screen.getByLabelText("Width (px)") as HTMLInputElement).value).toBe("960");
        expect((screen.getByLabelText("Height (px)") as HTMLInputElement).value).toBe("600");
        expect((screen.getByLabelText("Exact ratio") as HTMLInputElement).value).toBe("8:5");
      });

      expect(screen.getByTestId("v2-inspector-card-1:1").textContent).toContain("62.5%");
      expect(screen.getByTestId("v2-inspector-card-4:5").textContent).toContain("50.0%");

      fireEvent.click(screen.getByTestId("v2-inspector-clear"));
      expect((screen.getByLabelText("Width (px)") as HTMLInputElement).value).toBe("");
      expect((screen.getByLabelText("Exact ratio") as HTMLInputElement).value).toBe("");
    } finally {
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
      HTMLImageElement.prototype.decode = origDecode;
    }

    expect(SocialMediaHubV2).toBeTypeOf("function");
  });

  it("explains HTTPS requirement clearly when copying PNG over HTTP LAN and falls back for text copy", async () => {
    const origSecure = Object.getOwnPropertyDescriptor(window, "isSecureContext");
    Object.defineProperty(window, "isSecureContext", { value: false, configurable: true });
    const origExecCommand = document.execCommand;
    document.execCommand = vi.fn(() => true);

    try {
      const pngRes = await copyPngBlobSafe(async () => new Blob(["png"], { type: "image/png" }));
      expect(pngRes.ok).toBe(false);
      if (!pngRes.ok) {
        expect(pngRes.message).toContain("HTTPS or localhost");
        expect(pngRes.message).toContain("Download");
      }

      const txtRes = await copyTextSafe("1920 × 1080");
      expect(txtRes).toBe(true);
      expect(document.execCommand).toHaveBeenCalledWith("copy");
    } finally {
      if (origSecure) {
        Object.defineProperty(window, "isSecureContext", origSecure);
      }
      document.execCommand = origExecCommand;
    }
  });
});

type DrawCall = { canvas: HTMLCanvasElement; width: number; height: number; args: unknown[] };
type BlobCall = { type: string; quality: unknown; width: number; height: number };
type PendingBlob = { width: number; height: number; deliver: () => void };

/**
 * Stubs canvas drawing/encoding, object URLs, image decoding and anchor downloads for StudioFrameEditorV2.
 * `webp: false` mimics browsers that silently fall back to PNG; `state.hold` queues encodes until `flush()`.
 */
function installFrameEditorStubs(options: { webp: boolean; width: number; height: number }) {
  const state = { webp: options.webp, hold: false, srcW: options.width, srcH: options.height };
  const drawCalls: DrawCall[] = [];
  const blobCalls: BlobCall[] = [];
  const pending: PendingBlob[] = [];
  const downloads: string[] = [];
  let urlSeq = 0;

  const origGetContext = HTMLCanvasElement.prototype.getContext;
  const origToBlob = HTMLCanvasElement.prototype.toBlob;
  const origCreateObjectURL = URL.createObjectURL;
  const origRevokeObjectURL = URL.revokeObjectURL;
  const origDecode = HTMLImageElement.prototype.decode;
  const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push(this.download);
  });

  HTMLCanvasElement.prototype.getContext = vi.fn(function (this: HTMLCanvasElement) {
    return {
      save: () => {},
      restore: () => {},
      setTransform: () => {},
      clearRect: () => {},
      fillRect: () => {},
      drawImage: (...args: unknown[]) => {
        drawCalls.push({ canvas: this, width: this.width, height: this.height, args });
      },
      fillStyle: "#000000",
      filter: "none",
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
    const actual = requested === "image/webp" && !state.webp ? "image/png" : requested;
    const width = this.width;
    const height = this.height;
    blobCalls.push({ type: requested, quality, width, height });
    const deliver = () => callback(new Blob([new Uint8Array(2048)], { type: actual }));
    if (state.hold) pending.push({ width, height, deliver });
    else setTimeout(deliver, 0);
  };

  URL.createObjectURL = vi.fn(() => `blob:frame-editor-${++urlSeq}`);
  URL.revokeObjectURL = vi.fn();
  HTMLImageElement.prototype.decode = vi.fn(function (this: HTMLImageElement) {
    Object.defineProperty(this, "naturalWidth", { value: state.srcW, configurable: true });
    Object.defineProperty(this, "naturalHeight", { value: state.srcH, configurable: true });
    return Promise.resolve();
  });

  return {
    state,
    drawCalls,
    blobCalls,
    pending,
    downloads,
    flush() {
      for (const job of pending.splice(0)) job.deliver();
    },
    restore() {
      clickSpy.mockRestore();
      HTMLCanvasElement.prototype.getContext = origGetContext;
      HTMLCanvasElement.prototype.toBlob = origToBlob;
      URL.createObjectURL = origCreateObjectURL;
      // Downloads schedule a delayed revoke; keep a harmless function for timers that outlive the test.
      URL.revokeObjectURL = origRevokeObjectURL ?? (() => {});
      HTMLImageElement.prototype.decode = origDecode;
    },
  };
}

async function loadFrameImage(container: HTMLElement, name = "photo.png") {
  const input = container.querySelector('input[type="file"]');
  if (!(input instanceof HTMLInputElement)) throw new Error("file input missing");
  const file = new File([new Uint8Array([137, 80, 78, 71])], name, { type: "image/png" });
  fireEvent.change(input, { target: { files: [file] } });
  return screen.findByTestId("ratio-preview");
}

function isDisabled(el: HTMLElement) {
  return el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true" || el.hasAttribute("data-disabled");
}

function expectDest(call: DrawCall | undefined, layout: { dx: number; dy: number; dw: number; dh: number }) {
  expect(call).toBeDefined();
  if (!call) return;
  const [dx, dy, dw, dh] = call.args.slice(5, 9);
  expect(dx).toBeCloseTo(layout.dx, 6);
  expect(dy).toBeCloseTo(layout.dy, 6);
  expect(dw).toBeCloseTo(layout.dw, 6);
  expect(dh).toBeCloseTo(layout.dh, 6);
}

function strictUiSdkMessages(...spies: { mock: { calls: unknown[][] } }[]) {
  return spies
    .flatMap(spy => spy.mock.calls)
    .flat()
    .map(String)
    .filter(msg => msg.includes("UI-SDK") || msg.includes("accessible"));
}

const tick = (ms = 0) =>
  act(async () => {
    await new Promise(r => setTimeout(r, ms));
  });

describe("StudioFrameEditorV2 social pack, WebP/quality and export parity", () => {
  it("shows named scenario presets and exact-integer width chips in ratio mode only", async () => {
    const { container, unmount } = render(<StudioFrameEditorV2 mode="ratio" />);
    expect(screen.getByTestId("v2-ratio-4:5").textContent).toContain("IG Portrait");
    expect(screen.getByTestId("v2-ratio-9:16").textContent).toContain("Reels / Story");
    expect(screen.getByTestId("v2-ratio-custom").textContent).toContain("Any W : H");
    expect(container.querySelector('[aria-labelledby="v2-ratio-lbl"]')?.className).toContain("grid-cols-3");

    expect(screen.getByTestId("v2-width-chip-1920").hasAttribute("data-active")).toBe(true);
    fireEvent.click(screen.getByTestId("v2-width-chip-3840"));
    expect(screen.getByTestId("v2-size-summary").textContent).toContain("3840 × 2160 px");
    expect(screen.getByTestId("v2-size-summary").textContent).not.toContain("rounded");
    expect(screen.getByTestId("v2-width-chip-3840").hasAttribute("data-active")).toBe(true);
    expect(screen.getByTestId("v2-width-chip-1920").hasAttribute("data-active")).toBe(false);

    fireEvent.click(screen.getByTestId("v2-ratio-4:5"));
    for (const px of [800, 1080, 1440, 2160]) expect(screen.getByTestId(`v2-width-chip-${px}`)).toBeTruthy();
    fireEvent.click(screen.getByTestId("v2-width-chip-2160"));
    expect(screen.getByTestId("v2-size-summary").textContent).toContain("2160 × 2700 px");

    fireEvent.click(screen.getByTestId("v2-ratio-21:9"));
    fireEvent.click(screen.getByTestId("v2-width-chip-3780"));
    expect(screen.getByTestId("v2-size-summary").textContent).toContain("3780 × 1620 px");
    expect(screen.getByTestId("v2-size-summary").textContent).not.toContain("rounded");

    fireEvent.click(screen.getByTestId("v2-ratio-custom"));
    expect(screen.queryByTestId(/^v2-width-chip-/)).toBeNull();

    await tick();
    assertAllSnapshotControlsNamed();
    unmount();

    render(<StudioFrameEditorV2 mode="square" />);
    expect(screen.queryByTestId(/^v2-width-chip-/)).toBeNull();
    expect(screen.queryByTestId(/^v2-ratio-/)).toBeNull();
    expect(screen.queryByTestId("v2-pack-toggle")).toBeNull();
    expect(screen.getByTestId("v2-sq-preset-1080")).toBeTruthy();
  });

  it("shows Quality only for JPG/WebP, hides WebP when unsupported, and never shows a stale encoded size", async () => {
    const errorSpy = vi.spyOn(console, "error");
    const warnSpy = vi.spyOn(console, "warn");
    const stubs = installFrameEditorStubs({ webp: false, width: 1200, height: 800 });
    try {
      const { container, unmount } = render(<StudioFrameEditorV2 mode="ratio" />);
      await tick(10);
      expect(screen.queryByTestId("v2-format-webp")).toBeNull();
      expect(screen.queryByTestId("v2-quality-value")).toBeNull();
      expect(screen.queryByRole("alert")).toBeNull();

      fireEvent.click(screen.getByTestId("v2-format-jpeg"));
      expect(screen.getByTestId("v2-quality-value").textContent).toBe("92%");

      await loadFrameImage(container);
      await waitFor(() => expect(screen.getByTestId("v2-encoded-size").textContent).toContain("2.0 KB"));
      expect(screen.getByTestId("v2-size-summary").textContent).toContain("1920 × 1080 px");

      fireEvent.click(screen.getByTestId("v2-download-btn"));
      await waitFor(() => expect(stubs.downloads).toEqual(["photo-16x9.jpg"]));
      await waitFor(() => expect(screen.getByTestId("v2-download-btn").textContent).toContain("Download image"));
      const jpegCall = stubs.blobCalls.filter(c => c.type === "image/jpeg" && c.width === 1920).at(-1);
      expect(jpegCall?.quality).toBe(0.92);

      // A settings change hides the previous size immediately and re-measures.
      await waitFor(() => expect(screen.getByTestId("v2-encoded-size")).toBeTruthy());
      fireEvent.click(screen.getByTestId("v2-format-png"));
      expect(screen.queryByTestId("v2-quality-value")).toBeNull();
      expect(screen.queryByTestId("v2-encoded-size")).toBeNull();
      expect(screen.getByTestId("v2-encoded-size-measuring")).toBeTruthy();
      await waitFor(() => expect(screen.getByTestId("v2-encoded-size").textContent).toContain("2.0 KB"));

      fireEvent.click(screen.getByTestId("v2-download-btn"));
      await waitFor(() => expect(stubs.downloads).toEqual(["photo-16x9.jpg", "photo-16x9.png"]));
      const pngCall = stubs.blobCalls.filter(c => c.type === "image/png" && c.width === 1920).at(-1);
      expect(pngCall).toBeDefined();
      expect(pngCall?.quality).toBeUndefined();

      // An invalid width hides the readout entirely.
      fireEvent.input(screen.getByTestId("v2-width-input"), { target: { value: "5000" } });
      expect(screen.queryByTestId("v2-size-summary")).toBeNull();
      expect(screen.queryByTestId("v2-encoded-size")).toBeNull();
      expect(screen.queryByTestId("v2-encoded-size-measuring")).toBeNull();

      await tick();
      assertAllSnapshotControlsNamed();
      expect(strictUiSdkMessages(errorSpy, warnSpy)).toEqual([]);
      unmount();
    } finally {
      stubs.restore();
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it("offers WebP with a quality slider when the browser encodes WebP", async () => {
    const stubs = installFrameEditorStubs({ webp: true, width: 1200, height: 800 });
    try {
      const { container, unmount } = render(<StudioFrameEditorV2 mode="ratio" />);
      fireEvent.click(await screen.findByTestId("v2-format-webp"));
      expect(screen.getByTestId("v2-quality-value").textContent).toBe("92%");

      await loadFrameImage(container, "Sunset.HEIC.png");
      fireEvent.click(screen.getByTestId("v2-bg-transparent"));
      expect(screen.queryByTestId("v2-jpg-alpha-note")).toBeNull();
      fireEvent.click(screen.getByTestId("v2-download-btn"));
      await waitFor(() => expect(stubs.downloads).toEqual(["Sunset-HEIC-16x9.webp"]));
      const webpCall = stubs.blobCalls.filter(c => c.type === "image/webp" && c.width === 1920).at(-1);
      expect(webpCall?.quality).toBe(0.92);

      await tick();
      assertAllSnapshotControlsNamed();
      unmount();
    } finally {
      stubs.restore();
    }
  });

  it("exports the Social Pack ZIP with a custom 1.91:1 ratio and an invalid width, and disables it with 0 sizes", async () => {
    const errorSpy = vi.spyOn(console, "error");
    const warnSpy = vi.spyOn(console, "warn");
    const stubs = installFrameEditorStubs({ webp: false, width: 1200, height: 800 });
    try {
      const { container, unmount } = render(<StudioFrameEditorV2 mode="ratio" />);
      await loadFrameImage(container, "Beach Day.png");

      fireEvent.click(screen.getByTestId("v2-ratio-custom"));
      fireEvent.input(screen.getByTestId("v2-custom-ratio-w"), { target: { value: "1.91" } });
      fireEvent.input(screen.getByTestId("v2-custom-ratio-h"), { target: { value: "1" } });
      fireEvent.input(screen.getByTestId("v2-width-input"), { target: { value: "abc" } });
      expect(screen.queryByTestId("v2-size-summary")).toBeNull();
      expect(isDisabled(screen.getByTestId("v2-download-btn"))).toBe(true);

      expect(screen.queryByTestId("v2-pack-export-btn")).toBeNull();
      fireEvent.click(screen.getByTestId("v2-pack-toggle"));
      expect(screen.getByTestId("v2-pack-count").textContent).toBe("6/6");
      expect(screen.getByTestId("v2-pack-note").textContent).toContain(
        "Custom pan and zoom apply to single download only.",
      );
      for (const p of SOCIAL_PACK_PRESETS) {
        const box = screen.getByTestId(`v2-pack-check-${p.id}`);
        expect(box.getAttribute("aria-label")).toBe(`${p.label} ${p.width} by ${p.height} pixels`);
        expect(box.getAttribute("aria-checked")).toBe("true");
      }

      const exportBtn = screen.getByTestId("v2-pack-export-btn");
      expect(isDisabled(exportBtn)).toBe(false);
      expect(exportBtn.textContent).toContain("Download ZIP (6 sizes)");

      await tick();
      assertAllSnapshotControlsNamed();

      fireEvent.click(exportBtn);
      await waitFor(() => expect(stubs.downloads).toEqual(["Beach-Day-social-pack-6.zip"]));
      const packCalls = stubs.blobCalls.filter(c => c.width > 2);
      expect(packCalls.map(c => `${c.width}x${c.height}`)).toEqual(
        SOCIAL_PACK_PRESETS.map(p => `${p.width}x${p.height}`),
      );
      expect(packCalls.every(c => c.type === "image/png" && c.quality === undefined)).toBe(true);
      await waitFor(() => expect(exportBtn.textContent).toContain("Download ZIP (6 sizes)"));
      // The invalid width keeps its own message; the pack shows no export error.
      expect(screen.getByText("Enter a whole number from 1 to 4096 pixels.")).toBeTruthy();
      expect(screen.queryByText(ERR_DOWNLOAD)).toBeNull();

      fireEvent.click(screen.getByTestId("v2-pack-clear"));
      expect(screen.getByTestId("v2-pack-count").textContent).toBe("0/6");
      expect(exportBtn.textContent).toContain("Download ZIP (0 sizes)");
      expect(isDisabled(exportBtn)).toBe(true);
      fireEvent.click(exportBtn);
      await tick(10);
      expect(stubs.downloads).toHaveLength(1);

      fireEvent.click(screen.getByTestId("v2-pack-check-og-card"));
      expect(screen.getByTestId("v2-pack-count").textContent).toBe("1/6");
      expect(screen.getByTestId("v2-pack-check-og-card").getAttribute("aria-checked")).toBe("true");
      expect(exportBtn.textContent).toContain("Download ZIP (1 size)");
      expect(isDisabled(exportBtn)).toBe(false);

      fireEvent.click(screen.getByTestId("v2-pack-select-all"));
      expect(screen.getByTestId("v2-pack-count").textContent).toBe("6/6");

      expect(strictUiSdkMessages(errorSpy, warnSpy)).toEqual([]);
      unmount();
    } finally {
      stubs.restore();
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it("aborts an in-flight Social Pack ZIP with no download or error when the image is removed", async () => {
    const stubs = installFrameEditorStubs({ webp: false, width: 1200, height: 800 });
    try {
      const { container, unmount } = render(<StudioFrameEditorV2 mode="ratio" />);
      await loadFrameImage(container);
      // 21:9 (2520 × 1080) keeps size-probe encodes distinguishable from every pack size.
      fireEvent.click(screen.getByTestId("v2-ratio-21:9"));
      fireEvent.click(screen.getByTestId("v2-pack-toggle"));

      stubs.state.hold = true;
      fireEvent.click(screen.getByTestId("v2-pack-export-btn"));
      await waitFor(() => expect(stubs.pending.some(p => p.width === 1080 && p.height === 1350)).toBe(true));
      expect(screen.getByTestId("v2-pack-export-btn").textContent).toContain("Packing 0/6");
      expect(isDisabled(screen.getByTestId("v2-download-btn"))).toBe(true);
      expect(isDisabled(screen.getByTestId("v2-pack-check-ig-square"))).toBe(true);
      expect(isDisabled(screen.getByTestId("v2-remove-image"))).toBe(false);
      expect(isDisabled(screen.getByTestId("v2-replace-image"))).toBe(false);

      fireEvent.click(screen.getByTestId("v2-remove-image"));
      stubs.state.hold = false;
      await act(async () => {
        stubs.flush();
        await new Promise(r => setTimeout(r, 20));
      });

      await waitFor(() =>
        expect(screen.getByTestId("v2-pack-export-btn").textContent).toContain("Download ZIP (6 sizes)"),
      );
      expect(stubs.downloads).toEqual([]);
      const packCalls = stubs.blobCalls.filter(c => c.width > 2 && !(c.width === 2520 && c.height === 1080));
      expect(packCalls.map(c => `${c.width}x${c.height}`)).toEqual(["1080x1350"]);
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByTestId("ratio-preview")).toBeNull();
      expect(isDisabled(screen.getByTestId("v2-pack-export-btn"))).toBe(true);
      unmount();
    } finally {
      stubs.restore();
    }
  });

  it("exports the same clamped placement as the preview after pan and a ratio switch", async () => {
    const stubs = installFrameEditorStubs({ webp: false, width: 960, height: 600 });
    try {
      const { container, unmount } = render(<StudioFrameEditorV2 mode="ratio" />);
      const preview = await loadFrameImage(container);

      // Fill at 16:9 (1920 × 1080), then pan down by Shift+ArrowDown (10 × 1% of the short side = 108 px).
      fireEvent.click(screen.getByTestId("v2-framing-fill"));
      fireEvent.keyDown(preview, { key: "ArrowDown", shiftKey: true });
      fireEvent.click(screen.getByTestId("v2-ratio-9:16"));
      expect(screen.getByTestId("v2-size-summary").textContent).toContain("1080 × 1920 px");

      const fill16x9 = fillPlacement(960, 600, 1920, 1080);
      const panned = movePlacement(960, 600, 1920, 1080, clampPlacement(960, 600, 1920, 1080, fill16x9), 0, 108);
      const expected = placementLayout(960, 600, 1080, 1920, clampPlacement(960, 600, 1080, 1920, panned));
      const centered = placementLayout(960, 600, 1080, 1920, clampPlacement(960, 600, 1080, 1920, fill16x9));
      expect(Math.abs(expected.dy - centered.dy)).toBeGreaterThan(1);

      const previewCalls = () => stubs.drawCalls.filter(c => c.canvas === preview && c.args.length === 9);
      await waitFor(() => expectDest(previewCalls().at(-1), expected));

      fireEvent.click(screen.getByTestId("v2-download-btn"));
      await waitFor(() => expect(stubs.downloads).toEqual(["photo-9x16.png"]));
      const exportCall = stubs.drawCalls
        .filter(c => c.canvas !== preview && c.width === 1080 && c.height === 1920 && c.args.length === 9)
        .at(-1);
      expectDest(exportCall, expected);
      expectDest(exportCall, {
        dx: Number(previewCalls().at(-1)?.args[5]),
        dy: Number(previewCalls().at(-1)?.args[6]),
        dw: Number(previewCalls().at(-1)?.args[7]),
        dh: Number(previewCalls().at(-1)?.args[8]),
      });
      unmount();
    } finally {
      stubs.restore();
    }
  });

  it("resets reading state when Remove is clicked during a slow replacement decode", async () => {
    const stubs = installFrameEditorStubs({ webp: false, width: 1200, height: 800 });
    try {
      const { container, unmount } = render(<StudioFrameEditorV2 mode="ratio" />);
      await loadFrameImage(container, "first.png");

      // Gate the replacement decode so Remove runs while reading === true.
      let releaseDecode: (() => void) | null = null;
      HTMLImageElement.prototype.decode = vi.fn(function (this: HTMLImageElement) {
        Object.defineProperty(this, "naturalWidth", { value: 800, configurable: true });
        Object.defineProperty(this, "naturalHeight", { value: 600, configurable: true });
        return new Promise<void>(resolve => {
          releaseDecode = resolve;
        });
      });

      const input = container.querySelector('input[type="file"]');
      if (!(input instanceof HTMLInputElement)) throw new Error("file input missing");
      const replacement = new File([new Uint8Array([137, 80, 78, 71])], "second.png", { type: "image/png" });
      fireEvent.change(input, { target: { files: [replacement] } });

      await waitFor(() => expect(releaseDecode).not.toBeNull());
      // During replacement, size readout is hidden while reading is active.
      expect(screen.queryByTestId("v2-encoded-size")).toBeNull();

      fireEvent.click(screen.getByTestId("v2-remove-image"));
      await act(async () => {
        releaseDecode?.();
        await new Promise(r => setTimeout(r, 10));
      });

      const emptyOpen = await screen.findByTestId("v2-empty-open");
      const trySample = screen.getByTestId("v2-try-sample");
      expect(isDisabled(emptyOpen)).toBe(false);
      expect(isDisabled(trySample)).toBe(false);
      unmount();
    } finally {
      stubs.restore();
    }
  });

  it("serializes size probes and Social Pack exports through the shared encode lock", async () => {
    const stubs = installFrameEditorStubs({ webp: false, width: 1200, height: 800 });
    try {
      const { container, unmount } = render(<StudioFrameEditorV2 mode="ratio" />);
      await loadFrameImage(container, "lock-test.png");
      fireEvent.click(screen.getByTestId("v2-ratio-21:9"));
      fireEvent.click(screen.getByTestId("v2-pack-toggle"));

      // Hold the debounced size probe mid-encode (2520x1080).
      stubs.state.hold = true;
      await waitFor(() => expect(stubs.pending.some(p => p.width === 2520 && p.height === 1080)).toBe(true), {
        timeout: 1500,
      });

      // Start ZIP while probe is still pending: pack encode must NOT start concurrently.
      fireEvent.click(screen.getByTestId("v2-pack-export-btn"));
      await tick(20);
      expect(stubs.pending.filter(p => p.width === 1080 && p.height === 1350)).toHaveLength(0);

      // Releasing the probe allows the ZIP pack to proceed cleanly one preset at a time.
      stubs.state.hold = false;
      await act(async () => {
        stubs.flush();
      });
      await waitFor(() => expect(stubs.downloads).toEqual(["lock-test-social-pack-6.zip"]));
      unmount();
    } finally {
      stubs.restore();
    }
  });

  it("rejects pending clipboard PNG immediately when Remove is clicked mid-Copy", async () => {
    const stubs = installFrameEditorStubs({ webp: false, width: 1200, height: 800 });
    const origSecure = Object.getOwnPropertyDescriptor(window, "isSecureContext");
    const origClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    const origClipboardItem = (globalThis as Record<string, unknown>)["ClipboardItem"];

    let settledItemPromise: Promise<Blob> | null = null;
    const writeMock = vi.fn(async (items: Array<{ data: Record<string, Promise<Blob>> }>) => {
      const first = items[0];
      const pngPromise = first?.data["image/png"];
      if (pngPromise) {
        settledItemPromise = pngPromise;
        await pngPromise;
      }
    });

    class MockClipboardItem {
      data: Record<string, Promise<Blob>>;
      constructor(data: Record<string, Promise<Blob>>) {
        this.data = data;
      }
    }

    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    Object.defineProperty(navigator, "clipboard", {
      value: { write: writeMock },
      configurable: true,
    });
    (globalThis as Record<string, unknown>)["ClipboardItem"] = MockClipboardItem;

    try {
      const { container, unmount } = render(<StudioFrameEditorV2 mode="ratio" />);
      await loadFrameImage(container, "secret.png");

      stubs.state.hold = true;
      fireEvent.click(screen.getByTestId("v2-copy-image-btn"));
      await waitFor(() => expect(stubs.pending.length).toBeGreaterThan(0));
      expect(writeMock).toHaveBeenCalledTimes(1);

      // Remove before releasing the held canvas encode.
      fireEvent.click(screen.getByTestId("v2-remove-image"));
      await expect(settledItemPromise).rejects.toThrow("cancelled");

      // Release held encode afterward — no error alert and no "Copied" state.
      stubs.state.hold = false;
      await act(async () => {
        stubs.flush();
        await new Promise(r => setTimeout(r, 15));
      });
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.getByTestId("v2-copy-image-btn").textContent).toBe("Copy");
      unmount();
    } finally {
      stubs.restore();
      if (origSecure) Object.defineProperty(window, "isSecureContext", origSecure);
      if (origClipboard) Object.defineProperty(navigator, "clipboard", origClipboard);
      else delete (navigator as unknown as Record<string, unknown>)["clipboard"];
      (globalThis as Record<string, unknown>)["ClipboardItem"] = origClipboardItem;
    }
  });

  it("labels both Zoom and Export quality slider thumbs and transparent background swatch", () => {
    const { unmount } = render(<StudioFrameEditorV2 mode="ratio" />);
    expect(screen.getByRole("slider", { name: "Zoom level" })).toBeTruthy();
    expect(screen.getByTestId("v2-bg-transparent").getAttribute("aria-label")).toBe("Transparent background");

    fireEvent.click(screen.getByTestId("v2-format-jpeg"));
    expect(screen.getByRole("slider", { name: "Export quality" })).toBeTruthy();
    unmount();
  });
});
