import { afterEach, describe, expect, it } from "vitest";
import {
  buildLinks,
  LINK_INTENTS,
  WEB_PATHS,
  webLink,
  type LinkIntent,
  type LinkSpec,
  type WebPath,
} from "../src/shared/links";
import type { RatioMatch } from "../src/shared/types";

const UTM_VALUE = /^[a-zA-Z0-9._-]{1,64}$/;

type WithStore = typeof globalThis & { __ARC_STORE__?: string };

function assertWellFormed(spec: LinkSpec, expectedSource: string): void {
  const url = new URL(spec.href);
  expect(url.protocol).toBe("https:");
  expect(url.hostname).toBe("imageaspectratio.com");
  expect([...url.searchParams.keys()].sort()).toEqual(["utm_campaign", "utm_medium", "utm_source"]);
  expect(url.searchParams.get("utm_source")).toBe(expectedSource);
  expect(url.searchParams.get("utm_medium")).toBe("extension");
  for (const value of url.searchParams.values()) {
    expect(value).toMatch(UTM_VALUE);
  }
  expect(spec.target).toBe("_blank");
  expect(spec.rel).toBe("noopener noreferrer");
}

const nearCrop: RatioMatch = {
  kind: "near",
  label: "4:5",
  action: "crop",
  ratioW: 4,
  ratioH: 5,
  targetWidth: 1080,
  targetHeight: 1350,
  adjustment: "Crop to 1080 \u00D7 1350 px",
};

const nearPad: RatioMatch = {
  ...nearCrop,
  action: "pad",
  adjustment: "Pad to 1080 \u00D7 1350 px",
};

afterEach(() => {
  delete (globalThis as WithStore).__ARC_STORE__;
});

describe("link construction", () => {
  it("produces well-formed chrome links by default", () => {
    const links = buildLinks({ kind: "image", match: null, ratio: "3:2", surface: "card" });
    for (const spec of links) assertWellFormed(spec, "chrome_ext");
  });

  it("switches utm_source to edge_ext when the store constant is edge", () => {
    (globalThis as WithStore).__ARC_STORE__ = "edge_ext";
    const spec = webLink("Open full calculator", "/calculator", "popup", "calculator");
    assertWellFormed(spec, "edge_ext");
  });
});

describe("contextual link choice", () => {
  it("leads with a crop link for a near crop match", () => {
    const links = buildLinks({
      kind: "image",
      match: nearCrop,
      ratio: "541:675",
      surface: "card",
      canCarryImage: true,
    });
    expect(links[0]?.label).toBe("Crop to 4:5 (with image)");
    expect(links[0]?.carriesImage).toBe(true);
    expect(links[0]?.preset).toEqual({ targetRatio: "4:5", framing: "fill" });
    expect(new URL(links[0]!.href).pathname).toBe("/change-image-aspect-ratio");
    expect(new URL(links[0]!.href).searchParams.get("utm_campaign")).toBe("card_change_ratio");
  });

  it("leads with a pad link for a near pad match", () => {
    const links = buildLinks({ kind: "image", match: nearPad, ratio: "541:675", surface: "card" });
    expect(links[0]?.label).toBe("Pad to 4:5 on web");
    expect(new URL(links[0]!.href).pathname).toBe("/add-padding-to-image");
  });

  it("offers safe zones and the video guide for an exact 9:16 video", () => {
    const links = buildLinks({ kind: "video", match: null, ratio: "9:16", surface: "card" });
    const labels = links.map((spec) => spec.label);
    expect(labels).toEqual([
      "Check 9:16 safe zones on web",
      "Video aspect ratio guide",
      "Open full calculator",
    ]);
  });

  it("offers ratio changer and calculator (without make-square) for a 1:1 image", () => {
    const links = buildLinks({ kind: "image", match: null, ratio: "1:1", surface: "popup" });
    expect(links.map((spec) => spec.label)).toEqual([
      "Change aspect ratio on web",
      "Open full calculator",
    ]);
  });

  it("never returns more than three links", () => {
    const links = buildLinks({ kind: "video", match: nearCrop, ratio: "9:16", surface: "card" });
    expect(links.length).toBeLessThanOrEqual(3);
  });
});

describe("builder boundary (P2)", () => {
  it("rejects destinations and intents outside the known sets", () => {
    expect(() => webLink("x", "/evil?x=1" as WebPath, "popup", "calculator")).toThrow();
    expect(() => webLink("x", "/calculator", "popup", "a&utm_source=x" as LinkIntent)).toThrow();
  });

  it("rejects a store identifier that fails the UTM pattern", () => {
    (globalThis as WithStore).__ARC_STORE__ = "bad value&x=1";
    expect(() => webLink("x", "/calculator", "popup", "calculator")).toThrow();
  });

  it("builds every known path and intent with exactly three valid UTM values", () => {
    for (const path of WEB_PATHS) {
      for (const intent of LINK_INTENTS) {
        assertWellFormed(webLink("x", path, "card", intent), "chrome_ext");
        expect(new URL(webLink("x", path, "card", intent).href).pathname).toBe(path);
      }
    }
  });
});
