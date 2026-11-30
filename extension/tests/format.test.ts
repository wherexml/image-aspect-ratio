import { describe, expect, it } from "vitest";
import {
  copyCss,
  copyRatio,
  copySize,
  copySummary,
  dimensions,
  percent,
  renderedText,
  sourceNote,
  TIMES,
  viewBoxLine,
} from "../src/shared/format";

describe("copy strings", () => {
  it("copies the size with a spaced U+00D7", () => {
    expect(copySize(1920, 1080)).toBe("1920 \u00D7 1080");
    expect(TIMES).toBe("\u00D7");
    expect(dimensions(1920, 1080)).toBe(`1920${" "}\u00D7${" "}1080`);
  });

  it("copies the ratio verbatim", () => {
    expect(copyRatio("16:9")).toBe("16:9");
  });

  it("copies a CSS aspect-ratio declaration", () => {
    expect(copyCss("16:9")).toBe("aspect-ratio: 16 / 9;");
  });

  it("copies a one-line summary", () => {
    expect(
      copySummary({ w: 1920, h: 1080, ratio: "16:9", decimal: "1.778:1", megapixels: "2.07" }),
    ).toBe("1920 \u00D7 1080 px \u00B7 16:9 (1.778:1) \u00B7 2.07 MP");
  });
});

describe("renderedText", () => {
  it("shows CSS pixels only at DPR 1", () => {
    expect(renderedText(640, 360, 1)).toBe("Rendered 640 \u00D7 360 CSS px");
  });

  it("appends device pixels when DPR differs from 1", () => {
    expect(renderedText(640, 360, 2)).toBe(
      "Rendered 640 \u00D7 360 CSS px (1280 \u00D7 720 device px at 2x)",
    );
  });

  it("rounds fractional CSS pixels to whole numbers", () => {
    expect(renderedText(640.4, 360.6, 1)).toBe("Rendered 640 \u00D7 361 CSS px");
  });
});

describe("percent", () => {
  it("rounds to one decimal", () => {
    expect(percent(33.3333)).toBe("33.3%");
    expect(percent(25)).toBe("25.0%");
  });
});

describe("provenance notes", () => {
  it("labels a video stream", () => {
    expect(sourceNote({ naturalSource: "stream", density: null, estimate: false })).toBe(
      "Current stream",
    );
  });

  it("reports any measured density, not only 2x", () => {
    expect(sourceNote({ naturalSource: "file", density: 1.5, estimate: false })).toBe(
      "served at 1.5x",
    );
    expect(sourceNote({ naturalSource: "file", density: 3, estimate: false })).toBe("served at 3x");
    expect(sourceNote({ naturalSource: "file", density: 1, estimate: false })).toBeNull();
  });

  it("marks an image-set() candidate as a best guess", () => {
    expect(sourceNote({ naturalSource: "file", density: 2, estimate: true })).toBe(
      "served at 2x · image-set() candidate, best guess",
    );
  });

  it("labels viewBox units and never calls them pixels", () => {
    expect(sourceNote({ naturalSource: "viewBox", density: null, estimate: false })).toBe(
      "viewBox units, not pixels",
    );
    expect(viewBoxLine(24, 24)).toBe("24 \u00D7 24 viewBox units");
  });
});
