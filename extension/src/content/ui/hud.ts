// Cursor-following HUD for the picker (spec §3.3). Follows the cursor at a fixed offset and flips
// near the viewport edges. textContent only; no innerHTML.

import { placeHud, type Point } from "./place";

export interface Hud {
  element: HTMLDivElement;
  setText(text: string): void;
  moveTo(cursor: Point): void;
  show(): void;
  hide(): void;
}

/** Creates the HUD element inside a container and returns its control handle. */
export function createHud(container: HTMLElement): Hud {
  const element = document.createElement("div");
  element.className = "arc-hud arc-mono";
  element.hidden = true;
  container.appendChild(element);

  return {
    element,
    setText(text: string): void {
      element.textContent = text;
    },
    moveTo(cursor: Point): void {
      const rect = element.getBoundingClientRect();
      const size = { width: rect.width || 140, height: rect.height || 26 };
      const point = placeHud(cursor, size, {
        width: window.innerWidth,
        height: window.innerHeight,
      });
      element.style.left = `${point.x}px`;
      element.style.top = `${point.y}px`;
    },
    show(): void {
      element.hidden = false;
    },
    hide(): void {
      element.hidden = true;
    },
  };
}
