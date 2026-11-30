import { describe, expect, it } from "vitest";
import { matchImageRatio } from "../../src/lib/image-ratio-match";
import { deriveLadderRow, type LadderStatus } from "../../src/lib/social-specs";
import {
  analyzeMeasured,
  analyzeNatural,
  analyzeRational,
  decimalToFrac,
  numberToFrac,
} from "../src/shared/analyze";

describe("analyzeNatural", () => {
  it("describes 1920 × 1080 as an exact 16:9 landscape", () => {
    const facts = analyzeNatural(1920, 1080);
    expect(facts.ratio).toBe("16:9");
    expect(facts.decimal).toBe("1.778:1");
    expect(facts.megapixels).toBe("2.07");
    expect(facts.orientation).toBe("Landscape");
    expect(facts.match).toEqual({ kind: "exact", label: "16:9" });
  });

  it("flags 1082 × 1350 as near 4:5, cropping to 1080 × 1350", () => {
    const facts = analyzeNatural(1082, 1350);
    expect(facts.ratio).toBe("541:675");
    expect(facts.decimal).toBe("0.801:1");
    expect(facts.megapixels).toBe("1.46");
    expect(facts.orientation).toBe("Portrait");
    expect(facts.match).toMatchObject({
      kind: "near",
      label: "4:5",
      action: "crop",
      targetWidth: 1080,
      targetHeight: 1350,
      adjustment: "Crop to 1080 \u00D7 1350 px",
    });
  });

  it("flags 1080 × 1349 as near 4:5, padding to 1080 × 1350", () => {
    const facts = analyzeNatural(1080, 1349);
    expect(facts.match).toMatchObject({
      kind: "near",
      action: "pad",
      targetWidth: 1080,
      targetHeight: 1350,
      adjustment: "Pad to 1080 \u00D7 1350 px",
    });
  });

  it("gives 1200 × 630 the link-preview hint and no ratio match", () => {
    const facts = analyzeNatural(1200, 630);
    expect(facts.ratio).toBe("40:21");
    expect(facts.decimal).toBe("1.905:1");
    expect(facts.match).toBeNull();
    expect(facts.hint).toBe("About 1.91:1 \u00B7 link preview size");
  });

  it("describes 800 × 800 as a square 1:1", () => {
    const facts = analyzeNatural(800, 800);
    expect(facts.ratio).toBe("1:1");
    expect(facts.orientation).toBe("Square");
    expect(facts.match).toEqual({ kind: "exact", label: "1:1" });
    expect(facts.hint).toBe("Square post");
  });

  it("leaves 1370 × 240 without a match or a hint", () => {
    const facts = analyzeNatural(1370, 240);
    expect(facts.ratio).toBe("137:24");
    expect(facts.match).toBeNull();
    expect(facts.hint).toBeNull();
  });

  it("returns empty facts for non-positive input", () => {
    expect(analyzeNatural(0, 100).ratio).toBeNull();
    expect(analyzeNatural(100, 0).ratio).toBeNull();
    expect(analyzeNatural(-1, 10).ratio).toBeNull();
  });
});

describe("megapixel parity with deriveLadderRow", () => {
  const sizes: [number, number][] = [
    [1920, 1080],
    [1082, 1350],
    [3840, 2160],
    [640, 360],
    [1200, 630],
  ];

  it.each(sizes)("matches deriveLadderRow for %i × %i", (w, h) => {
    const status: LadderStatus = "example";
    const row = deriveLadderRow({ width: w, height: h, label: "t", status });
    expect(analyzeNatural(w, h).megapixels).toBe(row.megapixels);
  });
});

describe("non-integer safety", () => {
  it("never calls matchImageRatio with non-integers (which would throw)", () => {
    expect(() => matchImageRatio(100.5, 50)).toThrow();
    // The analyzer routes non-integers to the exact rational path instead.
    expect(() => analyzeNatural(100.5, 50.25)).not.toThrow();
  });

  it("gives a non-integer size an exact ratio but no megapixels or match", () => {
    const facts = analyzeNatural(120.5, 60.25);
    expect(facts.ratio).not.toBeNull();
    expect(facts.megapixels).toBeNull();
    expect(facts.match).toBeNull();
  });

  it("handles a fractional viewBox size through analyzeRational", () => {
    const facts = analyzeRational(numberToFrac(24), numberToFrac(24));
    expect(facts.ratio).toBe("1:1");
    expect(facts.megapixels).toBeNull();
    expect(facts.match).toBeNull();

    const wide = analyzeRational(numberToFrac(120), numberToFrac(60));
    expect(wide.ratio).toBe("2:1");
    expect(wide.orientation).toBe("Landscape");
  });
});

describe("exact number conversion", () => {
  it("converts exponent forms exactly instead of rounding to millionths", () => {
    expect(numberToFrac(1e-7)).toEqual({ n: 1n, d: 10_000_000n });
    expect(numberToFrac(2.5e-8)).toEqual({ n: 1n, d: 40_000_000n });
    expect(numberToFrac(1e21)).toEqual({ n: 10n ** 21n, d: 1n });
  });

  it("parses SVG number syntax with signs, fractions and exponents", () => {
    expect(decimalToFrac("2.5E3")).toEqual({ n: 2500n, d: 1n });
    expect(decimalToFrac(".5")).toEqual({ n: 1n, d: 2n });
    expect(decimalToFrac("+12.")).toEqual({ n: 12n, d: 1n });
    expect(decimalToFrac("1e-7")).toEqual({ n: 1n, d: 10_000_000n });
    expect(decimalToFrac("abc")).toBeNull();
    expect(decimalToFrac("1e99999")).toBeNull();
  });

  it("gives a tiny ratio an exact answer", () => {
    expect(analyzeRational(numberToFrac(1e-7), numberToFrac(2e-7)).ratio).toBe("1:2");
  });
});

describe("analyzeMeasured", () => {
  it("never treats an integer viewBox as raster pixels", () => {
    const facts = analyzeMeasured(24, 24, "viewBox");
    expect(facts.ratio).toBe("1:1");
    expect(facts.megapixels).toBeNull();
    expect(facts.match).toBeNull();
    expect(facts.hint).toBeNull();
  });

  it("uses the full raster path for file pixels", () => {
    const facts = analyzeMeasured(1920, 1080, "file");
    expect(facts.megapixels).toBe("2.07");
    expect(facts.match).not.toBeNull();
  });
});
