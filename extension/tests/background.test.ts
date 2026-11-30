import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { InspectRecord } from "../src/shared/types";
import { createChromeStub, flush, type ChromeStub } from "./helpers/chrome-stub";

let stub: ChromeStub;

function record(): InspectRecord {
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
  };
}

async function loadWorker(): Promise<void> {
  vi.resetModules();
  await import("../src/background/index");
}

beforeEach(() => {
  stub = createChromeStub();
  vi.stubGlobal("chrome", stub.chrome);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("context menus (P0-1)", () => {
  it("creates both entries with the callback-only removeAll of Chrome 116–122", async () => {
    await loadWorker();
    stub.events.installed.fire({ reason: "install" });
    await flush();

    expect(stub.chrome.contextMenus.removeAll).toHaveBeenCalledWith(expect.any(Function));
    const ids = stub.chrome.contextMenus.create.mock.calls.map(([properties]) => properties.id);
    expect(ids).toEqual(["arc-check", "arc-pick"]);
  });

  it("still creates both entries on update and reports lastError instead of throwing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    stub.chrome.contextMenus.removeAll.mockImplementation((callback?: () => void) => {
      stub.chrome.runtime.lastError = { message: "No menus" };
      callback?.();
      stub.chrome.runtime.lastError = undefined;
      return undefined;
    });
    await loadWorker();
    stub.events.installed.fire({ reason: "update" });
    await flush();

    expect(stub.chrome.contextMenus.create).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("No menus"));
  });

  it("updates context menu labels when language preference changes", async () => {
    await loadWorker();
    const sender = { id: "arc-test" };
    stub.events.message.fire({ type: "arc:lang-changed", pref: "zh-CN" }, sender, () => undefined);
    await flush();

    const titles = stub.chrome.contextMenus.create.mock.calls.map(
      ([properties]) => (properties as { id: string; title?: string }).title,
    );
    expect(titles).toContain("检查图片/视频宽高比");
    expect(titles).toContain("选择页面图片/视频检查宽高比");
  });
});

describe("measurement storage namespaces (P0-2)", () => {
  it("writes a private-window measurement under the private key only", async () => {
    await loadWorker();
    const sender = { id: "arc-test", tab: { id: 3, windowId: 9, active: true, incognito: true } };
    stub.events.message.fire({ type: "arc:inspected", record: record() }, sender);
    await flush();

    expect(stub.session.data.get("arc.lastInspected.private")).toEqual(record());
    expect(stub.session.data.has("arc.lastInspected")).toBe(false);
  });

  it("writes a normal-window measurement under the normal key only", async () => {
    await loadWorker();
    const sender = { id: "arc-test", tab: { id: 3, windowId: 1, active: true, incognito: false } };
    stub.events.message.fire({ type: "arc:inspected", record: record() }, sender);
    await flush();

    expect(stub.session.data.get("arc.lastInspected")).toEqual(record());
    expect(stub.session.data.has("arc.lastInspected.private")).toBe(false);
  });

  it("ignores messages from another extension", async () => {
    await loadWorker();
    stub.events.message.fire({ type: "arc:inspected", record: record() }, { id: "other" });
    await flush();
    expect(stub.session.data.size).toBe(0);
  });

  it("does not clear private values when a normal-context worker sees a normal window close", async () => {
    stub.chrome.extension.inIncognitoContext = false;
    await loadWorker();
    stub.session.data.set("arc.lastInspected.private", record());
    stub.session.data.set("arc.calc.private", { width: "1" });
    stub.chrome.windows.getAll.mockResolvedValue([{ id: 1, incognito: false }]);
    stub.events.windowRemoved.fire(2);
    await flush();

    expect(stub.session.data.has("arc.lastInspected.private")).toBe(true);
    expect(stub.session.data.has("arc.calc.private")).toBe(true);
  });

  it("clears all private keys once the private-context worker sees the last private window close", async () => {
    stub.chrome.extension.inIncognitoContext = true;
    await loadWorker();
    stub.session.data.set("arc.lastInspected.private", record());
    stub.session.data.set("arc.calc.private", { width: "1" });
    stub.session.data.set("arc.tab.private", "calculator");
    stub.session.data.set("arc.notice.private.9", { reason: "restricted", tabId: 9 });
    stub.session.data.set("arc.lastInspected", record());
    stub.chrome.windows.getAll.mockResolvedValue([]);
    stub.events.windowRemoved.fire(2);
    await flush();

    expect(stub.session.data.has("arc.lastInspected.private")).toBe(false);
    expect(stub.session.data.has("arc.calc.private")).toBe(false);
    expect(stub.session.data.has("arc.tab.private")).toBe(false);
    expect(stub.session.data.has("arc.notice.private.9")).toBe(false);
    expect(stub.session.data.has("arc.lastInspected")).toBe(true);
  });
});

describe("keyboard command (P2)", () => {
  it("queries the active tab when the command arrives without one", async () => {
    await loadWorker();
    stub.events.command.fire("pick-media", undefined);
    await flush();

    expect(stub.chrome.tabs.query).toHaveBeenCalled();
    const targets = stub.chrome.scripting.executeScript.mock.calls.map(
      ([injection]) => (injection as { target: { tabId: number } }).target.tabId,
    );
    expect(targets).toContain(7);
  });
});
