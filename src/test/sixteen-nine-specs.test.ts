import { assert, describe, expect, it } from "vitest";
import { frac, simplifyRatio } from "@/lib/ratio";
import {
  NEAR_SIXTEEN_NINE_SPECS,
  SIXTEEN_NINE_EXAMPLES,
  SIXTEEN_NINE_SPECS,
  deriveNearSixteenNineSpec,
  deriveSixteenNineSpec,
  divisibilityLabel,
  type DivisibilityLabel,
} from "@/lib/sixteen-nine-specs";

const EXPECTED: readonly [string, string, DivisibilityLabel, DivisibilityLabel][] = [
  ["560 × 315", "0.18", "÷16", "odd"],
  ["640 × 360", "0.23", "÷16", "÷8"],
  ["960 × 540", "0.52", "÷16", "÷4"],
  ["1024 × 576", "0.59", "÷16", "÷16"],
  ["1280 × 720", "0.92", "÷16", "÷16"],
  ["1440 × 810", "1.17", "÷16", "÷2"],
  ["1600 × 900", "1.44", "÷16", "÷4"],
  ["1920 × 1080", "2.07", "÷16", "÷8"],
  ["2560 × 1440", "3.69", "÷16", "÷16"],
  ["3200 × 1800", "5.76", "÷16", "÷8"],
  ["3840 × 2160", "8.29", "÷16", "÷16"],
  ["5120 × 2880", "14.75", "÷16", "÷16"],
  ["7680 × 4320", "33.18", "÷16", "÷16"],
];

describe("SIXTEEN_NINE_SPECS", () => {
  it("lists 13 exact 16:9 rows in strictly ascending width order", () => {
    expect(SIXTEEN_NINE_SPECS).toHaveLength(13);
    let previous = 0;
    for (const spec of SIXTEEN_NINE_SPECS) {
      expect(spec.width).toBeGreaterThan(previous);
      previous = spec.width;
      const [a, b] = simplifyRatio(frac(BigInt(spec.width)), frac(BigInt(spec.height)));
      expect(`${a}:${b}`).toBe("16:9");
      expect(spec.exactRatio).toBe("16:9");
    }
  });

  it("matches the fixture megapixels and divisibility labels", () => {
    expect(SIXTEEN_NINE_SPECS.map(s => s.resolution)).toEqual(EXPECTED.map(e => e[0]));
    for (const [resolution, megapixels, widthLabel, heightLabel] of EXPECTED) {
      const spec = SIXTEEN_NINE_SPECS.find(s => s.resolution === resolution);
      assert(spec, `Missing ${resolution}`);
      expect(spec.megapixels).toBe(megapixels);
      expect(spec.widthDivisibility).toBe(widthLabel);
      expect(spec.heightDivisibility).toBe(heightLabel);
      expect(spec.bothDivisibleBy16).toBe(widthLabel === "÷16" && heightLabel === "÷16");
    }
  });

  it("makes both sides divisible by 16 if and only if the width is a multiple of 256", () => {
    for (let k = 1n; k <= 500n; k++) {
      const w = 16n * k;
      const h = 9n * k;
      expect(w % 16n === 0n && h % 16n === 0n).toBe(w % 256n === 0n);
    }
    for (const spec of SIXTEEN_NINE_SPECS) {
      expect(spec.bothDivisibleBy16).toBe(spec.width % 256 === 0);
    }
  });

  it("formats megapixels with exact BigInt precision for large safe-integer sizes", () => {
    const huge = deriveSixteenNineSpec({
      width: 9007199254740976,
      height: 5066549580791799,
      standard: "Max safe 16:9",
    });
    expect(huge.exactRatio).toBe("16:9");
    expect(huge.megapixels).toBe("45635421608216096324294730.06");
    expect(huge.widthDivisibility).toBe("÷16");
    expect(huge.heightDivisibility).toBe("odd");
  });
});

describe("divisibilityLabel", () => {
  it("returns the highest power-of-two factor up to 16", () => {
    expect(divisibilityLabel(32n)).toBe("÷16");
    expect(divisibilityLabel(24n)).toBe("÷8");
    expect(divisibilityLabel(12n)).toBe("÷4");
    expect(divisibilityLabel(6n)).toBe("÷2");
    expect(divisibilityLabel(9n)).toBe("odd");
  });

  it("rejects zero and negative values", () => {
    expect(() => divisibilityLabel(0n)).toThrow(RangeError);
    expect(() => divisibilityLabel(-16n)).toThrow(RangeError);
  });
});

describe("near-16:9 sizes", () => {
  const NEAR = [
    { width: 1366, height: 768, standard: "WXGA laptop display", ratio: "683:384", trueWidth: "≈ 1365.33 px" },
    { width: 854, height: 480, standard: "FWVGA (480p widescreen)", ratio: "427:240", trueWidth: "≈ 853.33 px" },
  ] as const;

  it("keeps 1366 × 768 and 854 × 480 out of the true 16:9 table", () => {
    for (const near of NEAR) {
      expect(SIXTEEN_NINE_SPECS.some(s => s.width === near.width && s.height === near.height)).toBe(false);
      expect(() => deriveSixteenNineSpec(near)).toThrow(RangeError);
    }
  });

  it("lists them with exact ratios and the strict 16:9 width at native height", () => {
    expect(NEAR_SIXTEEN_NINE_SPECS).toHaveLength(2);
    for (const near of NEAR) {
      const spec = NEAR_SIXTEEN_NINE_SPECS.find(s => s.width === near.width && s.height === near.height);
      assert(spec, `Missing ${near.width} × ${near.height}`);
      expect(spec.standard).toBe(near.standard);
      expect(spec.resolution).toBe(`${near.width} × ${near.height}`);
      expect(spec.exactRatio).toBe(near.ratio);
      expect(spec.decimalRatio).toBe("1.78:1");
      expect(spec.trueSixteenNineWidthAtHeight).toBe(near.trueWidth);
      expect(spec.widthDifferenceAtHeight).toBe("+0.67 px");
    }
  });

  it("formats negative differences for narrower-than-16:9 sizes", () => {
    const roundedNarrower = deriveNearSixteenNineSpec({
      width: 1365,
      height: 768,
      standard: "Narrower rounded",
    });
    expect(roundedNarrower.trueSixteenNineWidthAtHeight).toBe("≈ 1365.33 px");
    expect(roundedNarrower.widthDifferenceAtHeight).toBe("−0.33 px");

    const exactNarrower = deriveNearSixteenNineSpec({
      width: 1918,
      height: 1080,
      standard: "Narrower exact",
    });
    expect(exactNarrower.trueSixteenNineWidthAtHeight).toBe("1920 px");
    expect(exactNarrower.widthDifferenceAtHeight).toBe("−2 px");
  });

  it("rejects exact 16:9 sizes", () => {
    expect(() => deriveNearSixteenNineSpec({ width: 1920, height: 1080, standard: "Full HD" })).toThrow(RangeError);
  });
});

describe("input validation", () => {
  it("rejects non-positive and non-integer sizes", () => {
    for (const bad of [
      { width: 0, height: 0, standard: "zero" },
      { width: -16, height: -9, standard: "negative" },
      { width: 16.5, height: 9, standard: "fraction" },
      { width: Number.MAX_SAFE_INTEGER + 1, height: 9, standard: "unsafe" },
    ]) {
      expect(() => deriveSixteenNineSpec(bad)).toThrow(RangeError);
      expect(() => deriveNearSixteenNineSpec(bad)).toThrow(RangeError);
    }
  });
});

describe("SIXTEEN_NINE_EXAMPLES", () => {
  it("keeps the five historical calculator presets", () => {
    expect(SIXTEEN_NINE_EXAMPLES).toEqual([
      [640, 360, "nHD"],
      [1280, 720, "HD 720p"],
      [1920, 1080, "Full HD 1080p"],
      [2560, 1440, "QHD 1440p"],
      [3840, 2160, "4K UHD"],
    ]);
  });
});
