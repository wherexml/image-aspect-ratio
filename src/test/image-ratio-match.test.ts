import { describe, expect, it } from "vitest";
import { matchImageRatio } from "@/lib/image-ratio-match";

describe("matchImageRatio", () => {
  it("detects exact standard frames with BigInt precision", () => {
    expect(matchImageRatio(4032, 3024)).toEqual({ kind: "exact", label: "4:3" });
    expect(matchImageRatio(3840, 2160)).toEqual({ kind: "exact", label: "16:9" });
    expect(matchImageRatio(1080, 1080)).toEqual({ kind: "exact", label: "1:1" });
    expect(matchImageRatio(1080, 1350)).toEqual({ kind: "exact", label: "4:5" });
  });

  it("suggests pure crop or pure pad whole-pixel adjustments within 3%", () => {
    expect(matchImageRatio(1200, 801)).toEqual({
      kind: "near",
      label: "3:2",
      action: "crop",
      ratioW: 3,
      ratioH: 2,
      targetWidth: 1200,
      targetHeight: 800,
      adjustment: "Crop to 1200 × 800 px",
    });

    expect(matchImageRatio(1080, 1349)).toEqual({
      kind: "near",
      label: "4:5",
      action: "pad",
      ratioW: 4,
      ratioH: 5,
      targetWidth: 1080,
      targetHeight: 1350,
      adjustment: "Pad to 1080 × 1350 px",
    });

    expect(matchImageRatio(1024, 683)).toEqual({
      kind: "near",
      label: "3:2",
      action: "crop",
      ratioW: 3,
      ratioH: 2,
      targetWidth: 1023,
      targetHeight: 682,
      adjustment: "Crop to 1023 × 682 px",
    });
  });

  it("returns null outside the inclusive 3% threshold", () => {
    expect(matchImageRatio(1170, 2532)).toBeNull();
    expect(matchImageRatio(1000, 950)).toBeNull();
  });
});
