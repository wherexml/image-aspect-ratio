import { describe, expect, it } from "vitest";
import { SAFE_ZONE_SPECS as CHECKER_SAFE_ZONE_SPECS } from "@/components/v3/tools/SafeZoneCheckerV3";
import { SOCIAL_PAGES } from "@/content/social-ratios";
import { SAFE_ZONE_SPECS } from "@/lib/safe-zone-specs";
import { deriveLadderRow, deriveReframeRow, LADDER_STATUS_LABEL, type LadderStatus } from "@/lib/social-specs";
import type { DivisibilityLabel } from "@/lib/sixteen-nine-specs";

const EXPECTED_LADDER: readonly [number, number, string, DivisibilityLabel, DivisibilityLabel][] = [
  [540, 960, "0.52", "÷4", "÷16"],
  [720, 1280, "0.92", "÷16", "÷16"],
  [1080, 1920, "2.07", "÷8", "÷16"],
  [1440, 2560, "3.69", "÷16", "÷16"],
  [2160, 3840, "8.29", "÷16", "÷16"],
  [1080, 1080, "1.17", "÷8", "÷8"],
  [640, 360, "0.23", "÷16", "÷8"],
  [1920, 1080, "2.07", "÷16", "÷8"],
  [7680, 4320, "33.18", "÷16", "÷16"],
];

const VERTICAL = { width: 1080, height: 1920 };
const LANDSCAPE = { width: 1920, height: 1080 };

const EXPECTED_REFRAME: readonly [{ width: number; height: number }, number, number, string][] = [
  [VERTICAL, 1920, 1080, "31.64%"],
  [VERTICAL, 3840, 2160, "31.64%"],
  [VERTICAL, 1440, 1080, "42.19%"],
  [VERTICAL, 1080, 1080, "56.25%"],
  [VERTICAL, 1080, 1350, "70.31%"],
  [LANDSCAPE, 1080, 1920, "31.64%"],
  [LANDSCAPE, 1080, 1080, "56.25%"],
  [LANDSCAPE, 1440, 1080, "75%"],
  [LANDSCAPE, 2560, 1080, "75%"],
  [LANDSCAPE, 3440, 1440, "74.42%"],
];

const page = (path: (typeof SOCIAL_PAGES)[number]["path"]) => SOCIAL_PAGES.find(p => p.path === path)!;

describe("deriveLadderRow", () => {
  it("matches the expected megapixels and divisibility labels", () => {
    for (const [width, height, mp, w, h] of EXPECTED_LADDER) {
      const row = deriveLadderRow({ width, height, label: "x", status: "example" });
      expect(row.dimensions).toBe(`${width} × ${height}`);
      expect(row.megapixels, `${width} × ${height}`).toBe(mp);
      expect(row.widthDivisibility, `${width} width`).toBe(w);
      expect(row.heightDivisibility, `${height} height`).toBe(h);
    }
  });

  it("keeps the input fields and labels every status", () => {
    const row = deriveLadderRow({ width: 540, height: 960, label: "Ad", status: "ad-minimum", source: 0 });
    expect(row).toMatchObject({ width: 540, height: 960, label: "Ad", status: "ad-minimum", source: 0, ratio: "9:16" });
    const labels: Record<LadderStatus, string> = {
      example: "Example canvas",
      listed: "Listed by source",
      "ad-minimum": "Ad minimum",
      "ad-recommendation": "Ad recommendation",
      "image-asset": "Image asset",
    };
    expect(LADDER_STATUS_LABEL).toEqual(labels);
  });

  it("reduces every ladder row to its page shape", () => {
    for (const p of SOCIAL_PAGES) {
      expect(p.ladder?.length, p.path).toBeGreaterThan(0);
      for (const input of p.ladder!) {
        const row = deriveLadderRow(input);
        if (p.path === "/youtube-aspect-ratio") expect(row.ratio, row.dimensions).toBe("16:9");
        else if (p.path === "/youtube-shorts-aspect-ratio" && input.width === 1080 && input.height === 1080) expect(row.ratio).toBe("1:1");
        else expect(row.ratio, `${p.path} ${row.dimensions}`).toBe("9:16");
      }
    }
  });

  it("uses the reviewed ladder rows and statuses", () => {
    const dims = (path: Parameters<typeof page>[0]) => page(path).ladder!.map(r => `${r.width}x${r.height}:${r.status}`);
    expect(dims("/tiktok-aspect-ratio")).toEqual([
      "540x960:ad-minimum",
      "720x1280:example",
      "1080x1920:example",
      "1440x2560:example",
      "2160x3840:example",
    ]);
    expect(dims("/instagram-reel-aspect-ratio")).toEqual([
      "720x1280:example",
      "1080x1920:example",
      "1440x2560:example",
      "2160x3840:example",
    ]);
    expect(dims("/instagram-story-aspect-ratio")).toEqual([
      "720x1280:example",
      "1080x1920:example",
      "1440x2560:ad-recommendation",
      "2160x3840:example",
    ]);
    expect(dims("/youtube-shorts-aspect-ratio")).toEqual([
      "720x1280:example",
      "1080x1920:example",
      "1080x1080:example",
      "2160x3840:image-asset",
    ]);
    expect(dims("/youtube-aspect-ratio")).toEqual([
      "640x360:listed",
      "1280x720:listed",
      "1920x1080:listed",
      "2560x1440:listed",
      "3840x2160:listed",
      "7680x4320:listed",
    ]);
    for (const row of page("/youtube-aspect-ratio").ladder!) expect(row.source).toBe(0);
    const shortsThumb = page("/youtube-shorts-aspect-ratio").ladder!.at(-1)!;
    expect(shortsThumb.source).toBeUndefined();
    expect(shortsThumb.placement).toBe("youtube-shorts-thumbnail");
  });

  it("throws RangeError for invalid sizes", () => {
    for (const [width, height] of [
      [0, 1920],
      [1080, 0],
      [-1080, 1920],
      [1080.5, 1920],
      [1080, Number.NaN],
      [Number.MAX_SAFE_INTEGER + 1, 1920],
    ] as const) {
      expect(() => deriveLadderRow({ width, height, label: "x", status: "example" })).toThrow(RangeError);
    }
  });
});

describe("deriveReframeRow", () => {
  it("matches the kept percentages for all ten rows", () => {
    for (const [target, width, height, kept] of EXPECTED_REFRAME) {
      const row = deriveReframeRow({ width, height }, target);
      expect(row.source).toBe(`${width} × ${height}`);
      expect(row.kept, `${width} × ${height} into ${target.width} × ${target.height}`).toBe(kept);
    }
  });

  it("formats exact Fit and Fill geometry", () => {
    const wide = deriveReframeRow({ width: 1920, height: 1080 }, VERTICAL);
    expect(wide.sourceRatio).toBe("16:9");
    expect(wide.fit).toContain("1080 × 607.5 px");
    expect(wide.fit).toContain("656.25 px bars top & bottom");
    expect(wide.fill).toContain("607.5 × 1080 px kept");
    expect(wide.fill).toContain("656.25 px cropped each side");

    const uhd = deriveReframeRow({ width: 3840, height: 2160 }, VERTICAL);
    expect(uhd.fill).toContain("1215 × 2160 px kept");
    expect(uhd.fill).toContain("1312.5 px cropped each side");

    const classic = deriveReframeRow({ width: 1440, height: 1080 }, VERTICAL);
    expect(classic.sourceRatio).toBe("4:3");
    expect(classic.fit).toContain("1080 × 810 px · 555 px bars top & bottom");
    expect(classic.fill).toContain("416.25 px cropped each side");

    const square = deriveReframeRow({ width: 1080, height: 1080 }, VERTICAL);
    expect(square.fit).toContain("1080 × 1080 px · 420 px bars top & bottom");
    expect(square.fill).toContain("236.25 px cropped each side");

    const feed = deriveReframeRow({ width: 1080, height: 1350 }, VERTICAL);
    expect(feed.sourceRatio).toBe("4:5");
    expect(feed.fit).toContain("285 px bars top & bottom");
    expect(feed.fill).toContain("≈ 759.38 × 1350 px kept");
    expect(feed.fill).toContain("≈ 160.31 px cropped each side");

    const tall = deriveReframeRow({ width: 1080, height: 1920 }, LANDSCAPE);
    expect(tall.fit).toContain("607.5 × 1080 px · 656.25 px bars left & right");
    expect(tall.fill).toContain("1080 × 607.5 px kept");

    const ultrawide = deriveReframeRow({ width: 3440, height: 1440 }, LANDSCAPE);
    expect(ultrawide.sourceRatio).toBe("43:18");
    expect(ultrawide.fit).toContain("≈ 803.72");
    expect(ultrawide.fit).toContain("≈ 138.14");
    expect(ultrawide.fill).toContain("2560 × 1440 px kept · 440 px cropped each side");

    const cinema = deriveReframeRow({ width: 2560, height: 1080 }, LANDSCAPE);
    expect(cinema.fit).toContain("1920 × 810 px · 135 px bars top & bottom");
    expect(cinema.fill).toContain("1920 × 1080 px kept · 320 px cropped each side");
  });

  it("reports an exact fit and full source for a matching shape", () => {
    const same = deriveReframeRow({ width: 720, height: 1280 }, VERTICAL);
    expect(same.fit).toContain("exact fit");
    expect(same.fill).toBe("Full source kept · no crop");
    expect(same.kept).toBe("100%");
  });

  it("uses the reviewed reframe sources on every page", () => {
    const vertical = ["1920x1080", "3840x2160", "1440x1080", "1080x1080", "1080x1350"];
    for (const p of SOCIAL_PAGES) {
      const list = p.reframe!.sources.map(s => `${s.width}x${s.height}`);
      if (p.path === "/youtube-aspect-ratio") {
        expect(p.reframe!.target).toEqual(LANDSCAPE);
        expect(list).toEqual(["1080x1920", "1080x1080", "1440x1080", "2560x1080", "3440x1440"]);
      } else {
        expect(p.reframe!.target).toEqual(VERTICAL);
        expect(list).toEqual(vertical);
      }
    }
  });

  it("throws RangeError for invalid sources or targets", () => {
    expect(() => deriveReframeRow({ width: 0, height: 1080 }, VERTICAL)).toThrow(RangeError);
    expect(() => deriveReframeRow({ width: 1920.5, height: 1080 }, VERTICAL)).toThrow(RangeError);
    expect(() => deriveReframeRow({ width: 1920, height: -1 }, VERTICAL)).toThrow(RangeError);
    expect(() => deriveReframeRow(LANDSCAPE, { width: 1080, height: 0 })).toThrow(RangeError);
    expect(() => deriveReframeRow(LANDSCAPE, { width: Number.MAX_SAFE_INTEGER + 1, height: 1920 })).toThrow(RangeError);
  });
});

describe("SAFE_ZONE_SPECS", () => {
  it("is the same object re-exported by SafeZoneCheckerV3", () => {
    expect(CHECKER_SAFE_ZONE_SPECS).toBe(SAFE_ZONE_SPECS);
  });

  it("keeps the safe sizes on a 1080 × 1920 frame", () => {
    const safe = (id: keyof typeof SAFE_ZONE_SPECS) => {
      const s = SAFE_ZONE_SPECS[id];
      return [1080 - s.leftPx - s.rightPx, 1920 - s.topPx - s.bottomPx];
    };
    expect(safe("tiktok")).toEqual([848, 1180]);
    expect(safe("reels")).toEqual([888, 1060]);
    expect(safe("shorts")).toEqual([864, 1188]);
    expect(safe("universal")).toEqual([792, 1020]);
  });

  it("maps each page to its safe zone", () => {
    expect(page("/tiktok-aspect-ratio").safeZone).toBe("tiktok");
    expect(page("/instagram-reel-aspect-ratio").safeZone).toBe("reels");
    expect(page("/instagram-reel-aspect-ratio").gridWindow).toBe(true);
    expect(page("/youtube-shorts-aspect-ratio").safeZone).toBe("shorts");
    expect(page("/instagram-story-aspect-ratio").safeZone).toBeUndefined();
    expect(page("/youtube-aspect-ratio").safeZone).toBeUndefined();
  });
});
