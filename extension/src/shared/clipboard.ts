// Clipboard copy shared by the in-page card and the popup (spec §3.7). Tries the asynchronous
// Clipboard API first and falls back to execCommand("copy") on a temporary textarea, which is
// needed on ordinary http: pages where the secure Clipboard API is unavailable. The textarea is
// hidden by a class from the existing stylesheet, never an inline style attribute, so a strict
// page `style-src` policy cannot reject it. Focus returns to the source control afterwards.

export interface CopyOptions {
  /** Element the temporary textarea is appended to (inside the shadow root for the card). */
  container: Element;
  /** Class that visually hides the textarea; defined in the surface's stylesheet. */
  bufferClass: string;
  /** Control that started the copy; it gets focus back after the fallback. */
  source: HTMLElement | null;
}

function restoreFocus(source: HTMLElement | null): void {
  if (source && source.isConnected) source.focus({ preventScroll: true });
}

/** Copies through a temporary textarea. Returns true when the browser reports success. */
export function fallbackCopy(text: string, options: CopyOptions): boolean {
  const textarea = document.createElement("textarea");
  textarea.className = options.bufferClass;
  textarea.setAttribute("aria-hidden", "true");
  textarea.tabIndex = -1;
  textarea.readOnly = true;
  textarea.value = text;
  options.container.appendChild(textarea);
  let ok = false;
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  } finally {
    textarea.remove();
    restoreFocus(options.source);
  }
  return ok;
}

/** Copies `text`, resolving true on success and false when every mechanism failed. */
export async function copyToClipboard(text: string, options: CopyOptions): Promise<boolean> {
  const clipboard = typeof navigator === "undefined" ? undefined : navigator.clipboard;
  if (clipboard && typeof clipboard.writeText === "function") {
    try {
      await clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to the textarea path (for example a permission or focus error).
    }
  }
  return fallbackCopy(text, options);
}
