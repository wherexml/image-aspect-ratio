import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/site", () => ({
  site: {
    origin: "https://imageaspectratio.com",
    indexable: true,
    siteName: "Image Aspect Ratio",
  },
  SITE_PAGES: [
    "/", "/calculator", "/16-9-aspect-ratio-calculator", "/make-image-square",
    "/change-image-aspect-ratio", "/add-padding-to-image", "/round-corners-image",
    "/screenshot-beautifier", "/annotate-screenshot", "/blur-screenshot",
    "/social-media", "/video-aspect-ratio", "/ultrawide-aspect-ratio-calculator",
    "/fit-photo-to-instagram", "/instagram-grid-splitter", "/safe-zone-checker",
    "/og-image-safe-zone", "/what-is-aspect-ratio", "/exact-fractions-vs-rounded-pixels",
    "/tiktok-aspect-ratio", "/youtube-aspect-ratio", "/instagram-reel-aspect-ratio",
    "/instagram-story-aspect-ratio", "/youtube-shorts-aspect-ratio",
    "/about", "/contact", "/privacy", "/terms",
  ] as const,
  ALL_CANONICAL_LABELS: { "/": "Image Aspect Ratio" },
  canonicalUrl: (path: string) => `https://imageaspectratio.com${path}`,
  isSocialDetail: () => false,
  robotsDirective: () => "index, follow",
  sitemapXml: () => "https://imageaspectratio.com/video-aspect-ratio",
}));

import { ImageInspectorV2 } from "@/components/v2/ImageInspectorV2";
import { StudioFrameEditorV2 } from "@/components/v2/StudioFrameEditorV2";
import { ANALYTICS_UI_VER, resetUmamiQueueForTest } from "@/lib/tool-analytics";
import { consumeV2PendingImage, consumeV2PendingRatioPreset, setV2PendingImageWithPreset } from "@/lib/v2-image-handoff";
import { SITE_PAGES, sitemapXml } from "@/lib/site";
import { imageInspectorHead } from "@/routes/index";

describe("near-ratio inspector handoff, editor quick-fix, and frozen SEO contracts", () => {
  const originalImage = globalThis.Image;
  const originalCreateObjectUrl = URL.createObjectURL;
  const originalRevokeObjectUrl = URL.revokeObjectURL;
  let umamiTrackMock: ReturnType<typeof vi.fn>;

  function mockImageDimensions(width: number, height: number) {
    class MockImage {
      naturalWidth = width;
      naturalHeight = height;
      width = width;
      height = height;
      src = "";
      decode() {
        return Promise.resolve();
      }
    }
    globalThis.Image = MockImage as unknown as typeof Image;
  }

  beforeEach(() => {
    resetUmamiQueueForTest();
    umamiTrackMock = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: new URL("https://imageaspectratio.com/change-image-aspect-ratio"),
    });
    (window as unknown as Record<string, unknown>)["umami"] = { track: umamiTrackMock };
    (window as unknown as Record<string, unknown>)["gtag"] = vi.fn();
    URL.createObjectURL = vi.fn(() => "blob:mock-near-ratio");
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    resetUmamiQueueForTest();
    consumeV2PendingImage();
    consumeV2PendingRatioPreset();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: new URL("http://localhost:3000/"),
    });
    globalThis.Image = originalImage;
    URL.createObjectURL = originalCreateObjectUrl;
    URL.revokeObjectURL = originalRevokeObjectUrl;
    delete (window as unknown as Record<string, unknown>)["umami"];
    delete (window as unknown as Record<string, unknown>)["gtag"];
  });

  it("shows Crop & export handoff on ImageInspectorV2 for 1200x801 and passes preset into StudioFrameEditorV2", async () => {
    mockImageDimensions(1200, 801);
    const onNavigate = vi.fn();

    render(<ImageInspectorV2 onNavigate={onNavigate} handoffPrefix="" />);

    const file = new File(["mock"], "photo-1200x801.png", { type: "image/png" });
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [file] } });
    });

    await waitFor(() => {
      expect(screen.getByTestId("inspector-near-match").textContent).toContain("Crop to 1200 × 800 px");
    });

    const fixBtn = screen.getByTestId("inspector-near-fix");
    expect(fixBtn.textContent).toContain("Crop & export");

    fireEvent.click(fixBtn);
    expect(onNavigate).toHaveBeenCalledWith("/v2/change-image-aspect-ratio");

    render(<StudioFrameEditorV2 mode="ratio" />);

    await waitFor(() => {
      expect(screen.getByTestId("v2-size-summary").textContent).toContain("1200 × 800 px");
    });
    expect(screen.getByTestId("v2-ratio-3:2").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("v2-ratio-3:2").hasAttribute("data-checked")).toBe(true);
    expect(screen.getByTestId("v2-ratio-16:9").hasAttribute("data-checked")).toBe(false);
    expect(screen.getByTestId("v2-framing-fill").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("v2-editor-near-applied").textContent).toContain("Exact size applied");
    expect(screen.queryByTestId("v2-editor-apply-near")).toBeNull();
  });

  it("shows in-editor near-match banner for 1080x1349 and applies Pad to 1080x1350 on click", async () => {
    mockImageDimensions(1080, 1349);
    const file = new File(["mock"], "portrait-1080x1349.png", { type: "image/png" });
    setV2PendingImageWithPreset(file, null);

    render(<StudioFrameEditorV2 mode="ratio" />);

    await waitFor(() => {
      expect(screen.getByTestId("v2-editor-near-match").textContent).toContain("Pad to 1080 × 1350 px");
    });
    expect(screen.getByTestId("v2-editor-apply-near")).toBeTruthy();

    fireEvent.click(screen.getByTestId("v2-editor-apply-near"));

    await waitFor(() => {
      expect(screen.getByTestId("v2-size-summary").textContent).toContain("1080 × 1350 px");
    });
    expect(screen.getByTestId("v2-ratio-4:5").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("v2-framing-fit").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("v2-editor-near-applied").textContent).toContain("Exact size applied");
    expect(screen.queryByTestId("v2-editor-apply-near")).toBeNull();
    expect(umamiTrackMock).toHaveBeenCalledWith(
      "preset_select",
      expect.objectContaining({
        tool: "change_ratio",
        preset: "near_fix",
        ui_ver: ANALYTICS_UI_VER,
      }),
    );
  });

  it("keeps the 28-page sitemap count and frozen homepage title intact", async () => {
    const actualSite = await vi.importActual<typeof import("@/lib/site")>("@/lib/site");
    expect(actualSite.SITE_PAGES).toHaveLength(28);
    expect(actualSite.SITE_PAGES).toContain("/video-aspect-ratio");
    const head = imageInspectorHead();
    const titleMeta = head.meta.find(m => "title" in m) as { title?: string } | undefined;
    expect(titleMeta?.title).toBe("Image Aspect Ratio Calculator — Photo Dimensions & 300 DPI");
    const xml = actualSite.sitemapXml({ origin: "https://imageaspectratio.com", indexable: true });
    expect(xml).toContain("https://imageaspectratio.com/video-aspect-ratio");
  });
});
