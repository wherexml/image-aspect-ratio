import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearProbeCache, probeNaturalSize } from "../src/content/probe";

type Outcome = { w: number; h: number } | "error";

const created: FakeImage[] = [];
let script: Outcome[] = [];

class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  decoding = "auto";
  naturalWidth = 0;
  naturalHeight = 0;

  constructor() {
    created.push(this);
  }

  set src(_value: string) {
    const outcome = script.shift() ?? "error";
    queueMicrotask(() => {
      if (outcome === "error") {
        this.onerror?.();
      } else {
        this.naturalWidth = outcome.w;
        this.naturalHeight = outcome.h;
        this.onload?.();
      }
    });
  }
}

beforeEach(() => {
  created.length = 0;
  script = [];
  clearProbeCache();
  vi.stubGlobal("Image", FakeImage);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("probe cache (P2)", () => {
  it("evicts a failure so a later inspection can retry", async () => {
    script = ["error", { w: 1600, h: 900 }];
    await expect(probeNaturalSize("a.png")).resolves.toBeNull();
    await expect(probeNaturalSize("a.png")).resolves.toEqual({ w: 1600, h: 900 });
    expect(created).toHaveLength(2);
  });

  it("caches a successful size for the document", async () => {
    script = [{ w: 800, h: 450 }];
    await probeNaturalSize("b.png");
    await expect(probeNaturalSize("b.png")).resolves.toEqual({ w: 800, h: 450 });
    expect(created).toHaveLength(1);
  });

  it("deduplicates concurrent probes of one URL", async () => {
    script = [{ w: 10, h: 20 }];
    const [first, second] = await Promise.all([
      probeNaturalSize("c.png"),
      probeNaturalSize("c.png"),
    ]);
    expect(first).toEqual({ w: 10, h: 20 });
    expect(second).toEqual({ w: 10, h: 20 });
    expect(created).toHaveLength(1);
  });

  it("evicts a timeout", async () => {
    vi.useFakeTimers();
    class SilentImage extends FakeImage {
      override set src(_value: string) {
        // Never settles: the probe must time out.
      }
    }
    vi.stubGlobal("Image", SilentImage);
    const pending = probeNaturalSize("d.png");
    await vi.advanceTimersByTimeAsync(1500);
    await expect(pending).resolves.toBeNull();
    vi.useRealTimers();

    vi.stubGlobal("Image", FakeImage);
    script = [{ w: 1, h: 1 }];
    await expect(probeNaturalSize("d.png")).resolves.toEqual({ w: 1, h: 1 });
  });
});
