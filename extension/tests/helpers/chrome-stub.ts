// A small in-memory stand-in for the chrome.* APIs the extension calls. Each test installs a
// fresh stub with vi.stubGlobal("chrome", stub.chrome) and inspects the recorded calls.

import { vi } from "vitest";

type Listener = (...args: unknown[]) => unknown;

export interface StubEvent {
  listeners: Listener[];
  addListener(listener: Listener): void;
  removeListener(listener: Listener): void;
  hasListener(listener: Listener): boolean;
  /** Calls every listener with the given arguments and returns their results. */
  fire(...args: unknown[]): unknown[];
}

function stubEvent(): StubEvent {
  const listeners: Listener[] = [];
  return {
    listeners,
    addListener: (listener) => void listeners.push(listener),
    removeListener: (listener) => {
      const index = listeners.indexOf(listener);
      if (index >= 0) listeners.splice(index, 1);
    },
    hasListener: (listener) => listeners.includes(listener),
    fire: (...args) => listeners.map((listener) => listener(...args)),
  };
}

export function stubArea(data: Map<string, unknown>) {
  return {
    data,
    get: vi.fn(async (keys?: string | string[] | null) => {
      const wanted = keys === null || keys === undefined ? [...data.keys()] : [keys].flat();
      const out: Record<string, unknown> = {};
      for (const key of wanted) if (data.has(key)) out[key] = data.get(key);
      return out;
    }),
    set: vi.fn(async (items: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(items)) data.set(key, value);
    }),
    remove: vi.fn(async (keys: string | string[]) => {
      for (const key of [keys].flat()) data.delete(key);
    }),
  };
}

export function createChromeStub() {
  const session = stubArea(new Map());
  const local = stubArea(new Map());
  const events = {
    installed: stubEvent(),
    message: stubEvent(),
    menuClicked: stubEvent(),
    command: stubEvent(),
    windowRemoved: stubEvent(),
  };
  const runtime = {
    id: "arc-test",
    lastError: undefined as { message?: string } | undefined,
    onInstalled: events.installed,
    onMessage: events.message,
    sendMessage: vi.fn(async () => undefined),
    getURL: (path: string) => `chrome-extension://arc-test/${path}`,
  };
  const chrome = {
    runtime,
    contextMenus: {
      removeAll: vi.fn((callback?: () => void) => {
        callback?.();
        // Chrome 116–122: the callback-era API returns undefined, not a Promise.
        return undefined;
      }),
      create: vi.fn((properties: { id: string }, callback?: () => void) => {
        callback?.();
        return properties.id;
      }),
      onClicked: events.menuClicked,
    },
    commands: {
      getAll: vi.fn(async () => [{ name: "pick-media", shortcut: "Alt+Shift+A" }]),
      onCommand: events.command,
    },
    tabs: {
      query: vi.fn(async () => [{ id: 7, windowId: 1, active: true, incognito: false }]),
    },
    scripting: {
      executeScript: vi.fn(
        async (injection: unknown): Promise<{ frameId: number; result: unknown }[]> => {
          const target = (injection as { target: { frameIds?: number[] } }).target;
          return [{ frameId: target.frameIds?.[0] ?? 0, result: { ok: true } }];
        },
      ),
    },
    storage: { session, local },
    action: {
      setBadgeText: vi.fn(async (_details: { text: string; tabId?: number }) => undefined),
      setBadgeBackgroundColor: vi.fn(async (_details: { color: string; tabId?: number }) => {}),
      setTitle: vi.fn(async (_details: { title: string; tabId?: number }) => undefined),
    },
    windows: {
      getAll: vi.fn(async () => [] as { id: number; incognito: boolean }[]),
      onRemoved: events.windowRemoved,
    },
    extension: { inIncognitoContext: false },
  };
  return { chrome, events, session, local };
}

export type ChromeStub = ReturnType<typeof createChromeStub>;

/** Lets pending promise callbacks run. */
export async function flush(): Promise<void> {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
}
