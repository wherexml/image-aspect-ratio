import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createInspectTab, FAILURE_NOTICES } from "../src/popup/inspect-tab";
import type { InspectRecord } from "../src/shared/types";
import { createChromeStub, flush, type ChromeStub } from "./helpers/chrome-stub";

let stub: ChromeStub;

function record(overrides: Partial<InspectRecord> = {}): InspectRecord {
  return {
    kind: "image",
    naturalW: 1600,
    naturalH: 900,
    renderedW: 320,
    renderedH: 180,
    fit: "fill",
    fitState: "exact",
    stretchPct: null,
    visiblePct: null,
    direction: null,
    naturalSource: "file",
    density: null,
    estimate: false,
    dpr: 1,
    ts: 1,
    ...overrides,
  };
}

function buttons(root: HTMLElement): string[] {
  return [...root.querySelectorAll("button")].map((button) => button.textContent ?? "");
}

beforeEach(() => {
  stub = createChromeStub();
  vi.stubGlobal("chrome", stub.chrome);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("context isolation (P0-2)", () => {
  it("shows each window only the record of its own context", async () => {
    stub.session.data.set("arc.lastInspected", record({ naturalW: 1600, naturalH: 900 }));
    stub.session.data.set("arc.lastInspected.private", record({ naturalW: 1082, naturalH: 1350 }));

    const normal = createInspectTab({ onUseInCalculator: () => undefined });
    await normal.refresh();
    expect(normal.element.textContent).toContain("1600 × 900");
    expect(normal.element.textContent).not.toContain("1082");

    stub.chrome.extension.inIncognitoContext = true;
    const privateTab = createInspectTab({ onUseInCalculator: () => undefined });
    await privateTab.refresh();
    expect(privateTab.element.textContent).toContain("1082 × 1350");
    expect(privateTab.element.textContent).not.toContain("1600");
  });
});

describe("launch notices (P1-3, P1-4)", () => {
  it("shows a notice only for the matching, unexpired tab and consumes it", async () => {
    stub.session.data.set("arc.notice.7", {
      reason: "restricted",
      tabId: 7,
      ts: Date.now(),
      expires: Date.now() + 4000,
    });
    const tab = createInspectTab({ onUseInCalculator: () => undefined });
    await tab.refresh();
    expect(tab.element.textContent).toContain(FAILURE_NOTICES.restricted);
    expect(stub.session.data.has("arc.notice.7")).toBe(false);
  });

  it("leaves another tab's live notice alone", async () => {
    const notice = { reason: "restricted", tabId: 99, ts: Date.now(), expires: Date.now() + 4000 };
    stub.session.data.set("arc.notice.99", notice);
    const tab = createInspectTab({ onUseInCalculator: () => undefined });
    await tab.refresh();
    expect(tab.element.textContent).not.toContain(FAILURE_NOTICES.restricted);
    expect(stub.session.data.get("arc.notice.99")).toEqual(notice);
  });

  it("discards an expired notice without showing it", async () => {
    stub.session.data.set("arc.notice.7", { reason: "restricted", tabId: 7, ts: 0, expires: 1 });
    const tab = createInspectTab({ onUseInCalculator: () => undefined });
    await tab.refresh();
    expect(tab.element.textContent).not.toContain(FAILURE_NOTICES.restricted);
    expect(stub.session.data.has("arc.notice.7")).toBe(false);
  });

  it("never duplicates empty state when overlapping refreshes resolve out of order (P1-5)", async () => {
    const resolvers: Array<(value: Record<string, unknown>) => void> = [];
    stub.session.get.mockImplementation((key?: string | string[] | null) => {
      if (key === "arc.lastInspected") {
        return new Promise<Record<string, unknown>>((resolve) => {
          resolvers.push(resolve);
        });
      }
      return Promise.resolve({});
    });
    const tab = createInspectTab({ onUseInCalculator: () => undefined });
    const first = tab.refresh();
    const second = tab.refresh();

    // Resolve the second refresh first, then the stale first refresh.
    while (resolvers.length < 2) await Promise.resolve();
    resolvers[1]?.({});
    await second;
    resolvers[0]?.({});
    await first;

    const empties = [...tab.element.querySelectorAll("p")].filter((p) =>
      p.textContent?.includes("Nothing checked yet"),
    );
    expect(empties).toHaveLength(1);
  });

  it("keeps the popup open and explains a startup failure", async () => {
    const close = vi.spyOn(window, "close").mockImplementation(() => undefined);
    // The inspector never acknowledges: every frame result is undefined.
    stub.chrome.scripting.executeScript.mockImplementation(async () => [
      { frameId: 0, result: undefined },
    ]);
    const tab = createInspectTab({ onUseInCalculator: () => undefined });
    await tab.refresh();
    tab.element.querySelector<HTMLButtonElement>(".btn-brand")?.click();
    await flush();
    await flush();

    expect(close).not.toHaveBeenCalled();
    expect(tab.element.textContent).toContain(FAILURE_NOTICES.error);
  });

  it("closes only after the inspector acknowledged", async () => {
    const close = vi.spyOn(window, "close").mockImplementation(() => undefined);
    const tab = createInspectTab({ onUseInCalculator: () => undefined });
    await tab.refresh();
    tab.element.querySelector<HTMLButtonElement>(".btn-brand")?.click();
    await flush();
    await flush();
    expect(close).toHaveBeenCalledTimes(1);
  });
});

describe("card content (P1-9, P1-10, P1-16)", () => {
  it("presents an SVG viewBox in units with no megapixels, size copy or raster match", async () => {
    stub.session.data.set(
      "arc.lastInspected",
      record({ kind: "svg", naturalW: 24, naturalH: 24, naturalSource: "viewBox" }),
    );
    const tab = createInspectTab({ onUseInCalculator: () => undefined });
    await tab.refresh();
    const text = tab.element.textContent ?? "";
    expect(text).toContain("24 × 24 viewBox units");
    expect(text).not.toContain("MP");
    expect(text).not.toContain("Exact 1:1");
    expect(buttons(tab.element)).not.toContain("24 × 24");
    expect(buttons(tab.element)).not.toContain("Summary");
  });

  it("preserves exact high-precision SVG viewBox ratios in the popup via numeric tokens (P1-9)", async () => {
    stub.session.data.set(
      "arc.lastInspected",
      record({
        kind: "svg",
        naturalW: 1,
        naturalH: 1,
        naturalWText: "1.0000000000000001",
        naturalHText: "1",
        naturalSource: "viewBox",
      }),
    );
    const tab = createInspectTab({ onUseInCalculator: () => undefined });
    await tab.refresh();
    const text = tab.element.textContent ?? "";
    expect(text).toContain("10000000000000001:10000000000000000");
    expect(text).toContain("Landscape");
    expect(text).not.toContain("Square");
  });

  it("labels a video stream and a responsive density", async () => {
    stub.session.data.set(
      "arc.lastInspected",
      record({ kind: "video", naturalW: 1280, naturalH: 720, naturalSource: "stream" }),
    );
    const video = createInspectTab({ onUseInCalculator: () => undefined });
    await video.refresh();
    expect(video.element.textContent).toContain("Current stream");

    stub.session.data.set("arc.lastInspected", record({ density: 1.5 }));
    const responsive = createInspectTab({ onUseInCalculator: () => undefined });
    await responsive.refresh();
    expect(responsive.element.textContent).toContain("served at 1.5x");
  });

  it("hides Use in calculator when the natural size is missing", async () => {
    stub.session.data.set(
      "arc.lastInspected",
      record({ naturalW: null, naturalH: null, naturalSource: "none", fitState: "unknown" }),
    );
    const tab = createInspectTab({ onUseInCalculator: () => undefined });
    await tab.refresh();
    expect(buttons(tab.element)).not.toContain("Use in calculator");
  });
});
