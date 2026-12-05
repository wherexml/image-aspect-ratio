// Static 16:9 resolution reference data.
// Every ratio, pixel value, and megapixel figure is derived with the exact BigInt helpers in ./ratio.
import { div, frac, mul, roundFrac, simplifyRatio, solve, type Frac } from "./ratio";

/** Preset tuples used by SixteenNineCalculator and /v2/16-9-aspect-ratio-calculator. */
export const SIXTEEN_NINE_EXAMPLES: [number, number, string][] = [
  [640, 360, "nHD"],
  [1280, 720, "HD 720p"],
  [1920, 1080, "Full HD 1080p"],
  [2560, 1440, "QHD 1440p"],
  [3840, 2160, "4K UHD"],
];

export type DivisibilityLabel = "÷16" | "÷8" | "÷4" | "÷2" | "odd";

/** Highest power-of-two factor of a positive integer, capped at 16. */
export function divisibilityLabel(value: bigint): DivisibilityLabel {
  if (value <= 0n) throw new RangeError("Divisibility value must be a positive integer.");
  if (value % 16n === 0n) return "÷16";
  if (value % 8n === 0n) return "÷8";
  if (value % 4n === 0n) return "÷4";
  if (value % 2n === 0n) return "÷2";
  return "odd";
}

export type SixteenNineInput = { width: number; height: number; standard: string };

export type SixteenNineSpec = SixteenNineInput & {
  /** "1920 × 1080" */
  resolution: string;
  /** Simplified exact ratio; always "16:9" because other sizes are rejected. */
  exactRatio: "16:9";
  /** Megapixels with two decimals, e.g. "2.07". */
  megapixels: string;
  widthDivisibility: DivisibilityLabel;
  heightDivisibility: DivisibilityLabel;
  bothDivisibleBy16: boolean;
};

export type NearSixteenNineSpec = SixteenNineInput & {
  /** "1366 × 768" */
  resolution: string;
  /** Simplified exact ratio, e.g. "683:384". */
  exactRatio: string;
  /** Ratio to one, rounded half up to two decimals, e.g. "1.78:1". */
  decimalRatio: string;
  /** Width of an exact 16:9 frame at the same height, e.g. "≈ 1365.33 px". */
  trueSixteenNineWidthAtHeight: string;
  /** Actual width minus the exact 16:9 width, e.g. "+0.67 px". */
  widthDifferenceAtHeight: string;
};

const SIXTEEN = frac(16n);
const NINE = frac(9n);

const sub = (a: Frac, b: Frac): Frac => frac(a.n * b.d - b.n * a.d, a.d * b.d);

/** Positive fraction rounded half up to fixed decimals, keeping trailing zeros. BigInt only. */
function formatFixed(f: Frac, digits = 2): string {
  const scale = 10n ** BigInt(digits);
  const r = roundFrac(mul(f, frac(scale)));
  return `${r / scale}.${(r % scale).toString().padStart(digits, "0")}`;
}

/** Integers stay plain; other values are rounded to two decimals and marked ≈. */
function formatPx(f: Frac): string {
  return f.d === 1n ? `${f.n} px` : `≈ ${formatFixed(f)} px`;
}

/** Signed pixel difference, e.g. "+0.67 px" or "−2 px". */
function formatSignedPx(f: Frac): string {
  if (f.n === 0n) return "0 px";
  const sign = f.n < 0n ? "−" : "+";
  const magnitude = frac(f.n < 0n ? -f.n : f.n, f.d);
  const value = magnitude.d === 1n ? magnitude.n.toString() : formatFixed(magnitude);
  return `${sign}${value} px`;
}

function toBigIntSize(input: SixteenNineInput): { w: bigint; h: bigint } {
  if (!Number.isSafeInteger(input.width) || input.width <= 0 || !Number.isSafeInteger(input.height) || input.height <= 0) {
    throw new RangeError("Width and height must be positive safe integers.");
  }
  return { w: BigInt(input.width), h: BigInt(input.height) };
}

export function deriveSixteenNineSpec(input: SixteenNineInput): SixteenNineSpec {
  const { w, h } = toBigIntSize(input);
  const [a, b] = simplifyRatio(frac(w), frac(h));
  if (a !== 16n || b !== 9n) {
    throw new RangeError(`${w} × ${h} reduces to ${a}:${b}, not exactly 16:9.`);
  }
  return {
    ...input,
    resolution: `${w} × ${h}`,
    exactRatio: "16:9",
    megapixels: formatFixed(frac(w * h, 1_000_000n), 2),
    widthDivisibility: divisibilityLabel(w),
    heightDivisibility: divisibilityLabel(h),
    bothDivisibleBy16: w % 16n === 0n && h % 16n === 0n,
  };
}

export function deriveNearSixteenNineSpec(input: SixteenNineInput): NearSixteenNineSpec {
  const { w, h } = toBigIntSize(input);
  const [a, b] = simplifyRatio(frac(w), frac(h));
  if (a === 16n && b === 9n) {
    throw new RangeError(`${w} × ${h} is exactly 16:9; list it in SIXTEEN_NINE_SPECS instead.`);
  }
  const trueWidth = solve(SIXTEEN, NINE, frac(h), "width");
  return {
    ...input,
    resolution: `${w} × ${h}`,
    exactRatio: `${a}:${b}`,
    decimalRatio: `${formatFixed(div(frac(w), frac(h)))}:1`,
    trueSixteenNineWidthAtHeight: formatPx(trueWidth),
    widthDifferenceAtHeight: formatSignedPx(sub(frac(w), trueWidth)),
  };
}

const SIXTEEN_NINE_INPUTS: readonly SixteenNineInput[] = [
  { width: 560, height: 315, standard: "Embedded video" },
  { width: 640, height: 360, standard: "nHD" },
  { width: 960, height: 540, standard: "qHD" },
  { width: 1024, height: 576, standard: "PAL widescreen (576p)" },
  { width: 1280, height: 720, standard: "HD 720p" },
  { width: 1440, height: 810, standard: "Intermediate HD" },
  { width: 1600, height: 900, standard: "HD+ 900p" },
  { width: 1920, height: 1080, standard: "Full HD 1080p" },
  { width: 2560, height: 1440, standard: "QHD 1440p" },
  { width: 3200, height: 1800, standard: "QHD+ 1800p" },
  { width: 3840, height: 2160, standard: "4K UHD 2160p" },
  { width: 5120, height: 2880, standard: "5K UHD+" },
  { width: 7680, height: 4320, standard: "8K UHD 4320p" },
];

export const SIXTEEN_NINE_SPECS: readonly SixteenNineSpec[] = SIXTEEN_NINE_INPUTS.map(deriveSixteenNineSpec);

const NEAR_SIXTEEN_NINE_INPUTS: readonly SixteenNineInput[] = [
  { width: 1366, height: 768, standard: "WXGA laptop display" },
  { width: 854, height: 480, standard: "FWVGA (480p widescreen)" },
];

export const NEAR_SIXTEEN_NINE_SPECS: readonly NearSixteenNineSpec[] = NEAR_SIXTEEN_NINE_INPUTS.map(deriveNearSixteenNineSpec);

export type FullHdScaleRow = {
  scaleLabel: string;
  standard: string;
  width: number;
  height: number;
  resolution: string;
  copyText: string;
  megapixels: string;
  print300DpiIn: string;
  useCase: string;
};

const FULL_HD_SCALE_INPUTS: readonly {
  scaleLabel: string;
  standard: string;
  width: number;
  height: number;
  useCase: string;
}[] = [
  { scaleLabel: "0.5×", standard: "qHD (540p)", width: 960, height: 540, useCase: "Lightweight web embeds & email banners" },
  { scaleLabel: "0.67×", standard: "HD (720p)", width: 1280, height: 720, useCase: "YouTube thumbnails & fast streaming" },
  { scaleLabel: "1×", standard: "Full HD (1080p)", width: 1920, height: 1080, useCase: "Standard video, decks & desktop displays" },
  { scaleLabel: "1.33×", standard: "QHD (1440p)", width: 2560, height: 1440, useCase: "27-inch monitors & crisp UI captures" },
  { scaleLabel: "2×", standard: "4K UHD (2160p)", width: 3840, height: 2160, useCase: "4K mastering, large TVs & crisp downscaling" },
];

/** Exact 16:9 scaled equivalents anchored to 1920 × 1080 (Full HD 1080p). */
export const FULL_HD_SCALE_ROWS: readonly FullHdScaleRow[] = FULL_HD_SCALE_INPUTS.map(row => {
  const spec = deriveSixteenNineSpec({ width: row.width, height: row.height, standard: row.standard });
  const wIn = formatFixed(frac(BigInt(row.width), 300n), 2);
  const hIn = formatFixed(frac(BigInt(row.height), 300n), 2);
  return {
    scaleLabel: row.scaleLabel,
    standard: row.standard,
    width: row.width,
    height: row.height,
    resolution: spec.resolution,
    copyText: `${row.width} × ${row.height}`,
    megapixels: `${spec.megapixels} MP`,
    print300DpiIn: `${wIn} × ${hIn} in`,
    useCase: row.useCase,
  };
});
