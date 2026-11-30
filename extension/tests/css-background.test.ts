import { describe, expect, it } from "vitest";
import {
  parseBackgroundImage,
  parseBackgroundSize,
  selectBackgroundImage,
} from "../src/content/css-background";

describe("parseBackgroundImage", () => {
  it("reads a double-quoted url()", () => {
    expect(parseBackgroundImage('url("a.png")', 1)).toBe("a.png");
  });

  it("reads an unquoted url()", () => {
    expect(parseBackgroundImage("url(a.png)", 1)).toBe("a.png");
  });

  it("reads a single-quoted url()", () => {
    expect(parseBackgroundImage("url('a.png')", 1)).toBe("a.png");
  });

  it("resolves an escaped parenthesis inside url()", () => {
    expect(parseBackgroundImage('url("a\\)b.png")', 1)).toBe("a)b.png");
  });

  it("returns null for none and for an empty value", () => {
    expect(parseBackgroundImage("none", 1)).toBeNull();
    expect(parseBackgroundImage("", 1)).toBeNull();
  });

  it("returns null for a gradient-only value", () => {
    expect(parseBackgroundImage("linear-gradient(red, blue)", 1)).toBeNull();
  });

  it("skips a leading gradient and takes the following url()", () => {
    expect(parseBackgroundImage('linear-gradient(red, blue), url("a.png")', 1)).toBe("a.png");
  });

  it("takes the first url() across multiple layers", () => {
    expect(parseBackgroundImage('url("a.png"), url("b.png")', 1)).toBe("a.png");
  });

  it("chooses an image-set candidate by device pixel ratio", () => {
    const set = 'image-set("a.png" 1x, "b.png" 2x)';
    expect(parseBackgroundImage(set, 1)).toBe("a.png");
    expect(parseBackgroundImage(set, 2)).toBe("b.png");
    expect(parseBackgroundImage(set, 3)).toBe("b.png");
  });

  it("supports -webkit-image-set with url() candidates", () => {
    const set = '-webkit-image-set(url("a.png") 1x, url("b.png") 2x)';
    expect(parseBackgroundImage(set, 1)).toBe("a.png");
    expect(parseBackgroundImage(set, 2)).toBe("b.png");
  });

  it("reads a data: URL unchanged, commas and all", () => {
    const value = "url(data:image/png;base64,iVBORw0KGgo=)";
    expect(parseBackgroundImage(value, 1)).toBe("data:image/png;base64,iVBORw0KGgo=");
  });
});

describe("parseBackgroundSize", () => {
  it("maps keyword and exact sizes to a fit mode", () => {
    expect(parseBackgroundSize("cover")).toBe("cover");
    expect(parseBackgroundSize("contain")).toBe("contain");
    expect(parseBackgroundSize("auto")).toBe("none");
    expect(parseBackgroundSize("100% 100%")).toBe("fill");
  });

  it("maps any other size to custom", () => {
    expect(parseBackgroundSize("50% auto")).toBe("custom");
  });
});

describe("multi-layer selection", () => {
  it("returns the index of the layer the URL came from", () => {
    const value = 'linear-gradient(red, blue), url("a.png")';
    expect(selectBackgroundImage(value, 1)).toEqual({
      url: "a.png",
      layer: 1,
      res: 1,
      fromImageSet: false,
    });
  });

  it("uses the matching background-size entry for that layer", () => {
    const image = 'linear-gradient(red, blue), url("a.png")';
    const layer = selectBackgroundImage(image, 1)?.layer ?? 0;
    expect(parseBackgroundSize("auto, cover", layer)).toBe("cover");
    expect(parseBackgroundSize("auto, cover", 0)).toBe("none");
  });

  it("repeats a shorter size list as CSS does", () => {
    expect(parseBackgroundSize("contain", 3)).toBe("contain");
    expect(parseBackgroundSize("cover, contain", 2)).toBe("cover");
  });

  it("keeps the tokenizer depth when an unquoted URL has an escaped parenthesis", () => {
    const value = "url(a\\(b.png), url(c.png)";
    expect(selectBackgroundImage(value, 1)).toMatchObject({ url: "a(b.png", layer: 0 });
    const second = "linear-gradient(red, blue), url(x\\)y.png)";
    expect(selectBackgroundImage(second, 1)).toMatchObject({ url: "x)y.png", layer: 1 });
  });

  it("marks an image-set() choice as a best guess with its resolution", () => {
    const set = 'image-set("a.png" 1x, "b.png" 2x)';
    expect(selectBackgroundImage(set, 2)).toEqual({
      url: "b.png",
      layer: 0,
      res: 2,
      fromImageSet: true,
    });
  });
});

describe("image-set() candidates", () => {
  it("accepts a supported type() and skips an unknown one", () => {
    const set = 'image-set(url("a.jxl") type("image/jxl") 1x, url("a.png") type("image/png") 1x)';
    expect(parseBackgroundImage(set, 1)).toBe("a.png");
  });

  it("never reads a gradient candidate as a URL", () => {
    const set = 'image-set(linear-gradient(red, blue) 1x, "b.png" 2x)';
    expect(parseBackgroundImage(set, 1)).toBe("b.png");
  });

  it("treats an unknown descriptor as unknown instead of probing it", () => {
    expect(parseBackgroundImage('image-set("a.png" 1x foo)', 1)).toBeNull();
  });

  it("converts dpi resolutions to dppx", () => {
    const set = 'image-set("a.png" 96dpi, "b.png" 192dpi)';
    expect(selectBackgroundImage(set, 2)).toMatchObject({ url: "b.png", res: 2 });
  });
});
