// Shared, serialisable types for the inspector, the service worker and the popup.
// Everything here is pure data: no DOM nodes, no page-derived strings other than numbers and
// enums. InspectRecord in particular must never carry a URL, hostname or page title (spec §2.3).

import type { Frac } from "../../../src/lib/ratio";

/** What kind of media was measured. */
export type MediaKind = "image" | "video" | "canvas" | "svg" | "background";

/** CSS object-fit / background-size family. `custom` is an unmapped background-size. */
export type FitMode = "fill" | "contain" | "cover" | "none" | "scale-down";

/** Where the natural pixel size came from. */
export type NaturalSource = "file" | "density-corrected" | "stream" | "bitmap" | "viewBox" | "none";

/** The outcome of fit classification (spec §3.5). */
export type FitState = "unknown" | "exact" | "stretched" | "cropped" | "letterboxed" | "unscaled";

/**
 * Direction detail for a diagnosis:
 * - cover trim: "sides" | "top-bottom"
 * - contain bars: "top-bottom" | "left-right"
 * - stretched: "wider" | "taller"
 */
export type FitDirection = "sides" | "top-bottom" | "left-right" | "wider" | "taller";

/**
 * The only structure produced by layout reading (collect.ts). Everything downstream is pure.
 * `natural` is in integer pixels for raster media; SVG may carry a fractional viewBox size.
 */
export interface MediaFacts {
  kind: MediaKind;
  natural: { w: number; h: number } | null;
  /** Exact rational dimensions and tokens for SVG viewBox so high-precision decimals never round. */
  naturalFrac?: { w: Frac; h: Frac; wText?: string; hText?: string } | undefined;
  naturalSource: NaturalSource;
  box: { w: number; h: number };
  fit: FitMode | "custom";
  dpr: number;
}

/** Structured fit diagnosis. `text` is the ready-to-render card line. */
export interface FitDiagnosis {
  state: FitState;
  destructive: boolean;
  stretchPct: number | null;
  visiblePct: number | null;
  direction: FitDirection | null;
  text: string;
}

/** A near/exact ratio match, mirroring matchImageRatio's return shape. */
export type RatioMatch =
  | { kind: "exact"; label: string }
  | {
      kind: "near";
      label: string;
      action: "crop" | "pad";
      ratioW: number;
      ratioH: number;
      targetWidth: number;
      targetHeight: number;
      adjustment: string;
    };

/** Orientation of a natural size. */
export type Orientation = "Landscape" | "Portrait" | "Square";

/** Pure ratio facts for a natural size (spec §3.6). */
export interface RatioAnalysis {
  ratio: string | null;
  decimal: string | null;
  megapixels: string | null;
  orientation: Orientation | null;
  match: RatioMatch | null;
  hint: string | null;
}

/**
 * The record stored in session storage and shown by the popup. Numbers and enums only.
 * No URL, hostname or title is ever present (spec §2.3); the message validator enforces this.
 */
export interface InspectRecord {
  kind: MediaKind;
  naturalW: number | null;
  naturalH: number | null;
  /** Exact SVG numeric tokens when `naturalSource === "viewBox"`, preserving precision beyond IEEE-754. */
  naturalWText?: string | undefined;
  naturalHText?: string | undefined;
  renderedW: number;
  renderedH: number;
  fit: FitMode | "custom";
  fitState: FitState;
  stretchPct: number | null;
  visiblePct: number | null;
  direction: FitDirection | null;
  naturalSource: NaturalSource;
  /**
   * File pixels per intrinsic CSS pixel when a probe measured a responsive candidate (for example
   * 1.5, 2 or 3), rounded to two decimals; null when no density applies.
   */
  density: number | null;
  /** True when the measured file is a best-guess image-set() candidate. */
  estimate: boolean;
  dpr: number;
  ts: number;
}

/** The message the content script sends to the worker. */
export interface InspectedMessage {
  type: "arc:inspected";
  record: InspectRecord;
}

/** Why the picker was started with a notice. */
export type NoticeReason = "frame-blocked";

/** A request handed to the injected inspector. */
export type LaunchRequest =
  | {
      mode: "resolve";
      mediaType: "image" | "video" | "audio" | undefined;
      srcUrl: string | undefined;
    }
  | { mode: "pick"; notice?: NoticeReason };

/** Why a launch could not run. */
export type LaunchFailReason = "restricted" | "no-tab" | "error";

/** The result of a launch attempt. */
export type LaunchResult = { ok: true } | { ok: false; reason: LaunchFailReason };

/** Persisted calculator state (local storage key `arc.calc`). */
export interface CalcState {
  width: string;
  height: string;
  target: string;
  setSide: "width" | "height";
  newValue: string;
}

/**
 * Notice set by the worker for a failed launch (session key `arc.notice`, scoped per context).
 * The popup shows it only for the same tab and only before `expires`.
 */
export interface NoticeRecord {
  reason: LaunchFailReason;
  tabId: number;
  ts: number;
  expires: number;
}

/** Supported UI locales. `"auto"` follows the browser UI language. */
export type Locale = "en" | "zh-CN" | "zh-TW" | "ja" | "ko" | "es" | "fr" | "de";
export type LocalePref = "auto" | Locale;

/** Viewport-relative crop rect used when CORS prevents direct pixel reading. */
export interface CaptureFallbackRect {
  left: number;
  top: number;
  width: number;
  height: number;
  viewportW: number;
  viewportH: number;
  dpr: number;
}

/** Image data captured locally on explicit user click for transfer to imageaspectratio.com. */
export interface CapturedImagePayload {
  dataUrl: string;
  mimeType: string;
  filename: string;
}

/** Optional web tool preset applied after opening /change-image-aspect-ratio. */
export interface HandoffToolPreset {
  targetRatio?: string;
  framing?: "fit" | "fill";
}

/** Optional pixel dimensions prefilled on /calculator. */
export interface HandoffDimensions {
  width: string;
  height: string;
}

/** Message sent when the user explicitly clicks a web tool button. */
export interface HandoffOpenMessage {
  type: "arc:handoff-open";
  path: string;
  surface: "card" | "popup";
  intent: string;
  image?: CapturedImagePayload;
  fallbackCapture?: CaptureFallbackRect;
  preset?: HandoffToolPreset;
  dimensions?: HandoffDimensions;
}

/** Browser-supplied source binding for the last inspected record (numbers only, no URLs). */
export interface LastInspectedMeta {
  tabId: number;
  frameId: number;
  ts: number;
}

/** Message sent from the popup to request capture from the active tab + handoff. */
export interface HandoffFromPopupMessage {
  type: "arc:handoff-from-popup";
  path: string;
  intent: string;
  wantsImage: boolean;
  expectedTs?: number;
  preset?: HandoffToolPreset;
  dimensions?: HandoffDimensions;
}

/** Storage keys used across the extension. */
export const STORAGE_KEYS = {
  lastInspected: "arc.lastInspected",
  lastInspectedMeta: "arc.lastInspectedMeta",
  notice: "arc.notice",
  calc: "arc.calc",
  tab: "arc.tab",
  lang: "arc.lang",
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

/** Suffix that keeps private-window (incognito / InPrivate) values apart from normal ones. */
export const PRIVATE_SUFFIX = ".private";

/**
 * The storage key for a browsing context. Chromium shares the extension's storage frontend
 * between normal and private windows in split mode, so private values get their own keys. The
 * context must come from the browser (sender.tab.incognito, tab.incognito or
 * extension.inIncognitoContext), never from page-supplied data.
 */
export function scopedKey(key: StorageKey, privateContext: boolean): string {
  return privateContext ? `${key}${PRIVATE_SUFFIX}` : key;
}

/** Per-tab notice key scoped by browsing context so concurrent tabs never clobber one another. */
export function noticeKeyForTab(tabId: number, privateContext: boolean): string {
  return `${scopedKey(STORAGE_KEYS.notice, privateContext)}.${tabId}`;
}
