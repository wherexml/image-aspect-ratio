import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createController } from "../src/content/controller";

const EXTENSION_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function hostCount(): number {
  return document.querySelectorAll("[data-arc-inspector]").length;
}

const madeControllers: AbortController[] = [];

beforeEach(() => {
  const Real = AbortController;
  class Spy extends Real {
    constructor() {
      super();
      madeControllers.push(this);
    }
  }
  vi.stubGlobal("AbortController", Spy);
});

afterEach(() => {
  vi.unstubAllGlobals();
  madeControllers.length = 0;
  document.body.replaceChildren();
});

describe("inspector lifecycle", () => {
  it("leaves no host node and aborts its controller on teardown", () => {
    const controller = createController();
    controller.run({ mode: "pick" });
    expect(hostCount()).toBe(1);

    controller.teardown();
    expect(hostCount()).toBe(0);
    expect(madeControllers[0]?.signal.aborted).toBe(true);
  });

  it("restores focus to the previously focused element", () => {
    const button = document.createElement("button");
    document.body.appendChild(button);
    button.focus();
    expect(document.activeElement).toBe(button);

    const controller = createController();
    controller.run({ mode: "pick" });
    controller.teardown();

    expect(document.activeElement).toBe(button);
  });

  it("replaces a previous run, keeping exactly one host", () => {
    const controller = createController();
    controller.run({ mode: "pick" });
    controller.run({ mode: "pick" });
    expect(hostCount()).toBe(1);
    controller.teardown();
    expect(hostCount()).toBe(0);
  });

  it("closes on Escape", () => {
    const controller = createController();
    controller.run({ mode: "pick" });
    expect(hostCount()).toBe(1);

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(hostCount()).toBe(0);
  });
});

describe("source safety", () => {
  const INNER_HTML = /(\.|\[\s*["'])innerHTML/;

  function tsFiles(dir: string): string[] {
    const files: string[] = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) files.push(...tsFiles(full));
      else if (entry.name.endsWith(".ts")) files.push(full);
    }
    return files;
  }

  it("never assigns or reads innerHTML anywhere under src/", () => {
    const offenders = tsFiles(join(EXTENSION_DIR, "src")).filter((file) =>
      INNER_HTML.test(readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });
});
