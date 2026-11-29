// Static social size and reframe reference rows, derived with the exact BigInt helpers in ./ratio.
import { frac, roundFrac, simplifyRatio } from "./ratio";
import { divisibilityLabel, type DivisibilityLabel } from "./sixteen-nine-specs";
import { computeFillMetrics, computeFitMetrics, describeFill, describeFit } from "./video-fit";

export type LadderStatus = "example" | "listed" | "ad-minimum" | "ad-recommendation" | "image-asset";

export type LadderInput = { width: number; height: number; label: string; status: LadderStatus; source?: number };

export type LadderRow = LadderInput & {
  /** "1080 × 1920" */
  dimensions: string;
  /** Simplified exact ratio, e.g. "9:16". */
  ratio: string;
  /** Half up to two decimals, trailing zeros kept, e.g. "2.07". */
  megapixels: string;
  widthDivisibility: DivisibilityLabel;
  heightDivisibility: DivisibilityLabel;
};

export type ReframeRow = {
  /** "1920 × 1080" */
  source: string;
  sourceRatio: string;
  fit: string;
  fill: string;
  /** Share of the source area kept by a centered fill, e.g. "31.64%". */
  kept: string;
};

export const LADDER_STATUS_LABEL: Record<LadderStatus, string> = {
  example: "Example canvas",
  listed: "Listed by source",
  "ad-minimum": "Ad minimum",
  "ad-recommendation": "Ad recommendation",
  "image-asset": "Image asset",
};

function toBigIntSize(input: { width: number; height: number }): { w: bigint; h: bigint } {
  if (!Number.isSafeInteger(input.width) || input.width <= 0 || !Number.isSafeInteger(input.height) || input.height <= 0) {
    throw new RangeError("Width and height must be positive safe integers.");
  }
  return { w: BigInt(input.width), h: BigInt(input.height) };
}

function ratioLabel(w: bigint, h: bigint): string {
  const [a, b] = simplifyRatio(frac(w), frac(h));
  return `${a}:${b}`;
}

export function deriveLadderRow(input: LadderInput): LadderRow {
  const { w, h } = toBigIntSize(input);
  const hundredths = roundFrac(frac(w * h * 100n, 1_000_000n));
  return {
    ...input,
    dimensions: `${w} × ${h}`,
    ratio: ratioLabel(w, h),
    megapixels: `${hundredths / 100n}.${(hundredths % 100n).toString().padStart(2, "0")}`,
    widthDivisibility: divisibilityLabel(w),
    heightDivisibility: divisibilityLabel(h),
  };
}

export function deriveReframeRow(
  src: { width: number; height: number },
  target: { width: number; height: number },
): ReframeRow {
  const s = toBigIntSize(src);
  const t = toBigIntSize(target);
  const fill = computeFillMetrics(frac(s.w), frac(s.h), t.w, t.h);
  return {
    source: `${s.w} × ${s.h}`,
    sourceRatio: ratioLabel(s.w, s.h),
    fit: describeFit(computeFitMetrics(frac(s.w), frac(s.h), t.w, t.h)),
    fill: describeFill(fill),
    kept: fill.visiblePercent,
  };
}
