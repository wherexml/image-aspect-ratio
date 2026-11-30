import { describe, expect, it } from "vitest";
import { placeCard, placeHud } from "../src/content/ui/place";

const CARD = { width: 320, height: 200 };

describe("placeCard", () => {
  it("places the card to the right when 336 px is free", () => {
    const point = placeCard({ x: 100, y: 100, width: 50, height: 50 }, CARD, {
      width: 1000,
      height: 800,
    });
    expect(point).toEqual({ x: 158, y: 100 });
  });

  it("falls back to the left when the right side is too tight", () => {
    const point = placeCard({ x: 400, y: 100, width: 50, height: 50 }, CARD, {
      width: 500,
      height: 800,
    });
    expect(point).toEqual({ x: 72, y: 100 });
  });

  it("falls back inside the anchor when neither side fits", () => {
    const point = placeCard({ x: 100, y: 100, width: 50, height: 50 }, CARD, {
      width: 400,
      height: 800,
    });
    // left = 100 + 50 - 320 - 8 = -178, clamped to the 8 px margin; top gets the inset.
    expect(point).toEqual({ x: 8, y: 108 });
  });

  it("clamps against every viewport edge", () => {
    const topLeft = placeCard({ x: -500, y: -500, width: 10, height: 10 }, CARD, {
      width: 1000,
      height: 800,
    });
    expect(topLeft).toEqual({ x: 8, y: 8 });

    const bottomRight = placeCard({ x: 5000, y: 5000, width: 10, height: 10 }, CARD, {
      width: 1000,
      height: 800,
    });
    expect(bottomRight).toEqual({ x: 1000 - 320 - 8, y: 800 - 200 - 8 });
  });

  it("clamps the left edge to the margin on a viewport narrower than the card", () => {
    const point = placeCard({ x: 10, y: 10, width: 20, height: 20 }, CARD, {
      width: 200,
      height: 400,
    });
    expect(point.x).toBe(8);
  });
});

describe("placeHud", () => {
  it("offsets the HUD from the cursor by 14, 18", () => {
    const point = placeHud(
      { x: 100, y: 100 },
      { width: 140, height: 26 },
      { width: 1000, height: 800 },
    );
    expect(point).toEqual({ x: 114, y: 118 });
  });

  it("flips to the other side of the cursor near the right and bottom edges", () => {
    const point = placeHud(
      { x: 990, y: 790 },
      { width: 140, height: 26 },
      { width: 1000, height: 800 },
    );
    expect(point.x).toBeLessThan(990);
    expect(point.y).toBeLessThan(790);
  });
});
