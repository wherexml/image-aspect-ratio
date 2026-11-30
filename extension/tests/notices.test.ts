import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BADGE_RESETS_KEY,
  NOTICE_MS,
  reconcileBadges,
  resetNoticeStateForTests,
  showFailure,
} from "../src/background/notices";
import { isMatchingNotice } from "../src/shared/notice";
import { createChromeStub, type ChromeStub } from "./helpers/chrome-stub";

let stub: ChromeStub;

function badgeTexts(tabId: number): string[] {
  return stub.chrome.action.setBadgeText.mock.calls
    .map(([details]) => details)
    .filter((details) => details.tabId === tabId)
    .map((details) => details.text);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
  stub = createChromeStub();
  vi.stubGlobal("chrome", stub.chrome);
  resetNoticeStateForTests();
});

afterEach(() => {
  resetNoticeStateForTests();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("failure badges (P1-4)", () => {
  it("does not let an older timer clear a newer badge on the same tab", async () => {
    await showFailure(5, "restricted", false, Date.now());
    await vi.advanceTimersByTimeAsync(3000);
    await showFailure(5, "restricted", false, Date.now());

    // The first failure's reset time (4 s) passes: the second badge must stay.
    await vi.advanceTimersByTimeAsync(1000);
    expect(badgeTexts(5)).toEqual(["!", "!"]);

    // The second failure's reset time (7 s) clears it.
    await vi.advanceTimersByTimeAsync(3000);
    expect(badgeTexts(5)).toEqual(["!", "!", ""]);
  });

  it("stores the notice per tab with its expiry, scoped to the browsing context", async () => {
    await showFailure(5, "restricted", true, 1000);
    const notice = stub.session.data.get("arc.notice.private.5") as Record<string, unknown>;
    expect(notice).toMatchObject({ reason: "restricted", tabId: 5, expires: 1000 + NOTICE_MS });
    expect(stub.session.data.has("arc.notice.5")).toBe(false);
  });

  it("keeps concurrent failures on two tabs from overwriting each other's notice or reset", async () => {
    await Promise.all([
      showFailure(5, "restricted", false, 1000),
      showFailure(6, "error", false, 1000),
    ]);
    expect(stub.session.data.get("arc.notice.5")).toMatchObject({ reason: "restricted", tabId: 5 });
    expect(stub.session.data.get("arc.notice.6")).toMatchObject({ reason: "error", tabId: 6 });
    const resets = stub.session.data.get(BADGE_RESETS_KEY) as Record<string, unknown>;
    expect(Object.keys(resets).sort()).toEqual(["5", "6"]);
  });

  it("swallows action rejections for a tab that has closed", async () => {
    stub.chrome.action.setBadgeText.mockRejectedValue(new Error("No tab with id: 5"));
    stub.chrome.action.setTitle.mockRejectedValue(new Error("No tab with id: 5"));
    await expect(showFailure(5, "error", false, Date.now())).resolves.toBeUndefined();
    await vi.advanceTimersByTimeAsync(NOTICE_MS);
  });

  it("reconciles an expired badge on the next worker event after a restart", async () => {
    await showFailure(8, "restricted", false, 0);
    // Simulate the worker being suspended: its in-memory timers are gone.
    resetNoticeStateForTests();
    stub.chrome.action.setBadgeText.mockClear();

    await reconcileBadges(NOTICE_MS + 1);
    expect(badgeTexts(8)).toEqual([""]);
    expect(stub.session.data.get(BADGE_RESETS_KEY)).toEqual({});
  });
});

describe("isMatchingNotice (P1-4)", () => {
  const notice = { reason: "restricted", tabId: 4, ts: 0, expires: 4000 };

  it("matches only the same tab before expiry", () => {
    expect(isMatchingNotice(notice, 4, 1000)).toBe(true);
    expect(isMatchingNotice(notice, 5, 1000)).toBe(false);
    expect(isMatchingNotice(notice, 4, 4000)).toBe(false);
    expect(isMatchingNotice(notice, undefined, 1000)).toBe(false);
  });

  it("rejects a legacy notice without a tab or expiry", () => {
    expect(isMatchingNotice({ reason: "restricted", ts: 0 }, 4, 1000)).toBe(false);
  });
});
