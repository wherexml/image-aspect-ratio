// Local image and dimension handoff into imageaspectratio.com tabs.
// Captures stay 100% local in-memory (strict 30 s scheduled TTL, never persisted to disk, never
// uploaded to any server), and delivery only runs on tabs opened by this extension whose origin
// is strictly https://imageaspectratio.com.

import {
  buildWebUrl,
  LINK_INTENTS,
  WEB_ORIGIN,
  WEB_PATHS,
  type LinkIntent,
  type LinkSurface,
  type WebPath,
} from "../shared/links";
import {
  scopedKey,
  STORAGE_KEYS,
  type CapturedImagePayload,
  type CaptureFallbackRect,
  type HandoffDimensions,
  type HandoffFromPopupMessage,
  type HandoffOpenMessage,
  type HandoffToolPreset,
  type LastInspectedMeta,
} from "../shared/types";
import type { CaptureResult } from "../content/capture";

const ALLOWED_MIMES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"]);
/** Flat linear-time base64 alphabet+padding check (no nested quantifiers that overflow V8 stack). */
const BASE64_FLAT_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const SAFE_FILENAME_RE =
  /^inspected-(?:crop-)?(?:\d{1,5}x\d{1,5}|media|image)\.(?:png|jpg|webp|gif|avif)$/;
const RATIO_PRESET_RE = /^\d{1,3}:\d{1,3}$/;
const DIM_RE = /^\d{1,7}$/;
const MAX_DECODED_BYTES = 8 * 1024 * 1024;
const MAX_BASE64_CHARS = Math.ceil(MAX_DECODED_BYTES / 3) * 4;
const MAX_FALLBACK_EDGE = 4096;
const HANDOFF_TTL_MS = 30_000;

export type DeliverablePayload =
  | {
      kind: "image";
      dataUrl: string;
      mimeType: string;
      filename: string;
      preset?: HandoffToolPreset;
    }
  | {
      kind: "dimensions";
      width: string;
      height: string;
    };

interface PendingHandoff {
  payload: DeliverablePayload;
  expires: number;
  inFlight: boolean;
  timer: ReturnType<typeof setTimeout>;
}

const pendingHandoffs = new Map<number, PendingHandoff>();

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function decodedBase64Bytes(b64: string): number {
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

export function validateCapturedImage(value: unknown): CapturedImagePayload | null {
  if (!isPlainObject(value)) return null;
  const dataUrl = value["dataUrl"];
  const mimeType = value["mimeType"];
  const filename = value["filename"];
  if (typeof mimeType !== "string" || !ALLOWED_MIMES.has(mimeType)) return null;
  if (typeof filename !== "string" || !SAFE_FILENAME_RE.test(filename)) return null;
  if (typeof dataUrl !== "string") return null;
  const expectedPrefix = `data:${mimeType};base64,`;
  if (!dataUrl.startsWith(expectedPrefix)) return null;
  const body = dataUrl.slice(expectedPrefix.length);
  if (
    body.length === 0 ||
    body.length > MAX_BASE64_CHARS ||
    body.length % 4 !== 0 ||
    !BASE64_FLAT_RE.test(body)
  ) {
    return null;
  }
  const decodedBytes = decodedBase64Bytes(body);
  if (decodedBytes <= 0 || decodedBytes > MAX_DECODED_BYTES) return null;
  return { dataUrl, mimeType, filename };
}

export function validateFallbackRect(value: unknown): CaptureFallbackRect | null {
  if (!isPlainObject(value)) return null;
  const fields = ["left", "top", "width", "height", "viewportW", "viewportH", "dpr"] as const;
  const nums: Record<string, number> = {};
  for (const field of fields) {
    const raw = value[field];
    if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
    nums[field] = raw;
  }
  if (
    nums["width"]! < 16 ||
    nums["height"]! < 16 ||
    nums["viewportW"]! <= 0 ||
    nums["viewportH"]! <= 0 ||
    nums["dpr"]! <= 0 ||
    nums["dpr"]! > 16
  ) {
    return null;
  }
  return {
    left: nums["left"]!,
    top: nums["top"]!,
    width: nums["width"]!,
    height: nums["height"]!,
    viewportW: nums["viewportW"]!,
    viewportH: nums["viewportH"]!,
    dpr: nums["dpr"]!,
  };
}

function validatePreset(value: unknown): HandoffToolPreset | undefined {
  if (value === undefined) return undefined;
  if (!isPlainObject(value)) return undefined;
  const out: HandoffToolPreset = {};
  const ratio = value["targetRatio"];
  if (typeof ratio === "string" && RATIO_PRESET_RE.test(ratio)) {
    out.targetRatio = ratio;
  }
  const framing = value["framing"];
  if (framing === "fit" || framing === "fill") {
    out.framing = framing;
  }
  return out.targetRatio || out.framing ? out : undefined;
}

function validateDimensions(value: unknown): HandoffDimensions | undefined {
  if (value === undefined) return undefined;
  if (!isPlainObject(value)) return undefined;
  const width = value["width"];
  const height = value["height"];
  if (typeof width !== "string" || typeof height !== "string") return undefined;
  if (!DIM_RE.test(width) || !DIM_RE.test(height)) return undefined;
  if (Number(width) <= 0 || Number(height) <= 0) return undefined;
  return { width, height };
}

export interface ValidatedHandoffOpen {
  path: WebPath;
  surface: LinkSurface;
  intent: LinkIntent;
  image?: CapturedImagePayload;
  fallbackCapture?: CaptureFallbackRect;
  preset?: HandoffToolPreset;
  dimensions?: HandoffDimensions;
}

export function validateHandoffOpenMessage(value: unknown): ValidatedHandoffOpen | null {
  if (!isPlainObject(value) || value["type"] !== "arc:handoff-open") return null;
  const path = value["path"];
  const surface = value["surface"];
  const intent = value["intent"];
  if (typeof path !== "string" || !(WEB_PATHS as readonly string[]).includes(path)) return null;
  if (surface !== "card" && surface !== "popup") return null;
  if (typeof intent !== "string" || !(LINK_INTENTS as readonly string[]).includes(intent)) {
    return null;
  }

  let image: CapturedImagePayload | undefined;
  if (value["image"] !== undefined) {
    const valid = validateCapturedImage(value["image"]);
    if (!valid) return null;
    image = valid;
  }

  let fallbackCapture: CaptureFallbackRect | undefined;
  if (value["fallbackCapture"] !== undefined) {
    const validRect = validateFallbackRect(value["fallbackCapture"]);
    if (!validRect) return null;
    fallbackCapture = validRect;
  }

  const preset = validatePreset(value["preset"]);
  const dimensions = validateDimensions(value["dimensions"]);

  return {
    path: path as WebPath,
    surface,
    intent: intent as LinkIntent,
    ...(image ? { image } : {}),
    ...(fallbackCapture ? { fallbackCapture } : {}),
    ...(preset ? { preset } : {}),
    ...(dimensions ? { dimensions } : {}),
  };
}

export interface ValidatedPopupHandoff {
  path: WebPath;
  intent: LinkIntent;
  wantsImage: boolean;
  expectedTs?: number;
  preset?: HandoffToolPreset;
  dimensions?: HandoffDimensions;
}

export function validateHandoffFromPopupMessage(value: unknown): ValidatedPopupHandoff | null {
  if (!isPlainObject(value) || value["type"] !== "arc:handoff-from-popup") return null;
  const path = value["path"];
  const intent = value["intent"];
  const wantsImage = value["wantsImage"];
  if (typeof path !== "string" || !(WEB_PATHS as readonly string[]).includes(path)) return null;
  if (typeof intent !== "string" || !(LINK_INTENTS as readonly string[]).includes(intent)) {
    return null;
  }
  if (typeof wantsImage !== "boolean") return null;

  const rawTs = value["expectedTs"];
  const expectedTs =
    typeof rawTs === "number" && Number.isFinite(rawTs) && rawTs >= 0 ? rawTs : undefined;
  const preset = validatePreset(value["preset"]);
  const dimensions = validateDimensions(value["dimensions"]);
  return {
    path: path as WebPath,
    intent: intent as LinkIntent,
    wantsImage,
    ...(expectedTs !== undefined ? { expectedTs } : {}),
    ...(preset ? { preset } : {}),
    ...(dimensions ? { dimensions } : {}),
  };
}

/** Chunked Uint8Array -> base64 conversion that never overflows the JS call stack. */
export function bytesToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

async function isActiveTabInWindow(windowId: number, expectedTabId: number): Promise<boolean> {
  try {
    const tabs = await chrome.tabs.query({ active: true });
    return tabs.some((tab) => tab.windowId === windowId && tab.id === expectedTabId);
  } catch {
    return false;
  }
}

/**
 * Fallback local capture for cross-origin top-frame images that taint canvas / fail CORS fetch:
 * verifies the expected source tab is active BOTH before and after captureVisibleTab so switching
 * tabs mid-request can never transfer unrelated pixels.
 */
export async function cropVisibleFallback(
  windowId: number | undefined,
  expectedTabId: number | undefined,
  rect: CaptureFallbackRect,
): Promise<CapturedImagePayload | null> {
  if (
    windowId === undefined ||
    expectedTabId === undefined ||
    typeof chrome.tabs?.captureVisibleTab !== "function" ||
    typeof createImageBitmap !== "function" ||
    typeof OffscreenCanvas === "undefined"
  ) {
    return null;
  }
  if (!(await isActiveTabInWindow(windowId, expectedTabId))) return null;

  let bitmap: ImageBitmap | null = null;
  let canvas: OffscreenCanvas | null = null;
  try {
    const shotUrl = await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
    if (!(await isActiveTabInWindow(windowId, expectedTabId))) return null;

    const res = await fetch(shotUrl);
    const shotBlob = await res.blob();
    bitmap = await createImageBitmap(shotBlob);

    const scaleX = bitmap.width / rect.viewportW;
    const scaleY = bitmap.height / rect.viewportH;
    const sx = Math.max(0, Math.min(bitmap.width - 1, Math.round(rect.left * scaleX)));
    const sy = Math.max(0, Math.min(bitmap.height - 1, Math.round(rect.top * scaleY)));
    const sw = Math.max(1, Math.min(bitmap.width - sx, Math.round(rect.width * scaleX)));
    const sh = Math.max(1, Math.min(bitmap.height - sy, Math.round(rect.height * scaleY)));
    if (sw < 16 || sh < 16) return null;

    let outW = sw;
    let outH = sh;
    if (outW > MAX_FALLBACK_EDGE || outH > MAX_FALLBACK_EDGE) {
      const s = MAX_FALLBACK_EDGE / Math.max(outW, outH);
      outW = Math.max(1, Math.round(outW * s));
      outH = Math.max(1, Math.round(outH * s));
    }

    canvas = new OffscreenCanvas(outW, outH);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, outW, outH);

    let mimeType = "image/png";
    let blob = await canvas.convertToBlob({ type: "image/png" });
    if (blob.size > MAX_DECODED_BYTES) {
      mimeType = "image/jpeg";
      blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.92 });
    }
    if (blob.size === 0 || blob.size > MAX_DECODED_BYTES) return null;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const dataUrl = `data:${mimeType};base64,${bytesToBase64(bytes)}`;
    const ext = mimeType === "image/jpeg" ? "jpg" : "png";
    return {
      dataUrl,
      mimeType,
      filename: `inspected-crop-${outW}x${outH}.${ext}`,
    };
  } catch {
    return null;
  } finally {
    bitmap?.close();
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

/**
 * Self-contained function executed in the newly opened imageaspectratio.com tab.
 * Zero external closures: everything comes through `payload`.
 */
export async function deliverHandoffToPage(payload: DeliverablePayload): Promise<{ ok: boolean }> {
  const sleep = (ms: number): Promise<void> =>
    new Promise((resolve) => window.setTimeout(resolve, ms));

  if (payload.kind === "dimensions") {
    const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    const setControlled = (input: HTMLInputElement, next: string): void => {
      if (valueSetter) valueSetter.call(input, next);
      else input.value = next;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    };

    for (let attempt = 0; attempt < 25; attempt += 1) {
      const identifyBtn = document.querySelector<HTMLElement>(
        '[data-testid="v2-calc-mode-identify"]',
      );
      if (identifyBtn && !document.querySelector('[data-testid="v2-calc-dim-w"]')) {
        identifyBtn.click();
      }
      const wInput = document.querySelector<HTMLInputElement>('[data-testid="v2-calc-dim-w"]');
      const hInput = document.querySelector<HTMLInputElement>('[data-testid="v2-calc-dim-h"]');
      if (wInput && hInput) {
        setControlled(wInput, payload.width);
        setControlled(hInput, payload.height);
        await sleep(120);
        if (wInput.value === payload.width && hInput.value === payload.height) {
          return { ok: true };
        }
      }
      await sleep(180);
    }
    return { ok: false };
  }

  // Image handoff: reconstruct the File from the base64 data URL.
  const comma = payload.dataUrl.indexOf(",");
  if (comma === -1) return { ok: false };
  const binary = atob(payload.dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const file = new File([bytes], payload.filename, { type: payload.mimeType });

  const hasLoadedOurFile = (): boolean => {
    const v2Bar = document.querySelector('[data-testid="v2-editor-file-bar"]');
    if (v2Bar?.textContent?.includes(payload.filename)) return true;
    const v3Bar = document.querySelector('[data-testid="v3-tool-file-bar"]');
    if (v3Bar?.textContent?.includes(payload.filename)) return true;
    return false;
  };

  const injectFile = (): { dispatched: boolean; consumed: boolean } => {
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) return { dispatched: false, consumed: false };
    try {
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      // Hydrated React / ui-sdk handlers clear `input.value` immediately on receipt; if cleared,
      // do not re-dispatch and cancel an in-flight slow decode.
      const consumed = input.value === "";
      return { dispatched: true, consumed };
    } catch {
      return { dispatched: false, consumed: false };
    }
  };

  const applyPreset = async (): Promise<void> => {
    if (!payload.preset) return;
    if (payload.preset.targetRatio) {
      const ratioBtn = document.querySelector<HTMLElement>(
        `[data-testid="v2-ratio-${payload.preset.targetRatio}"]`,
      );
      if (ratioBtn) {
        ratioBtn.click();
        await sleep(100);
      }
    }
    if (payload.preset.framing) {
      const frameBtn = document.querySelector<HTMLElement>(
        `[data-testid="v2-framing-${payload.preset.framing}"]`,
      );
      if (frameBtn) {
        frameBtn.click();
        await sleep(80);
      }
    }
  };

  const isV3AutoDemoRoute =
    location.pathname.startsWith("/add-padding-to-image") ||
    location.pathname.startsWith("/safe-zone-checker");

  if (isV3AutoDemoRoute) {
    await sleep(250);
  }

  // Wait up to 4.8 s for hydration and image decoding without interrupting an active decode.
  let consumedByHandler = false;
  let lastInjectMs = -Infinity;
  const RETRY_INTERVAL_MS = 800;
  for (let attempt = 0; attempt < 24; attempt += 1) {
    if (hasLoadedOurFile()) {
      await applyPreset();
      return { ok: true };
    }
    const now = Date.now();
    if (!consumedByHandler && now - lastInjectMs >= RETRY_INTERVAL_MS) {
      const res = injectFile();
      if (res.dispatched) {
        lastInjectMs = now;
        consumedByHandler = res.consumed;
      }
    }
    await sleep(200);
  }

  if (hasLoadedOurFile()) {
    await applyPreset();
    return { ok: true };
  }
  return { ok: false };
}

function removePending(tabId: number): void {
  const existing = pendingHandoffs.get(tabId);
  if (existing) {
    clearTimeout(existing.timer);
    pendingHandoffs.delete(tabId);
  }
}

function pruneExpired(now: number = Date.now()): void {
  for (const [tabId, entry] of pendingHandoffs.entries()) {
    if (entry.expires <= now) removePending(tabId);
  }
}

async function openTabWithPayload(
  url: string,
  windowId: number | undefined,
  payload: DeliverablePayload | null,
): Promise<{ ok: boolean }> {
  pruneExpired();
  const createProps: chrome.tabs.CreateProperties =
    windowId !== undefined ? { url, windowId, active: true } : { url, active: true };
  const tab = await chrome.tabs.create(createProps);
  if (payload && tab.id !== undefined) {
    const tabId = tab.id;
    removePending(tabId);
    const timer = setTimeout(() => {
      pendingHandoffs.delete(tabId);
    }, HANDOFF_TTL_MS);
    pendingHandoffs.set(tabId, {
      payload,
      expires: Date.now() + HANDOFF_TTL_MS,
      inFlight: false,
      timer,
    });
  }
  return { ok: true };
}

/** Handles `arc:handoff-open` sent from the in-page card. */
export async function handleHandoffOpen(
  raw: HandoffOpenMessage | unknown,
  sender: chrome.runtime.MessageSender,
): Promise<{ ok: boolean }> {
  const req = validateHandoffOpenMessage(raw);
  if (!req) return { ok: false };

  const url = buildWebUrl(req.path, req.surface, req.intent);
  const windowId = sender.tab?.windowId;
  const tabId = sender.tab?.id;
  const isTopFrame = sender.frameId === undefined || sender.frameId === 0;

  let payload: DeliverablePayload | null = null;
  if (req.path === "/calculator" && req.dimensions) {
    payload = { kind: "dimensions", width: req.dimensions.width, height: req.dimensions.height };
  } else {
    let image = req.image ?? null;
    // Only allow visible-tab screenshot crop from the top frame of the verified active tab.
    if (!image && req.fallbackCapture && isTopFrame) {
      image = await cropVisibleFallback(windowId, tabId, req.fallbackCapture);
    }
    if (image) {
      payload = {
        kind: "image",
        dataUrl: image.dataUrl,
        mimeType: image.mimeType,
        filename: image.filename,
        ...(req.preset ? { preset: req.preset } : {}),
      };
    }
  }

  return openTabWithPayload(url, windowId, payload);
}

function isValidMeta(value: unknown): value is LastInspectedMeta {
  if (!isPlainObject(value)) return false;
  return (
    typeof value["tabId"] === "number" &&
    Number.isSafeInteger(value["tabId"]) &&
    typeof value["frameId"] === "number" &&
    Number.isSafeInteger(value["frameId"]) &&
    value["frameId"] >= 0 &&
    typeof value["ts"] === "number" &&
    Number.isFinite(value["ts"])
  );
}

/** Handles `arc:handoff-from-popup`, strictly bound to the inspected tab, frame, and timestamp. */
export async function handleHandoffFromPopup(
  raw: HandoffFromPopupMessage | unknown,
): Promise<{ ok: boolean }> {
  const req = validateHandoffFromPopupMessage(raw);
  if (!req) return { ok: false };

  const url = buildWebUrl(req.path, "popup", req.intent);
  let active: chrome.tabs.Tab | undefined;
  try {
    const [found] = await chrome.tabs.query({ active: true, currentWindow: true });
    active = found;
  } catch {
    active = undefined;
  }

  let payload: DeliverablePayload | null = null;
  if (req.path === "/calculator" && req.dimensions) {
    payload = { kind: "dimensions", width: req.dimensions.width, height: req.dimensions.height };
  } else if (req.wantsImage && active?.id !== undefined && req.expectedTs !== undefined) {
    try {
      const privateContext =
        active.incognito === true || chrome.extension?.inIncognitoContext === true;
      const metaKey = scopedKey(STORAGE_KEYS.lastInspectedMeta, privateContext);
      const stored = await chrome.storage.session.get(metaKey);
      const meta = stored[metaKey];
      if (isValidMeta(meta) && meta.tabId === active.id && meta.ts === req.expectedTs) {
        const results = await chrome.scripting.executeScript({
          target: { tabId: active.id, frameIds: [meta.frameId] },
          func: async (expectedTs: number): Promise<CaptureResult | null> => {
            const scope = globalThis as typeof globalThis & {
              __arcInspector?: { captureLast?: (ts?: number) => Promise<CaptureResult> };
            };
            if (typeof scope.__arcInspector?.captureLast !== "function") return null;
            return scope.__arcInspector.captureLast(expectedTs);
          },
          args: [meta.ts],
        });
        const captured = results[0]?.result ?? null;
        if (captured?.ok) {
          const valid = validateCapturedImage(captured.payload);
          if (valid) {
            payload = {
              kind: "image",
              dataUrl: valid.dataUrl,
              mimeType: valid.mimeType,
              filename: valid.filename,
              ...(req.preset ? { preset: req.preset } : {}),
            };
          }
        } else if (captured && !captured.ok && captured.fallbackCapture && meta.frameId === 0) {
          const validRect = validateFallbackRect(captured.fallbackCapture);
          if (validRect) {
            const cropped = await cropVisibleFallback(active.windowId, active.id, validRect);
            if (cropped) {
              payload = {
                kind: "image",
                dataUrl: cropped.dataUrl,
                mimeType: cropped.mimeType,
                filename: cropped.filename,
                ...(req.preset ? { preset: req.preset } : {}),
              };
            }
          }
        }
      }
    } catch {
      // Active tab may be restricted or no longer hold the inspected element: open clean tool URL.
    }
  }

  return openTabWithPayload(url, active?.windowId, payload);
}

/** Delivers any pending handoff once the newly created imageaspectratio.com tab finishes loading. */
export async function maybeDeliverOnTabUpdated(
  tabId: number,
  changeInfo: chrome.tabs.TabChangeInfo,
  tab: chrome.tabs.Tab,
): Promise<void> {
  pruneExpired();
  const entry = pendingHandoffs.get(tabId);
  if (!entry || entry.inFlight) return;
  if (changeInfo.status !== "complete" && tab.status !== "complete") return;
  const tabUrl = tab.url ?? changeInfo.url;
  if (!tabUrl) return;
  try {
    if (new URL(tabUrl).origin !== WEB_ORIGIN) return;
  } catch {
    return;
  }

  entry.inFlight = true;
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [0] },
      func: deliverHandoffToPage,
      args: [entry.payload],
    });
    if (results[0]?.result?.ok !== true) {
      console.warn("[arc] handoff delivery did not confirm load on target page");
    }
  } catch {
    // Graceful no-op: the web tool tab is already open for manual use.
  } finally {
    removePending(tabId);
  }
}

/** Clears any pending handoff if the target tab closes before loading completes. */
export function clearPendingHandoff(tabId: number): void {
  removePending(tabId);
}

/** Test hook to inspect and clear pending handoffs. */
export function resetHandoffStateForTests(): void {
  for (const tabId of [...pendingHandoffs.keys()]) {
    removePending(tabId);
  }
}
