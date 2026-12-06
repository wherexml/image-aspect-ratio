import { useEffect, useState } from "react";

export type ShortcutGroup = "file" | "canvas" | "tools" | "export" | "general";

export const SHORTCUT_GROUP_ORDER: readonly ShortcutGroup[] = [
  "file",
  "canvas",
  "tools",
  "export",
  "general",
];

export const SHORTCUT_GROUP_LABELS: Record<ShortcutGroup, string> = {
  file: "File & Image",
  canvas: "Canvas & View",
  tools: "Tools & Markup",
  export: "Export & Copy",
  general: "General",
};

export interface KeyCombo {
  /**
   * Canonical key token: lowercase letter ("a".."z"), digit ("0".."9"),
   * punctuation ("?", "/", "\\", "+", "=", "-", "[", "]"),
   * or named key ("backspace", "delete", "enter", "escape", "arrowleft", "arrowright", "arrowup", "arrowdown").
   */
  key: string;
  /** Primary platform modifier: Command on macOS, Control on Windows/Linux. */
  mod?: boolean;
  shift?: boolean;
  alt?: boolean;
}

export interface ShortcutDisplayItem {
  id: string;
  group: ShortcutGroup;
  label: string;
  combo?: KeyCombo;
  aliases?: readonly KeyCombo[];
  /** Custom display tokens when a row summarizes a group like Arrow keys or [ / ]. */
  customTokens?: readonly string[];
  note?: string;
}

export interface ToolShortcutDef extends ShortcutDisplayItem {
  combo: KeyCombo;
  /** Additional combos that trigger the same action (may also be listed in aliases). */
  extraCombos?: readonly KeyCombo[];
  /** When false, the shortcut is skipped and the browser/other handlers keep the event. */
  when?: () => boolean;
  /** Allow firing while focused inside a text input / textarea (default false). */
  allowInInput?: boolean;
  /** Allow firing while focused on sliders, radio groups, switches, or toolbars. */
  allowInRoving?: boolean;
  /** Skip when the user currently has non-empty page text selected (e.g., bare Cmd/Ctrl+C). */
  requireNoTextSelection?: boolean;
  /** Hide individual keybinding row from the help dialog when summarized via displayExtras. */
  hiddenInHelp?: boolean;
  /**
   * Synchronously invoked inside the keydown listener so browser transient user activation
   * (e.g., file input click or clipboard write) succeeds. Return false to avoid preventDefault().
   */
  handler: (event: KeyboardEvent) => boolean | void;
}

export function detectMacPlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  const uaDataPlatform = (navigator as Navigator & { userAgentData?: { platform?: string } })
    .userAgentData?.platform;
  const source = uaDataPlatform || navigator.platform || navigator.userAgent || "";
  return /mac|iphone|ipad|ipod/i.test(source);
}

/**
 * SSR-safe macOS detector. Starts false on server/initial hydration and updates on mount
 * so SSR markup and initial client hydration never mismatch.
 */
export function useIsMac(): boolean {
  const [isMac, setIsMac] = useState(false);
  useEffect(() => {
    setIsMac(detectMacPlatform());
  }, []);
  return isMac;
}

const KEY_DISPLAY_MAC: Record<string, string> = {
  backspace: "⌫",
  delete: "⌦",
  enter: "↵",
  escape: "Esc",
  arrowleft: "←",
  arrowright: "→",
  arrowup: "↑",
  arrowdown: "↓",
  " ": "Space",
};

const KEY_DISPLAY_WIN: Record<string, string> = {
  backspace: "Backspace",
  delete: "Del",
  enter: "Enter",
  escape: "Esc",
  arrowleft: "←",
  arrowright: "→",
  arrowup: "↑",
  arrowdown: "↓",
  " ": "Space",
};

function formatSingleKey(rawKey: string, isMac: boolean): string {
  const lower = rawKey.toLowerCase();
  const table = isMac ? KEY_DISPLAY_MAC : KEY_DISPLAY_WIN;
  if (table[lower]) return table[lower]!;
  if (lower.length === 1) return lower.toUpperCase();
  return rawKey;
}

/** Returns individual keycap tokens for rendering <kbd> pills. */
export function formatComboTokens(combo: KeyCombo, isMac: boolean): string[] {
  const tokens: string[] = [];
  if (isMac) {
    if (combo.alt) tokens.push("⌥");
    if (combo.shift) tokens.push("⇧");
    if (combo.mod) tokens.push("⌘");
  } else {
    if (combo.mod) tokens.push("Ctrl");
    if (combo.alt) tokens.push("Alt");
    if (combo.shift) tokens.push("Shift");
  }
  tokens.push(formatSingleKey(combo.key, isMac));
  return tokens;
}

/** Returns a compact inline shortcut string suitable for tooltips and toast hints. */
export function formatComboInline(combo: KeyCombo, isMac: boolean): string {
  const tokens = formatComboTokens(combo, isMac);
  return isMac ? tokens.join("") : tokens.join("+");
}

/** Returns true while an IME composition (e.g. Pinyin / Kana / Hangul) is active. */
export function isImeComposing(event: KeyboardEvent): boolean {
  return Boolean(event.isComposing || event.keyCode === 229 || event.key === "Process");
}

/**
 * Returns true when focus is inside a text-entry control where typing, backspace,
 * selection, and native input undo must remain untouched.
 */
export function isTextEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return Boolean(
    target.closest(
      'input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="button"]):not([type="submit"]):not([type="reset"]), textarea, select, [contenteditable]',
    ),
  );
}

/**
 * Returns true when focus is inside an open dialog, popover listbox, menu, or navigation disclosure
 * that owns Escape, Arrow navigation, and typeahead.
 */
export function isPopupOrDialogTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest(
      '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"], details.v2-nav-disclosure[open], details.v2-nav-mobile[open]',
    ),
  );
}

/**
 * Returns true when focus is on a slider, radio group, switch, or roving toolbar
 * where Arrow keys, Space, or Enter control the widget itself.
 */
export function isSliderOrRovingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest(
      'input[type="range"], [role="slider"], [data-slot="slider-thumb"], [role="radiogroup"], [role="toolbar"], [role="switch"]',
    ),
  );
}

export function hasNonEmptyTextSelection(): boolean {
  if (typeof window === "undefined" || typeof window.getSelection !== "function") return false;
  const sel = window.getSelection();
  return Boolean(sel && sel.toString().trim().length > 0);
}

const SHIFTED_DIGIT_KEYS: Record<string, string> = {
  "1": "!",
  "2": "@",
  "3": "#",
  "4": "$",
  "5": "%",
  "6": "^",
  "7": "&",
  "8": "*",
  "9": "(",
  "0": ")",
};

function matchesPrimaryKey(event: KeyboardEvent, targetKey: string): boolean {
  const lower = targetKey.toLowerCase();
  const eventKeyLower = event.key.toLowerCase();
  const code = event.code || "";

  if (lower === "?") {
    return event.key === "?" || (code === "Slash" && event.shiftKey);
  }
  if (lower === "/") {
    return event.key === "/" || (code === "Slash" && !event.shiftKey);
  }
  if (lower === "\\") {
    return event.key === "\\" || code === "Backslash";
  }
  if (lower === ";") {
    return event.key === ";" || code === "Semicolon";
  }
  if (lower === "+" || lower === "=") {
    return event.key === "+" || event.key === "=" || code === "Equal" || code === "NumpadAdd";
  }
  if (lower === "-") {
    return event.key === "-" || code === "Minus" || code === "NumpadSubtract";
  }
  if (lower === "[") {
    return event.key === "[" || code === "BracketLeft";
  }
  if (lower === "]") {
    return event.key === "]" || code === "BracketRight";
  }
  if (lower === "backspace") {
    return event.key === "Backspace" || code === "Backspace";
  }
  if (lower === "delete") {
    return event.key === "Delete" || code === "Delete";
  }
  if (lower === "enter") {
    return event.key === "Enter" || code === "Enter" || code === "NumpadEnter";
  }
  if (lower === "escape") {
    return event.key === "Escape" || code === "Escape";
  }
  if (lower >= "0" && lower <= "9") {
    if (event.key === lower) return true;
    if (code === `Digit${lower}` || code === `Numpad${lower}`) return true;
    if (event.shiftKey && SHIFTED_DIGIT_KEYS[lower] === event.key) return true;
    return false;
  }
  if (lower.length === 1 && lower >= "a" && lower <= "z") {
    return eventKeyLower === lower || code === `Key${lower.toUpperCase()}`;
  }
  return eventKeyLower === lower;
}

/**
 * Matches a KeyboardEvent against a canonical KeyCombo across macOS/Win/Linux,
 * shifted digit keys (e.g. Shift+1 -> "!"), numpad keys, and non-Latin / Chinese IME layouts.
 */
export function matchesKeyCombo(event: KeyboardEvent, combo: KeyCombo): boolean {
  const wantMod = Boolean(combo.mod);
  const hasMod = Boolean(event.metaKey || event.ctrlKey);
  if (wantMod !== hasMod) return false;

  const wantAlt = Boolean(combo.alt);
  if (wantAlt !== Boolean(event.altKey)) return false;

  const lower = combo.key.toLowerCase();
  if (lower === "?") {
    // Question mark inherently uses Shift on US layouts (Shift+/) and may arrive without shiftKey on other layouts.
    return matchesPrimaryKey(event, lower);
  }
  if (lower === "+" || lower === "=") {
    // Allow Shift+= (producing "+") to match "+" or "=" seamlessly.
    if (combo.shift !== undefined && Boolean(combo.shift) !== Boolean(event.shiftKey)) {
      return false;
    }
    return matchesPrimaryKey(event, lower);
  }

  const wantShift = Boolean(combo.shift);
  if (wantShift !== Boolean(event.shiftKey)) return false;

  return matchesPrimaryKey(event, lower);
}

export function isArrowOrActivationKey(key: string): boolean {
  const lower = key.toLowerCase();
  return (
    lower === "arrowleft" ||
    lower === "arrowright" ||
    lower === "arrowup" ||
    lower === "arrowdown" ||
    lower === "enter" ||
    lower === " " ||
    lower === "space"
  );
}
