// The dialog card (role="dialog"). It renders a pure localized view model built by the
// controller, using textContent and createElement only (zero innerHTML). Copy uses the
// Clipboard API with a shadow-textarea execCommand fallback for http: pages, and announces
// success or failure through an aria-live region. Web actions trigger on-demand local image
// or dimension handoff into imageaspectratio.com when clicked.

import { copyToClipboard } from "../../shared/clipboard";
import type { LinkSpec } from "../../shared/links";
import type { FitState, MediaKind } from "../../shared/types";

export interface CardCopyItem {
  key: string;
  label: string;
  text: string;
}

export interface CardFactRow {
  label: string;
  value: string;
  note?: string | null;
  mono?: boolean;
}

export interface CardStrings {
  ariaLabel: string;
  closeLabel: string;
  copyHeading: string;
  webHeading: string;
  pickAnother: string;
  copied: string;
  copyFailed: string;
  opening: string;
}

export interface CardModel {
  kind: MediaKind;
  chipLabel: string;
  ratio: string | null;
  decimalOrientation: string | null;
  facts: CardFactRow[];
  fitState: FitState;
  fitText: string;
  fitDestructive: boolean;
  duplicatesLine: string | null;
  copyItems: CardCopyItem[];
  links: LinkSpec[];
  showPickAnother: boolean;
  /** True while an image capture / handoff is in flight; survives card rerenders. */
  actionPending?: boolean;
  strings: CardStrings;
}

export interface CardHandlers {
  onClose(): void;
  onPickAnother(): void;
  onOpenAction?(spec: LinkSpec): Promise<void>;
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

/** Creates the card. The controller feeds it a view model and wires close / pick-another / handoff. */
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
  close.type = "button";
  close.setAttribute("aria-label", "Close");
  close.setAttribute(KEY_ATTR, "close");
  close.addEventListener("click", () => handlers.onClose());
  head.append(chip, close);

  const body = el("div", { className: "arc-card-body" });

  element.append(head, body, live);
  container.appendChild(element);

  let firstButton: HTMLButtonElement | null = null;
  let currentStrings: CardStrings = {
    ariaLabel: "Aspect ratio details",
    closeLabel: "Close",
    copyHeading: "Click to copy",
    webHeading: "Web tools",
    pickAnother: "Pick another",
    copied: "Copied",
    copyFailed: "Copy failed",
    opening: "Opening…",
  };

  const announce = (text: string): void => {
    live.textContent = text;
  };

  const runCopy = (text: string, button: HTMLButtonElement, label: string): void => {
    void copyToClipboard(text, {
      container,
      bufferClass: COPY_BUFFER_CLASS,
      source: button,
    }).then((ok) => {
      const message = ok ? `\u2713 ${currentStrings.copied}` : currentStrings.copyFailed;
      button.textContent = message;
      announce(ok ? currentStrings.copied : currentStrings.copyFailed);
      const timer = window.setTimeout(() => {
        button.textContent = label;
        timers.delete(timer);
      }, 1200);
      timers.add(timer);
    });
  };

  const copyButton = (item: CardCopyItem): HTMLButtonElement => {
    const button = el("button", { className: "arc-copy", text: item.label });
    button.type = "button";
    button.title = item.text;
    button.setAttribute(KEY_ATTR, item.key);
    button.addEventListener("click", () => runCopy(item.text, button, item.label));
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

  const fitPrefix = (state: FitState): string => {
    if (state === "stretched") return "\u26A0 ";
    if (state === "exact" || state === "unscaled") return "\u2713 ";
    return "";
  };

  const setModel = (model: CardModel): void => {
    const keepFocus = focusedKey();
    currentStrings = model.strings;
    element.setAttribute("aria-label", model.strings.ariaLabel);
    close.setAttribute("aria-label", model.strings.closeLabel);
    chip.textContent = model.chipLabel;
    body.replaceChildren();
    firstButton = null;

    if (model.ratio !== null || model.decimalOrientation !== null) {
      const hero = el("div", { className: "arc-hero" });
      if (model.ratio !== null) {
        hero.appendChild(el("p", { className: "arc-ratio arc-mono", text: model.ratio }));
      }
      if (model.decimalOrientation !== null) {
        hero.appendChild(
          el("p", { className: "arc-sub arc-mono", text: model.decimalOrientation }),
        );
      }
      body.appendChild(hero);
    }

    if (model.facts.length > 0) {
      const factsBox = el("div", { className: "arc-facts" });
      for (const row of model.facts) {
        const line = el("div", { className: "arc-fact-row" });
        line.appendChild(el("span", { className: "arc-fact-label", text: row.label }));
        const valWrap = el("div", { className: "arc-fact-val-wrap" });
        valWrap.appendChild(
          el("span", {
            className: row.mono ? "arc-fact-val arc-mono" : "arc-fact-val",
            text: row.value,
          }),
        );
        if (row.note) {
          valWrap.appendChild(el("span", { className: "arc-fact-note", text: row.note }));
        }
        line.appendChild(valWrap);
        factsBox.appendChild(line);
      }
      body.appendChild(factsBox);
    }

    const fit = el("p", {
      className: "arc-fit",
      text: `${fitPrefix(model.fitState)}${model.fitText}`,
    });
    fit.setAttribute("data-destructive", model.fitDestructive ? "true" : "false");
    fit.setAttribute("data-state", model.fitState);
    body.appendChild(fit);

    if (model.duplicatesLine !== null) {
      body.appendChild(el("p", { className: "arc-line arc-muted", text: model.duplicatesLine }));
    }

    if (model.copyItems.length > 0) {
      const copySection = el("div", { className: "arc-section" });
      copySection.appendChild(
        el("p", { className: "arc-section-title", text: model.strings.copyHeading }),
      );
      const copyRow = el("div", { className: "arc-row" });
      for (const item of model.copyItems) {
        const button = copyButton(item);
        if (firstButton === null) firstButton = button;
        copyRow.appendChild(button);
      }
      copySection.appendChild(copyRow);
      body.appendChild(copySection);
    }

    if (model.showPickAnother) {
      const pick = el("button", { className: "arc-outline", text: model.strings.pickAnother });
      pick.type = "button";
      pick.setAttribute(KEY_ATTR, "pick-another");
      pick.addEventListener("click", () => handlers.onPickAnother());
      if (firstButton === null) firstButton = pick;
      body.appendChild(pick);
    }

    if (model.links.length > 0) {
      const webSection = el("div", { className: "arc-section" });
      webSection.appendChild(
        el("p", { className: "arc-section-title", text: model.strings.webHeading }),
      );
      const actions = el("div", { className: "arc-links" });
      model.links.forEach((spec, idx) => {
        const canHandoff = Boolean(
          handlers.onOpenAction && (spec.carriesImage || spec.carriesDims),
        );
        const cls = spec.primary ? "arc-action arc-action-primary" : "arc-action";
        if (canHandoff && handlers.onOpenAction) {
          const btn = el("button", { className: cls });
          btn.type = "button";
          btn.setAttribute(KEY_ATTR, `action-${idx}`);
          btn.disabled = model.actionPending === true;
          const textSpan = el("span", {
            text: model.actionPending === true ? model.strings.opening : spec.label,
          });
          const arrow = el("span", { className: "arc-arrow", text: "\u2197" });
          btn.append(textSpan, arrow);
          btn.addEventListener("click", () => {
            if (btn.disabled) return;
            btn.disabled = true;
            textSpan.textContent = currentStrings.opening;
            void handlers.onOpenAction!(spec).finally(() => {
              if (btn.isConnected) {
                btn.disabled = false;
                textSpan.textContent = spec.label;
              }
            });
          });
          if (firstButton === null) firstButton = btn;
          actions.appendChild(btn);
        } else {
          const anchor = el("a", { className: cls });
          anchor.href = spec.href;
          anchor.target = spec.target;
          anchor.rel = spec.rel;
          anchor.append(
            el("span", { text: spec.label }),
            el("span", { className: "arc-arrow", text: "\u2197" }),
          );
          actions.appendChild(anchor);
        }
      });
      webSection.appendChild(actions);
      body.appendChild(webSection);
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
