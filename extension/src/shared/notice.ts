// Pure check shared by the popup and its tests: a stored launch-failure notice is shown only in
// the tab it was raised for, and only until it expires.

import type { NoticeRecord } from "./types";

/** True when a stored notice belongs to `tabId` and has not expired. */
export function isMatchingNotice(value: unknown, tabId: number | undefined, now: number): boolean {
  if (typeof value !== "object" || value === null || tabId === undefined) return false;
  const notice = value as Partial<NoticeRecord>;
  return (
    notice.tabId === tabId &&
    typeof notice.expires === "number" &&
    notice.expires > now &&
    (notice.reason === "restricted" || notice.reason === "error" || notice.reason === "no-tab")
  );
}
