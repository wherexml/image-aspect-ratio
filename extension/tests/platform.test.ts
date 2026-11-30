import { afterEach, describe, expect, it, vi } from "vitest";
import {
  activeTab,
  commandShortcut,
  hasChrome,
  isPrivateContext,
  localStore,
  sendMessage,
  sessionStore,
} from "../src/shared/platform";
import { createChromeStub } from "./helpers/chrome-stub";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("capability detection (P1-2)", () => {
  it("falls back to memory when window.chrome exists without chrome.storage", async () => {
    // A direct popup.html preview in Chromium: `chrome` is present, `chrome.storage` is not.
    vi.stubGlobal("chrome", { loadTimes: () => undefined });
    await expect(localStore.set("k", "v")).resolves.toBeUndefined();
    await expect(localStore.get<string>("k")).resolves.toBe("v");
    await expect(sessionStore.get("missing")).resolves.toBeUndefined();
    expect(hasChrome()).toBe(false);
    await expect(sendMessage({})).resolves.toBeUndefined();
    await expect(activeTab()).resolves.toBeUndefined();
    await expect(commandShortcut("pick-media")).resolves.toBeNull();
    expect(isPrivateContext()).toBe(false);
  });

  it("uses runtime messaging independently of storage", async () => {
    const sendMessageSpy = vi.fn(async () => "ack");
    vi.stubGlobal("chrome", { runtime: { id: "arc", sendMessage: sendMessageSpy } });
    expect(hasChrome()).toBe(true);
    await expect(sendMessage({ type: "x" })).resolves.toBe("ack");
    await expect(sessionStore.set("a", 1)).resolves.toBeUndefined();
  });

  it("acquires storage areas lazily, after the module has loaded", async () => {
    const stub = createChromeStub();
    vi.stubGlobal("chrome", stub.chrome);
    await sessionStore.set("arc.test", 42);
    expect(stub.session.data.get("arc.test")).toBe(42);
    await expect(sessionStore.get<number>("arc.test")).resolves.toBe(42);
  });

  it("reads the private context from the browser", () => {
    const stub = createChromeStub();
    stub.chrome.extension.inIncognitoContext = true;
    vi.stubGlobal("chrome", stub.chrome);
    expect(isPrivateContext()).toBe(true);
  });
});
