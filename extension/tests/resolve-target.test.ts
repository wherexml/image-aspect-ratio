import { afterEach, describe, expect, it } from "vitest";
import { resolveTarget, srcsetUrls } from "../src/content/resolve-target";

function rect(width: number, height: number, left = 10, top = 10): DOMRect {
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

interface ImgOptions {
  currentSrc?: string;
  src?: string;
  srcset?: string;
  natural?: [number, number];
  box?: [number, number];
  display?: string;
}

function makeImg(options: ImgOptions): HTMLImageElement {
  const image = document.createElement("img");
  if (options.src !== undefined) image.setAttribute("src", options.src);
  if (options.srcset !== undefined) image.setAttribute("srcset", options.srcset);
  Object.defineProperty(image, "currentSrc", {
    value: options.currentSrc ?? "",
    configurable: true,
  });
  const [nw, nh] = options.natural ?? [1600, 900];
  Object.defineProperty(image, "naturalWidth", { value: nw, configurable: true });
  Object.defineProperty(image, "naturalHeight", { value: nh, configurable: true });
  if (options.display !== undefined) image.style.display = options.display;
  const [bw, bh] = options.box ?? [320, 180];
  image.getBoundingClientRect = () => rect(bw, bh);
  return image;
}

function makeVideo(currentSrc: string, box: [number, number] = [640, 360]): HTMLVideoElement {
  const video = document.createElement("video");
  Object.defineProperty(video, "currentSrc", { value: currentSrc, configurable: true });
  Object.defineProperty(video, "videoWidth", { value: 1280, configurable: true });
  Object.defineProperty(video, "videoHeight", { value: 720, configurable: true });
  video.getBoundingClientRect = () => rect(box[0], box[1]);
  return video;
}

const BASE = (path: string): string => new URL(path, document.baseURI).href;

afterEach(() => {
  document.body.replaceChildren();
});

describe("resolveTarget", () => {
  it("matches a single image by currentSrc", () => {
    const image = makeImg({ currentSrc: BASE("a.png") });
    document.body.appendChild(image);

    const outcome = resolveTarget({ mediaType: "image", srcUrl: BASE("a.png") });
    expect(outcome).toMatchObject({ kind: "element", element: image, duplicates: 1 });
  });

  it("matches by the src attribute when currentSrc differs", () => {
    const image = makeImg({ currentSrc: BASE("b.png"), src: BASE("a.png") });
    document.body.appendChild(image);

    const outcome = resolveTarget({ mediaType: "image", srcUrl: BASE("a.png") });
    expect(outcome).toMatchObject({ kind: "element", element: image });
  });

  it("normalises a relative src against an absolute srcUrl", () => {
    const image = makeImg({ src: "pic.png" });
    document.body.appendChild(image);

    const outcome = resolveTarget({ mediaType: "image", srcUrl: BASE("pic.png") });
    expect(outcome).toMatchObject({ kind: "element", element: image });
  });

  it("matches a <picture> source candidate", () => {
    const picture = document.createElement("picture");
    const source = document.createElement("source");
    source.setAttribute("srcset", "a.png 1x");
    const image = makeImg({});
    picture.append(source, image);
    document.body.appendChild(picture);

    const outcome = resolveTarget({ mediaType: "image", srcUrl: BASE("a.png") });
    expect(outcome).toMatchObject({ kind: "element", element: image });
  });

  it("matches a blob: video", () => {
    const video = makeVideo("blob:http://localhost/clip");
    document.body.appendChild(video);

    const outcome = resolveTarget({ mediaType: "video", srcUrl: "blob:http://localhost/clip" });
    expect(outcome).toMatchObject({ kind: "element", element: video, mediaKind: "video" });
  });

  it("returns the first of identical duplicates", () => {
    const a = makeImg({ currentSrc: BASE("a.png"), natural: [800, 450], box: [320, 180] });
    const b = makeImg({ currentSrc: BASE("a.png"), natural: [800, 450], box: [320, 180] });
    document.body.append(a, b);

    const outcome = resolveTarget({ mediaType: "image", srcUrl: BASE("a.png") });
    expect(outcome).toMatchObject({ kind: "element", element: a, duplicates: 1 });
  });

  it("returns the largest of differing duplicates with a count", () => {
    const small = makeImg({ currentSrc: BASE("a.png"), natural: [160, 90], box: [160, 90] });
    const large = makeImg({ currentSrc: BASE("a.png"), natural: [320, 180], box: [320, 180] });
    document.body.append(small, large);

    const outcome = resolveTarget({ mediaType: "image", srcUrl: BASE("a.png") });
    expect(outcome).toMatchObject({ kind: "element", element: large, duplicates: 2 });
  });

  it("drops hidden duplicates", () => {
    const hidden = makeImg({ currentSrc: BASE("a.png"), display: "none" });
    const shown = makeImg({ currentSrc: BASE("a.png") });
    document.body.append(hidden, shown);

    const outcome = resolveTarget({ mediaType: "image", srcUrl: BASE("a.png") });
    expect(outcome).toMatchObject({ kind: "element", element: shown, duplicates: 1 });
  });

  it("falls back to the only visible video when nothing matches", () => {
    const video = makeVideo(BASE("stream.webm"));
    document.body.appendChild(video);

    const outcome = resolveTarget({ mediaType: "video", srcUrl: BASE("missing.png") });
    expect(outcome).toMatchObject({ kind: "element", element: video, mediaKind: "video" });
  });

  it("falls back to the picker when nothing matches", () => {
    const image = makeImg({ currentSrc: BASE("a.png") });
    document.body.appendChild(image);

    const outcome = resolveTarget({ mediaType: "image", srcUrl: BASE("missing.png") });
    expect(outcome.kind).toBe("picker");
  });

  it("finds a candidate inside an open shadow root", () => {
    const hostEl = document.createElement("div");
    document.body.appendChild(hostEl);
    const shadow = hostEl.attachShadow({ mode: "open" });
    const image = makeImg({ currentSrc: BASE("a.png") });
    shadow.appendChild(image);

    const outcome = resolveTarget({ mediaType: "image", srcUrl: BASE("a.png") });
    expect(outcome).toMatchObject({ kind: "element", element: image });
  });
});

describe("hidden candidates", () => {
  it("never locks a hidden element when every top-scoring candidate is hidden", () => {
    const hidden = makeImg({ currentSrc: BASE("a.png"), display: "none" });
    const zero = makeImg({ currentSrc: BASE("a.png"), box: [0, 0] });
    document.body.append(hidden, zero);

    const outcome = resolveTarget({ mediaType: "image", srcUrl: BASE("a.png") });
    expect(outcome.kind).toBe("picker");
  });

  it("resolves a loaded image button by its src", () => {
    const input = document.createElement("input");
    input.type = "image";
    input.setAttribute("src", "button.png");
    input.getBoundingClientRect = () => rect(120, 40);
    document.body.appendChild(input);

    const outcome = resolveTarget({ mediaType: "image", srcUrl: BASE("button.png") });
    expect(outcome).toMatchObject({ kind: "element", element: input, mediaKind: "image" });
  });
});

describe("srcsetUrls", () => {
  it("keeps commas inside candidate URLs", () => {
    const srcset = "https://cdn.test/w_400,h_300/a.jpg 1x, https://cdn.test/w_800,h_600/a.jpg 2x";
    expect(srcsetUrls(srcset)).toEqual([
      "https://cdn.test/w_400,h_300/a.jpg",
      "https://cdn.test/w_800,h_600/a.jpg",
    ]);
  });

  it("handles candidates without descriptors and width descriptors", () => {
    expect(srcsetUrls("a.png,b.png 2x")).toEqual(["a.png,b.png"]);
    expect(srcsetUrls("a.png, b.png 800w,c.png 1200w")).toEqual(["a.png", "b.png", "c.png"]);
    expect(srcsetUrls("a.png,, b.png 2x")).toEqual(["a.png", "b.png"]);
  });

  it("matches a srcset candidate whose URL contains a comma", () => {
    const image = makeImg({
      currentSrc: BASE("other.png"),
      srcset: "img/w_400,h_300.png 1x, img/w_800,h_600.png 2x",
    });
    document.body.appendChild(image);
    const outcome = resolveTarget({ mediaType: "image", srcUrl: BASE("img/w_800,h_600.png") });
    expect(outcome).toMatchObject({ kind: "element", element: image });
  });
});
