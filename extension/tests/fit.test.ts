import { describe, expect, it } from "vitest";
import { classifyFit, reachesStretchThreshold } from "../src/shared/fit";
import type { FitMode, MediaFacts, MediaKind } from "../src/shared/types";

function facts(
  kind: MediaKind,
  natural: { w: number; h: number } | null,
  box: { w: number; h: number },
  fit: FitMode | "custom",
): MediaFacts {
  return { kind, natural, naturalSource: natural ? "file" : "none", box, fit, dpr: 1 };
}

const HERO = { w: 1600, h: 900 };

describe("classifyFit", () => {
  it("calls a matching box an exact fit", () => {
    const fit = classifyFit(facts("image", HERO, { w: 320, h: 180 }, "fill"));
    expect(fit.state).toBe("exact");
    expect(fit.text).toBe("Normal display · not distorted");
    expect(fit.destructive).toBe(false);
  });

  it("reports cover cropping with 56.3% visible and sides trimmed", () => {
    const fit = classifyFit(facts("image", HERO, { w: 200, h: 200 }, "cover"));
    expect(fit.state).toBe("cropped");
    expect(fit.visiblePct).toBeCloseTo(56.25, 4);
    expect(fit.text).toBe("Cropped (object-fit: cover) \u00B7 56.3% visible \u00B7 sides trimmed");
  });

  it("reports contain letterboxing with bars top and bottom", () => {
    const fit = classifyFit(facts("image", HERO, { w: 200, h: 200 }, "contain"));
    expect(fit.state).toBe("letterboxed");
    expect(fit.text).toBe("Letterboxed (object-fit: contain) \u00B7 bars top & bottom");
  });

  it("reports a fill box 33.3% taller as stretched in the destructive colour", () => {
    const fit = classifyFit(facts("image", HERO, { w: 320, h: 240 }, "fill"));
    expect(fit.state).toBe("stretched");
    expect(fit.destructive).toBe(true);
    expect(fit.direction).toBe("taller");
    expect(fit.text).toBe("Distorted: stretched 33.3% taller");
  });

  it("reports a fill box 25.0% wider as stretched", () => {
    const fit = classifyFit(facts("image", HERO, { w: 400, h: 180 }, "fill"));
    expect(fit.state).toBe("stretched");
    expect(fit.direction).toBe("wider");
    expect(fit.text).toBe("Distorted: stretched 25.0% wider");
  });

  it("treats a sub-pixel mismatch (333 × 187) as exact", () => {
    const fit = classifyFit(facts("image", HERO, { w: 333, h: 187 }, "fill"));
    expect(fit.state).toBe("exact");
    expect(fit.text).toBe("Normal display · not distorted");
  });

  it("treats a within-2% fill (1000 × 570) as exact within 2%", () => {
    const fit = classifyFit(facts("image", HERO, { w: 1000, h: 570 }, "fill"));
    expect(fit.state).toBe("exact");
    expect(fit.text).toBe("Normal display (within 2%)");
  });

  it("reports a portrait source cropped top and bottom under cover", () => {
    const fit = classifyFit(facts("image", { w: 900, h: 1600 }, { w: 200, h: 200 }, "cover"));
    expect(fit.state).toBe("cropped");
    expect(fit.direction).toBe("top-bottom");
    expect(fit.text).toBe(
      "Cropped (object-fit: cover) \u00B7 56.3% visible \u00B7 top & bottom trimmed",
    );
  });

  it("reports object-fit: none larger than the box as cropped", () => {
    const fit = classifyFit(facts("image", { w: 400, h: 300 }, { w: 100, h: 100 }, "none"));
    expect(fit.state).toBe("cropped");
    expect(fit.text).toBe("Shown at natural size · clipped by box");
  });

  it("reports object-fit: none smaller than the box as unscaled", () => {
    const fit = classifyFit(facts("image", { w: 50, h: 50 }, { w: 100, h: 100 }, "none"));
    expect(fit.state).toBe("unscaled");
    expect(fit.text).toBe("Shown at natural size · not scaled");
  });

  it("treats scale-down that fits as unscaled and otherwise as contain", () => {
    const fits = classifyFit(facts("image", { w: 50, h: 50 }, { w: 100, h: 100 }, "scale-down"));
    expect(fits.state).toBe("unscaled");

    const shrinks = classifyFit(
      facts("image", { w: 400, h: 300 }, { w: 100, h: 100 }, "scale-down"),
    );
    expect(shrinks.state).toBe("letterboxed");
  });

  it("returns unknown for a null natural size or a zero box", () => {
    expect(classifyFit(facts("image", null, { w: 100, h: 100 }, "fill")).state).toBe("unknown");
    expect(classifyFit(facts("image", HERO, { w: 0, h: 0 }, "fill")).state).toBe("unknown");
    expect(classifyFit(facts("image", HERO, { w: 100, h: 100 }, "custom")).state).toBe("unknown");
  });

  it("uses background-size wording instead of object-fit for backgrounds", () => {
    const bg = classifyFit(facts("background", HERO, { w: 200, h: 200 }, "cover"));
    expect(bg.text).toBe(
      "Cropped (background-size: cover) \u00B7 56.3% visible \u00B7 sides trimmed",
    );
    const image = classifyFit(facts("image", HERO, { w: 200, h: 200 }, "cover"));
    expect(image.text).toContain("object-fit: cover");
  });
});

describe("2% stretch threshold", () => {
  it("classifies exactly 2% as stretched (natural 2 × 5 in a 204 × 500 box)", () => {
    // The floating quotient gives 0.019999999999999796 here; the cross-product test does not.
    const fit = classifyFit(facts("image", { w: 2, h: 5 }, { w: 204, h: 500 }, "fill"));
    expect(fit.state).toBe("stretched");
    expect(fit.direction).toBe("wider");
  });

  it("classifies exactly 2% taller as stretched", () => {
    const fit = classifyFit(facts("image", { w: 5, h: 2 }, { w: 500, h: 204 }, "fill"));
    expect(fit.state).toBe("stretched");
    expect(fit.direction).toBe("taller");
  });

  it("keeps just below 2% within tolerance and just above 2% stretched, both directions", () => {
    expect(reachesStretchThreshold(1000, 1000, 1019.9, 1000)).toBe(false);
    expect(reachesStretchThreshold(1000, 1000, 1000, 1019.9)).toBe(false);
    expect(reachesStretchThreshold(1000, 1000, 1020, 1000)).toBe(true);
    expect(reachesStretchThreshold(1000, 1000, 1000, 1020)).toBe(true);
    expect(reachesStretchThreshold(1000, 1000, 1020.1, 1000)).toBe(true);
    expect(reachesStretchThreshold(1000, 1000, 1000, 1020.1)).toBe(true);
  });

  it("handles fractional CSS sizes at the threshold", () => {
    expect(reachesStretchThreshold(100, 100, 102.00000000000001, 100)).toBe(true);
    expect(reachesStretchThreshold(100, 100, 101.99, 100)).toBe(false);
  });
});
