// Static ultrawide monitor reference data.
// Every ratio and pixel value is derived with the exact BigInt helpers in ./ratio.
// Floats are used only for megapixels, PPI and CSS bar widths.
import { approxNumber, div, frac, isInteger, mul, roundFrac, simplifyRatio, solve, type Frac } from "./ratio";

const sub = (a: Frac, b: Frac): Frac => frac(a.n * b.d - b.n * a.d, a.d * b.d);

/**
 * Format a positive fraction exactly: integers as-is, otherwise rounded half up
 * to `digits` decimals (trailing zeros trimmed). Rounding uses BigInt only.
 */
export function formatExact(f: Frac, digits = 2): string {
  if (isInteger(f)) return f.n.toString();
  const scale = 10n ** BigInt(digits);
  const r = roundFrac(mul(f, frac(scale)));
  const int = r / scale;
  const rest = (r % scale).toString().padStart(digits, "0").replace(/0+$/, "");
  return rest ? `${int}.${rest}` : int.toString();
}

/**
 * Format a positive fraction rounded half up to a fixed number of decimals
 * (preserving trailing zeros, e.g. "2.40"). Rounding uses BigInt only.
 */
export function formatFixed(f: Frac, digits = 2): string {
  const scale = 10n ** BigInt(digits);
  const r = roundFrac(mul(f, frac(scale)));
  const int = r / scale;
  return digits > 0 ? `${int}.${(r % scale).toString().padStart(digits, "0")}` : int.toString();
}

/** Percentage of a fraction (0..1) with a fixed number of decimals, e.g. "74.4%". */
function formatPercent(f: Frac, digits = 1): string {
  return `${formatFixed(mul(f, frac(100n)), digits)}%`;
}

const ratioString = (w: bigint, h: bigint): string => {
  const [a, b] = simplifyRatio(frac(w), frac(h));
  return `${a}:${b}`;
};

const SIXTEEN = frac(16n);
const NINE = frac(9n);
const TWENTY_ONE = frac(21n);

export type UltrawideMonitorInput = {
  width: number;
  height: number;
  panelClass: string;
  nominalDiagonalIn: number;
};

export const ULTRAWIDE_MONITOR_INPUTS: readonly UltrawideMonitorInput[] = [
  { width: 3440, height: 1440, panelClass: "UWQHD", nominalDiagonalIn: 34 },
  { width: 2560, height: 1080, panelClass: "UW-FHD", nominalDiagonalIn: 29 },
  { width: 3840, height: 1600, panelClass: "UW-QHD+", nominalDiagonalIn: 38 },
  { width: 5120, height: 2160, panelClass: "5K2K (WUHD)", nominalDiagonalIn: 40 },
  { width: 5120, height: 1440, panelClass: "Super Ultrawide (DQHD)", nominalDiagonalIn: 49 },
];

export type UltrawideSpec = UltrawideMonitorInput & {
  /** "3440 × 1440" */
  resolution: string;
  /** Simplified exact ratio, e.g. "43:18". */
  exactRatio: string;
  /** Ratio to one, rounded to two decimals, e.g. "2.39:1". */
  decimalRatio: string;
  /** Exact half dimensions, e.g. "1720 × 720". */
  halfSize: string;
  /** Megapixels with two decimals, e.g. "4.95". */
  megapixels: string;
  /** Width of strict 21:9 at the same height. */
  strict21x9Width: string;
  strict21x9WidthIsExact: boolean;
  /** Width of a 16:9 frame at the same height (pillarboxed content). */
  sixteenNineContentWidth: string;
  sixteenNineContentWidthIsExact: boolean;
  /** Pillarbox bar width on each side for 16:9 content. */
  sixteenNineBarEachSide: string;
  sixteenNineBarEachSideIsExact: boolean;
  /** Share of the screen width (and area) filled by 16:9 content, e.g. "74.4%". */
  sixteenNineAreaPercent: string;
  /** Pixels per inch at the nominal diagonal, two decimals. */
  ppi: string;
};

export function deriveUltrawideSpec(input: UltrawideMonitorInput): UltrawideSpec {
  if (!Number.isSafeInteger(input.width) || input.width <= 0 || !Number.isSafeInteger(input.height) || input.height <= 0) {
    throw new RangeError("Ultrawide monitor width and height must be positive safe integers.");
  }
  if (!Number.isFinite(input.nominalDiagonalIn) || input.nominalDiagonalIn <= 0) {
    throw new RangeError("Ultrawide monitor nominalDiagonalIn must be a positive finite number.");
  }
  const w = BigInt(input.width);
  const h = BigInt(input.height);
  if (w * 9n < h * 16n) {
    throw new RangeError("Ultrawide monitor aspect ratio must be at least 16:9.");
  }
  const W = frac(w);
  const H = frac(h);

  const ratio = div(W, H);
  const half = (v: Frac) => formatExact(div(v, frac(2n)));

  const strict = solve(TWENTY_ONE, NINE, H, "width");
  const content = solve(SIXTEEN, NINE, H, "width");
  const bar = div(sub(W, content), frac(2n));
  const fill = div(content, W);

  return {
    ...input,
    resolution: `${w} × ${h}`,
    exactRatio: ratioString(w, h),
    decimalRatio: `${formatFixed(ratio, 2)}:1`,
    halfSize: `${half(W)} × ${half(H)}`,
    megapixels: ((input.width * input.height) / 1_000_000).toFixed(2),
    strict21x9Width: formatExact(strict, 2),
    strict21x9WidthIsExact: isInteger(strict),
    sixteenNineContentWidth: formatExact(content, 2),
    sixteenNineContentWidthIsExact: isInteger(content),
    sixteenNineBarEachSide: formatExact(bar, 2),
    sixteenNineBarEachSideIsExact: isInteger(bar),
    sixteenNineAreaPercent: formatPercent(fill, 1),
    ppi: (Math.hypot(input.width, input.height) / input.nominalDiagonalIn).toFixed(2),
  };
}

export const ULTRAWIDE_SPECS: readonly UltrawideSpec[] = ULTRAWIDE_MONITOR_INPUTS.map(deriveUltrawideSpec);

export type ProportionStripEntry = {
  label: string;
  /** Simplified exact ratio, e.g. "7:3" for strict 21:9. */
  exactRatio: string;
  /** Exact width relative to 32:9 at equal height. */
  widthFrac: Frac;
  /** Float copy of widthFrac × 100 for CSS width only. */
  widthPct: number;
  /** Display label, e.g. "67.19%". */
  widthPctLabel: string;
};

const STRIP_INPUTS: readonly { label: string; w: bigint; h: bigint }[] = [
  { label: "16:9 Widescreen", w: 16n, h: 9n },
  { label: "21:9 Strict (7:3)", w: 21n, h: 9n },
  { label: "64:27 (2560×1080 / 5K2K)", w: 2560n, h: 1080n },
  { label: "43:18 (3440×1440)", w: 3440n, h: 1440n },
  { label: "12:5 (3840×1600)", w: 3840n, h: 1600n },
  { label: "32:9 (5120×1440)", w: 5120n, h: 1440n },
];

const STRIP_REFERENCE = div(frac(32n), frac(9n));

export const PROPORTION_STRIP: readonly ProportionStripEntry[] = STRIP_INPUTS.map(({ label, w, h }) => {
  const widthFrac = div(div(frac(w), frac(h)), STRIP_REFERENCE);
  const pct = mul(widthFrac, frac(100n));
  return {
    label,
    exactRatio: ratioString(w, h),
    widthFrac,
    widthPct: approxNumber(pct),
    widthPctLabel: `${formatExact(pct, 2)}%`,
  };
});

/** Exact pixel difference between 3440 × 1440 and strict 21:9 at 1440 px high. */
export const UWQHD_EXTRA_WIDTH_VS_STRICT = formatExact(
  sub(frac(3440n), solve(TWENTY_ONE, NINE, frac(1440n), "width")),
);

export type TwentyOneNineQuickSize = {
  width: number;
  height: number;
  resolution: string;
  copyText: string;
  exactRatio: string;
  decimalRatio: string;
  megapixels: string;
  category: string;
  useCase: string;
};

const TWENTY_ONE_NINE_QUICK_INPUTS: readonly {
  width: number;
  height: number;
  category: string;
  useCase: string;
}[] = [
  { width: 1920, height: 810, category: "Cinema 1080p", useCase: "Widescreen web video & 21:9 trailers" },
  { width: 2520, height: 1080, category: "Strict 21:9 (1080p)", useCase: "Exact 7:3 mathematical 21:9 at 1080 px high" },
  { width: 2560, height: 1080, category: "UW-FHD (29\")", useCase: "Standard 1080p ultrawide desktop monitors" },
  { width: 3360, height: 1440, category: "Strict 21:9 (1440p)", useCase: "Exact 7:3 mathematical 21:9 at 1440 px high" },
  { width: 3440, height: 1440, category: "UWQHD (34\")", useCase: "Most popular 34-inch curved ultrawide displays" },
  { width: 3840, height: 1600, category: "UW-QHD+ (38\")", useCase: "38-inch productivity & color-grading panels" },
  { width: 3840, height: 1620, category: "4K 21:9 Cinema", useCase: "YouTube 4K ultrawide & 64:27 cinema exports" },
  { width: 5120, height: 2160, category: "5K2K WUHD (40\")", useCase: "HiDPI 40-inch ultrawide monitors & 5K mastering" },
];

/** Copy-ready 21:9 & ultrawide pixel sizes derived with exact BigInt ratios. */
export const TWENTY_ONE_NINE_QUICK_SIZES: readonly TwentyOneNineQuickSize[] = TWENTY_ONE_NINE_QUICK_INPUTS.map(item => {
  const w = BigInt(item.width);
  const h = BigInt(item.height);
  const ratio = div(frac(w), frac(h));
  return {
    ...item,
    resolution: `${w} × ${h}`,
    copyText: `${w} × ${h}`,
    exactRatio: ratioString(w, h),
    decimalRatio: `${formatFixed(ratio, 2)}:1`,
    megapixels: `${formatFixed(frac(w * h, 1_000_000n), 2)} MP`,
  };
});
