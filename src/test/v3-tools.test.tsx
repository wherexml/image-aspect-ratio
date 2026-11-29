// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StudioFrameEditorV2 } from "@/components/v2/StudioFrameEditorV2";
import { V3Editorial, buildV3RouteHead } from "@/components/v3/V3Editorial";
import { ImagePaddingEditorV3 } from "@/components/v3/tools/ImagePaddingEditorV3";
import { InstagramGridSplitterV3 } from "@/components/v3/tools/InstagramGridSplitterV3";
import { OgSafeZonePreviewerV3 } from "@/components/v3/tools/OgSafeZonePreviewerV3";
import { RoundCornersEditorV3 } from "@/components/v3/tools/RoundCornersEditorV3";
import { SafeZoneCheckerV3 } from "@/components/v3/tools/SafeZoneCheckerV3";
import { SITE_LABELS, SITE_PAGES, V3_NEW_CANONICAL_PAGES, V3_PREVIEW_PAGES, sitemapXml } from "@/lib/site";
import { buildStoreZip, buildStoreZipBytes } from "@/lib/zip-store";
import server from "@/server";

describe("V3 Page-1 Image & Creator Tool Suite", () => {
  it("builds valid PKZIP store archives with local, central, and EOCD signatures", () => {
    const encoder = new TextEncoder();
    const entries = [
      { name: "slide-01.txt", bytes: encoder.encode("Slide 1 payload") },
      { name: "slide-02.txt", bytes: encoder.encode("Slide 2 payload") },
    ];
    const buf = buildStoreZipBytes(entries);
    const zipBlob = buildStoreZip(entries);
    expect(zipBlob.type).toBe("application/zip");
    expect(zipBlob.size).toBe(buf.byteLength);
    const view = new DataView(buf.buffer);
    // Local file header PK\x03\x04
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    // End of central directory PK\x05\x06 at last 22 bytes
    expect(view.getUint32(buf.length - 22, true)).toBe(0x06054b50);
    expect(view.getUint16(buf.length - 12, true)).toBe(2);
  });

  it("renders SafeZoneCheckerV3, InstagramGridSplitterV3, ImagePaddingEditorV3, RoundCornersEditorV3, OgSafeZonePreviewerV3, and Instagram Fit mode cleanly", async () => {
    const { unmount: u1, container: c1 } = render(<SafeZoneCheckerV3 />);
    expect(screen.getByTestId("safe-zone-checker")).toBeInTheDocument();
    expect(screen.getByTestId("safe-platform-reels")).toHaveAttribute("aria-pressed", "true");
    expect(
      c1.querySelector(".v2-stage-card")!.compareDocumentPosition(c1.querySelector(".v2-panel")!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    u1();

    const { unmount: u2, container: c2 } = render(<InstagramGridSplitterV3 />);
    expect(screen.getByTestId("ig-grid-splitter")).toBeInTheDocument();
    expect(screen.getByText("3240 × 1350 px")).toBeInTheDocument();
    expect(
      c2.querySelector(".v2-stage-card")!.compareDocumentPosition(c2.querySelector(".v2-panel")!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    u2();

    const { unmount: u3, container: c3 } = render(<ImagePaddingEditorV3 />);
    expect(screen.getByTestId("padding-editor")).toBeInTheDocument();
    expect(screen.getByTestId("pad-fill-white")).toHaveAttribute("aria-pressed", "true");
    expect(
      c3.querySelector(".v2-stage-card")!.compareDocumentPosition(c3.querySelector(".v2-panel")!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    u3();

    const { unmount: u4, container: c4 } = render(<RoundCornersEditorV3 />);
    expect(screen.getByTestId("round-corners-editor")).toBeInTheDocument();
    expect(
      c4.querySelector(".v2-stage-card")!.compareDocumentPosition(c4.querySelector(".v2-panel")!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    u4();

    // Verify source does not apply Tailwind border-radius utility classes to the round-corners or padding preview canvases
    const roundSrc = readFileSync(
      resolve(process.cwd(), "src/components/v3/tools/RoundCornersEditorV3.tsx"),
      "utf8",
    );
    const padSrc = readFileSync(
      resolve(process.cwd(), "src/components/v3/tools/ImagePaddingEditorV3.tsx"),
      "utf8",
    );
    expect(roundSrc).not.toMatch(/data-testid="round-corners-canvas"[^>]*rounded-|className="[^"]*rounded-[^"]*"[^>]*data-testid="round-corners-canvas"/);
    expect(padSrc).not.toMatch(/data-testid="padding-canvas"[^>]*rounded-|className="[^"]*rounded-[^"]*"[^>]*data-testid="padding-canvas"/);

    const { unmount: u5, container: c5 } = render(<OgSafeZonePreviewerV3 />);
    expect(screen.getByTestId("og-safe-zone-previewer")).toBeInTheDocument();
    expect(
      c5.querySelector(".v2-stage-card")!.compareDocumentPosition(c5.querySelector(".v2-panel")!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    u5();

    const { container: c6, unmount: u6 } = render(
      <StudioFrameEditorV2 mode="ratio" initialRatioId="4:5" initialWidth={1080} initialBackdropMode="blur" />,
    );
    await act(async () => {
      await new Promise(r => setTimeout(r, 0));
    });
    expect(c6.textContent).toContain("4:5");
    expect(c6.textContent).toContain("1350");
    u6();
  });

  it("keeps sitemap.xml free of /v3 preview URLs, uses Screenshot Beautifier label, and emits canonical + OG + BreadcrumbList JSON-LD", () => {
    expect(SITE_LABELS["/screenshot-beautifier"]).toBe("Screenshot Beautifier");
    expect(SITE_PAGES.length).toBe(28);
    expect(SITE_PAGES.some(p => p.startsWith("/v3") || p.startsWith("/v2"))).toBe(false);
    expect(V3_NEW_CANONICAL_PAGES.every(p => SITE_PAGES.includes(p))).toBe(true);
    const xml = sitemapXml({ origin: "https://imageaspectratio.com", indexable: true });
    expect(xml).not.toContain("/v3");
    expect(xml).not.toContain("/v2");
    for (const p of V3_NEW_CANONICAL_PAGES) {
      expect(xml).toContain(`https://imageaspectratio.com${p}`);
    }

    const previewHead = buildV3RouteHead({
      title: "TikTok, Reels & Shorts Safe Zone Checker Online (1080×1920)",
      description:
        "Preview 1080×1920 vertical covers against TikTok, Instagram Reels, and YouTube Shorts UI overlays. Download a free transparent PNG safe-zone guide.",
      canonicalPath: "/safe-zone-checker",
      appName: "TikTok, Reels & Shorts Safe Zone Checker",
      howToTitle: "How to Check TikTok, Reels & Shorts Safe Zones Online",
      steps: [{ title: "Select platform", description: "Choose TikTok, Reels, or Shorts." }],
      faqs: [{ question: "Is it free?", answer: "Yes." }],
      siteConfig: { origin: "https://imageaspectratio.com", indexable: true },
    });

    expect(previewHead.links).toEqual([
      { rel: "canonical", href: "https://imageaspectratio.com/safe-zone-checker" },
    ]);
    expect(previewHead.meta.find(m => "name" in m && m.name === "robots")).toEqual({
      name: "robots",
      content: "noindex, nofollow",
    });
    expect(previewHead.meta.find(m => "property" in m && m.property === "og:image:width")).toEqual({
      property: "og:image:width",
      content: "1200",
    });
    expect(previewHead.meta.find(m => "property" in m && m.property === "og:image:height")).toEqual(
      {
        property: "og:image:height",
        content: "630",
      },
    );
    expect(previewHead.meta.find(m => "name" in m && m.name === "twitter:card")).toEqual({
      name: "twitter:card",
      content: "summary_large_image",
    });

    const jsonLd = JSON.parse(previewHead.scripts[0]!.children) as {
      "@graph": Array<Record<string, unknown>>;
    };
    const types = jsonLd["@graph"].map(node => node["@type"]);
    expect(types).toEqual(["WebSite", "WebApplication", "WebPage", "BreadcrumbList", "HowTo", "FAQPage"]);
    const webApp = jsonLd["@graph"].find(node => node["@type"] === "WebApplication")!;
    expect(webApp["@id"]).toBe("https://imageaspectratio.com/safe-zone-checker#app");
    expect(webApp["url"]).toBe("https://imageaspectratio.com/safe-zone-checker");
    const breadcrumb = jsonLd["@graph"].find(node => node["@type"] === "BreadcrumbList")!;
    expect(breadcrumb["@id"]).toBe("https://imageaspectratio.com/safe-zone-checker#breadcrumb");

    const promotedHead = buildV3RouteHead({
      title: "TikTok, Reels & Shorts Safe Zone Checker Online (1080×1920)",
      description:
        "Preview 1080×1920 vertical covers against TikTok, Instagram Reels, and YouTube Shorts UI overlays. Download a free transparent PNG safe-zone guide.",
      canonicalPath: "/safe-zone-checker",
      appName: "TikTok, Reels & Shorts Safe Zone Checker",
      howToTitle: "How to Check TikTok, Reels & Shorts Safe Zones Online",
      steps: [{ title: "Select platform", description: "Choose TikTok, Reels, or Shorts." }],
      faqs: [{ question: "Is it free?", answer: "Yes." }],
      forceNoindex: false,
      siteConfig: { origin: "https://imageaspectratio.com", indexable: true },
    });
    expect(promotedHead.meta.find(m => "name" in m && m.name === "robots")).toEqual({
      name: "robots",
      content: "index, follow",
    });
  });

  it("enforces Ahrefs golden-zone title (48-60c) & description (135-160c), zero legacy alias links, and descriptive visualGuide alt text", () => {
    expect(V3_PREVIEW_PAGES).toContain("/v3/video-aspect-ratio");
    expect(V3_PREVIEW_PAGES).not.toContain("/v3/pixelate-image");
    expect(V3_PREVIEW_PAGES).not.toContain("/v3/image-aspect-ratio");

    const v3ShellSrc = readFileSync(
      resolve(process.cwd(), "src/components/v3/V3PageShell.tsx"),
      "utf8",
    );
    expect(v3ShellSrc).not.toContain("hint:");
    const ratioMatches = [...v3ShellSrc.matchAll(/ratio:\s*"([^"]+)"/g)].map(m => m[1]);
    expect(ratioMatches.length).toBeGreaterThanOrEqual(9);
    for (const r of ratioMatches) {
      expect(r, `Social Media menu ratio "${r}" must be pure X:Y`).toMatch(/^\d+(?:\.\d+)?:\d+$/);
    }

    const promotedV3Files = [
      "index.tsx",
      "make-image-square.tsx",
      "change-image-aspect-ratio.tsx",
      "add-padding-to-image.tsx",
      "fit-photo-to-instagram.tsx",
      "round-corners-image.tsx",
      "instagram-grid-splitter.tsx",
      "safe-zone-checker.tsx",
      "og-image-safe-zone.tsx",
      "screenshot-beautifier.tsx",
      "blur-screenshot.tsx",
      "annotate-screenshot.tsx",
      "calculator.tsx",
      "video-aspect-ratio.tsx",
    ];
    const routesDir = resolve(process.cwd(), "src/routes");
    for (const file of promotedV3Files) {
      const src = readFileSync(resolve(routesDir, file), "utf8");
      const titleMatch = src.match(/const PAGE_TITLE\s*=\s*"([^"]+)"/);
      const descMatch = src.match(/const DESCRIPTION\s*=\s*\n?\s*"([^"]+)"/);
      expect(titleMatch, `${file} PAGE_TITLE`).not.toBeNull();
      expect(descMatch, `${file} DESCRIPTION`).not.toBeNull();
      const titleLen = titleMatch![1]!.length;
      const descLen = descMatch![1]!.length;
      expect(titleLen, `${file} title length (${titleLen})`).toBeGreaterThanOrEqual(48);
      expect(titleLen, `${file} title length (${titleLen})`).toBeLessThanOrEqual(60);
      expect(descLen, `${file} desc length (${descLen})`).toBeGreaterThanOrEqual(135);
      expect(descLen, `${file} desc length (${descLen})`).toBeLessThanOrEqual(160);
      expect(src).toContain("forceNoindex: false");
      expect(src).not.toContain("compareV2To=");
      expect(src).not.toContain('to: "/v3');
      expect(src).not.toContain('to="/v3');
    }

    const v3Dir = resolve(process.cwd(), "src/routes/v3");
    for (const file of readdirSync(v3Dir).filter(f => f.endsWith(".tsx"))) {
      const src = readFileSync(resolve(v3Dir, file), "utf8");
      expect(src, `/v3/${file} should be a 308 redirect stub`).toContain("statusCode: 308");
    }

    const { unmount } = render(
      <V3Editorial
        overview={{ heading: "Overview H2", lead: "Lead copy" }}
        visualGuide={{
          heading: "Before vs After",
          src: "/previews/screenshot-beautifier-workflow.webp",
          width: 1120,
          height: 500,
          alt: "Detailed before and after screenshot framing comparison",
          caption: "Caption note",
        }}
        shortcuts={{
          heading: "Studio Shortcuts",
          items: [
            { keys: ["B"], action: "Gaussian blur" },
            { keys: ["M"], action: "Mosaic" },
          ],
        }}
        howTo={{
          heading: "How to Use",
          steps: [{ title: "Step 1", description: "Paste image" }],
        }}
        features={{
          heading: "Features",
          items: [{ title: "Fast", description: "Client-side" }],
        }}
        faq={{ items: [{ question: "Q?", answer: "A." }] }}
        relatedTools={{ items: [] }}
      />,
    );
    const guideImg = screen.getByAltText("Detailed before and after screenshot framing comparison");
    expect(guideImg).toHaveAttribute("src", "/previews/screenshot-beautifier-workflow.webp");
    expect(screen.getByText("Gaussian blur")).toBeInTheDocument();
    unmount();
  });

  it("answers 308 permanent redirects with Location preservation on promoted /v3/*, consolidated, and trailing-slash URLs", async () => {
    const r1 = await server.fetch(
      new Request("https://imageaspectratio.com/v3/pixelate-image?utm_source=qa"),
      {},
      {},
    );
    expect(r1.status).toBe(308);
    expect(r1.headers.get("Location")).toBe("/blur-screenshot?utm_source=qa");

    const r2 = await server.fetch(
      new Request("https://imageaspectratio.com/v3/image-aspect-ratio?ref=nav"),
      {},
      {},
    );
    expect(r2.status).toBe(308);
    expect(r2.headers.get("Location")).toBe("/?ref=nav");

    const r3 = await server.fetch(
      new Request("https://imageaspectratio.com/v3/safe-zone-checker/?a=1"),
      {},
      {},
    );
    expect(r3.status).toBe(308);
    expect(r3.headers.get("Location")).toBe("/safe-zone-checker?a=1");

    const r4 = await server.fetch(
      new Request("https://imageaspectratio.com/pixelate-image"),
      {},
      {},
    );
    expect(r4.status).toBe(308);
    expect(r4.headers.get("Location")).toBe("/blur-screenshot");

    const r5 = await server.fetch(
      new Request("https://imageaspectratio.com/safe-zone-checker/?x=2"),
      {},
      {},
    );
    expect(r5.status).toBe(308);
    expect(r5.headers.get("Location")).toBe("/safe-zone-checker?x=2");
  });
});

describe("Iteration 6 Spec 1 hygiene fixes", () => {
  it("drops irreversible and per-corner claims from route copy", () => {
    const blurSrc = readFileSync(resolve(process.cwd(), "src/routes/blur-screenshot.tsx"), "utf8");
    const roundSrc = readFileSync(resolve(process.cwd(), "src/routes/round-corners-image.tsx"), "utf8");
    expect(blurSrc).not.toMatch(/irreversible/i);
    expect(blurSrc).not.toMatch(/depix|unredacter/i);
    expect(blurSrc).toContain("Filled Solid Block (F)");
    expect(roundSrc).not.toMatch(/per-corner/i);
  });

  type BlobMode = "auto" | "manual" | "null";
  const state = { srcW: 1200, srcH: 900 };
  let blobMode: BlobMode = "auto";
  let pendingBlobs: Array<() => void> = [];
  let contextCanvases: HTMLCanvasElement[] = [];
  let encodedBlobs = new WeakSet<Blob>();
  let sliceUrls: string[] = [];
  let revokedUrls = new Set<string>();
  let anchorDownloads: string[] = [];
  const restorers: Array<() => void> = [];

  beforeEach(() => {
    state.srcW = 1200;
    state.srcH = 900;
    blobMode = "auto";
    pendingBlobs = [];
    contextCanvases = [];
    encodedBlobs = new WeakSet<Blob>();
    sliceUrls = [];
    revokedUrls = new Set<string>();
    anchorDownloads = [];

    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const origToBlob = HTMLCanvasElement.prototype.toBlob;
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    const origDecode = HTMLImageElement.prototype.decode;
    const origSecure = Object.getOwnPropertyDescriptor(window, "isSecureContext");
    const origClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    const origClipboardItem = (globalThis as Record<string, unknown>)["ClipboardItem"];

    HTMLCanvasElement.prototype.getContext = vi.fn(function (this: HTMLCanvasElement) {
      contextCanvases.push(this);
      const store: Record<string | symbol, unknown> = {};
      return new Proxy(store, {
        get(target, key) {
          if (key in target) return target[key];
          if (key === "measureText") return () => ({ width: 10 });
          if (key === "createLinearGradient") return () => ({ addColorStop: () => {} });
          return () => {};
        },
        set(target, key, value) {
          target[key] = value;
          return true;
        },
      }) as unknown as CanvasRenderingContext2D;
    }) as unknown as typeof HTMLCanvasElement.prototype.getContext;

    HTMLCanvasElement.prototype.toBlob = function (callback: BlobCallback, type?: string) {
      const make = () => {
        const blob = new Blob([new Uint8Array(16)], { type: type ?? "image/png" });
        Object.defineProperty(blob, "arrayBuffer", { value: async () => new ArrayBuffer(16) });
        encodedBlobs.add(blob);
        return blob;
      };
      if (blobMode === "null") {
        setTimeout(() => callback(null), 0);
      } else if (blobMode === "manual") {
        pendingBlobs.push(() => callback(make()));
      } else {
        setTimeout(() => callback(make()), 0);
      }
    };

    let seq = 0;
    URL.createObjectURL = vi.fn((obj: Blob | MediaSource) => {
      const url = `blob:spec1-${++seq}`;
      if (obj instanceof Blob && encodedBlobs.has(obj)) sliceUrls.push(url);
      return url;
    }) as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn((url: string) => {
      revokedUrls.add(url);
    });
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

    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        anchorDownloads.push(this.download);
      });

    restorers.push(() => {
      clickSpy.mockRestore();
      HTMLCanvasElement.prototype.getContext = origGetContext;
      HTMLCanvasElement.prototype.toBlob = origToBlob;
      URL.createObjectURL = origCreateObjectURL;
      // Downloads may schedule a delayed revoke; keep a harmless function.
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
    cleanup();
    for (const restore of restorers.splice(0)) restore();
  });

  const tick = (ms = 0) =>
    act(async () => {
      await new Promise(r => setTimeout(r, ms));
    });

  const releaseNextBlob = () =>
    act(async () => {
      pendingBlobs.shift()?.();
      await new Promise(r => setTimeout(r, 0));
    });

  const zipDownloads = () => anchorDownloads.filter(name => name.endsWith(".zip"));

  async function loadImage(container: HTMLElement, inputLabel: string, canvasTestId: string) {
    const input = container.querySelector(`input[aria-label="${inputLabel}"]`);
    if (!(input instanceof HTMLInputElement)) throw new Error("file input missing");
    const file = new File([new Uint8Array([137, 80, 78, 71])], "photo.png", { type: "image/png" });
    fireEvent.change(input, { target: { files: [file] } });
    const canvas = await screen.findByTestId(canvasTestId);
    await tick();
    return canvas as HTMLCanvasElement;
  }

  const ROUND_INPUT = "Upload image to round corners or circle crop";
  const IG_INPUT = "Upload panoramic or grid image";
  const ENCODE_ERROR = "Could not encode the tiles. Try JPG or fewer tiles.";

  it(
    "RoundCornersEditorV3: Copy does not repaint the preview canvas, but control changes do",
    async () => {
      const { container, unmount } = render(<RoundCornersEditorV3 />);
      const canvas = await loadImage(container, ROUND_INPUT, "round-corners-canvas");
      const previewDraws = () => contextCanvases.filter(c => c === canvas).length;
      const afterLoad = previewDraws();
      expect(afterLoad).toBeGreaterThanOrEqual(1);
      const totalBeforeCopy = contextCanvases.length;

      fireEvent.click(await screen.findByRole("button", { name: /Copy PNG/ }));
      await screen.findByText("Copied");
      await tick();
      // The export path draws on an offscreen canvas; the preview canvas is untouched.
      expect(contextCanvases.length).toBeGreaterThan(totalBeforeCopy);
      expect(previewDraws()).toBe(afterLoad);

      await waitFor(() => expect(screen.getByText("Copy PNG")).toBeInTheDocument(), { timeout: 3000 });
      await tick();
      expect(previewDraws()).toBe(afterLoad);

      fireEvent.click(screen.getByText("32 px"));
      await tick();
      expect(previewDraws()).toBeGreaterThan(afterLoad);
      unmount();
    },
    10000,
  );

  it(
    "RoundCornersEditorV3: repeated Copy keeps Copied past the first timer and unmount clears the timer",
    async () => {
      const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout");
      const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
      const errorSpy = vi.spyOn(console, "error");
      const copyTimers = () =>
        setTimeoutSpy.mock.calls.flatMap((call, i) =>
          (call as unknown[])[1] === 1800 ? [setTimeoutSpy.mock.results[i]!.value as unknown] : [],
        );
      try {
        const { container, unmount } = render(<RoundCornersEditorV3 />);
        await loadImage(container, ROUND_INPUT, "round-corners-canvas");

        fireEvent.click(await screen.findByRole("button", { name: /Copy PNG/ }));
        await screen.findByText("Copied");
        await tick(1100);
        expect(screen.getByText("Copied")).toBeInTheDocument();
        const firstTimer = copyTimers().at(-1);
        expect(firstTimer).toBeDefined();

        fireEvent.click(screen.getByRole("button", { name: /Copied/ }));
        await tick(1000);
        // 2100 ms after the first click and 1000 ms after the second: the first timer was cleared.
        expect(clearTimeoutSpy.mock.calls.some(call => call[0] === firstTimer)).toBe(true);
        expect(screen.getByText("Copied")).toBeInTheDocument();
        await waitFor(() => expect(screen.getByText("Copy PNG")).toBeInTheDocument(), {
          timeout: 2000,
        });

        fireEvent.click(screen.getByRole("button", { name: /Copy PNG/ }));
        await screen.findByText("Copied");
        const pendingTimer = copyTimers().at(-1);
        expect(pendingTimer).toBeDefined();
        expect(pendingTimer).not.toBe(firstTimer);

        unmount();
        expect(clearTimeoutSpy.mock.calls.some(call => call[0] === pendingTimer)).toBe(true);
        const errorsAtUnmount = errorSpy.mock.calls.length;
        await tick(1900);
        expect(errorSpy.mock.calls.length).toBe(errorsAtUnmount);
      } finally {
        setTimeoutSpy.mockRestore();
        clearTimeoutSpy.mockRestore();
        errorSpy.mockRestore();
      }
    },
    15000,
  );

  it("InstagramGridSplitterV3: switching 3×3 grid to Carousel mid-slice discards the run", async () => {
    state.srcW = 3240;
    state.srcH = 1350;
    const { container, unmount } = render(<InstagramGridSplitterV3 />);
    await loadImage(container, IG_INPUT, "ig-splitter-canvas");

    fireEvent.click(screen.getByText("3:4 Profile Grid"));
    await tick();
    fireEvent.click(screen.getByTestId("ig-grid-3x3"));
    await tick();
    expect(screen.getByTestId("ig-slice-btn").textContent).toContain("Slice into 9 Individual Tiles");

    blobMode = "manual";
    fireEvent.click(screen.getByTestId("ig-download-zip"));
    await tick();
    expect(pendingBlobs.length).toBe(1);
    expect(screen.getByTestId("ig-slice-btn")).toHaveAttribute("aria-disabled", "true");

    await releaseNextBlob();
    expect(sliceUrls.length).toBe(1);
    expect(pendingBlobs.length).toBe(1);

    fireEvent.click(screen.getByText("Seamless Carousel"));
    await tick();
    await releaseNextBlob();
    await tick();

    expect(pendingBlobs.length).toBe(0);
    expect(screen.queryByTestId("ig-sliced-tiles")).toBeNull();
    const sliceBtn = screen.getByTestId("ig-slice-btn");
    expect(sliceBtn).not.toHaveAttribute("aria-disabled", "true");
    expect(sliceBtn.textContent).toContain("Slice into 3 Individual Tiles");
    expect(zipDownloads()).toEqual([]);
    expect(sliceUrls.every(u => revokedUrls.has(u))).toBe(true);
    unmount();
  });

  it("InstagramGridSplitterV3: unmounting mid-slice revokes every object URL of the aborted run", async () => {
    state.srcW = 3240;
    state.srcH = 1350;
    const { container, unmount } = render(<InstagramGridSplitterV3 />);
    await loadImage(container, IG_INPUT, "ig-splitter-canvas");

    blobMode = "manual";
    fireEvent.click(screen.getByTestId("ig-slice-btn"));
    await tick();
    await releaseNextBlob();
    expect(sliceUrls.length).toBe(1);

    unmount();
    while (pendingBlobs.length > 0) await releaseNextBlob();
    await tick();

    expect(sliceUrls.length).toBe(1);
    expect(sliceUrls.filter(u => revokedUrls.has(u)).length).toBe(sliceUrls.length);
    expect(zipDownloads()).toEqual([]);
  });

  it("InstagramGridSplitterV3: a failed tile encode shows an error and never downloads a partial ZIP", async () => {
    state.srcW = 3240;
    state.srcH = 1350;
    const { container, unmount } = render(<InstagramGridSplitterV3 />);
    await loadImage(container, IG_INPUT, "ig-splitter-canvas");

    blobMode = "null";
    fireEvent.click(screen.getByTestId("ig-download-zip"));
    expect(await screen.findByText(ENCODE_ERROR)).toHaveAttribute("role", "alert");
    await tick();

    expect(zipDownloads()).toEqual([]);
    expect(screen.queryByTestId("ig-sliced-tiles")).toBeNull();
    expect(sliceUrls).toEqual([]);
    expect(screen.getByTestId("ig-slice-btn")).not.toHaveAttribute("aria-disabled", "true");
    unmount();
  });

  it("InstagramGridSplitterV3: tile thumbnails use the tile spec aspect ratio inline", async () => {
    state.srcW = 3240;
    state.srcH = 1350;
    const { container, unmount } = render(<InstagramGridSplitterV3 />);
    await loadImage(container, IG_INPUT, "ig-splitter-canvas");

    fireEvent.click(screen.getByText("3:4 Profile Grid"));
    await tick();
    fireEvent.click(screen.getByTestId("ig-slice-btn"));
    const grid34 = await screen.findByTestId("ig-sliced-tiles");
    const thumbs34 = Array.from(grid34.querySelectorAll("img"));
    expect(thumbs34.length).toBe(9);
    for (const img of thumbs34) {
      expect(img.className).toBe("aspect-[4/5] w-full object-cover");
      expect(img.style.aspectRatio).toBe("1080 / 1440");
    }

    // Positive control: with healthy tiles the ZIP downloads exactly once.
    fireEvent.click(screen.getByTestId("ig-download-zip"));
    await waitFor(() => expect(zipDownloads()).toEqual(["instagram-3x4-grid-3x3.zip"]));

    fireEvent.click(screen.getByText("1:1 Legacy"));
    await tick();
    expect(screen.queryByTestId("ig-sliced-tiles")).toBeNull();
    fireEvent.click(screen.getByTestId("ig-slice-btn"));
    const grid11 = await screen.findByTestId("ig-sliced-tiles");
    const thumbs11 = Array.from(grid11.querySelectorAll("img"));
    expect(thumbs11.length).toBe(9);
    for (const img of thumbs11) {
      expect(img.className).toBe("aspect-[4/5] w-full object-cover");
      expect(img.style.aspectRatio).toBe("1080 / 1080");
    }
    expect(screen.queryByText(ENCODE_ERROR)).toBeNull();
    unmount();
  });
});
