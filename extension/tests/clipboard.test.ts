import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyText } from "../src/popup/dom";
import { copyToClipboard } from "../src/shared/clipboard";

const execCommand = vi.fn<(command: string) => boolean>();
let copied: string | null = null;

function setClipboard(value: unknown): void {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value });
}

beforeEach(() => {
  copied = null;
  execCommand.mockReset();
  execCommand.mockImplementation(() => {
    const active = document.activeElement;
    copied = active instanceof HTMLTextAreaElement ? active.value : null;
    // The temporary textarea is styled by class only, never by an inline style attribute.
    expect(active?.getAttribute("style")).toBeNull();
    return true;
  });
  Object.defineProperty(document, "execCommand", { configurable: true, value: execCommand });
  setClipboard(undefined);
});

afterEach(() => {
  setClipboard(undefined);
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("copy fallback (P1-15)", () => {
  it("uses a class-styled textarea on http pages and restores focus to the source", async () => {
    const source = document.createElement("button");
    document.body.appendChild(source);
    source.focus();

    const ok = await copyToClipboard("aspect-ratio: 16 / 9;", {
      container: document.body,
      bufferClass: "copy-buffer",
      source,
    });

    expect(ok).toBe(true);
    expect(copied).toBe("aspect-ratio: 16 / 9;");
    expect(document.activeElement).toBe(source);
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("falls back when the Clipboard API rejects", async () => {
    setClipboard({ writeText: vi.fn(async () => Promise.reject(new Error("denied"))) });
    const ok = await copyToClipboard("16:9", {
      container: document.body,
      bufferClass: "copy-buffer",
      source: null,
    });
    expect(ok).toBe(true);
    expect(copied).toBe("16:9");
  });

  it("reports failure when every mechanism fails", async () => {
    execCommand.mockImplementation(() => false);
    const ok = await copyToClipboard("16:9", {
      container: document.body,
      bufferClass: "copy-buffer",
      source: null,
    });
    expect(ok).toBe(false);
  });

  it("announces a failed popup copy instead of staying silent", async () => {
    vi.useFakeTimers();
    execCommand.mockImplementation(() => false);
    const live = document.createElement("p");
    live.id = "live";
    const button = document.createElement("button");
    button.textContent = "CSS";
    document.body.append(live, button);

    await copyText("aspect-ratio: 16 / 9;", button, "CSS");
    expect(button.textContent).toBe("Copy failed");
    expect(live.textContent).toBe("Copy failed");
    vi.advanceTimersByTime(1200);
    expect(button.textContent).toBe("CSS");
  });
});
