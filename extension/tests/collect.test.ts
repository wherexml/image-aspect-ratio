import { afterEach, describe, expect, it, vi } from "vitest";
import { collectFacts, parseViewBox, parseViewBoxDetailed, videoFit } from "../src/content/collect";

function computed(values: Record<string, string>): CSSStyleDeclaration {
  return {
    ...values,
    getPropertyValue: (name: string) => values[name] ?? "",
  } as unknown as CSSStyleDeclaration;
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("video object-fit (P1-7)", () => {
  it("preserves an explicit computed fill so stretching is diagnosed", () => {
    vi.spyOn(window, "getComputedStyle").mockReturnValue(computed({ objectFit: "fill" }));
    expect(videoFit(document.createElement("video"))).toBe("fill");
  });

  it("preserves an explicit cover", () => {
    vi.spyOn(window, "getComputedStyle").mockReturnValue(computed({ objectFit: "cover" }));
    expect(videoFit(document.createElement("video"))).toBe("cover");
  });

  it("uses the contain default only when no usable computed value exists", () => {
    vi.spyOn(window, "getComputedStyle").mockReturnValue(computed({ objectFit: "" }));
    expect(videoFit(document.createElement("video"))).toBe("contain");
  });

  it("classifies a 1280 × 720 video explicitly filled into a square box as stretched input", () => {
    const video = document.createElement("video");
    Object.defineProperty(video, "videoWidth", { value: 1280 });
    Object.defineProperty(video, "videoHeight", { value: 720 });
    vi.spyOn(window, "getComputedStyle").mockReturnValue(
      computed({ objectFit: "fill", width: "300px", height: "300px", boxSizing: "content-box" }),
    );
    const { facts } = collectFacts(video, "video");
    expect(facts.fit).toBe("fill");
    expect(facts.natural).toEqual({ w: 1280, h: 720 });
    expect(facts.naturalSource).toBe("stream");
  });
});

describe("SVG viewBox parsing (P1-9)", () => {
  it("parses SVG number syntax, including exponents and commas", () => {
    expect(parseViewBox("0 0 24 24")).toEqual({ w: 24, h: 24 });
    expect(parseViewBox("0,0,1e-7,2e-7")).toEqual({ w: 1e-7, h: 2e-7 });
    expect(parseViewBox("0 0 2.5E3 1250")).toEqual({ w: 2500, h: 1250 });
  });

  it("accepts sizes outside the calculator's input limits", () => {
    expect(parseViewBox("0 0 2000000 1000000")).toEqual({ w: 2_000_000, h: 1_000_000 });
    expect(parseViewBox("0 0 0.1234567 1")).toEqual({ w: 0.1234567, h: 1 });
  });

  it("rejects missing, malformed or nonpositive sizes including invalid minX/minY", () => {
    expect(parseViewBox(null)).toBeNull();
    expect(parseViewBox("0 0 24")).toBeNull();
    expect(parseViewBox("0 0 -24 24")).toBeNull();
    expect(parseViewBox("0 0 0 24")).toBeNull();
    expect(parseViewBox("0 0 a b")).toBeNull();
    expect(parseViewBox("bad 0 24 24")).toBeNull();
    expect(parseViewBox("0 bad 24 24")).toBeNull();
  });

  it("preserves exact rational precision for high-precision decimal viewBoxes", () => {
    const parsed = parseViewBoxDetailed("0 0 1.0000000000000001 1");
    expect(parsed).not.toBeNull();
    expect(parsed?.wf).toEqual({ n: 10_000_000_000_000_001n, d: 10_000_000_000_000_000n });
    expect(parsed?.hf).toEqual({ n: 1n, d: 1n });
  });
});

describe("image buttons (P1-12)", () => {
  it("returns a probe request for a resolved input[type=image]", () => {
    const input = document.createElement("input");
    input.type = "image";
    input.setAttribute("src", "button.png");
    document.body.appendChild(input);
    const result = collectFacts(input, "image");
    expect(result.facts.natural).toBeNull();
    expect(result.probe).toEqual({
      url: new URL("button.png", document.baseURI).href,
      origin: "input",
      res: null,
    });
  });
});

describe("background layers (P1-10, P1-11)", () => {
  it("uses the size entry of the selected layer and carries image-set() metadata", () => {
    const div = document.createElement("div");
    vi.spyOn(window, "getComputedStyle").mockReturnValue(
      computed({
        backgroundImage: 'linear-gradient(red, blue), image-set("a.png" 1x, "b.png" 2x)',
        backgroundSize: "auto, cover",
        width: "400px",
        height: "400px",
        boxSizing: "content-box",
      }),
    );
    vi.stubGlobal("devicePixelRatio", 2);
    const result = collectFacts(div, "background");
    expect(result.facts.fit).toBe("cover");
    expect(result.probe).toEqual({ url: "b.png", origin: "image-set", res: 2 });
    vi.unstubAllGlobals();
  });
});
