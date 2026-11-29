import { describe, expect, it } from "vitest";
import { frac, type Frac } from "@/lib/ratio";
import { divisibilityLabel } from "@/lib/sixteen-nine-specs";
import {
  SIM_CANVASES,
  computeExportDivisibility,
  computeFillMetrics,
  computeFitMetrics,
  describeFill,
  describeFit,
  formatExactPx,
  formatPercent,
  nearestEven,
} from "@/lib/video-fit";

const px = (n: number | bigint) => frac(BigInt(n));
const text = (f: Frac) => formatExactPx(f).text;
const { display, phone } = SIM_CANVASES;

describe("formatExactPx / formatPercent / nearestEven", () => {
  it("formats whole, terminating and repeating pixel values", () => {
    expect(formatExactPx(px(1920))).toEqual({ text: "1920", exact: true });
    expect(formatExactPx(frac(2025n, 2n))).toEqual({ text: "1012.5", exact: false });
    expect(formatExactPx(frac(135n, 4n))).toEqual({ text: "33.75", exact: false });
    expect(formatExactPx(frac(1215n, 2n))).toEqual({ text: "607.5", exact: false });
    expect(formatExactPx(frac(2625n, 4n))).toEqual({ text: "656.25", exact: false });
    expect(formatExactPx(frac(38400n, 37n))).toEqual({ text: "≈ 1037.84", exact: false });
    expect(formatExactPx(frac(780n, 37n))).toEqual({ text: "≈ 21.08", exact: false });
    expect(formatExactPx(frac(1n, 3n))).toEqual({ text: "≈ 0.33", exact: false });
  });

  it("formats shares as half-up percentages without trailing zeros", () => {
    expect(formatPercent(frac(81n, 256n))).toBe("31.64%");
    expect(formatPercent(frac(3n, 8n))).toBe("37.5%");
    expect(formatPercent(px(1))).toBe("100%");
  });

  it("finds the nearest even whole pixel, never below 2", () => {
    expect(nearestEven(frac(1215n, 2n))).toBe(608n); // 607.5
    expect(nearestEven(frac(1125n, 2n))).toBe(562n); // 562.5
    expect(nearestEven(frac(9009n, 16n))).toBe(564n); // 563.0625
    expect(nearestEven(px(315))).toBe(316n);
    expect(nearestEven(px(1))).toBe(2n);
  });
});

describe("computeFitMetrics on fixed canvases", () => {
  it("1920 × 804 on the 1920 × 1080 display: whole-pixel letterbox", () => {
    const m = computeFitMetrics(px(1920), px(804), display.w, display.h);
    expect(m.kind).toBe("letterbox");
    expect(m.barSide).toBe("top-bottom");
    expect(text(m.contentW)).toBe("1920");
    expect(text(m.contentH)).toBe("804");
    expect(text(m.barEachSide)).toBe("138");
    expect(m.rounded).toBe(false);
    expect(m.nearestEvenContentW).toBeUndefined();
    expect(m.nearestEvenContentH).toBeUndefined();
    expect(m.visiblePercent).toBe("74.44%");
    expect(describeFit(m)).toBe("1920 × 804 px · 138 px bars top & bottom");
  });

  it("4096 × 2160 (DCI 4K) on the display: 1012.5 px content and 33.75 px bars", () => {
    const m = computeFitMetrics(px(4096), px(2160), display.w, display.h);
    expect(m.kind).toBe("letterbox");
    expect(text(m.contentW)).toBe("1920");
    expect(text(m.contentH)).toBe("1012.5");
    expect(text(m.barEachSide)).toBe("33.75");
    expect(m.rounded).toBe(true);
    expect(m.nearestEvenContentW).toBe(1920n);
    expect(m.nearestEvenContentH).toBe(1012n);
    expect(m.visiblePercent).toBe("93.75%");
    expect(describeFit(m)).toBe("1920 × 1012.5 px · 33.75 px bars top & bottom (rounded · 1012 px even)");
  });

  it("1998 × 1080 (1.85:1) on the display: non-terminating content height", () => {
    const m = computeFitMetrics(px(1998), px(1080), display.w, display.h);
    expect(m.contentH).toEqual(frac(38400n, 37n));
    expect(m.barEachSide).toEqual(frac(780n, 37n));
    expect(text(m.contentH)).toBe("≈ 1037.84");
    expect(text(m.barEachSide)).toBe("≈ 21.08");
    expect(m.rounded).toBe(true);
    expect(m.nearestEvenContentH).toBe(1038n);
    expect(m.visiblePercent).toBe("96.1%");
  });

  it("1080 × 1920 (vertical) on the display: pillarbox left and right", () => {
    const m = computeFitMetrics(px(1080), px(1920), display.w, display.h);
    expect(m.kind).toBe("pillarbox");
    expect(m.barSide).toBe("left-right");
    expect(text(m.contentW)).toBe("607.5");
    expect(text(m.contentH)).toBe("1080");
    expect(text(m.barEachSide)).toBe("656.25");
    expect(m.nearestEvenContentW).toBe(608n);
    expect(m.visiblePercent).toBe("31.64%");
    expect(describeFit(m)).toBe("607.5 × 1080 px · 656.25 px bars left & right (rounded · 608 px even)");
  });

  it("1920 × 1080 on the 1080 × 1920 phone: letterbox with 608 px nearest even", () => {
    const m = computeFitMetrics(px(1920), px(1080), phone.w, phone.h);
    expect(text(m.contentW)).toBe("1080");
    expect(text(m.contentH)).toBe("607.5");
    expect(text(m.barEachSide)).toBe("656.25");
    expect(m.nearestEvenContentH).toBe(608n);
    expect(describeFit(m)).toBe("1080 × 607.5 px · 656.25 px bars top & bottom (rounded · 608 px even)");
  });

  it("1920 × 1080 on the display is an exact fit", () => {
    const m = computeFitMetrics(px(1920), px(1080), display.w, display.h);
    expect(m.kind).toBe("exact");
    expect(m.barSide).toBe("none");
    expect(m.barEachSide).toEqual(px(0));
    expect(m.rounded).toBe(false);
    expect(m.visiblePercent).toBe("100%");
    expect(describeFit(m)).toBe("1920 × 1080 px · exact fit (no bars)");
  });
});

describe("computeFillMetrics in source pixels", () => {
  it("1920 × 1080 on the phone keeps 607.5 × 1080 px (31.64%)", () => {
    const m = computeFillMetrics(px(1920), px(1080), phone.w, phone.h);
    expect(m.kind).toBe("crop-sides");
    expect(m.cropSide).toBe("left-right");
    expect(text(m.keptW)).toBe("607.5");
    expect(text(m.keptH)).toBe("1080");
    expect(text(m.cropEachSide)).toBe("656.25");
    expect(m.rounded).toBe(true);
    expect(m.nearestEvenKeptW).toBe(608n);
    expect(m.nearestEvenKeptH).toBeUndefined();
    expect(m.visiblePercent).toBe("31.64%");
    expect(describeFill(m)).toBe("607.5 × 1080 px kept · 656.25 px cropped each side (rounded · 608 px even)");
  });

  it("6000 × 4000 (3:2) on the phone keeps 2250 × 4000 px (37.5%)", () => {
    const m = computeFillMetrics(px(6000), px(4000), phone.w, phone.h);
    expect(text(m.keptW)).toBe("2250");
    expect(text(m.keptH)).toBe("4000");
    expect(text(m.cropEachSide)).toBe("1875");
    expect(m.rounded).toBe(false);
    expect(m.nearestEvenKeptW).toBeUndefined();
    expect(m.nearestEvenKeptH).toBeUndefined();
    expect(m.visiblePercent).toBe("37.5%");
    expect(describeFill(m)).toBe("2250 × 4000 px kept · 1875 px cropped each side");
  });

  it("1080 × 1920 on the display crops top and bottom", () => {
    const m = computeFillMetrics(px(1080), px(1920), display.w, display.h);
    expect(m.cropSide).toBe("top-bottom");
    expect(text(m.keptW)).toBe("1080");
    expect(text(m.keptH)).toBe("607.5");
    expect(text(m.cropEachSide)).toBe("656.25");
    expect(m.nearestEvenKeptH).toBe(608n);
  });

  it("1920 × 1080 on the display keeps the full source", () => {
    const m = computeFillMetrics(px(1920), px(1080), display.w, display.h);
    expect(m.kind).toBe("exact");
    expect(m.keptW).toEqual(px(1920));
    expect(m.keptH).toEqual(px(1080));
    expect(m.cropEachSide).toEqual(px(0));
    expect(m.rounded).toBe(false);
    expect(m.visiblePercent).toBe("100%");
    expect(describeFill(m)).toBe("Full source kept · no crop");
  });

  it("flags rounded on exact-ratio Fill when source dimensions are fractional", () => {
    const m = computeFillMetrics(frac(16016n, 1000n), frac(9009n, 1000n), display.w, display.h);
    expect(m.kind).toBe("exact");
    expect(m.rounded).toBe(true);
    expect(m.visiblePercent).toBe("100%");
  });
});

describe("computeExportDivisibility", () => {
  it("matches the shared power-of-two labels", () => {
    expect(divisibilityLabel(4096n)).toBe("÷16");
    expect(divisibilityLabel(2160n)).toBe("÷16");
    expect(divisibilityLabel(1080n)).toBe("÷8");
    expect(divisibilityLabel(804n)).toBe("÷4");
    expect(divisibilityLabel(1998n)).toBe("÷2");
    expect(divisibilityLabel(858n)).toBe("÷2");
    expect(divisibilityLabel(607n)).toBe("odd");
  });

  it("labels whole export sides and omits a suggestion when both are even", () => {
    expect(computeExportDivisibility(px(4096), px(2160), px(4096), px(2160), 4096n, 2160n)).toEqual({
      widthLabel: "÷16",
      heightLabel: "÷16",
      evenSuggestion: null,
    });
    expect(computeExportDivisibility(px(1998), px(1080), px(1998), px(1080), 1998n, 1080n)).toEqual({
      widthLabel: "÷2",
      heightLabel: "÷8",
      evenSuggestion: null,
    });
    expect(computeExportDivisibility(px(1920), px(804), px(1920), px(804), 1920n, 804n)).toEqual({
      widthLabel: "÷16",
      heightLabel: "÷4",
      evenSuggestion: null,
    });
  });

  it("suggests the nearest even frame when a rounded side is odd", () => {
    expect(computeExportDivisibility(px(1920), px(1080), px(560), px(315), 560n, 315n)).toEqual({
      widthLabel: "÷16",
      heightLabel: "odd",
      evenSuggestion: { width: 560n, height: 316n },
    });
    // 1000 × 562.5 rounds to 1000 × 563 (odd) → nearest even 562.
    expect(computeExportDivisibility(px(1920), px(1080), px(1000), frac(1125n, 2n), 1000n, 563n)).toEqual({
      widthLabel: "÷8",
      heightLabel: null,
      evenSuggestion: { width: 1000n, height: 562n },
    });
    // 563.0625 rounds to 563 (odd) → nearest even 564.
    expect(
      computeExportDivisibility(px(1000), px(563), px(1000), frac(9009n, 16n), 1000n, 563n).evenSuggestion,
    ).toEqual({ width: 1000n, height: 564n });
  });

  it("does not suggest when the non-whole side rounds to an even value", () => {
    // 1080 × 607.5 rounds to 1080 × 608.
    expect(computeExportDivisibility(px(1920), px(1080), px(1080), frac(1215n, 2n), 1080n, 608n)).toEqual({
      widthLabel: "÷8",
      heightLabel: null,
      evenSuggestion: null,
    });
  });

  it("hides labels and suggestions for decimal source or decimal target dimensions", () => {
    expect(computeExportDivisibility(frac(3841n, 2n), px(1080), px(1920), px(1080), 1920n, 1079n)).toEqual({
      widthLabel: null,
      heightLabel: null,
      evenSuggestion: null,
    });
    // 1 × 2 source with decimal target width 1920.5 produces exact integer height 3841,
    // yet must still suppress badges and suggestions because the target input is fractional.
    expect(
      computeExportDivisibility(px(1), px(2), frac(3841n, 2n), px(3841), 1921n, 3841n, frac(3841n, 2n)),
    ).toEqual({
      widthLabel: null,
      heightLabel: null,
      evenSuggestion: null,
    });
  });
});

describe("large values (~1,000,000 px)", () => {
  it("stays exact for a 1,000,000 × 1,000,000 source", () => {
    const fill = computeFillMetrics(px(1_000_000), px(1_000_000), phone.w, phone.h);
    expect(describeFill(fill)).toBe("562500 × 1000000 px kept · 218750 px cropped each side");
    expect(fill.visiblePercent).toBe("56.25%");

    const fit = computeFitMetrics(px(1_000_000), px(1_000_000), display.w, display.h);
    expect(describeFit(fit)).toBe("1080 × 1080 px · 420 px bars left & right");

    expect(
      computeExportDivisibility(px(1_000_000), px(1_000_000), px(1_000_000), px(1_000_000), 1_000_000n, 1_000_000n),
    ).toEqual({ widthLabel: "÷16", heightLabel: "÷16", evenSuggestion: null });
  });

  it("formats extreme thin frames without NaN", () => {
    const fit = computeFitMetrics(px(1_000_000), px(1), display.w, display.h);
    expect(text(fit.contentH)).toBe("≈ 0.00");
    expect(text(fit.barEachSide)).toBe("≈ 540.00");
    expect(fit.nearestEvenContentH).toBe(2n);
    expect(describeFit(fit)).not.toContain("NaN");
  });
});
