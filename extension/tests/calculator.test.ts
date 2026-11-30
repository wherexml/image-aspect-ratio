import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  calcLocation,
  sanitizeCalcState,
  sanitizeField,
  transferableSize,
} from "../src/popup/calc-state";
import { createCalculatorTab } from "../src/popup/calculator-tab";
import type { InspectRecord } from "../src/shared/types";
import { createChromeStub, flush, type ChromeStub } from "./helpers/chrome-stub";

let stub: ChromeStub;

function record(overrides: Partial<InspectRecord> = {}): InspectRecord {
  return {
    kind: "image",
    naturalW: 1600,
    naturalH: 900,
    renderedW: 320,
    renderedH: 180,
    fit: "fill",
    fitState: "exact",
    stretchPct: null,
    visiblePct: null,
    direction: null,
    naturalSource: "file",
    density: null,
    estimate: false,
    dpr: 1,
    ts: 1,
    ...overrides,
  };
}

function type(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event("input"));
}

function input(root: HTMLElement, id: string): HTMLInputElement {
  const node = root.querySelector(`#calc-${id}`);
  if (!(node instanceof HTMLInputElement)) throw new Error(`missing #calc-${id}`);
  return node;
}

beforeEach(() => {
  stub = createChromeStub();
  vi.stubGlobal("chrome", stub.chrome);
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe("sanitised persistence (P1-1)", () => {
  it("keeps only empty or parsed, bounded numeric fields", () => {
    expect(sanitizeField("1920")).toBe("1920");
    expect(sanitizeField(" 12.5 ")).toBe("12.5");
    expect(sanitizeField("https://example.invalid/private")).toBe("");
    expect(sanitizeField("1".repeat(40))).toBe("");
    expect(sanitizeField(42)).toBe("");
  });

  it("allowlists the target and side and discards invalid legacy values on read", () => {
    const legacy = { width: "secret text", height: "900", target: "javascript:", setSide: "x" };
    expect(sanitizeCalcState(legacy)).toEqual({
      width: "",
      height: "900",
      target: "same",
      setSide: "width",
      newValue: "",
    });
    expect(sanitizeCalcState(null)).toEqual(sanitizeCalcState({}));
  });

  it("never writes a pasted URL to storage but keeps the draft on screen", async () => {
    const tab = createCalculatorTab();
    document.body.appendChild(tab.element);
    await tab.refresh();

    const width = input(tab.element, "width");
    type(width, "https://example.invalid/private");
    await flush();

    expect(width.value).toBe("https://example.invalid/private");
    const saved = stub.local.data.get("arc.calc") as Record<string, unknown>;
    expect(saved["width"]).toBe("");
    expect(JSON.stringify([...stub.local.data.values()])).not.toContain("example.invalid");
  });

  it("restores sanitised state and immediately purges invalid legacy values from storage", async () => {
    stub.local.data.set("arc.calc", { width: "<b>x</b>", height: "1080", target: "4:5" });
    const tab = createCalculatorTab();
    await tab.refresh();
    expect(input(tab.element, "width").value).toBe("");
    expect(input(tab.element, "height").value).toBe("1080");
    expect(stub.local.data.get("arc.calc")).toEqual({
      width: "",
      height: "1080",
      target: "4:5",
      setSide: "width",
      newValue: "",
    });
  });

  it("formats long non-integer solved decimals concisely without 60-digit overflow", async () => {
    const tab = createCalculatorTab();
    await tab.refresh();
    const chip = [...tab.element.querySelectorAll("button")].find(
      (btn) => btn.textContent === "1.91:1",
    );
    chip?.click();
    type(input(tab.element, "new"), "1200");
    expect(tab.element.textContent).toContain("Height: 628 px (exact 628.272251…)");
  });
});

describe("private windows (P0-2)", () => {
  it("keeps private calculator state in session storage under a private key", async () => {
    stub.chrome.extension.inIncognitoContext = true;
    const tab = createCalculatorTab();
    await tab.refresh();
    type(input(tab.element, "width"), "1080");
    await flush();

    expect((stub.session.data.get("arc.calc.private") as { width: string }).width).toBe("1080");
    expect(stub.local.data.has("arc.calc")).toBe(false);
    expect(calcLocation(true).key).toBe("arc.calc.private");
  });

  it("uses the last inspected record of its own context only", async () => {
    stub.session.data.set("arc.lastInspected.private", record({ naturalW: 1082, naturalH: 1350 }));
    const tab = createCalculatorTab();
    await tab.refresh();
    const useLast = [...tab.element.querySelectorAll("button")].find(
      (button) => button.textContent === "Use last inspected",
    );
    // The normal window has no record of its own: the private one is never offered.
    expect(useLast?.hidden).toBe(true);
  });
});

describe("accessibility and transfers (P1-16)", () => {
  it("associates every label and error with its input", async () => {
    const tab = createCalculatorTab();
    await tab.refresh();
    for (const id of ["width", "height", "new"]) {
      const field = input(tab.element, id);
      const label = tab.element.querySelector(`label[for="calc-${id}"]`);
      expect(label).not.toBeNull();
      expect(field.getAttribute("aria-describedby")).toBe(`calc-${id}-error`);
      expect(tab.element.querySelector(`#calc-${id}-error`)).not.toBeNull();
    }
  });

  it("marks invalid input and shows the parse error for a nonempty invalid new size", async () => {
    const tab = createCalculatorTab();
    await tab.refresh();
    type(input(tab.element, "width"), "abc");
    expect(input(tab.element, "width").getAttribute("aria-invalid")).toBe("true");
    expect(tab.element.querySelector("#calc-width-error")?.textContent).toBe("Enter a number");

    type(input(tab.element, "width"), "1920");
    type(input(tab.element, "height"), "1080");
    type(input(tab.element, "new"), "-5");
    expect(input(tab.element, "new").getAttribute("aria-invalid")).toBe("true");
    expect(tab.element.querySelector("#calc-new-error")?.textContent).toBe("Must be positive");
  });

  it("offers transfers only when both dimensions are usable", () => {
    expect(transferableSize(record())).toEqual({ w: "1600", h: "900" });
    expect(transferableSize(record({ naturalW: null, naturalH: null }))).toBeNull();
    expect(transferableSize(record({ naturalW: 1e-7, naturalH: 1 }))).toBeNull();
  });

  it("hides Use last inspected for a record without a natural size", async () => {
    stub.session.data.set("arc.lastInspected", record({ naturalW: null, naturalH: null }));
    const tab = createCalculatorTab();
    await tab.refresh();
    const useLast = [...tab.element.querySelectorAll("button")].find(
      (button) => button.textContent === "Use last inspected",
    );
    expect(useLast?.hidden).toBe(true);

    tab.setFromRecord(record({ naturalW: null, naturalH: null }));
    expect(input(tab.element, "width").value).toBe("");
  });
});
