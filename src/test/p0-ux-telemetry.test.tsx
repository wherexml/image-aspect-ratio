import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/site", () => ({
  site: {
    origin: "https://imageaspectratio.com",
    indexable: true,
    siteName: "Image Aspect Ratio",
  },
}));

import { AspectRatioCalculatorV2 } from "@/components/v2/AspectRatioCalculatorV2";
import { ImageInspectorV2 } from "@/components/v2/ImageInspectorV2";
import { StudioFrameEditorV2 } from "@/components/v2/StudioFrameEditorV2";
import { ANALYTICS_UI_VER, resetUmamiQueueForTest } from "@/lib/tool-analytics";
import { routeTree } from "@/routeTree.gen";

describe("P0 UX improvements: direct homepage dimensions, multi-image export tracking, and mobile shell", () => {
  const originalLocation = window.location;
  const originalImage = globalThis.Image;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  const originalToBlob = HTMLCanvasElement.prototype.toBlob;
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  let umamiTrackMock: ReturnType<typeof vi.fn>;

  function setProductionLocation(url: string) {
    const parsed = new URL(url);
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        href: parsed.href,
        origin: parsed.origin,
        pathname: parsed.pathname,
        search: parsed.search,
        hostname: parsed.hostname,
      } as Location,
    });
  }

  beforeEach(() => {
    resetUmamiQueueForTest();
    sessionStorage.clear();
    localStorage.clear();
    document.documentElement.classList.remove("dark");
    umamiTrackMock = vi.fn();
    setProductionLocation("https://imageaspectratio.com/");
    (window as unknown as Record<string, unknown>)["umami"] = { track: umamiTrackMock };
    (window as unknown as Record<string, unknown>)["gtag"] = vi.fn();
  });

  afterEach(() => {
    resetUmamiQueueForTest();
    sessionStorage.clear();
    localStorage.clear();
    document.documentElement.classList.remove("dark");
    vi.useRealTimers();
    Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
    globalThis.Image = originalImage;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    HTMLCanvasElement.prototype.toBlob = originalToBlob;
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    delete (window as unknown as Record<string, unknown>)["umami"];
    delete (window as unknown as Record<string, unknown>)["gtag"];
  });

  it("lets homepage visitors type width & height directly without uploading a photo and emits calculation telemetry", async () => {
    vi.useFakeTimers();
    render(<ImageInspectorV2 handoffPrefix="" />);

    const widthInput = screen.getByTestId("v2-readout-width") as HTMLInputElement;
    const heightInput = screen.getByTestId("v2-readout-height") as HTMLInputElement;
    expect(widthInput.readOnly).toBe(false);
    expect(heightInput.readOnly).toBe(false);

    fireEvent.input(widthInput, { target: { value: "1920" } });
    fireEvent.input(heightInput, { target: { value: "1080" } });

    expect((screen.getByTestId("v2-inspector-ratio") as HTMLInputElement).value).toBe("16:9");
    expect(screen.getByTestId("v2-inspector-manual-summary").textContent).toContain("2.07 MP");
    expect(screen.getByTestId("v2-inspector-goto-calculator").getAttribute("href")).toBe("/calculator");

    expect(umamiTrackMock).toHaveBeenCalledWith("tool_first_interact", {
      tool: "image",
      calculation_mode: "ratio",
      action_type: "input",
      ui_ver: ANALYTICS_UI_VER,
    });

    await act(async () => {
      vi.advanceTimersByTime(1100);
    });

    expect(umamiTrackMock).toHaveBeenCalledWith("tool_complete", {
      tool: "image",
      task_type: "calculation",
      calculation_mode: "ratio",
      ui_ver: ANALYTICS_UI_VER,
    });

    fireEvent.click(screen.getByTestId("v2-inspector-manual-clear"));
    expect(widthInput.value).toBe("");
    expect(heightInput.value).toBe("");
    expect((screen.getByTestId("v2-inspector-ratio") as HTMLInputElement).value).toBe("");
  });

  it("tracks image_export separately across sequential photos at the same target size while deduping double-clicks on one photo", async () => {
    setProductionLocation("https://imageaspectratio.com/change-image-aspect-ratio");

    class MockImage {
      naturalWidth = 1200;
      naturalHeight = 1600;
      width = 1200;
      height = 1600;
      src = "";
      decode() {
        return Promise.resolve();
      }
    }
    globalThis.Image = MockImage as unknown as typeof Image;
    let urlSeq = 0;
    URL.createObjectURL = vi.fn(() => `blob:mock-export-${++urlSeq}`);
    URL.revokeObjectURL = vi.fn();

    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
      save: vi.fn(),
      restore: vi.fn(),
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      fillStyle: "",
      filter: "",
      imageSmoothingEnabled: true,
      imageSmoothingQuality: "high",
    })) as unknown as typeof HTMLCanvasElement.prototype.getContext;

    HTMLCanvasElement.prototype.toBlob = vi.fn(function (cb, type) {
      cb(new Blob(["png-bytes"], { type: type || "image/png" }));
    });

    const { container } = render(<StudioFrameEditorV2 mode="ratio" />);

    expect(screen.getByTestId("v2-export-dock").contains(screen.getByTestId("v2-download-btn"))).toBe(true);

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const photo1 = new File(["first-photo"], "photo-1.png", { type: "image/png" });
    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [photo1] } });
    });

    await waitFor(() => {
      expect(screen.getByTestId("v2-editor-file-bar")).toBeTruthy();
    });

    // Export photo 1 twice at the same settings -> should record exactly 1 image_export
    await act(async () => {
      fireEvent.click(screen.getByTestId("v2-download-btn"));
    });
    await waitFor(() => {
      const exports = umamiTrackMock.mock.calls.filter(
        ([name, data]) => name === "tool_complete" && data?.task_type === "image_export",
      );
      expect(exports).toHaveLength(1);
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId("v2-download-btn"));
    });
    await waitFor(() => {
      expect(screen.getByTestId("v2-download-btn").textContent).toContain("Download image");
    });
    expect(
      umamiTrackMock.mock.calls.filter(
        ([name, data]) => name === "tool_complete" && data?.task_type === "image_export",
      ),
    ).toHaveLength(1);

    // Replace with photo 2 and export at the exact same target dimensions -> must record a 2nd image_export
    const photo2 = new File(["second-photo-data"], "photo-2.png", { type: "image/png" });
    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [photo2] } });
    });
    await waitFor(() => {
      expect(screen.getByTestId("v2-editor-file-bar").textContent).toContain("photo-2.png");
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId("v2-download-btn"));
    });
    await waitFor(() => {
      const exports = umamiTrackMock.mock.calls.filter(
        ([name, data]) => name === "tool_complete" && data?.task_type === "image_export",
      );
      expect(exports).toHaveLength(2);
    });
  });

  it("renders compact single-button theme toggle (default system) and hides brand text on mobile", async () => {
    const history = createMemoryHistory({ initialEntries: ["/calculator"] });
    const router = createRouter({
      routeTree,
      context: { queryClient: new QueryClient() },
      history,
    });
    await router.load();

    const { container } = render(<RouterProvider router={router} />);

    const themeBtn = await screen.findByTestId("v3-theme-toggle");
    expect(themeBtn.getAttribute("data-theme-pref")).toBe("system");

    const brandSpan = container.querySelector(".v3-header-brand span");
    expect(brandSpan?.className).toContain("sr-only");
    expect(brandSpan?.className).toContain("sm:not-sr-only");

    fireEvent.click(themeBtn);
    expect(themeBtn.getAttribute("data-theme-pref")).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    fireEvent.click(themeBtn);
    expect(themeBtn.getAttribute("data-theme-pref")).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    fireEvent.click(themeBtn);
    expect(themeBtn.getAttribute("data-theme-pref")).toBe("system");
  });

  it("persists AspectRatioCalculatorV2 edits in sessionStorage across reloads and clears on Reset", () => {
    setProductionLocation("https://imageaspectratio.com/calculator");

    const { unmount } = render(<AspectRatioCalculatorV2 variant="all" />);
    const knownInput = screen.getByTestId("v2-calc-known-px") as HTMLInputElement;
    fireEvent.input(knownInput, { target: { value: "1080" } });
    fireEvent.click(screen.getByTestId("v2-calc-preset-9:16"));
    expect(screen.getByTestId("v2-calc-result-summary").textContent).toContain("1,080 × 1,920 px");

    unmount();

    // Simulate reload remount
    render(<AspectRatioCalculatorV2 variant="all" />);
    expect((screen.getByTestId("v2-calc-known-px") as HTMLInputElement).value).toBe("1080");
    expect(screen.getByTestId("v2-calc-result-summary").textContent).toContain("1,080 × 1,920 px");

    fireEvent.click(screen.getByLabelText("Reset"));
    expect((screen.getByTestId("v2-calc-known-px") as HTMLInputElement).value).toBe("1920");
    expect(sessionStorage.getItem("arc-calc-state:all")).toBeNull();
  });
});
