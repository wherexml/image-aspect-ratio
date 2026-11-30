// Launch-failure feedback for the service worker (spec §2.3): a per-tab badge and title, plus a
// session notice the popup can show once. Each tab keeps one reset timer; a newer failure on the
// same tab replaces the older timer and generation, so an old timer can never clear a newer
// badge. Pending resets are also recorded in session storage and reconciled on the next worker
// event, because the worker may be suspended before a timer fires. Action calls on a tab that
// has since closed reject; those rejections are caught.

import {
  noticeKeyForTab,
  PRIVATE_SUFFIX,
  type LaunchFailReason,
  type NoticeRecord,
} from "../shared/types";

export const DEFAULT_TITLE = "Check aspect ratio";
export const RESTRICTED_TITLE = "This page can't be inspected";
export const FAILED_TITLE = "The inspector couldn't start on this page";
export const BADGE_COLOR = "#C6412B";
export const NOTICE_MS = 4000;

/** Session key holding pending badge resets: `{ [tabId]: { generation, expires } }`. */
export const BADGE_RESETS_KEY = "arc.badgeResets";

interface PendingReset {
  generation: number;
  expires: number;
}

type ResetMap = Record<string, PendingReset>;

const timers = new Map<number, ReturnType<typeof setTimeout>>();
let generationCounter = 0;
let resetQueue: Promise<void> = Promise.resolve();

function resetsKeyFor(privateContext: boolean): string {
  return privateContext ? `${BADGE_RESETS_KEY}${PRIVATE_SUFFIX}` : BADGE_RESETS_KEY;
}

function enqueueReset(task: () => Promise<void>): Promise<void> {
  const next = resetQueue.then(task, task);
  resetQueue = next.catch(() => undefined);
  return next;
}

function ignore(promise: Promise<unknown> | undefined): void {
  if (promise && typeof promise.catch === "function") promise.catch(() => undefined);
}

function titleFor(reason: LaunchFailReason): string {
  return reason === "restricted" ? RESTRICTED_TITLE : FAILED_TITLE;
}

async function readResets(key: string): Promise<ResetMap> {
  try {
    const stored = await chrome.storage.session.get(key);
    const value = stored[key];
    return typeof value === "object" && value !== null ? { ...(value as ResetMap) } : {};
  } catch {
    return {};
  }
}

async function writeResets(key: string, resets: ResetMap): Promise<void> {
  try {
    await chrome.storage.session.set({ [key]: resets });
  } catch {
    // Session storage unavailable: the in-memory timers still apply.
  }
}

function resetBadge(tabId: number): void {
  ignore(chrome.action.setBadgeText({ text: "", tabId }));
  ignore(chrome.action.setTitle({ title: DEFAULT_TITLE, tabId }));
}

/** Clears the badge only if `generation` is still the latest one for the tab. */
function finishReset(tabId: number, generation: number, privateContext: boolean): Promise<void> {
  const key = resetsKeyFor(privateContext);
  return enqueueReset(async () => {
    const resets = await readResets(key);
    const pending = resets[String(tabId)];
    if (pending && pending.generation !== generation) return;
    timers.delete(tabId);
    resetBadge(tabId);
    if (pending) {
      delete resets[String(tabId)];
      await writeResets(key, resets);
    }
  });
}

/** Shows a failure badge, title and per-tab notice for one tab in one browsing context. */
export async function showFailure(
  tabId: number,
  reason: LaunchFailReason,
  privateContext: boolean,
  now: number = Date.now(),
): Promise<void> {
  ignore(chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR, tabId }));
  ignore(chrome.action.setBadgeText({ text: "!", tabId }));
  ignore(chrome.action.setTitle({ title: titleFor(reason), tabId }));

  generationCounter += 1;
  const generation = generationCounter;
  const expires = now + NOTICE_MS;

  const previous = timers.get(tabId);
  if (previous !== undefined) clearTimeout(previous);
  timers.set(
    tabId,
    setTimeout(() => void finishReset(tabId, generation, privateContext), NOTICE_MS),
  );

  const key = resetsKeyFor(privateContext);
  await enqueueReset(async () => {
    const resets = await readResets(key);
    resets[String(tabId)] = { generation, expires };
    await writeResets(key, resets);
  });

  const notice: NoticeRecord = { reason, tabId, ts: now, expires };
  try {
    await chrome.storage.session.set({
      [noticeKeyForTab(tabId, privateContext)]: notice,
    });
  } catch {
    // The badge and title already carry the message.
  }
}

/** Clears every badge whose reset time has passed. Call at the start of each worker event. */
export function reconcileBadges(
  now: number = Date.now(),
  privateContext: boolean = false,
): Promise<void> {
  const key = resetsKeyFor(privateContext);
  return enqueueReset(async () => {
    const resets = await readResets(key);
    let changed = false;
    for (const [tabKey, pending] of Object.entries(resets)) {
      if (pending.expires > now) continue;
      const tabId = Number(tabKey);
      if (Number.isSafeInteger(tabId) && !timers.has(tabId)) resetBadge(tabId);
      delete resets[tabKey];
      changed = true;
    }
    if (changed) await writeResets(key, resets);
  });
}

/** Test hook: forgets in-memory timers and resets the serialization queue. */
export function resetNoticeStateForTests(): void {
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
  generationCounter = 0;
  resetQueue = Promise.resolve();
}
