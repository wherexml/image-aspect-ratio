import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { buildRectCache, pickAtPoint, type RectEntry } from "../src/content/pick-at-point";

// jsdom has no document.elementsFromPoint. Define a configurable test-local method before any spy
// is installed, and restore the original descriptor afterwards; production hit testing stays
// native.
const originalDescriptor = Object.getOwnPropertyDescriptor(document, "elementsFromPoint");

beforeAll(() => {
  Object.defineProperty(document, "elementsFromPoint", {
    configurable: true,
    writable: true,
    value: (): Element[] => [],
  });
});

afterAll(() => {
  if (originalDescriptor) Object.defineProperty(document, "elementsFromPoint", originalDescriptor);
  else delete (document as { elementsFromPoint?: unknown }).elementsFromPoint;
});

function rect(width: number, height: number, left = 0, top = 0): DOMRect {
  return {
    width,
    height,
    left,
    top,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON() {
      return {};
    },
  };
}

function setRect(element: Element, r: DOMRect): void {
  element.getBoundingClientRect = () => r;
}

function makeImage(width: number, height: number): HTMLImageElement {
  const image = document.createElement("img");
  Object.defineProperty(image, "naturalWidth", { value: width, configurable: true });
  Object.defineProperty(image, "naturalHeight", { value: height, configurable: true });
  setRect(image, rect(width, height));
  return image;
}

function stackReturns(elements: Element[]): void {
  vi.spyOn(document, "elementsFromPoint").mockReturnValue(elements);
}

function host(): HTMLElement {
  const node = document.createElement("div");
  node.setAttribute("data-arc-inspector", "");
  return node;
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("pickAtPoint", () => {
  it("reaches the video beneath a transparent overlay div", () => {
    const overlay = document.createElement("div");
    setRect(overlay, rect(400, 300));
    const video = document.createElement("video");
    setRect(video, rect(400, 300));
    stackReturns([overlay, video]);

    const result = pickAtPoint(10, 10, { host: host() });
    expect(result).toEqual({ kind: "video", element: video });
  });

  it("skips a tiny icon in favour of the larger hero beneath it", () => {
    const icon = makeImage(16, 16);
    const hero = makeImage(1600, 900);
    stackReturns([icon, hero]);

    const result = pickAtPoint(10, 10, { host: host() });
    expect(result).toEqual({ kind: "image", element: hero });
  });

  it("maps an SVG child element to its owning svg", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    svg.appendChild(path);
    document.body.appendChild(svg);
    setRect(path, rect(96, 96));
    setRect(svg, rect(96, 96));
    stackReturns([path]);

    const result = pickAtPoint(10, 10, { host: host() });
    expect(result).toEqual({ kind: "svg", element: svg });
  });

  it("reports a background image div", () => {
    const div = document.createElement("div");
    div.style.backgroundImage = 'url("a.png")';
    document.body.appendChild(div);
    setRect(div, rect(400, 400));
    stackReturns([div]);

    const result = pickAtPoint(10, 10, { host: host() });
    expect(result).toEqual({ kind: "background", element: div });
  });

  it("returns an iframe notice", () => {
    const frame = document.createElement("iframe");
    setRect(frame, rect(640, 360));
    stackReturns([frame]);

    expect(pickAtPoint(10, 10, { host: host() })).toEqual({ kind: "iframe" });
  });

  it("skips the extension host element", () => {
    const h = host();
    const video = document.createElement("video");
    setRect(video, rect(400, 300));
    stackReturns([h, video]);

    expect(pickAtPoint(10, 10, { host: h })).toEqual({ kind: "video", element: video });
  });

  it("recovers pointer-events: none media through the rect cache", () => {
    stackReturns([]);
    const image = makeImage(200, 200);
    document.body.appendChild(image);
    const cache: RectEntry[] = [{ element: image, kind: "image", rect: rect(200, 200, 0, 0) }];

    const result = pickAtPoint(50, 50, { host: host(), rectCache: cache });
    expect(result).toEqual({ kind: "image", element: image });
  });

  it("returns none when nothing matches", () => {
    stackReturns([document.createElement("div")]);
    expect(pickAtPoint(10, 10, { host: host() })).toEqual({ kind: "none" });
  });
});

describe("buildRectCache", () => {
  it("includes media inside open shadow roots and skips hidden or zero-size media", () => {
    const shown = makeImage(200, 100);
    const hidden = makeImage(200, 100);
    hidden.style.display = "none";
    const empty = makeImage(0, 0);
    const shadowHost = document.createElement("div");
    const root = shadowHost.attachShadow({ mode: "open" });
    const inShadow = makeImage(120, 80);
    root.appendChild(inShadow);
    document.body.append(shown, hidden, empty, shadowHost);

    const elements = buildRectCache(document).map((entry) => entry.element);
    expect(elements).toContain(shown);
    expect(elements).toContain(inShadow);
    expect(elements).not.toContain(hidden);
    expect(elements).not.toContain(empty);
  });

  it("skips the extension host and ignores entries that were disconnected", () => {
    const h = host();
    const inside = makeImage(100, 100);
    h.appendChild(inside);
    document.body.appendChild(h);
    expect(buildRectCache(document, h).map((entry) => entry.element)).not.toContain(inside);

    stackReturns([]);
    const gone = makeImage(200, 200);
    const cache: RectEntry[] = [{ element: gone, kind: "image", rect: rect(200, 200, 0, 0) }];
    expect(pickAtPoint(50, 50, { host: host(), rectCache: cache })).toEqual({ kind: "none" });
  });
});
