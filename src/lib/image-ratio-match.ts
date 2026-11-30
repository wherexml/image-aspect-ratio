import { frac } from "./ratio";

const commonRatios = [
  [1n, 1n], [4n, 3n], [3n, 4n], [3n, 2n], [2n, 3n], [4n, 5n],
  [5n, 4n], [16n, 9n], [9n, 16n], [16n, 10n], [21n, 9n], [32n, 9n], [2n, 1n],
] as const;

type CommonMatch =
  | { kind: "exact"; label: string }
  | {
      kind: "near";
      label: string;
      action: "crop" | "pad";
      ratioW: number;
      ratioH: number;
      targetWidth: number;
      targetHeight: number;
      adjustment: string;
    };

/** Compare decoded pixel dimensions to familiar frames, using inclusive 3% relative error. */
export function matchImageRatio(width: number, height: number): CommonMatch | null {
  const w = BigInt(width);
  const h = BigInt(height);
  let best: { x: bigint; y: bigint; error: bigint } | undefined;
  for (const [x, y] of commonRatios) {
    const delta = w * y - h * x;
    if (delta === 0n) return { kind: "exact", label: `${x}:${y}` };
    const error = delta < 0n ? -delta : delta;
    if (100n * error > 3n * h * x) continue;
    if (!best || error * best.x < best.error * x) best = { x, y, error };
  }
  if (!best) return null;

  // The largest inscribed and smallest enclosing integer frames are pure crops or pure pads.
  const { n, d } = frac(best.x, best.y);
  const crop = w / n < h / d ? w / n : h / d;
  const padW = (w + n - 1n) / n;
  const padH = (h + d - 1n) / d;
  const pad = padW > padH ? padW : padH;
  const cropPixels = w + h - crop * (n + d);
  const padPixels = pad * (n + d) - w - h;
  const useCrop = crop > 0n && cropPixels <= padPixels;
  const scale = useCrop ? crop : pad;
  const targetWidth = Number(scale * n);
  const targetHeight = Number(scale * d);
  return {
    kind: "near",
    label: `${best.x}:${best.y}`,
    action: useCrop ? "crop" : "pad",
    ratioW: Number(best.x),
    ratioH: Number(best.y),
    targetWidth,
    targetHeight,
    adjustment: `${useCrop ? "Crop" : "Pad"} to ${targetWidth} × ${targetHeight} px`,
  };
}
