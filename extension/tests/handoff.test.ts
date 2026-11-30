import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bytesToBase64,
  clearPendingHandoff,
  cropVisibleFallback,
  deliverHandoffToPage,
  handleHandoffFromPopup,
  handleHandoffOpen,
  maybeDeliverOnTabUpdated,
  resetHandoffStateForTests,
  validateCapturedImage,
  validateHandoffFromPopupMessage,
  validateHandoffOpenMessage,
} from "../src/background/handoff";
import { buildSafeFilename } from "../src/content/capture";
import type { MediaFacts } from "../src/shared/types";
import { createChromeStub, type ChromeStub } from "./helpers/chrome-stub";

const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

let stub: ChromeStub;

beforeEach(() => {
  stub = createChromeStub();
  const tabsMock = stub.chrome.tabs as Record<string, unknown>;
  tabsMock["create"] = vi.fn(async (props: { url?: string; windowId?: number }) => ({
    id: 42,
    windowId: props.windowId ?? 1,
    active: true,
    incognito: false,
    url: props.url,
    status: "loading",
  }));
  vi.stubGlobal("chrome", stub.chrome);
  resetHandoffStateForTests();
});

afterEach(() => {
  resetHandoffStateForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("handoff validation and privacy guards", () => {
  it("generates privacy-safe filenames with dimensions only", () => {
    const facts: MediaFacts = {
      kind: "image",
      natural: { w: 1600, h: 900 },
      naturalSource: "file",
      box: { w: 320, h: 180 },
      fit: "fill",
      dpr: 1,
    };
    expect(buildSafeFilename(facts, "image/png")).toBe("inspected-1600x900.png");
    expect(buildSafeFilename(facts, "image/jpeg")).toBe("inspected-1600x900.jpg");
    expect(
      buildSafeFilename({ ...facts, natural: null, naturalSource: "none" }, "image/webp"),
    ).toBe("inspected-media.webp");
  });

  it("rejects disallowed paths, mismatched MIME, bad base64, hostname filenames, and non-image URLs", () => {
    expect(
      validateCapturedImage({
        dataUrl: "data:text/html;base64,PHNjcmlwdD4=",
        mimeType: "image/png",
        filename: "inspected-100x100.png",
      }),
    ).toBeNull();
    // MIME prefix must match mimeType field.
    expect(
      validateCapturedImage({
        dataUrl: TINY_PNG,
        mimeType: "image/jpeg",
        filename: "inspected-100x100.jpg",
      }),
    ).toBeNull();
    // Misplaced base64 padding rejected.
    expect(
      validateCapturedImage({
        dataUrl: "data:image/png;base64,AB=CD",
        mimeType: "image/png",
        filename: "inspected-100x100.png",
      }),
    ).toBeNull();
    // Hostname / path-traversal filenames rejected.
    expect(
      validateCapturedImage({
        dataUrl: TINY_PNG,
        mimeType: "image/png",
        filename: "private.corp.example.png",
      }),
    ).toBeNull();
    expect(
      validateCapturedImage({
        dataUrl: TINY_PNG,
        mimeType: "image/png",
        filename: "../evil.png",
      }),
    ).toBeNull();
    // Invalid supplied image rejects the entire handoff message rather than silently ignoring it.
    expect(
      validateHandoffOpenMessage({
        type: "arc:handoff-open",
        path: "/change-image-aspect-ratio",
        surface: "card",
        intent: "change_ratio",
        image: { dataUrl: TINY_PNG, mimeType: "image/jpeg", filename: "inspected-100x100.jpg" },
      }),
    ).toBeNull();
    expect(
      validateHandoffOpenMessage({
        type: "arc:handoff-open",
        path: "/not-a-route",
        surface: "card",
        intent: "change_ratio",
      }),
    ).toBeNull();
    expect(
      validateHandoffFromPopupMessage({
        type: "arc:handoff-from-popup",
        path: "/change-image-aspect-ratio",
        intent: "bad_intent",
        wantsImage: true,
      }),
    ).toBeNull();
  });

  it("validates a 5 MiB PNG without regex stack overflow and rejects >8 MiB payloads", () => {
    const fiveMiB = "A".repeat(Math.ceil((5 * 1024 * 1024) / 3) * 4);
    const valid = validateCapturedImage({
      dataUrl: `data:image/png;base64,${fiveMiB}`,
      mimeType: "image/png",
      filename: "inspected-1200x1200.png",
    });
    expect(valid).not.toBeNull();

    const overCap = "A".repeat(Math.ceil((8.5 * 1024 * 1024) / 3) * 4);
    expect(
      validateCapturedImage({
        dataUrl: `data:image/png;base64,${overCap}`,
        mimeType: "image/png",
        filename: "inspected-1200x1200.png",
      }),
    ).toBeNull();
  });

  it("encodes binary bytes to base64 without stack overflow on large buffers", () => {
    const big = new Uint8Array(100_000);
    big[0] = 65;
    big[99_999] = 90;
    const encoded = bytesToBase64(big);
    expect(encoded.length).toBeGreaterThan(100_000);
    expect(atob(encoded).charCodeAt(0)).toBe(65);
  });
});

describe("background handoff lifecycle", () => {
  it("opens target tab in the same window and delivers only on https://imageaspectratio.com", async () => {
    const sender: chrome.runtime.MessageSender = {
      id: "arc-test",
      tab: { id: 7, windowId: 99, active: true, incognito: true },
    };
    const res = await handleHandoffOpen(
      {
        type: "arc:handoff-open",
        path: "/change-image-aspect-ratio",
        surface: "card",
        intent: "change_ratio",
        image: { dataUrl: TINY_PNG, mimeType: "image/png", filename: "inspected-1600x900.png" },
        preset: { targetRatio: "4:5", framing: "fill" },
      },
      sender,
    );
    expect(res.ok).toBe(true);
    const tabsCreate = (stub.chrome.tabs as Record<string, ReturnType<typeof vi.fn>>)["create"]!;
    expect(tabsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        windowId: 99,
        active: true,
        url: expect.stringMatching(/^https:\/\/imageaspectratio\.com\/change-image-aspect-ratio\?/),
      }),
    );

    // A non-first-party origin must NEVER receive the injected script.
    await maybeDeliverOnTabUpdated(
      42,
      { status: "complete" },
      {
        id: 42,
        windowId: 99,
        active: true,
        incognito: true,
        url: "https://evil.example/x",
        status: "complete",
      },
    );
    expect(stub.chrome.scripting.executeScript).not.toHaveBeenCalled();

    // First-party origin receives the handoff exactly once.
    await maybeDeliverOnTabUpdated(
      42,
      { status: "complete" },
      {
        id: 42,
        windowId: 99,
        active: true,
        incognito: true,
        url: "https://imageaspectratio.com/change-image-aspect-ratio?utm_source=chrome_ext",
        status: "complete",
      },
    );
    expect(stub.chrome.scripting.executeScript).toHaveBeenCalledTimes(1);

    // Second update event on the same tab must NOT re-deliver.
    await maybeDeliverOnTabUpdated(
      42,
      { status: "complete" },
      {
        id: 42,
        windowId: 99,
        active: true,
        incognito: true,
        url: "https://imageaspectratio.com/change-image-aspect-ratio",
        status: "complete",
      },
    );
    expect(stub.chrome.scripting.executeScript).toHaveBeenCalledTimes(1);
  });

  it("clears pending handoff when tab closes before loading completes", async () => {
    await handleHandoffOpen(
      {
        type: "arc:handoff-open",
        path: "/make-image-square",
        surface: "card",
        intent: "make_square",
        image: { dataUrl: TINY_PNG, mimeType: "image/png", filename: "inspected-100x100.png" },
      },
      { id: "arc-test", tab: { id: 1, windowId: 5, active: true, incognito: false } },
    );
    clearPendingHandoff(42);
    await maybeDeliverOnTabUpdated(
      42,
      { status: "complete" },
      {
        id: 42,
        windowId: 5,
        active: true,
        incognito: false,
        url: "https://imageaspectratio.com/make-image-square",
        status: "complete",
      },
    );
    expect(stub.chrome.scripting.executeScript).not.toHaveBeenCalled();
  });

  it("refuses popup capture when active tab or timestamp does not match lastInspectedMeta (P1-1)", async () => {
    // Active tab is 7, but last inspected came from tab 99.
    stub.session.data.set("arc.lastInspectedMeta", { tabId: 99, frameId: 0, ts: 12345 });
    const res = await handleHandoffFromPopup({
      type: "arc:handoff-from-popup",
      path: "/change-image-aspect-ratio",
      intent: "change_ratio",
      wantsImage: true,
      expectedTs: 12345,
    });
    expect(res.ok).toBe(true);
    expect(stub.chrome.scripting.executeScript).not.toHaveBeenCalled();
  });

  it("targets the exact inspected child frame when popup meta matches (P1-1)", async () => {
    stub.session.data.set("arc.lastInspectedMeta", { tabId: 7, frameId: 3, ts: 555 });
    stub.chrome.scripting.executeScript.mockResolvedValueOnce([
      {
        frameId: 3,
        result: {
          ok: true,
          payload: {
            dataUrl: TINY_PNG,
            mimeType: "image/png",
            filename: "inspected-100x100.png",
          },
        },
      },
    ]);
    await handleHandoffFromPopup({
      type: "arc:handoff-from-popup",
      path: "/change-image-aspect-ratio",
      intent: "change_ratio",
      wantsImage: true,
      expectedTs: 555,
    });
    expect(stub.chrome.scripting.executeScript).toHaveBeenCalledWith(
      expect.objectContaining({
        target: { tabId: 7, frameIds: [3] },
        args: [555],
      }),
    );
  });

  it("discards captureVisibleTab fallback if user switched away from the source tab (P1-2)", async () => {
    const tabsMock = stub.chrome.tabs as Record<string, unknown>;
    tabsMock["captureVisibleTab"] = vi.fn(async () => TINY_PNG);
    stub.chrome.tabs.query.mockResolvedValue([
      { id: 99, windowId: 1, active: true, incognito: false },
    ]);
    const result = await cropVisibleFallback(1, 7, {
      left: 0,
      top: 0,
      width: 200,
      height: 150,
      viewportW: 1200,
      viewportH: 800,
      dpr: 2,
    });
    expect(result).toBeNull();
    expect(tabsMock["captureVisibleTab"]).not.toHaveBeenCalled();
  });

  it("ignores fallbackCapture from child frames (P1-3)", async () => {
    const tabsMock = stub.chrome.tabs as Record<string, unknown>;
    tabsMock["captureVisibleTab"] = vi.fn(async () => TINY_PNG);
    await handleHandoffOpen(
      {
        type: "arc:handoff-open",
        path: "/change-image-aspect-ratio",
        surface: "card",
        intent: "change_ratio",
        fallbackCapture: {
          left: 10,
          top: 10,
          width: 200,
          height: 150,
          viewportW: 400,
          viewportH: 300,
          dpr: 1,
        },
      },
      { id: "arc-test", frameId: 2, tab: { id: 7, windowId: 1, active: true, incognito: false } },
    );
    expect(tabsMock["captureVisibleTab"]).not.toHaveBeenCalled();
  });
});

describe("deliverHandoffToPage DOM injection", () => {
  it("injects an image File into input[type=file] and applies ratio/framing preset", async () => {
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    const fileBar = document.createElement("div");
    fileBar.setAttribute("data-testid", "v2-editor-file-bar");
    let receivedFile: File | null = null;
    let currentFiles: FileList | null = null;
    Object.defineProperty(fileInput, "files", {
      configurable: true,
      get: () => currentFiles,
      set: (value: FileList) => {
        currentFiles = value;
      },
    });
    fileInput.addEventListener("change", () => {
      receivedFile = fileInput.files?.[0] ?? null;
      if (receivedFile) fileBar.textContent = receivedFile.name;
    });

    const ratioBtn = document.createElement("button");
    ratioBtn.setAttribute("data-testid", "v2-ratio-4:5");
    const ratioClick = vi.fn();
    ratioBtn.addEventListener("click", ratioClick);

    const fillBtn = document.createElement("button");
    fillBtn.setAttribute("data-testid", "v2-framing-fill");
    const fillClick = vi.fn();
    fillBtn.addEventListener("click", fillClick);

    document.body.append(fileInput, fileBar, ratioBtn, fillBtn);

    // jsdom lacks DataTransfer; provide a minimal polyfill for the unit test.
    if (typeof globalThis.DataTransfer === "undefined") {
      class FakeDataTransfer {
        private list: File[] = [];
        items = {
          add: (f: File) => {
            this.list.push(f);
          },
        };
        get files(): FileList {
          const arr = this.list;
          return Object.assign(arr, { item: (i: number) => arr[i] ?? null }) as unknown as FileList;
        }
      }
      vi.stubGlobal("DataTransfer", FakeDataTransfer);
    }

    const result = await deliverHandoffToPage({
      kind: "image",
      dataUrl: TINY_PNG,
      mimeType: "image/png",
      filename: "inspected-1600x900.png",
      preset: { targetRatio: "4:5", framing: "fill" },
    });

    expect(result.ok).toBe(true);
    expect(receivedFile).not.toBeNull();
    expect(receivedFile!.name).toBe("inspected-1600x900.png");
    expect(receivedFile!.type).toBe("image/png");
    expect(ratioClick).toHaveBeenCalledTimes(1);
    expect(fillClick).toHaveBeenCalledTimes(1);
  });

  it("switches /calculator to Aspect ratio mode and fills width and height", async () => {
    const modeBtn = document.createElement("button");
    modeBtn.setAttribute("data-testid", "v2-calc-mode-identify");
    const wInput = document.createElement("input");
    wInput.setAttribute("data-testid", "v2-calc-dim-w");
    const hInput = document.createElement("input");
    hInput.setAttribute("data-testid", "v2-calc-dim-h");
    const inputsSeen: string[] = [];
    wInput.addEventListener("input", () => inputsSeen.push(`w:${wInput.value}`));
    hInput.addEventListener("input", () => inputsSeen.push(`h:${hInput.value}`));

    modeBtn.addEventListener("click", () => {
      document.body.append(wInput, hInput);
    });
    document.body.append(modeBtn);

    const result = await deliverHandoffToPage({
      kind: "dimensions",
      width: "1600",
      height: "900",
    });

    expect(result.ok).toBe(true);
    expect(wInput.value).toBe("1600");
    expect(hInput.value).toBe("900");
    expect(inputsSeen).toContain("w:1600");
    expect(inputsSeen).toContain("h:900");
  });
});
