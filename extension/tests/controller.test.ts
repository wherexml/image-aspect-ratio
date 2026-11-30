import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildModel, createController, type LockState } from "../src/content/controller";
import { createCard, type CardModel } from "../src/content/ui/card";
import type { InspectRecord, MediaFacts } from "../src/shared/types";

function facts(overrides: Partial<MediaFacts> = {}): MediaFacts {
  return {
    kind: "image",
    natural: { w: 1600, h: 900 },
    naturalSource: "file",
    box: { w: 320, h: 180 },
    fit: "fill",
    dpr: 1,
    ...overrides,
  };
}

function lock(overrides: Partial<LockState> = {}): LockState {
  return {
    element: document.createElement("img"),
    kind: "image",
    duplicates: 1,
    facts: facts(),
    probe: null,
    probeState: "none",
    file: null,
    ...overrides,
  };
}

const HANDLERS = { onClose: () => undefined, onPickAnother: () => undefined };

function rect(width: number, height: number): DOMRect {
  return {
    width,
    height,
    left: 10,
    top: 10,
    right: 10 + width,
    bottom: 10 + height,
    x: 10,
    y: 10,
    toJSON() {
      return {};
    },
  };
}

/** Captures every closed shadow root the inspector creates. */
function captureShadowRoots(): ShadowRoot[] {
  const roots: ShadowRoot[] = [];
  const original = Element.prototype.attachShadow;
  const spy = vi.spyOn(Element.prototype, "attachShadow");
  spy.mockImplementation(function attach(this: Element, init: ShadowRootInit) {
    const root = original.call(this, init);
    roots.push(root);
    return root;
  });
  return roots;
}

function hostCount(): number {
  return document.querySelectorAll("[data-arc-inspector]").length;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 50));
}

beforeEach(() => {
  Object.defineProperty(document, "elementsFromPoint", {
    configurable: true,
    writable: true,
    value: (): Element[] => [],
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (document as { elementsFromPoint?: unknown }).elementsFromPoint;
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
  document.body.replaceChildren();
  for (const host of document.querySelectorAll("[data-arc-inspector]")) host.remove();
});

describe("CSS copy wiring (P1-6)", () => {
  it("gives the card the full declaration, not the bare ratio", () => {
    const { model } = buildModel(lock());
    expect(model.copyItems.find((item) => item.key === "copy-ratio")?.text).toBe("16:9");
    expect(model.copyItems.find((item) => item.key === "copy-css")?.text).toBe(
      "aspect-ratio: 16 / 9;",
    );
  });

  it("copies the declaration from the actual card CSS button via the Clipboard API", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const card = createCard(document.body, HANDLERS);
    card.setModel(buildModel(lock()).model);

    const css = [...card.element.querySelectorAll("button")].find(
      (b) => b.getAttribute("data-arc-key") === "copy-css",
    );
    css?.click();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledWith("aspect-ratio: 16 / 9;");
    card.destroy();
  });

  it("copies the declaration through the execCommand fallback too", async () => {
    let copied = "";
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: () => {
        const active = document.activeElement;
        copied = active instanceof HTMLTextAreaElement ? active.value : "";
        return true;
      },
    });
    const card = createCard(document.body, HANDLERS);
    card.setModel(buildModel(lock()).model);
    const css = [...card.element.querySelectorAll("button")].find(
      (b) => b.getAttribute("data-arc-key") === "copy-css",
    );
    css?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(copied).toBe("aspect-ratio: 16 / 9;");
    card.destroy();
  });
});

describe("SVG viewBox (P1-9)", () => {
  it("labels viewBox units and omits megapixels, raster match and size copy", () => {
    const state = lock({
      kind: "svg",
      facts: facts({ kind: "svg", natural: { w: 24, h: 24 }, naturalSource: "viewBox" }),
    });
    const { model, record } = buildModel(state);
    const original = model.facts.find((row) => row.label === "Original");
    expect(original?.value).toBe("24 × 24 viewBox units");
    expect(original?.note).toBe("viewBox units, not pixels");
    expect(model.facts.find((row) => row.label === "Standard")).toBeUndefined();
    expect(model.copyItems.find((item) => item.key === "copy-size")).toBeUndefined();
    expect(model.copyItems.find((item) => item.key === "copy-summary")).toBeUndefined();
    expect(model.ratio).toBe("1:1");
    expect(record.naturalSource).toBe("viewBox");
  });

  it("preserves exact rational viewBox ratios when naturalFrac is present", () => {
    const state = lock({
      kind: "svg",
      facts: facts({
        kind: "svg",
        natural: { w: 1, h: 1 },
        naturalFrac: {
          w: { n: 10_000_000_000_000_001n, d: 10_000_000_000_000_000n },
          h: { n: 1n, d: 1n },
        },
        naturalSource: "viewBox",
      }),
    });
    expect(buildModel(state).model.ratio).toBe("10000000000000001:10000000000000000");
  });
});

describe("provenance (P1-10)", () => {
  it("keeps the intrinsic size for fit and shows probed file pixels with their density", () => {
    const state = lock({
      facts: facts({ natural: { w: 800, h: 450 }, naturalSource: "density-corrected" }),
      probe: { url: "https://cdn.test/a.png", origin: "responsive", res: null },
      probeState: "done",
      file: { w: 1200, h: 675 },
    });
    const { model, record } = buildModel(state);
    const original = model.facts.find((row) => row.label === "Original");
    expect(original?.value).toContain("1200 × 675");
    expect(original?.note).toBe("served at 1.5x");
    expect(record.density).toBe(1.5);
    expect(record.estimate).toBe(false);
  });

  it("marks an image-set() background as an estimate", () => {
    const state = lock({
      kind: "background",
      facts: facts({ kind: "background", natural: { w: 800, h: 450 }, fit: "cover" }),
      probe: { url: "https://cdn.test/b.png", origin: "image-set", res: 2 },
      probeState: "done",
      file: { w: 1600, h: 900 },
    });
    const { model, record } = buildModel(state);
    const original = model.facts.find((row) => row.label === "Original");
    expect(original?.note).toContain("image-set() estimate");
    expect(record.estimate).toBe(true);
    expect(record.density).toBe(2);
  });

  it("labels a video's natural size as the current stream", () => {
    const state = lock({
      kind: "video",
      facts: facts({ kind: "video", natural: { w: 1280, h: 720 }, naturalSource: "stream" }),
    });
    const original = buildModel(state).model.facts.find((row) => row.label === "Original");
    expect(original?.note).toBe("Current stream");
  });

  it("says Measuring while an image button probe is pending", () => {
    const state = lock({
      facts: facts({ natural: null, naturalSource: "none" }),
      probe: { url: "https://cdn.test/button.png", origin: "input", res: null },
      probeState: "pending",
    });
    const original = buildModel(state).model.facts.find((row) => row.label === "Original");
    expect(original?.value).toBe("Measuring file size…");
  });
});

describe("picker isolation (P1-13)", () => {
  it("keeps picker pointer and click events away from page listeners", () => {
    const roots = captureShadowRoots();
    const pageClick = vi.fn();
    const pageDown = vi.fn();
    document.addEventListener("click", pageClick);
    document.addEventListener("pointerdown", pageDown);

    const controller = createController();
    controller.run({ mode: "pick" });
    const overlay = roots[0]?.querySelector(".arc-overlay");
    expect(overlay).toBeTruthy();
    overlay?.dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
    overlay?.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));

    expect(pageClick).not.toHaveBeenCalled();
    expect(pageDown).not.toHaveBeenCalled();
    controller.teardown();
    document.removeEventListener("click", pageClick);
    document.removeEventListener("pointerdown", pageDown);
  });

  it("allows native wheel scrolling while keeping picker clicks away from page listeners", () => {
    const roots = captureShadowRoots();
    const controller = createController();
    controller.run({ mode: "pick" });
    const overlay = roots[0]?.querySelector(".arc-overlay");
    const wheel = new Event("wheel", { bubbles: true, cancelable: true, composed: true });
    overlay?.dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(false);
    controller.teardown();
  });
});

describe("lifecycle and focus (P1-14)", () => {
  function lockableImage(): HTMLImageElement {
    const image = document.createElement("img");
    image.setAttribute("src", "a.png");
    Object.defineProperty(image, "currentSrc", { value: new URL("a.png", document.baseURI).href });
    Object.defineProperty(image, "naturalWidth", { value: 1600 });
    Object.defineProperty(image, "naturalHeight", { value: 900 });
    image.style.width = "320px";
    image.style.height = "180px";
    image.getBoundingClientRect = () => rect(320, 180);
    document.body.appendChild(image);
    return image;
  }

  it("tears down on pagehide", () => {
    const controller = createController();
    controller.run({ mode: "pick" });
    expect(hostCount()).toBe(1);
    window.dispatchEvent(new Event("pagehide"));
    expect(hostCount()).toBe(0);
  });

  it("restores focus to an open-shadow input after Escape from a focused card control", () => {
    lockableImage();
    const shadowHost = document.createElement("div");
    document.body.appendChild(shadowHost);
    const shadow = shadowHost.attachShadow({ mode: "open" });
    const field = document.createElement("input");
    shadow.appendChild(field);
    field.focus();

    const roots = captureShadowRoots();
    const controller = createController();
    const srcUrl = new URL("a.png", document.baseURI).href;
    expect(controller.run({ mode: "resolve", mediaType: "image", srcUrl })).toEqual({ ok: true });

    // Focus moved into the card once, on lock.
    const cardRoot = roots[0];
    expect(cardRoot?.activeElement?.tagName).toBe("BUTTON");

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(hostCount()).toBe(0);
    expect(shadow.activeElement).toBe(field);
  });

  it("refreshes layout facts after a resize without moving focus", async () => {
    const records: InspectRecord[] = [];
    vi.stubGlobal("chrome", {
      runtime: {
        id: "arc-test",
        sendMessage: async (message: { record: InspectRecord }) => {
          records.push(message.record);
        },
      },
    });
    const image = lockableImage();
    const roots = captureShadowRoots();
    const controller = createController();
    const srcUrl = new URL("a.png", document.baseURI).href;
    controller.run({ mode: "resolve", mediaType: "image", srcUrl });
    const focusedKey = roots[0]?.activeElement?.getAttribute("data-arc-key");
    expect(focusedKey).toBe("copy-size");
    expect(records.at(-1)?.renderedW).toBe(320);

    image.style.width = "640px";
    image.style.height = "360px";
    window.dispatchEvent(new Event("resize"));
    await nextFrame();

    expect(records.at(-1)?.renderedW).toBe(640);
    // The card was rebuilt, but focus stayed on the equivalent control.
    expect(roots[0]?.activeElement?.getAttribute("data-arc-key")).toBe(focusedKey);
    controller.teardown();
  });

  it("re-collects new natural dimensions when a responsive image switches source on resize (P2-8)", async () => {
    const records: InspectRecord[] = [];
    vi.stubGlobal("chrome", {
      runtime: {
        id: "arc-test",
        sendMessage: async (message: { record: InspectRecord }) => {
          records.push(message.record);
        },
      },
    });
    const image = document.createElement("img");
    image.setAttribute("src", "wide.png");
    let natW = 1600;
    let natH = 900;
    Object.defineProperty(image, "currentSrc", {
      configurable: true,
      get: () => new URL("wide.png", document.baseURI).href,
    });
    Object.defineProperty(image, "naturalWidth", { configurable: true, get: () => natW });
    Object.defineProperty(image, "naturalHeight", { configurable: true, get: () => natH });
    image.style.width = "320px";
    image.style.height = "180px";
    image.getBoundingClientRect = () => rect(320, 180);
    document.body.appendChild(image);

    const controller = createController();
    const srcUrl = new URL("wide.png", document.baseURI).href;
    controller.run({ mode: "resolve", mediaType: "image", srcUrl });
    expect(records.at(-1)?.naturalW).toBe(1600);

    natW = 900;
    natH = 900;
    image.style.width = "180px";
    image.style.height = "180px";
    image.getBoundingClientRect = () => rect(180, 180);
    window.dispatchEvent(new Event("resize"));
    await nextFrame();

    expect(records.at(-1)?.naturalW).toBe(900);
    expect(records.at(-1)?.naturalH).toBe(900);
    expect(records.at(-1)?.fitState).toBe("exact");
    controller.teardown();
  });

  it("refreshes when a responsive image finishes loading a new candidate after resize (P2-8)", async () => {
    const records: InspectRecord[] = [];
    vi.stubGlobal("chrome", {
      runtime: {
        id: "arc-test",
        sendMessage: async (message: { record: InspectRecord }) => {
          records.push(message.record);
        },
      },
    });
    const image = document.createElement("img");
    image.setAttribute("src", "wide.png");
    let natW = 1600;
    let natH = 900;
    let current = new URL("wide.png", document.baseURI).href;
    Object.defineProperty(image, "currentSrc", { configurable: true, get: () => current });
    Object.defineProperty(image, "naturalWidth", { configurable: true, get: () => natW });
    Object.defineProperty(image, "naturalHeight", { configurable: true, get: () => natH });
    image.style.width = "320px";
    image.style.height = "180px";
    image.getBoundingClientRect = () => rect(320, 180);
    document.body.appendChild(image);

    const controller = createController();
    controller.run({ mode: "resolve", mediaType: "image", srcUrl: current });
    expect(records.at(-1)?.naturalW).toBe(1600);

    // Resize happens BEFORE the new 900×900 candidate finishes loading.
    image.style.width = "180px";
    image.style.height = "180px";
    image.getBoundingClientRect = () => rect(180, 180);
    window.dispatchEvent(new Event("resize"));
    await nextFrame();
    expect(records.at(-1)?.naturalW).toBe(1600);

    // Candidate finishes loading after the resize frame.
    natW = 900;
    natH = 900;
    current = new URL("square.png", document.baseURI).href;
    image.dispatchEvent(new Event("load"));
    await nextFrame();

    expect(records.at(-1)?.naturalW).toBe(900);
    expect(records.at(-1)?.naturalH).toBe(900);
    expect(records.at(-1)?.fitState).toBe("exact");
    controller.teardown();
  });
});

describe("card refresh focus (P1-14)", () => {
  it("keeps focus on the equivalent control when the model is refreshed", () => {
    const card = createCard(document.body, HANDLERS);
    const model: CardModel = buildModel(lock()).model;
    card.setModel(model);
    const summary = [...card.element.querySelectorAll("button")].find(
      (b) => b.textContent === "Summary",
    );
    summary?.focus();

    card.setModel({ ...model, duplicatesLine: "Same image appears 2 times on this page" });
    expect(document.activeElement?.textContent).toBe("Summary");
    expect(document.activeElement).not.toBe(summary);
    card.destroy();
  });
});
