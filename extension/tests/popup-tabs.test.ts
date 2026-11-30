import { describe, expect, it } from "vitest";
import { memoryStore } from "../src/shared/platform";
import { createTabSelector, type TabEntryLike } from "../src/popup/tabs";

function deferred(): { promise: Promise<void>; resolve(): void } {
  let resolve = (): void => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function entry(id: string, refresh: () => Promise<void>): TabEntryLike {
  const tabButton = document.createElement("button");
  const panel = document.createElement("section");
  return { id, tabButton, panel, refresh };
}

describe("tab selection (P1-5)", () => {
  it("applies the newest selection synchronously and discards a slow, stale refresh", async () => {
    const slow = deferred();
    const inspect = entry("inspect", () => slow.promise);
    const calculator = entry("calculator", () => Promise.resolve());
    const store = memoryStore();
    const selector = createTabSelector([inspect, calculator], store, "arc.tab");

    const first = selector.select("inspect");
    const second = selector.select("calculator");

    expect(calculator.panel.hidden).toBe(false);
    expect(inspect.panel.hidden).toBe(true);
    expect(calculator.tabButton.getAttribute("aria-selected")).toBe("true");
    expect(calculator.tabButton.tabIndex).toBe(0);
    expect(inspect.tabButton.tabIndex).toBe(-1);

    await expect(second).resolves.toBe(true);
    slow.resolve();
    await expect(first).resolves.toBe(false);

    // The slow Inspect refresh finished last but changed nothing.
    expect(calculator.panel.hidden).toBe(false);
    expect(inspect.panel.hidden).toBe(true);
    await expect(store.get("arc.tab")).resolves.toBe("calculator");
    expect(selector.current()).toBe("calculator");
  });

  it("ignores an unknown id", async () => {
    const selector = createTabSelector(
      [entry("inspect", () => Promise.resolve())],
      memoryStore(),
      "t",
    );
    await expect(selector.select("nope")).resolves.toBe(false);
    expect(selector.current()).toBeNull();
  });
});
