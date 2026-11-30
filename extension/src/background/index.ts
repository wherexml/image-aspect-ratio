// Service worker, bundled as a classic IIFE (no "type": "module"). Every listener is registered
// synchronously at the top level so the worker behaves correctly across idle restarts (spec §2.3).

import { launch } from "../shared/launch";
import { validateInspectedMessage } from "../shared/message-validation";
import { PRIVATE_SUFFIX, scopedKey, STORAGE_KEYS, type LaunchResult } from "../shared/types";
import { DEFAULT_TITLE, reconcileBadges, showFailure } from "./notices";

export const MENU_CHECK = "arc-check";
export const MENU_PICK = "arc-pick";

/** Logs and swallows chrome.runtime.lastError inside an API callback. */
function checkLastError(context: string): void {
  const error = chrome.runtime.lastError;
  if (error) console.warn(`[arc] ${context}: ${error.message ?? "unknown error"}`);
}

/**
 * Recreates both menu entries. Uses the callback form of removeAll(): its Promise return only
 * exists from Chrome 123, and the manifest declares minimum_chrome_version 116.
 */
export function registerMenus(): void {
  chrome.contextMenus.removeAll(() => {
    checkLastError("contextMenus.removeAll");
    // `link` is deliberately excluded from arc-pick: a linked image would match both items and
    // Chrome would nest them in a submenu.
    chrome.contextMenus.create(
      { id: MENU_CHECK, title: DEFAULT_TITLE, contexts: ["image", "video"] },
      () => checkLastError(`contextMenus.create(${MENU_CHECK})`),
    );
    chrome.contextMenus.create(
      { id: MENU_PICK, title: "Pick media to check aspect ratio", contexts: ["page", "frame"] },
      () => checkLastError(`contextMenus.create(${MENU_PICK})`),
    );
  });
}

function handleResult(tab: chrome.tabs.Tab | undefined, result: LaunchResult): void {
  const tabId = tab?.id;
  if (tabId === undefined || result.ok || result.reason === "no-tab") return;
  void showFailure(tabId, result.reason, tab?.incognito === true);
}

/** The tab a command applies to: the one the browser passed, else the active tab. */
async function commandTab(tab: chrome.tabs.Tab | undefined): Promise<chrome.tabs.Tab | undefined> {
  if (tab?.id !== undefined) return tab;
  try {
    const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    return active;
  } catch {
    return undefined;
  }
}

function isIncognitoWorker(): boolean {
  return chrome.extension?.inIncognitoContext === true;
}

/**
 * Removes private-window session values once the last private window closes. Runs ONLY in the
 * split-mode private worker: the normal worker's `windows.getAll()` only sees normal windows, so
 * running cleanup there would erase an ongoing private session whenever a normal window closes.
 */
async function clearPrivateStateIfClosed(): Promise<void> {
  if (!isIncognitoWorker()) return;
  const windows = await chrome.windows.getAll();
  if (windows.some((window) => window.incognito)) return;
  const all = await chrome.storage.session.get(null);
  const privateKeys = new Set<string>(
    Object.values(STORAGE_KEYS).map((key) => `${key}${PRIVATE_SUFFIX}`),
  );
  for (const key of Object.keys(all)) {
    if (key.includes(PRIVATE_SUFFIX)) privateKeys.add(key);
  }
  await chrome.storage.session.remove([...privateKeys]);
}

chrome.runtime.onInstalled.addListener(() => {
  void reconcileBadges(Date.now(), isIncognitoWorker());
  registerMenus();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  void reconcileBadges(Date.now(), isIncognitoWorker());
  const tabId = tab?.id;
  if (tabId === undefined) return;
  if (info.menuItemId === MENU_CHECK) {
    void launch(tabId, info.frameId ?? 0, {
      mode: "resolve",
      mediaType: info.mediaType,
      srcUrl: info.srcUrl,
    }).then((result) => handleResult(tab, result));
  } else if (info.menuItemId === MENU_PICK) {
    void launch(tabId, 0, { mode: "pick" }).then((result) => handleResult(tab, result));
  }
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== "pick-media") return;
  void reconcileBadges(Date.now(), isIncognitoWorker());
  void (async () => {
    const target = await commandTab(tab);
    const result = await launch(target?.id, 0, { mode: "pick" });
    handleResult(target, result);
  })();
});

chrome.runtime.onMessage.addListener((message, sender) => {
  if (sender.id !== chrome.runtime.id) return;
  const record = validateInspectedMessage(message);
  if (record === null) return;
  // The namespace comes from the browser-supplied sender tab, never from the message body.
  const privateContext = sender.tab?.incognito === true || isIncognitoWorker();
  void chrome.storage.session.set({
    [scopedKey(STORAGE_KEYS.lastInspected, privateContext)]: record,
  });
});

chrome.windows.onRemoved.addListener(() => {
  if (!isIncognitoWorker()) return;
  void clearPrivateStateIfClosed().catch(() => undefined);
});
