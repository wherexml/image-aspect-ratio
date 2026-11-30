import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invokeInspector, launch } from "../src/shared/launch";
import type { LaunchRequest } from "../src/shared/types";
import { createChromeStub, type ChromeStub } from "./helpers/chrome-stub";

let stub: ChromeStub;

type Injection = { target: { tabId: number; frameIds?: number[] }; files?: string[] };

/** Programs executeScript: file injections and function runs per frame. */
function program(options: {
  filesFail?: number[];
  ack?: (frameId: number) => unknown;
  funcThrows?: boolean;
}): void {
  stub.chrome.scripting.executeScript.mockImplementation(async (raw) => {
    const injection = raw as Injection;
    const frameId = injection.target.frameIds?.[0] ?? 0;
    if (injection.files) {
      if (options.filesFail?.includes(frameId)) throw new Error("Cannot access contents");
      return [{ frameId, result: undefined }];
    }
    if (options.funcThrows) throw new Error("Function failed");
    return [{ frameId, result: options.ack ? options.ack(frameId) : { ok: true } }];
  });
}

const PICK: LaunchRequest = { mode: "pick" };

beforeEach(() => {
  stub = createChromeStub();
  vi.stubGlobal("chrome", stub.chrome);
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete (globalThis as { __arcInspector?: unknown }).__arcInspector;
});

describe("launch acknowledgement (P1-3)", () => {
  it("succeeds only when the frame acknowledges ok: true", async () => {
    program({ ack: () => ({ ok: true }) });
    await expect(launch(1, 0, PICK)).resolves.toEqual({ ok: true });
  });

  it("fails with error when the inspector is missing (undefined result)", async () => {
    program({ ack: () => undefined });
    await expect(launch(1, 0, PICK)).resolves.toEqual({ ok: false, reason: "error" });
  });

  it("fails with error when the inspector reports ok: false", async () => {
    program({ ack: () => ({ ok: false }) });
    await expect(launch(1, 0, PICK)).resolves.toEqual({ ok: false, reason: "error" });
  });

  it("labels a refused top-frame injection as restricted, not a startup failure", async () => {
    program({ filesFail: [0] });
    await expect(launch(1, 0, PICK)).resolves.toEqual({ ok: false, reason: "restricted" });
  });

  it("labels a thrown function run as error", async () => {
    program({ funcThrows: true });
    await expect(launch(1, 0, PICK)).resolves.toEqual({ ok: false, reason: "error" });
  });

  it("retries an inaccessible subframe once in the top frame with a notice", async () => {
    program({ filesFail: [12] });
    const request: LaunchRequest = { mode: "resolve", mediaType: "image", srcUrl: "a.png" };
    await expect(launch(1, 12, request)).resolves.toEqual({ ok: true });
    const funcCalls = stub.chrome.scripting.executeScript.mock.calls
      .map(([raw]) => raw as Injection & { args?: LaunchRequest[] })
      .filter((injection) => !injection.files);
    expect(funcCalls).toHaveLength(1);
    expect(funcCalls[0]?.target.frameIds).toEqual([0]);
    expect(funcCalls[0]?.args?.[0]).toEqual({ mode: "pick", notice: "frame-blocked" });
  });

  it("reports no-tab without touching scripting", async () => {
    await expect(launch(undefined, 0, PICK)).resolves.toEqual({ ok: false, reason: "no-tab" });
    expect(stub.chrome.scripting.executeScript).not.toHaveBeenCalled();
  });

  it("reports no-tab when a tab closes before injection completes", async () => {
    stub.chrome.scripting.executeScript.mockRejectedValue(new Error("No tab with id: 42."));
    await expect(launch(42, 0, PICK)).resolves.toEqual({ ok: false, reason: "no-tab" });
  });

  it("rejects mismatched frameId results instead of accepting results[0]", async () => {
    stub.chrome.scripting.executeScript.mockImplementation(async (raw) => {
      const injection = raw as Injection;
      if (injection.files) return [{ frameId: 5, result: undefined }];
      return [{ frameId: 99, result: { ok: true } }];
    });
    await expect(launch(1, 5, PICK)).resolves.toEqual({ ok: false, reason: "error" });
  });
});

describe("invokeInspector", () => {
  it("returns ok: false when no inspector is defined", () => {
    expect(invokeInspector(PICK)).toEqual({ ok: false });
  });

  it("returns the inspector's acknowledgement and survives a throw", () => {
    const scope = globalThis as { __arcInspector?: { run(): { ok: boolean } } };
    scope.__arcInspector = { run: () => ({ ok: true }) };
    expect(invokeInspector(PICK)).toEqual({ ok: true });
    scope.__arcInspector = {
      run: () => {
        throw new Error("boom");
      },
    };
    expect(invokeInspector(PICK)).toEqual({ ok: false });
  });
});
