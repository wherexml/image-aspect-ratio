// Safe DOM helpers for the popup. createElement and textContent only: zero innerHTML, so no
// page-derived or computed string can inject markup.

import { copyToClipboard } from "../shared/clipboard";

export interface ElOptions {
  className?: string;
  text?: string;
  attrs?: Record<string, string>;
}

/** Creates an element with an optional class, text content and attributes. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: ElOptions = {},
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (options.className !== undefined) node.className = options.className;
  if (options.text !== undefined) node.textContent = options.text;
  if (options.attrs) {
    for (const [name, value] of Object.entries(options.attrs)) {
      node.setAttribute(name, value);
    }
  }
  return node;
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** Creates an SVG element with attributes. */
export function svgEl(tag: string, attrs: Record<string, string> = {}): SVGElement {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) {
    node.setAttribute(name, value);
  }
  return node;
}

/** Removes all children from a node. */
export function clear(node: Element): void {
  node.replaceChildren();
}

/** Creates a button element. */
export function button(label: string, className: string): HTMLButtonElement {
  const node = el("button", { className, text: label });
  node.type = "button";
  return node;
}

/** Class from popup.css that hides the temporary copy textarea. */
export const COPY_BUFFER_CLASS = "copy-buffer";

/**
 * Copies text, then shows a localized feedback label on the button for 1.2 s. The result is
 * also announced through the popup's polite live region when one exists.
 */
export function copyText(
  text: string,
  source: HTMLButtonElement,
  label: string,
  feedback: { copied: string; copyFailed: string } = {
    copied: "Copied",
    copyFailed: "Copy failed",
  },
): Promise<boolean> {
  return copyToClipboard(text, {
    container: document.body,
    bufferClass: COPY_BUFFER_CLASS,
    source,
  }).then((ok) => {
    const message = ok ? `\u2713 ${feedback.copied}` : feedback.copyFailed;
    source.textContent = message;
    const live = document.getElementById("live");
    if (live) live.textContent = ok ? feedback.copied : feedback.copyFailed;
    window.setTimeout(() => {
      source.textContent = label;
    }, 1200);
    return ok;
  });
}
