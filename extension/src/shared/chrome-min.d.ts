// Minimal ambient declarations for exactly the chrome.* APIs this extension uses.
// Kept small on purpose instead of adding @types/chrome as a dependency. Extend this file
// when a new API is used; do not add declarations for APIs the extension does not call.

/** Store identifier injected by scripts/build.mjs; used as the utm_source value. */
declare const __ARC_STORE__: "chrome_ext" | "edge_ext";

declare namespace chrome {
  namespace events {
    interface Event<T> {
      addListener(callback: T): void;
      removeListener(callback: T): void;
      hasListener(callback: T): boolean;
    }
  }

  namespace runtime {
    interface LastError {
      message?: string;
    }

    interface MessageSender {
      id?: string;
      tab?: tabs.Tab;
      frameId?: number;
      url?: string;
      origin?: string;
    }

    interface InstalledDetails {
      reason: "install" | "update" | "chrome_update" | "shared_module_update";
      previousVersion?: string;
    }

    /** Return true to keep the channel open for an asynchronous sendResponse call. */
    type MessageListener = (
      message: unknown,
      sender: MessageSender,
      sendResponse: (response?: unknown) => void,
    ) => boolean | void;

    const id: string;
    const lastError: LastError | undefined;
    const onInstalled: events.Event<(details: InstalledDetails) => void>;
    const onStartup: events.Event<() => void>;
    const onMessage: events.Event<MessageListener>;

    function sendMessage(message: unknown): Promise<unknown>;
    function getURL(path: string): string;
  }

  namespace i18n {
    function getUILanguage(): string;
  }

  namespace tabs {
    interface Tab {
      id?: number;
      windowId: number;
      active: boolean;
      incognito: boolean;
      url?: string;
      status?: string;
    }

    interface QueryInfo {
      active?: boolean;
      currentWindow?: boolean;
      lastFocusedWindow?: boolean;
    }

    interface CreateProperties {
      url?: string;
      windowId?: number;
      active?: boolean;
    }

    interface TabChangeInfo {
      status?: string;
      url?: string;
    }

    function query(queryInfo: QueryInfo): Promise<Tab[]>;
    function create(createProperties: CreateProperties): Promise<Tab>;
    function captureVisibleTab(
      windowId?: number,
      options?: { format?: "jpeg" | "png"; quality?: number },
    ): Promise<string>;
    function sendMessage(tabId: number, message: unknown): Promise<unknown>;
    const onUpdated: events.Event<(tabId: number, changeInfo: TabChangeInfo, tab: Tab) => void>;
    const onRemoved: events.Event<(tabId: number) => void>;
  }

  namespace contextMenus {
    type ContextType =
      | "all"
      | "page"
      | "frame"
      | "selection"
      | "link"
      | "editable"
      | "image"
      | "video"
      | "audio"
      | "action";

    interface CreateProperties {
      id: string;
      title: string;
      contexts: ContextType[];
    }

    interface OnClickData {
      menuItemId: string | number;
      frameId?: number;
      mediaType?: "image" | "video" | "audio";
      srcUrl?: string;
    }

    function create(createProperties: CreateProperties, callback?: () => void): string | number;
    /**
     * Callback form only: removeAll() gained its Promise return in Chrome 123, and the manifest
     * declares minimum_chrome_version 116. Check runtime.lastError inside the callback.
     */
    function removeAll(callback?: () => void): void;
    const onClicked: events.Event<(info: OnClickData, tab?: tabs.Tab) => void>;
  }

  namespace commands {
    interface Command {
      name?: string;
      description?: string;
      shortcut?: string;
    }

    function getAll(): Promise<Command[]>;
    const onCommand: events.Event<(command: string, tab?: tabs.Tab) => void>;
  }

  namespace scripting {
    interface InjectionTarget {
      tabId: number;
      frameIds?: number[];
    }

    interface InjectionResult<T> {
      frameId: number;
      result?: T;
    }

    interface FileInjection {
      target: InjectionTarget;
      files: string[];
      world?: "ISOLATED";
    }

    interface FuncInjection<Args extends unknown[], Result> {
      target: InjectionTarget;
      func: (...args: Args) => Result;
      args?: Args;
      world?: "ISOLATED";
    }

    function executeScript(injection: FileInjection): Promise<InjectionResult<unknown>[]>;
    function executeScript<Args extends unknown[], Result>(
      injection: FuncInjection<Args, Result>,
    ): Promise<InjectionResult<Awaited<Result>>[]>;
  }

  namespace storage {
    interface StorageArea {
      get(keys?: string | string[] | null): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
      remove(keys: string | string[]): Promise<void>;
    }

    interface StorageChange {
      oldValue?: unknown;
      newValue?: unknown;
    }

    const local: StorageArea;
    const session: StorageArea;
    const onChanged: events.Event<
      (changes: Record<string, StorageChange>, areaName: string) => void
    >;
  }

  namespace extension {
    /** True in the private-window (incognito / InPrivate) process of a split-mode extension. */
    const inIncognitoContext: boolean;
  }

  namespace windows {
    interface Window {
      id?: number;
      incognito: boolean;
    }

    function getAll(): Promise<Window[]>;
    const onRemoved: events.Event<(windowId: number) => void>;
  }

  namespace action {
    function setBadgeText(details: { text: string; tabId?: number }): Promise<void>;
    function setBadgeBackgroundColor(details: { color: string; tabId?: number }): Promise<void>;
    function setTitle(details: { title: string; tabId?: number }): Promise<void>;
  }
}
