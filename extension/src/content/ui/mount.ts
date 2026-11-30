// Shadow host lifecycle (spec §3.7). One <div data-arc-inspector> on document.documentElement,
// styled through CSSOM so the page's stylesheet cannot reach it, with a closed shadow root. The
// host uses the Popover API top layer when available and the maximum z-index as the fallback.

import { CONTENT_CSS } from "./styles";

export interface MountedHost {
  host: HTMLDivElement;
  root: ShadowRoot;
  destroy(): void;
}

type PopoverElement = HTMLElement & {
  showPopover?: () => void;
  hidePopover?: () => void;
};

function applyStyles(root: ShadowRoot): void {
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CONTENT_CSS);
    root.adoptedStyleSheets = [sheet];
  } catch {
    // jsdom and any engine without constructable stylesheets.
    const style = document.createElement("style");
    style.textContent = CONTENT_CSS;
    root.appendChild(style);
  }
}

/** Creates and attaches the closed-shadow host. Call destroy() to remove it completely. */
export function mountHost(): MountedHost {
  const host = document.createElement("div");
  host.setAttribute("data-arc-inspector", "");

  const style = host.style;
  style.setProperty("all", "initial", "important");
  style.setProperty("position", "fixed", "important");
  style.setProperty("inset", "0", "important");
  style.setProperty("z-index", "2147483647", "important");
  style.setProperty("pointer-events", "none", "important");

  host.setAttribute("popover", "manual");

  const root = host.attachShadow({ mode: "closed" });
  applyStyles(root);

  const container = document.createElement("div");
  container.className = "arc-root";
  root.appendChild(container);

  document.documentElement.appendChild(host);

  const popover = host as PopoverElement;
  try {
    popover.showPopover?.();
  } catch {
    // Not connected, unsupported, or already shown: the max z-index fallback still applies.
  }

  return {
    host,
    root: root,
    destroy() {
      try {
        popover.hidePopover?.();
      } catch {
        // Ignore: the element is about to be removed anyway.
      }
      host.remove();
    },
  };
}

/** The container inside the shadow root that UI pieces append to. */
export function rootContainer(root: ShadowRoot): HTMLElement {
  const container = root.querySelector(".arc-root");
  return (container as HTMLElement | null) ?? (root as unknown as HTMLElement);
}
