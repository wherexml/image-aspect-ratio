import { assert, describe, expect, it } from "vitest";
import { frac, simplifyRatio } from "@/lib/ratio";
import { buildRatioPixelRow, formatIsoDateLong, RATIO_PIXEL_REFERENCE } from "@/lib/ratio-pixel-reference";

const EXPECTED_ORDER = ["1:1", "4:5", "3:4", "2:3", "4:3", "5:4", "3:2", "16:9", "9:16", "21:9"];

const rowFor = (ratio: string) => {
  const row = RATIO_PIXEL_REFERENCE.find(r => r.ratio === ratio);
  assert(row, `missing row ${ratio}`);
  return row;
};
const hasSize = (ratio: string, width: number, height: number) =>
  rowFor(ratio).sizes.some(s => s.width === width && s.height === height);

describe("ratio pixel reference", () => {
  it("lists 10 ratios in documented order with 3 sizes each", () => {
    expect(RATIO_PIXEL_REFERENCE.map(r => r.ratio)).toEqual(EXPECTED_ORDER);
    let total = 0;
    for (const row of RATIO_PIXEL_REFERENCE) {
      expect(row.sizes).toHaveLength(3);
      total += row.sizes.length;
    }
    expect(total).toBe(30);
    expect(new Set(RATIO_PIXEL_REFERENCE.map(r => r.id)).size).toBe(10);
  });

  it("reduces every dimension to its displayed row's exact simplified ratio in ascending order", () => {
    for (const row of RATIO_PIXEL_REFERENCE) {
      const match = /^(\d+):(\d+)$/.exec(row.ratio);
      assert(match, `invalid display ratio ${row.ratio}`);
      const [, labelW = "", labelH = ""] = match;
      const [expA, expB] = simplifyRatio(frac(BigInt(labelW)), frac(BigInt(labelH)));
      const expected = `${expA}:${expB}`;
      expect(row.ratio).toBe(`${row.rw}:${row.rh}`);
      expect(row.exactSimplified).toBe(expected);
      expect(row.sizes[0].width).toBeLessThan(row.sizes[1].width);
      expect(row.sizes[1].width).toBeLessThan(row.sizes[2].width);
      for (const s of row.sizes) {
        const [a, b] = simplifyRatio(frac(BigInt(s.width)), frac(BigInt(s.height)));
        expect(`${a}:${b}`, `${s.label} in ${row.ratio}`).toBe(expected);
        expect(s.label).toBe(`${s.width} × ${s.height}`);
      }
    }
  });

  it("keeps all 30 dimensions globally unique", () => {
    const seen = new Set<string>();
    for (const row of RATIO_PIXEL_REFERENCE) {
      for (const s of row.sizes) {
        const key = `${s.width}x${s.height}`;
        assert(!seen.has(key), `duplicate ${key}`);
        seen.add(key);
      }
    }
    expect(seen.size).toBe(30);
  });

  it("includes seeded search-query sizes in their exact rows", () => {
    expect(hasSize("4:5", 960, 1200)).toBe(true);
    expect(hasSize("3:4", 1086, 1448)).toBe(true);
    expect(hasSize("5:4", 1280, 1024)).toBe(true);
  });

  it("excludes 3440 × 1440 (43:18) from 21:9 and the whole table", () => {
    expect(hasSize("21:9", 3440, 1440)).toBe(false);
    for (const row of RATIO_PIXEL_REFERENCE) {
      for (const s of row.sizes) assert(!(s.width === 3440 && s.height === 1440), `3440 × 1440 found in ${row.ratio}`);
    }
    const [a, b] = simplifyRatio(frac(3440n), frac(1440n));
    expect(`${a}:${b}`).toBe("43:18");
  });

  it("throws RangeError for mismatched size, mismatched display ratio, duplicate sizes, or reversed order", () => {
    expect(() =>
      buildRatioPixelRow({ ratio: "21:9", rw: 21, rh: 9, sizes: [[1680, 720], [2520, 1080], [3440, 1440]], note: "bad" }),
    ).toThrow(RangeError);
    expect(() =>
      buildRatioPixelRow({ ratio: "16:9", rw: 1, rh: 1, sizes: [[512, 512], [1080, 1080], [2048, 2048]], note: "bad" }),
    ).toThrow(RangeError);
    expect(() =>
      buildRatioPixelRow({ ratio: "1:1", rw: 1, rh: 1, sizes: [[1080, 1080], [1080, 1080], [2048, 2048]], note: "dup" }),
    ).toThrow(RangeError);
    expect(() =>
      buildRatioPixelRow({ ratio: "1:1", rw: 1, rh: 1, sizes: [[2048, 2048], [1080, 1080], [512, 512]], note: "rev" }),
    ).toThrow(RangeError);
  });
});

describe("formatIsoDateLong", () => {
  it("formats ISO dates deterministically and preserves 4-digit years", () => {
    expect(formatIsoDateLong("2026-11-29")).toBe("November 29, 2026");
    expect(formatIsoDateLong("2026-01-01")).toBe("January 1, 2026");
    expect(formatIsoDateLong("2024-02-29")).toBe("February 29, 2024");
    expect(formatIsoDateLong("0001-01-01")).toBe("January 1, 0001");
  });

  it("rejects malformed or impossible dates", () => {
    for (const bad of ["", "2026-11", "2026/11/29", "26-11-29", "2026-11-29T00:00:00Z", "2026-13-01", "2026-00-10", "2026-11-31", "2025-02-29", "2026-11-00"]) {
      expect(() => formatIsoDateLong(bad), bad).toThrow(RangeError);
    }
  });
});
