import { assert, describe, expect, it } from "vitest";
import { frac, simplifyRatio } from "@/lib/ratio";
import {
  PROPORTION_STRIP,
  ULTRAWIDE_SPECS,
  UWQHD_EXTRA_WIDTH_VS_STRICT,
  deriveUltrawideSpec,
  formatExact,
  formatFixed,
} from "@/lib/ultrawide-specs";

const EXPECTED = [
  {
    resolution: "3440 × 1440",
    exactRatio: "43:18",
    decimalRatio: "2.39:1",
    halfSize: "1720 × 720",
    megapixels: "4.95",
    strict21x9Width: "3360",
    strictExact: true,
    content: "2560",
    contentExact: true,
    bar: "440",
    barExact: true,
    fill: "74.4%",
    ppi: "109.68",
  },
  {
    resolution: "2560 × 1080",
    exactRatio: "64:27",
    decimalRatio: "2.37:1",
    halfSize: "1280 × 540",
    megapixels: "2.76",
    strict21x9Width: "2520",
    strictExact: true,
    content: "1920",
    contentExact: true,
    bar: "320",
    barExact: true,
    fill: "75.0%",
    ppi: "95.81",
  },
  {
    resolution: "3840 × 1600",
    exactRatio: "12:5",
    decimalRatio: "2.40:1",
    halfSize: "1920 × 800",
    megapixels: "6.14",
    strict21x9Width: "3733.33",
    strictExact: false,
    content: "2844.44",
    contentExact: false,
    bar: "497.78",
    barExact: false,
    fill: "74.1%",
    ppi: "109.47",
  },
  {
    resolution: "5120 × 2160",
    exactRatio: "64:27",
    decimalRatio: "2.37:1",
    halfSize: "2560 × 1080",
    megapixels: "11.06",
    strict21x9Width: "5040",
    strictExact: true,
    content: "3840",
    contentExact: true,
    bar: "640",
    barExact: true,
    fill: "75.0%",
    ppi: "138.92",
  },
  {
    resolution: "5120 × 1440",
    exactRatio: "32:9",
    decimalRatio: "3.56:1",
    halfSize: "2560 × 720",
    megapixels: "7.37",
    strict21x9Width: "3360",
    strictExact: true,
    content: "2560",
    contentExact: true,
    bar: "1280",
    barExact: true,
    fill: "50.0%",
    ppi: "108.54",
  },
] as const;

const EXPECTED_STRIP = [
  { exactRatio: "16:9", widthFrac: frac(1n, 2n), widthPctLabel: "50%" },
  { exactRatio: "7:3", widthFrac: frac(21n, 32n), widthPctLabel: "65.63%" },
  { exactRatio: "64:27", widthFrac: frac(2n, 3n), widthPctLabel: "66.67%" },
  { exactRatio: "43:18", widthFrac: frac(43n, 64n), widthPctLabel: "67.19%" },
  { exactRatio: "12:5", widthFrac: frac(27n, 40n), widthPctLabel: "67.5%" },
  { exactRatio: "32:9", widthFrac: frac(1n, 1n), widthPctLabel: "100%" },
] as const;

describe("ultrawide monitor specs", () => {
  it("has five rows in the documented order", () => {
    expect(ULTRAWIDE_SPECS.map(s => s.resolution)).toEqual(EXPECTED.map(e => e.resolution));
  });

  EXPECTED.forEach((e, i) => {
    it(`${e.resolution} derives exact ratio, sizes, MP, 16:9 bars, exactness flags and PPI`, () => {
      const s = ULTRAWIDE_SPECS[i];
      assert(s !== undefined, `Missing spec at index ${i}`);
      const [a, b] = simplifyRatio(frac(BigInt(s.width)), frac(BigInt(s.height)));
      expect(`${a}:${b}`).toBe(e.exactRatio);
      expect(s.exactRatio).toBe(e.exactRatio);
      expect(s.decimalRatio).toBe(e.decimalRatio);
      expect(s.halfSize).toBe(e.halfSize);
      expect(s.megapixels).toBe(e.megapixels);
      expect(s.strict21x9Width).toBe(e.strict21x9Width);
      expect(s.strict21x9WidthIsExact).toBe(e.strictExact);
      expect(s.sixteenNineContentWidth).toBe(e.content);
      expect(s.sixteenNineContentWidthIsExact).toBe(e.contentExact);
      expect(s.sixteenNineBarEachSide).toBe(e.bar);
      expect(s.sixteenNineBarEachSideIsExact).toBe(e.barExact);
      expect(s.sixteenNineAreaPercent).toBe(e.fill);
      expect(s.ppi).toBe(e.ppi);
    });
  });

  it("flags all three calculated columns on 3840 × 1600 as rounded and every other row as exact", () => {
    for (const s of ULTRAWIDE_SPECS) {
      const expectedExact = s.resolution !== "3840 × 1600";
      expect(s.strict21x9WidthIsExact).toBe(expectedExact);
      expect(s.sixteenNineContentWidthIsExact).toBe(expectedExact);
      expect(s.sixteenNineBarEachSideIsExact).toBe(expectedExact);
    }
  });

  it("3440 × 1440 is 80 px wider than strict 21:9 at 1440 px", () => {
    expect(UWQHD_EXTRA_WIDTH_VS_STRICT).toBe("80");
  });

  it("formatExact and formatFixed round half up with BigInt", () => {
    expect(formatExact(frac(11200n, 3n))).toBe("3733.33");
    expect(formatExact(frac(4480n, 9n))).toBe("497.78");
    expect(formatExact(frac(3360n))).toBe("3360");
    expect(formatFixed(frac(12n, 5n), 2)).toBe("2.40");
    expect(formatFixed(frac(43n, 18n), 2)).toBe("2.39");
  });

  it("rejects invalid monitor dimensions, non-positive diagonals, and sub-16:9 ratios", () => {
    expect(() =>
      deriveUltrawideSpec({ width: 3440.5, height: 1440, panelClass: "Bad", nominalDiagonalIn: 34 }),
    ).toThrow(RangeError);
    expect(() =>
      deriveUltrawideSpec({ width: 3440, height: 1440, panelClass: "Bad", nominalDiagonalIn: 0 }),
    ).toThrow(RangeError);
    expect(() =>
      deriveUltrawideSpec({ width: 1600, height: 1200, panelClass: "4:3", nominalDiagonalIn: 24 }),
    ).toThrow(RangeError);
  });
});

describe("proportion strip", () => {
  it("matches exact fractions, CSS widths, and labels from 16:9 to 32:9", () => {
    expect(PROPORTION_STRIP).toHaveLength(EXPECTED_STRIP.length);
    EXPECTED_STRIP.forEach((expected, i) => {
      const actual = PROPORTION_STRIP[i];
      assert(actual !== undefined, `Missing strip entry at index ${i}`);
      expect(actual.exactRatio).toBe(expected.exactRatio);
      expect(actual.widthFrac).toEqual(expected.widthFrac);
      expect(actual.widthPct).toBeCloseTo((Number(expected.widthFrac.n) / Number(expected.widthFrac.d)) * 100, 10);
      expect(actual.widthPctLabel).toBe(expected.widthPctLabel);
    });
  });

  it("is strictly ascending in width and ends at 100% for 32:9", () => {
    let prev = PROPORTION_STRIP[0];
    assert(prev !== undefined, "PROPORTION_STRIP must not be empty");
    for (const cur of PROPORTION_STRIP.slice(1)) {
      expect(cur.widthFrac.n * prev.widthFrac.d > prev.widthFrac.n * cur.widthFrac.d).toBe(true);
      expect(cur.widthPct).toBeGreaterThan(prev.widthPct);
      prev = cur;
    }
    expect(prev.widthFrac).toEqual({ n: 1n, d: 1n });
    expect(prev.widthPct).toBe(100);
    expect(prev.widthPctLabel).toBe("100%");
  });
});
