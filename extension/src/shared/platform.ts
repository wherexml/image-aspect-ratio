// Thin adapter over the chrome.* APIs the extension uses, with in-memory fallbacks (spec §4.2).
// Each helper checks the specific capability it needs instead of the bare existence of
// `window.chrome`: a direct popup.html preview in Chromium exposes `window.chrome` without
// `chrome.storage`, and the popup must still render there. Storage areas are acquired lazily on
// every call, so a missing area falls back to memory instead of throwing at module load.

/** The subset of `chrome` this file touches, with every member optional. */
interface LooseChrome {
  runtime?: {
    id?: string;
    sendMessage?: (message: unknown) => Promise<unknown>;
  };
  i18n?: {
    getUILanguage?: () => string;
  };
  storage?: {
    local?: chrome.storage.StorageArea;
    session?: chrome.storage.StorageArea;
    onChanged?: chrome.events.Event<
      (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => void
    >;
  };
  tabs?: { query?: typeof chrome.tabs.query };
  commands?: { getAll?: typeof chrome.commands.getAll };
  scripting?: { executeScript?: typeof chrome.scripting.executeScript };
  extension?: { inIncognitoContext?: boolean };
}

function api(): LooseChrome | undefined {
  const scope = globalThis as typeof globalThis & { chrome?: LooseChrome };
  return typeof scope.chrome === "object" && scope.chrome !== null ? scope.chrome : undefined;
}

/** True when runtime messaging is available (an extension context or the fixture harness). */
function hasChrome(): boolean {
  const runtime = api()?.runtime;
  return (
    typeof runtime?.id === "string" &&
    runtime.id !== "" &&
    typeof runtime.sendMessage === "function"
  );
}

/** Minimal async key/value storage used in both chrome and fallback modes. */
export interface KeyValueStore {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  remove(key: string): Promise<void>;
}

export function memoryStore(): KeyValueStore {
  const map = new Map<string, unknown>();
  return {
    get<T>(key: string): Promise<T | undefined> {
      return Promise.resolve(map.has(key) ? (map.get(key) as T) : undefined);
    },
    set(key: string, value: unknown): Promise<void> {
      map.set(key, value);
      return Promise.resolve();
    },
    remove(key: string): Promise<void> {
      map.delete(key);
      return Promise.resolve();
    },
  };
}

function isStorageArea(value: unknown): value is chrome.storage.StorageArea {
  if (typeof value !== "object" || value === null) return false;
  const area = value as Record<string, unknown>;
  return (
    typeof area["get"] === "function" &&
    typeof area["set"] === "function" &&
    typeof area["remove"] === "function"
  );
}

/** A store that resolves its storage area on every call and falls back to memory. */
function lazyStore(name: "local" | "session"): KeyValueStore {
  const fallback = memoryStore();
  const area = (): chrome.storage.StorageArea | null => {
    const candidate = api()?.storage?.[name];
    return isStorageArea(candidate) ? candidate : null;
  };
  return {
    async get<T>(key: string): Promise<T | undefined> {
      const real = area();
      if (!real) return fallback.get<T>(key);
      const result = await real.get(key);
      return Object.prototype.hasOwnProperty.call(result, key) ? (result[key] as T) : undefined;
    },
    set(key: string, value: unknown): Promise<void> {
      const real = area();
      return real ? real.set({ [key]: value }) : fallback.set(key, value);
    },
    remove(key: string): Promise<void> {
      const real = area();
      return real ? real.remove(key) : fallback.remove(key);
    },
  };
}

export const sessionStore: KeyValueStore = lazyStore("session");

export const localStore: KeyValueStore = lazyStore("local");

/**
 * True in the private-window process of the split-mode extension. Read from the browser, never
 * from page data; false outside an extension context.
 */
export function isPrivateContext(): boolean {
  return api()?.extension?.inIncognitoContext === true;
}

/** The active tab in the current window, or undefined when tabs are unavailable. */
export async function activeTab(): Promise<chrome.tabs.Tab | undefined> {
  const tabs = api()?.tabs;
  if (typeof tabs?.query !== "function") return undefined;
  const found = await tabs.query({ active: true, currentWindow: true });
  return found[0];
}

/** The live shortcut for a command (e.g. "Alt+Shift+A"), or null if unbound/unavailable. */
export async function commandShortcut(name: string): Promise<string | null> {
  const commands = api()?.commands;
  if (typeof commands?.getAll !== "function") return null;
  const all = await commands.getAll();
  const match = all.find((command) => command.name === name);
  const shortcut = match?.shortcut ?? "";
  return shortcut.length > 0 ? shortcut : null;
}

/** The extension's own id, or null outside an extension context. */
export function runtimeId(): string | null {
  const id = api()?.runtime?.id;
  return typeof id === "string" && id !== "" ? id : null;
}

/** Sends a message to the service worker. Resolves to undefined without runtime messaging. */
export async function sendMessage(message: unknown): Promise<unknown> {
  const runtime = api()?.runtime;
  if (typeof runtime?.sendMessage !== "function") return undefined;
  return runtime.sendMessage(message);
}

function scripting(): typeof chrome.scripting.executeScript {
  const candidate = api()?.scripting;
  if (typeof candidate?.executeScript !== "function") throw new Error("scripting unavailable");
  return candidate.executeScript.bind(candidate);
}

/** Injects the bundled content script into one frame. Throws if scripting is unavailable. */
export async function injectFiles(tabId: number, frameId: number, files: string[]): Promise<void> {
  const executeScript = scripting();
  await executeScript({ target: { tabId, frameIds: [frameId] }, files });
}

/** Runs a serialised function in one frame and returns that frame's result. */
export async function injectFunc<Args extends unknown[], Result>(
  tabId: number,
  frameId: number,
  func: (...args: Args) => Result,
  args: Args,
): Promise<Awaited<Result> | undefined> {
  const executeScript = scripting();
  const results = await executeScript({
    target: { tabId, frameIds: [frameId] },
    func,
    args,
  });
  const own = results.find((entry) => entry.frameId === frameId);
  return own?.result;
}

/** The browser UI language tag (e.g. "zh-CN", "en-US"), or "en" if unavailable. */
export function browserUiLanguage(): string {
  try {
    const fromExt = api()?.i18n?.getUILanguage?.();
    if (typeof fromExt === "string" && fromExt.trim() !== "") return fromExt;
  } catch {
    // Fall back to navigator.language outside extension contexts.
  }
  if (
    typeof navigator !== "undefined" &&
    typeof navigator.language === "string" &&
    navigator.language
  ) {
    return navigator.language;
  }
  return "en";
}

/** Subscribes to chrome.storage.onChanged when available. Returns an unsubscribe callback. */
export function onStorageChanged(
  listener: (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => void,
): () => void {
  const evt = api()?.storage?.onChanged;
  if (!evt || typeof evt.addListener !== "function") return () => undefined;
  evt.addListener(listener);
  return () => {
    try {
      evt.removeListener(listener);
    } catch {
      // Ignore listener teardown errors in closed contexts.
    }
  };
}

export { hasChrome };
