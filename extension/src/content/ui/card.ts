// The dialog card (spec §3.7). role="dialog", aria-label="Aspect ratio details". It renders a
// pure view model built by the controller, using textContent and createElement only (zero
// innerHTML). Copy uses the Clipboard API with a shadow-textarea execCommand fallback for http:
// pages, and announces success or failure through an aria-live region. A model refresh keeps
// focus on the equivalent control instead of jumping back to the first button.

import { copyToClipboard } from "../../shared/clipboard";
import type { LinkSpec } from "../../shared/links";
import type { MediaKind } from "../../shared/types";

/** Clipboard payloads. `css` is the full declaration, e.g. `aspect-ratio: 16 / 9;`. */
export interface CardCopy {
  size: string | null;
  ratio: string | null;
  css: string | null;
  summary: string | null;
}

export interface CardModel {
  kind: MediaKind;
  chipLabel: string;
  ratio: string | null;
  decimalOrientation: string | null;
  naturalLine: string | null;
  naturalNote: string | null;
  renderedLine: string;
  matchLine: string | null;
  hintLine: string | null;
  fitText: string;
  fitDestructive: boolean;
  duplicatesLine: string | null;
  copy: CardCopy;
  links: LinkSpec[];
  showPickAnother: boolean;
}

export interface CardHandlers {
  onClose(): void;
  onPickAnother(): void;
}

export interface Card {
  element: HTMLElement;
  focusFirst(): void;
  setModel(model: CardModel): void;
  destroy(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: { className?: string; text?: string } = {},
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (options.className !== undefined) node.className = options.className;
  if (options.text !== undefined) node.textContent = options.text;
  return node;
}

/** Class from the content stylesheet that hides the temporary copy textarea. */
const COPY_BUFFER_CLASS = "arc-copy-buffer";

/** Data attribute naming each control, used to keep focus across model refreshes. */
const KEY_ATTR = "data-arc-key";

/** Creates the card. The controller feeds it a view model and wires close / pick-another. */
export function createCard(container: HTMLElement, handlers: CardHandlers): Card {
  const timers = new Set<number>();

  const element = el("div", { className: "arc-card" });
  element.setAttribute("role", "dialog");
  element.setAttribute("aria-label", "Aspect ratio details");
  element.tabIndex = -1;

  const live = el("div", { className: "arc-live" });
  live.setAttribute("aria-live", "polite");

  const head = el("div", { className: "arc-card-head" });
  const chip = el("span", { className: "arc-chip" });
  const close = el("button", { className: "arc-close", text: "\u00D7" });
  close.setAttribute("aria-label", "Close");
  close.setAttribute(KEY_ATTR, "close");
  close.addEventListener("click", () => handlers.onClose());
  head.append(chip, close);

  const body = el("div", { className: "arc-card-body" });

  element.append(head, body, live);
  container.appendChild(element);

  let firstButton: HTMLButtonElement | null = null;

  const announce = (text: string): void => {
    live.textContent = text;
  };

  const runCopy = (text: string, button: HTMLButtonElement, label: string): void => {
    void copyToClipboard(text, {
      container,
      bufferClass: COPY_BUFFER_CLASS,
      source: button,
    }).then((ok) => {
      const message = ok ? "Copied" : "Copy failed";
      button.textContent = message;
      announce(message);
      const timer = window.setTimeout(() => {
        button.textContent = label;
        timers.delete(timer);
      }, 1200);
      timers.add(timer);
    });
  };

  const copyButton = (key: string, label: string, text: string): HTMLButtonElement => {
    const button = el("button", { className: "arc-copy", text: label });
    button.type = "button";
    button.setAttribute(KEY_ATTR, key);
    button.addEventListener("click", () => runCopy(text, button, label));
    return button;
  };

  /** The key of the card control that currently has focus, if any. */
  const focusedKey = (): string | null => {
    const root = element.getRootNode();
    const active =
      root instanceof ShadowRoot || root instanceof Document ? root.activeElement : null;
    if (!(active instanceof HTMLElement) || !element.contains(active)) return null;
    return active.getAttribute(KEY_ATTR);
  };

  const setModel = (model: CardModel): void => {
    const keepFocus = focusedKey();
    chip.textContent = model.chipLabel;
    body.replaceChildren();
    firstButton = null;

    if (model.ratio !== null) {
      body.appendChild(el("p", { className: "arc-ratio arc-mono", text: model.ratio }));
    }
    if (model.decimalOrientation !== null) {
      body.appendChild(el("p", { className: "arc-line arc-mono", text: model.decimalOrientation }));
    }
    if (model.naturalLine !== null) {
      body.appendChild(el("p", { className: "arc-line arc-mono", text: model.naturalLine }));
    }
    if (model.naturalNote !== null) {
      body.appendChild(el("p", { className: "arc-line arc-muted", text: model.naturalNote }));
    }
    body.appendChild(el("p", { className: "arc-line arc-muted", text: model.renderedLine }));
    if (model.matchLine !== null) {
      body.appendChild(el("p", { className: "arc-line", text: model.matchLine }));
    }
    if (model.hintLine !== null) {
      body.appendChild(el("p", { className: "arc-line arc-muted", text: model.hintLine }));
    }

    const fit = el("p", { className: "arc-fit", text: model.fitText });
    fit.setAttribute("data-destructive", model.fitDestructive ? "true" : "false");
    body.appendChild(fit);

    if (model.duplicatesLine !== null) {
      body.appendChild(el("p", { className: "arc-line arc-muted", text: model.duplicatesLine }));
    }

    const copyRow = el("div", { className: "arc-row" });
    const copyEntries: [string, string, string | null][] = [
      ["copy-size", model.copy.size ?? "", model.copy.size],
      ["copy-ratio", model.copy.ratio ?? "", model.copy.ratio],
      ["copy-css", "CSS", model.copy.css],
      ["copy-summary", "Summary", model.copy.summary],
    ];
    for (const [key, label, text] of copyEntries) {
      if (text === null || label === "") continue;
      const button = copyButton(key, label, text);
      if (firstButton === null) firstButton = button;
      copyRow.appendChild(button);
    }
    if (copyRow.childElementCount > 0) body.appendChild(copyRow);

    if (model.showPickAnother) {
      const pick = el("button", { className: "arc-outline", text: "Pick another" });
      pick.type = "button";
      pick.setAttribute(KEY_ATTR, "pick-another");
      pick.addEventListener("click", () => handlers.onPickAnother());
      if (firstButton === null) firstButton = pick;
      body.appendChild(pick);
    }

    if (model.links.length > 0) {
      const links = el("div", { className: "arc-links" });
      for (const spec of model.links) {
        const anchor = el("a", { text: spec.label });
        anchor.href = spec.href;
        anchor.target = spec.target;
        anchor.rel = spec.rel;
        links.appendChild(anchor);
      }
      body.appendChild(links);
    }

    if (keepFocus !== null) {
      const match = Array.from(element.querySelectorAll(`[${KEY_ATTR}]`)).find(
        (node) => node.getAttribute(KEY_ATTR) === keepFocus,
      );
      const target = match instanceof HTMLElement ? match : close;
      target.focus({ preventScroll: true });
    }
  };

  return {
    element,
    focusFirst(): void {
      (firstButton ?? close).focus({ preventScroll: true });
    },
    setModel,
    destroy(): void {
      for (const timer of timers) window.clearTimeout(timer);
      timers.clear();
      element.remove();
    },
  };
}
