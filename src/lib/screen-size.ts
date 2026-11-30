// Physical screen size from a pixel ratio and a diagonal, in exact BigInt arithmetic.
import { frac, gcd, mul, roundFrac, type Frac } from "./ratio";
import { ULTRAWIDE_MONITOR_INPUTS } from "./ultrawide-specs";

/** 1 in = 2.54 cm exactly. */
export const CM_PER_INCH: Frac = frac(254n, 100n);
const CM_PER_INCH_SQ: Frac = mul(CM_PER_INCH, CM_PER_INCH);

export function inchesFromCm(cm: Frac): Frac {
  return mul(cm, frac(100n, 254n));
}

/** Floor of the square root of a non-negative BigInt (Newton iteration). */
function isqrt(n: bigint): bigint {
  if (n < 0n) throw new RangeError("Square root of a negative value.");
  if (n < 2n) return n;
  let x = n;
  let y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (x + n / x) / 2n;
  }
  return x;
}

/** round-half-up of sqrt(q) × 10^digits, exact. */
export function sqrtRounded(q: Frac, digits: number): bigint {
  if (!Number.isInteger(digits) || digits < 0) throw new RangeError("digits must be a non-negative integer.");
  if (q.n < 0n || q.d <= 0n) throw new RangeError("sqrtRounded needs a non-negative fraction.");
  const t = isqrt((q.n * 10n ** BigInt(2 * digits) * 4n) / q.d);
  return (t + 1n) / 2n;
}

function fixedString(scaled: bigint, digits: number): string {
  if (digits === 0) return scaled.toString();
  const scale = 10n ** BigInt(digits);
  return `${scaled / scale}.${(scaled % scale).toString().padStart(digits, "0")}`;
}

const sqrtFixed = (q: Frac, digits: number) => fixedString(sqrtRounded(q, digits), digits);
const fracFixed = (q: Frac, digits: number) => fixedString(roundFrac(mul(q, frac(10n ** BigInt(digits)))), digits);

function reduceRatio(ratioW: bigint, ratioH: bigint): [bigint, bigint] {
  if (ratioW <= 0n || ratioH <= 0n) throw new RangeError("Ratio parts must be positive.");
  const g = gcd(ratioW, ratioH);
  return [ratioW / g, ratioH / g];
}

function checkDiagonal(diagonalIn: Frac) {
  if (diagonalIn.n <= 0n || diagonalIn.d <= 0n) throw new RangeError("Diagonal must be positive.");
}

export type ScreenSize = { widthIn: string; heightIn: string; widthCm: string; heightCm: string; areaSqIn: string };

export function deriveScreenSize(ratioW: bigint, ratioH: bigint, diagonalIn: Frac): ScreenSize {
  const [a, b] = reduceRatio(ratioW, ratioH);
  checkDiagonal(diagonalIn);
  const s = a * a + b * b;
  const d2 = mul(diagonalIn, diagonalIn);
  const w2 = mul(d2, frac(a * a, s));
  const h2 = mul(d2, frac(b * b, s));
  return {
    widthIn: sqrtFixed(w2, 2),
    heightIn: sqrtFixed(h2, 2),
    widthCm: sqrtFixed(mul(w2, CM_PER_INCH_SQ), 1),
    heightCm: sqrtFixed(mul(h2, CM_PER_INCH_SQ), 1),
    areaSqIn: fracFixed(mul(d2, frac(a * b, s)), 1),
  };
}

export type SixteenNineInside = {
  pictureWidthIn: string;
  pictureWidthCm: string;
  barEachSideIn: string;
  barEachSideCm: string;
  equivalentDiagonalIn: string;
};

/** A 16:9 picture at full screen height; null when the screen is narrower than 16:9. */
export function deriveSixteenNineInside(ratioW: bigint, ratioH: bigint, diagonalIn: Frac): SixteenNineInside | null {
  const [a, b] = reduceRatio(ratioW, ratioH);
  checkDiagonal(diagonalIn);
  const k18 = 9n * a - 16n * b;
  if (k18 < 0n) return null;
  const s = a * a + b * b;
  const d2 = mul(diagonalIn, diagonalIn);
  const h2 = mul(d2, frac(b * b, s));
  const picture2 = mul(h2, frac(256n, 81n));
  const bar2 = mul(d2, frac(k18 * k18, 324n * s));
  return {
    pictureWidthIn: sqrtFixed(picture2, 2),
    pictureWidthCm: sqrtFixed(mul(picture2, CM_PER_INCH_SQ), 1),
    barEachSideIn: sqrtFixed(bar2, 2),
    barEachSideCm: sqrtFixed(mul(bar2, CM_PER_INCH_SQ), 1),
    equivalentDiagonalIn: sqrtFixed(mul(h2, frac(337n, 81n)), 2),
  };
}

export const SIXTEEN_NINE_DIAGONALS: readonly number[] = [24, 27, 32, 43, 55, 65, 75, 85, 100, 120];

export const SIXTEEN_NINE_SCREEN_ROWS: readonly (ScreenSize & { diagonalIn: number })[] = SIXTEEN_NINE_DIAGONALS.map(
  diagonalIn => ({ diagonalIn, ...deriveScreenSize(16n, 9n, frac(BigInt(diagonalIn))) }),
);

export const ULTRAWIDE_SCREEN_ROWS: readonly (ScreenSize &
  SixteenNineInside & { panelClass: string; resolution: string; exactRatio: string; nominalDiagonalIn: number })[] =
  ULTRAWIDE_MONITOR_INPUTS.map(input => {
    const w = BigInt(input.width);
    const h = BigInt(input.height);
    const [a, b] = reduceRatio(w, h);
    const diagonal = frac(BigInt(input.nominalDiagonalIn));
    const inside = deriveSixteenNineInside(w, h, diagonal);
    if (!inside) throw new RangeError(`${input.width} × ${input.height} is narrower than 16:9.`);
    return {
      panelClass: input.panelClass,
      resolution: `${input.width} × ${input.height}`,
      exactRatio: `${a}:${b}`,
      nominalDiagonalIn: input.nominalDiagonalIn,
      ...deriveScreenSize(w, h, diagonal),
      ...inside,
    };
  });
