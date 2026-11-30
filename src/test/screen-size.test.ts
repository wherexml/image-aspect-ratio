import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { frac } from "@/lib/ratio";
import {
  CM_PER_INCH,
  SIXTEEN_NINE_DIAGONALS,
  SIXTEEN_NINE_SCREEN_ROWS,
  ULTRAWIDE_SCREEN_ROWS,
  deriveScreenSize,
  deriveSixteenNineInside,
  inchesFromCm,
  sqrtRounded,
} from "@/lib/screen-size";

const SIXTEEN_NINE_EXPECTED = [
  [24, "20.92", "11.77", "53.1", "29.9", "246.1"],
  [27, "23.53", "13.24", "59.8", "33.6", "311.5"],
  [32, "27.89", "15.69", "70.8", "39.8", "437.6"],
  [43, "37.48", "21.08", "95.2", "53.5", "790.1"],
  [55, "47.94", "26.96", "121.8", "68.5", "1292.6"],
  [65, "56.65", "31.87", "143.9", "80.9", "1805.3"],
  [75, "65.37", "36.77", "166.0", "93.4", "2403.6"],
  [85, "74.08", "41.67", "188.2", "105.8", "3087.2"],
  [100, "87.16", "49.03", "221.4", "124.5", "4273.0"],
  [120, "104.59", "58.83", "265.7", "149.4", "6153.1"],
] as const;

const ULTRAWIDE_EXPECTED = [
  { resolution: "3440 × 1440", exactRatio: "43:18", diag: 34, widthIn: "31.36", heightIn: "13.13", widthCm: "79.7", heightCm: "33.3", pictureWidthIn: "23.34", barEachSideIn: "4.01", barEachSideCm: "10.2", equivalentDiagonalIn: "26.78" },
  { resolution: "2560 × 1080", exactRatio: "64:27", diag: 29, widthIn: "26.72", heightIn: "11.27", widthCm: "67.9", heightCm: "28.6", pictureWidthIn: "20.04", barEachSideIn: "3.34", barEachSideCm: "8.5", equivalentDiagonalIn: "22.99" },
  { resolution: "3840 × 1600", exactRatio: "12:5", diag: 38, widthIn: "35.08", heightIn: "14.62", widthCm: "89.1", heightCm: "37.1", pictureWidthIn: "25.98", barEachSideIn: "4.55", barEachSideCm: "11.5", equivalentDiagonalIn: "29.81" },
  { resolution: "5120 × 2160", exactRatio: "64:27", diag: 40, widthIn: "36.85", heightIn: "15.55", widthCm: "93.6", heightCm: "39.5", pictureWidthIn: "27.64", barEachSideIn: "4.61", barEachSideCm: "11.7", equivalentDiagonalIn: "31.71" },
  { resolution: "5120 × 1440", exactRatio: "32:9", diag: 49, widthIn: "47.17", heightIn: "13.27", widthCm: "119.8", heightCm: "33.7", pictureWidthIn: "23.58", barEachSideIn: "11.79", barEachSideCm: "30.0", equivalentDiagonalIn: "27.06" },
] as const;

/** "31.36" → 3136n, for exact comparisons in hundredths. */
const hundredths = (value: string) => BigInt(value.replace(".", ""));

describe("16:9 screen size rows", () => {
  it("covers the ten listed diagonals in order", () => {
    expect(SIXTEEN_NINE_DIAGONALS).toEqual([24, 27, 32, 43, 55, 65, 75, 85, 100, 120]);
    expect(SIXTEEN_NINE_SCREEN_ROWS.map(r => r.diagonalIn)).toEqual(SIXTEEN_NINE_EXPECTED.map(e => e[0]));
  });

  SIXTEEN_NINE_EXPECTED.forEach(([diagonalIn, widthIn, heightIn, widthCm, heightCm, areaSqIn], i) => {
    it(`${diagonalIn} in matches every column`, () => {
      expect(SIXTEEN_NINE_SCREEN_ROWS[i]).toEqual({ diagonalIn, widthIn, heightIn, widthCm, heightCm, areaSqIn });
    });
  });
});

describe("ultrawide screen size rows", () => {
  it("has the five ultrawide panels in order", () => {
    expect(ULTRAWIDE_SCREEN_ROWS.map(r => r.resolution)).toEqual(ULTRAWIDE_EXPECTED.map(e => e.resolution));
  });

  ULTRAWIDE_EXPECTED.forEach((e, i) => {
    it(`${e.resolution} matches every column at ${e.diag} in`, () => {
      const row = ULTRAWIDE_SCREEN_ROWS[i]!;
      expect(row.exactRatio).toBe(e.exactRatio);
      expect(row.nominalDiagonalIn).toBe(e.diag);
      expect(row.widthIn).toBe(e.widthIn);
      expect(row.heightIn).toBe(e.heightIn);
      expect(row.widthCm).toBe(e.widthCm);
      expect(row.heightCm).toBe(e.heightCm);
      expect(row.pictureWidthIn).toBe(e.pictureWidthIn);
      expect(row.barEachSideIn).toBe(e.barEachSideIn);
      expect(row.barEachSideCm).toBe(e.barEachSideCm);
      expect(row.equivalentDiagonalIn).toBe(e.equivalentDiagonalIn);
    });
  });

  it("picture width plus two bars equals the screen width within 0.01 in", () => {
    for (const row of ULTRAWIDE_SCREEN_ROWS) {
      const diff = hundredths(row.pictureWidthIn) + 2n * hundredths(row.barEachSideIn) - hundredths(row.widthIn);
      expect(diff >= -1n && diff <= 1n, row.resolution).toBe(true);
    }
  });

  it("keeps the panel class labels from ultrawide-specs", () => {
    expect(ULTRAWIDE_SCREEN_ROWS.map(r => r.panelClass)).toEqual([
      "UWQHD",
      "UW-FHD",
      "UW-QHD+",
      "5K2K (WUHD)",
      "Super Ultrawide (DQHD)",
    ]);
  });
});

describe("extra fixtures", () => {
  it("16:9 at 100 cm entered", () => {
    const size = deriveScreenSize(16n, 9n, inchesFromCm(frac(100n)));
    expect(size.widthIn).toBe("34.31");
    expect(size.heightIn).toBe("19.30");
    expect(size.widthCm).toBe("87.2");
    expect(size.heightCm).toBe("49.0");
  });

  it("43:18 at 34.1 in", () => {
    const size = deriveScreenSize(43n, 18n, frac(341n, 10n));
    expect(size.widthIn).toBe("31.46");
    expect(size.heightIn).toBe("13.17");
    expect(size.widthCm).toBe("79.9");
    expect(size.heightCm).toBe("33.4");
  });

  it("sqrt(337) to six decimals", () => {
    expect(sqrtRounded(frac(337n), 6)).toBe(18357560n);
  });

  it("FAQ constants: √337 ≈ 18.3576, 16/√337 ≈ 0.8716, 9/√337 ≈ 0.4903", () => {
    expect(sqrtRounded(frac(337n), 4)).toBe(183576n);
    expect(sqrtRounded(frac(256n, 337n), 4)).toBe(8716n);
    expect(sqrtRounded(frac(81n, 337n), 4)).toBe(4903n);
  });
});

describe("sqrtRounded", () => {
  it("returns exact roots of perfect squares", () => {
    expect(sqrtRounded(frac(4n), 0)).toBe(2n);
    expect(sqrtRounded(frac(225n, 100n), 1)).toBe(15n);
    expect(sqrtRounded(frac(0n), 2)).toBe(0n);
    expect(sqrtRounded(frac(144n), 2)).toBe(1200n);
  });

  it("rounds half-way cases up", () => {
    expect(sqrtRounded(frac(225n, 100n), 0)).toBe(2n);
    expect(sqrtRounded(frac(625n, 100n), 0)).toBe(3n);
    expect(sqrtRounded(frac(1n, 16n), 1)).toBe(3n);
    expect(sqrtRounded(frac(49n, 400n), 1)).toBe(4n);
  });

  it("rounds other values to the nearest unit", () => {
    expect(sqrtRounded(frac(2n), 2)).toBe(141n);
    expect(sqrtRounded(frac(2n), 6)).toBe(1414214n);
    expect(sqrtRounded(frac(3n), 3)).toBe(1732n);
  });
});

describe("conversion and edge cases", () => {
  it("1 in is 254/100 cm and inchesFromCm inverts it", () => {
    expect(CM_PER_INCH).toEqual(frac(254n, 100n));
    expect(inchesFromCm(frac(254n, 100n))).toEqual(frac(1n));
    expect(inchesFromCm(frac(2540n))).toEqual(frac(1000n));
  });

  it("centimetres come from the unrounded fraction", () => {
    const size = deriveScreenSize(16n, 9n, frac(27n));
    expect(size.widthIn).toBe("23.53");
    expect(size.widthCm).toBe("59.8");
    // Same value as a direct root of width² × 2.54², with no inch rounding in between.
    const width2Cm = frac(729n * 256n * 254n * 254n, 337n * 10000n);
    expect(sqrtRounded(width2Cm, 1)).toBe(598n);
  });

  it("deriveSixteenNineInside is null below 16:9 and has zero bars at 16:9", () => {
    expect(deriveSixteenNineInside(4n, 3n, frac(27n))).toBeNull();
    const exact = deriveSixteenNineInside(16n, 9n, frac(27n))!;
    expect(exact.barEachSideIn).toBe("0.00");
    expect(exact.barEachSideCm).toBe("0.0");
    expect(exact.pictureWidthIn).toBe("23.53");
    expect(exact.equivalentDiagonalIn).toBe("27.00");
  });

  it("7:3 is wider than 16:9 and gets bars", () => {
    const inside = deriveSixteenNineInside(7n, 3n, frac(34n));
    expect(inside).not.toBeNull();
    expect(inside!.barEachSideIn).not.toBe("0.00");
  });

  it("reduces unreduced ratio input first", () => {
    expect(deriveScreenSize(3440n, 1440n, frac(34n))).toEqual(deriveScreenSize(43n, 18n, frac(34n)));
    expect(deriveSixteenNineInside(3440n, 1440n, frac(34n))).toEqual(deriveSixteenNineInside(43n, 18n, frac(34n)));
  });

  it("throws RangeError on non-positive ratio parts", () => {
    expect(() => deriveScreenSize(0n, 9n, frac(27n))).toThrow(RangeError);
    expect(() => deriveScreenSize(16n, 0n, frac(27n))).toThrow(RangeError);
    expect(() => deriveScreenSize(-16n, 9n, frac(27n))).toThrow(RangeError);
    expect(() => deriveSixteenNineInside(16n, -9n, frac(27n))).toThrow(RangeError);
  });

  it("handles a 1,000,000:1 ratio at 1000 in without overflow", () => {
    const size = deriveScreenSize(1_000_000n, 1n, frac(1000n));
    expect(size.widthIn).toBe("1000.00");
    expect(size.heightIn).toBe("0.00");
    expect(size.widthCm).toBe("2540.0");
    expect(size.heightCm).toBe("0.0");
    expect(size.areaSqIn).toBe("1.0");
  });

  it("module source has no Math. call", () => {
    const src = readFileSync(resolve(process.cwd(), "src/lib/screen-size.ts"), "utf8");
    expect(src).not.toMatch(/\bMath\./);
    expect(src).not.toMatch(/parseFloat|toFixed\(/);
  });
});
