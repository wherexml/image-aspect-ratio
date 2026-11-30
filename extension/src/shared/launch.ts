// Two-step executeScript launcher (spec §2.3), used by the service worker and the popup.
// Step 1 injects the bundled content script; step 2 runs the already-defined inspector and
// returns its acknowledgement. A launch succeeds only when the intended frame reports
// `{ ok: true }`. An inaccessible subframe retries once in the top frame with a notice; a
// top frame that refuses injection is a restricted page; anything else is a startup failure.

import { injectFiles, injectFunc } from "./platform";
import type { LaunchRequest, LaunchResult } from "./types";

/**
 * Runs inside the page's isolated world. Serialised from this bundle by executeScript, not
 * fetched remotely. Calls the inspector that step 1 defined on globalThis and returns a plain
 * acknowledgement (missing inspector or a thrown error both report `ok: false`).
 */
export function invokeInspector(request: LaunchRequest): { ok: boolean } {
  const scope = globalThis as typeof globalThis & {
    __arcInspector?: { run(req: LaunchRequest): { ok: boolean } };
  };
  const inspector = scope.__arcInspector;
  if (!inspector || typeof inspector.run !== "function") return { ok: false };
  try {
    const result = inspector.run(request);
    return { ok: result?.ok === true };
  } catch {
    return { ok: false };
  }
}

type FrameOutcome = "ok" | "inaccessible" | "no-tab" | "failed";

function isMissingTabError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : typeof error === "object" && error !== null && "message" in error
          ? String((error as { message: unknown }).message)
          : "";
  return /no tab with id|tab was closed|no tab/i.test(message);
}

async function injectInto(
  tabId: number,
  frameId: number,
  request: LaunchRequest,
): Promise<FrameOutcome> {
  try {
    await injectFiles(tabId, frameId, ["content.js"]);
  } catch (error) {
    if (isMissingTabError(error)) return "no-tab";
    // The browser refused injection: a restricted page or a blocked subframe.
    return "inaccessible";
  }
  try {
    const ack = await injectFunc(tabId, frameId, invokeInspector, [request]);
    return ack?.ok === true ? "ok" : "failed";
  } catch (error) {
    return isMissingTabError(error) ? "no-tab" : "failed";
  }
}

/**
 * Injects and starts the inspector in one frame.
 * - Success requires an explicit `{ ok: true }` from the intended frame.
 * - An inaccessible subframe (`frameId !== 0`) retries once in frame 0 with a
 *   `frame-blocked` notice.
 * - A closed or missing tab is reported as `no-tab`, never mislabelled `restricted`.
 * - An inaccessible frame 0 (chrome://, the Web Store, edge://, a file: URL without access) is
 *   reported as `restricted`; an inspector that was injected but did not start is `error`.
 */
export async function launch(
  tabId: number | undefined,
  frameId: number,
  request: LaunchRequest,
): Promise<LaunchResult> {
  if (tabId === undefined) return { ok: false, reason: "no-tab" };

  const first = await injectInto(tabId, frameId, request);
  if (first === "ok") return { ok: true };
  if (first === "no-tab") return { ok: false, reason: "no-tab" };
  if (first === "failed") return { ok: false, reason: "error" };

  if (frameId !== 0) {
    const retry = await injectInto(tabId, 0, { mode: "pick", notice: "frame-blocked" });
    if (retry === "ok") return { ok: true };
    if (retry === "no-tab") return { ok: false, reason: "no-tab" };
    return { ok: false, reason: retry === "failed" ? "error" : "restricted" };
  }
  return { ok: false, reason: "restricted" };
}
