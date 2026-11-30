export type V2RatioHandoffPreset = {
  ratioLabel: string;
  ratioW: number;
  ratioH: number;
  targetWidth: number;
  targetHeight: number;
  framing: "fit" | "fill";
};

let pendingImageFile: File | null = null;
let pendingRatioPreset: V2RatioHandoffPreset | null = null;

export function setV2PendingImage(file: File | null): void {
  pendingImageFile = file;
  pendingRatioPreset = null;
}

export function setV2PendingImageWithPreset(
  file: File | null,
  preset: V2RatioHandoffPreset | null,
): void {
  pendingImageFile = file;
  pendingRatioPreset = preset;
}

export function consumeV2PendingImage(): File | null {
  const file = pendingImageFile;
  pendingImageFile = null;
  return file;
}

export function consumeV2PendingRatioPreset(): V2RatioHandoffPreset | null {
  const preset = pendingRatioPreset;
  pendingRatioPreset = null;
  return preset;
}

export function peekV2PendingRatioPreset(): V2RatioHandoffPreset | null {
  return pendingRatioPreset;
}
