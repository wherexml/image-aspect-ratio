// Inspector state machine (spec §3.3, §3.7): idle -> picking -> locked -> idle. A single
// AbortController owns every listener and timer, and the pending animation frame is cancelled on
// teardown, so teardown leaves no extension node or listener behind. Esc (capture phase),
// right-click and `pagehide` exit; the HUD follows the cursor; the highlight and card are
// re-measured on scroll and resize, and a resize also refreshes the layout facts.
//
// While picking, the overlay stops pointer, mouse and click events from bubbling to page
// listeners. Listeners that a page registered in the capture phase on window or document run
// before the overlay and cannot be blocked from an isolated world; that limit is documented in
// the README.

import { analyzeMeasured, analyzeRational } from "../shared/analyze";
import { classifyFit } from "../shared/fit";
import {
  copyCss,
  copySummary,
  dimensions,
  naturalLine as formatNaturalLine,
  renderedText,
  sourceNote,
  TIMES,
  viewBoxLine,
} from "../shared/format";
import { buildLinks } from "../shared/links";
import { hasChrome, sendMessage } from "../shared/platform";
import type {
  FitDiagnosis,
  InspectRecord,
  LaunchRequest,
  MediaFacts,
  MediaKind,
  NaturalSource,
  RatioAnalysis,
} from "../shared/types";
import { collectFacts, type ProbeRequest } from "./collect";
import { buildRectCache, pickAtPoint, type PickResult, type RectEntry } from "./pick-at-point";
import { probeNaturalSize } from "./probe";
import { resolveTarget } from "./resolve-target";
import { createCard, type Card, type CardModel } from "./ui/card";
import { createHud, type Hud } from "./ui/hud";
import { mountHost, rootContainer, type MountedHost } from "./ui/mount";
import { placeCard } from "./ui/place";

const KIND_LABELS: Record<MediaKind, string> = {
  image: "Image",
  video: "Video",
  canvas: "Canvas",
  svg: "SVG",
  background: "Background",
};

/** Shown when a right-click came from an embedded frame the extension cannot access. */
export const FRAME_BLOCKED_NOTICE =
  "That embedded frame can't be inspected. Pick media on this page instead.";

/** Pointer/click events the picking overlay blocks from reaching page listeners. */
const PICKER_BLOCKED_EVENTS = [
  "pointerdown",
  "pointerup",
  "pointermove",
  "pointercancel",
  "mousedown",
  "mouseup",
  "mousemove",
  "click",
  "dblclick",
  "auxclick",
  "contextmenu",
] as const;

/** Scroll-capable events: stop bubbling to page handlers without suppressing native scrolling. */
const PICKER_SCROLL_EVENTS = ["wheel", "touchstart", "touchend"] as const;

export type ProbeState = "none" | "pending" | "done" | "failed";

export interface LockState {
  element: Element;
  kind: MediaKind;
  duplicates: number;
  /** Layout facts; `natural` is the intrinsic CSS size used for fit classification. */
  facts: MediaFacts;
  /** What was (or will be) probed on lock, if anything. */
  probe: ProbeRequest | null;
  probeState: ProbeState;
  /** Generation counter so an older in-flight probe cannot overwrite a newer source after resize. */
  probeGen?: number;
  /** File pixels measured by the probe, kept apart from the intrinsic size. */
  file: { w: number; h: number } | null;
}

interface Session {
  abort: AbortController;
  mounted: MountedHost;
  container: HTMLElement;
  restoreFocus: Element | null;
  mode: "picking" | "locked";
  overlay: HTMLElement | null;
  hud: Hud | null;
  card: Card | null;
  highlight: HTMLElement | null;
  lock: LockState | null;
  rectCache: RectEntry[];
  rectCacheDirty: boolean;
  layoutDirty: boolean;
  rafId: number | null;
  pointer: { x: number; y: number } | null;
}

const EMPTY_ANALYSIS: RatioAnalysis = {
  ratio: null,
  decimal: null,
  megapixels: null,
  orientation: null,
  match: null,
  hint: null,
};

function matchLineText(analysis: RatioAnalysis): string | null {
  const match = analysis.match;
  if (!match) return null;
  return match.kind === "exact"
    ? `Exact ${match.label}`
    : `Near ${match.label} · ${match.adjustment}`;
}

function naturalMessage(state: LockState): string | null {
  if (state.probeState === "pending" && state.probe !== null) return "Measuring file size…";
  switch (state.facts.kind) {
    case "image":
      return "Image not loaded";
    case "video":
      return "Video size not available yet";
    case "background":
      if (state.probe === null) return "CSS box only";
      return state.probeState === "failed" ? "Natural size unavailable" : "CSS box only";
    default:
      return null;
  }
}

/** The size shown to the user: probed file pixels when known, else the intrinsic size. */
function displayed(state: LockState): {
  natural: { w: number; h: number } | null;
  source: NaturalSource;
  density: number | null;
  estimate: boolean;
} {
  const { facts, file, probe } = state;
  const estimate = file !== null && probe?.origin === "image-set";
  if (file === null) {
    return { natural: facts.natural, source: facts.naturalSource, density: null, estimate };
  }
  let density: number | null = null;
  if (probe?.origin === "responsive" && facts.natural && facts.natural.w > 0) {
    density = Math.round((file.w / facts.natural.w) * 100) / 100;
  } else if (probe?.origin === "image-set" && probe.res !== null) {
    density = Math.round(probe.res * 100) / 100;
  }
  return { natural: file, source: "file", density, estimate };
}

/** Builds the card view model and the stored record from a locked state. Pure. */
export function buildModel(
  state: LockState,
  now: number = Date.now(),
): { model: CardModel; record: InspectRecord } {
  const { facts, duplicates } = state;
  const shown = displayed(state);
  const isViewBox = shown.source === "viewBox";
  const analysis: RatioAnalysis =
    isViewBox && facts.naturalFrac
      ? analyzeRational(facts.naturalFrac.w, facts.naturalFrac.h)
      : shown.natural
        ? analyzeMeasured(shown.natural.w, shown.natural.h, shown.source)
        : EMPTY_ANALYSIS;
  const fit: FitDiagnosis = classifyFit(facts);

  const record: InspectRecord = {
    kind: facts.kind,
    naturalW: shown.natural?.w ?? null,
    naturalH: shown.natural?.h ?? null,
    renderedW: facts.box.w,
    renderedH: facts.box.h,
    fit: facts.fit,
    fitState: fit.state,
    stretchPct: fit.stretchPct,
    visiblePct: fit.visiblePct,
    direction: fit.direction,
    naturalSource: shown.natural ? shown.source : "none",
    density: shown.density,
    estimate: shown.estimate,
    dpr: facts.dpr,
    ts: now,
  };
  if (isViewBox && facts.naturalFrac?.wText && facts.naturalFrac?.hText) {
    record.naturalWText = facts.naturalFrac.wText;
    record.naturalHText = facts.naturalFrac.hText;
  }

  const decimalOrientation =
    analysis.decimal && analysis.orientation
      ? `${analysis.decimal} · ${analysis.orientation}`
      : (analysis.decimal ?? analysis.orientation);

  let naturalLineText: string | null;
  if (shown.natural === null) naturalLineText = naturalMessage(state);
  else if (isViewBox) {
    naturalLineText =
      facts.naturalFrac?.wText && facts.naturalFrac?.hText
        ? `${facts.naturalFrac.wText} × ${facts.naturalFrac.hText} viewBox units`
        : viewBoxLine(shown.natural.w, shown.natural.h);
  } else {
    naturalLineText = formatNaturalLine(shown.natural.w, shown.natural.h, analysis.megapixels);
  }

  const rasterNatural = shown.natural !== null && !isViewBox ? shown.natural : null;
  const summary =
    rasterNatural &&
    analysis.ratio !== null &&
    analysis.decimal !== null &&
    analysis.megapixels !== null
      ? copySummary({
          w: rasterNatural.w,
          h: rasterNatural.h,
          ratio: analysis.ratio,
          decimal: analysis.decimal,
          megapixels: analysis.megapixels,
        })
      : null;

  const model: CardModel = {
    kind: facts.kind,
    chipLabel: KIND_LABELS[facts.kind],
    ratio: analysis.ratio,
    decimalOrientation,
    naturalLine: naturalLineText,
    naturalNote: shown.natural
      ? sourceNote({
          naturalSource: shown.source,
          density: shown.density,
          estimate: shown.estimate,
        })
      : null,
    renderedLine: renderedText(facts.box.w, facts.box.h, facts.dpr),
    matchLine: matchLineText(analysis),
    hintLine: analysis.hint,
    fitText: fit.text,
    fitDestructive: fit.destructive,
    duplicatesLine: duplicates > 1 ? `Same image appears ${duplicates} times on this page` : null,
    copy: {
      size: rasterNatural ? dimensions(rasterNatural.w, rasterNatural.h) : null,
      ratio: analysis.ratio,
      css: analysis.ratio !== null ? copyCss(analysis.ratio) : null,
      summary,
    },
    links: buildLinks({
      kind: facts.kind,
      match: analysis.match,
      ratio: analysis.ratio,
      surface: "card",
    }),
    showPickAnother: duplicates > 1,
  };

  return { model, record };
}

function hudText(pick: PickResult): string {
  if (pick.kind === "none") return "Hover an image or video";
  if (pick.kind === "iframe") return "Embedded frame — right-click inside it instead";
  const kind: MediaKind = pick.kind;
  const { facts } = collectFacts(pick.element, kind);
  const label = KIND_LABELS[kind];
  if (!facts.natural) {
    return `${Math.round(facts.box.w)} ${TIMES} ${Math.round(facts.box.h)} rendered · ${label}`;
  }
  const analysis =
    facts.naturalSource === "viewBox" && facts.naturalFrac
      ? analyzeRational(facts.naturalFrac.w, facts.naturalFrac.h)
      : analyzeMeasured(facts.natural.w, facts.natural.h, facts.naturalSource);
  const ratioLabel =
    analysis.match?.kind === "near" ? `Near ${analysis.match.label}` : (analysis.ratio ?? "");
  const size = `${facts.natural.w} ${TIMES} ${facts.natural.h}`;
  const unit = facts.naturalSource === "viewBox" ? " viewBox" : "";
  return `${size}${unit} · ${ratioLabel} · ${label}`;
}

/** The focused element, descending into open shadow roots. */
function deepActiveElement(): Element | null {
  let active: Element | null = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}

function sameNatural(
  a: { w: number; h: number } | null,
  b: { w: number; h: number } | null,
): boolean {
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  return a.w === b.w && a.h === b.h;
}

function sameProbe(a: ProbeRequest | null, b: ProbeRequest | null): boolean {
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  return a.url === b.url && a.origin === b.origin && a.res === b.res;
}

function sameLayout(a: MediaFacts, b: MediaFacts): boolean {
  return a.box.w === b.box.w && a.box.h === b.box.h && a.fit === b.fit && a.dpr === b.dpr;
}

/** Creates the single inspector controller exposed on globalThis.__arcInspector. */
export function createController(): {
  run(request: LaunchRequest): { ok: boolean };
  teardown(): void;
} {
  let session: Session | null = null;

  const emitRecord = (record: InspectRecord): void => {
    if (hasChrome()) {
      void sendMessage({ type: "arc:inspected", record }).catch(() => undefined);
      return;
    }
    const params = new URLSearchParams(location.search);
    if (params.get("harness") === "1") {
      (window as typeof window & { __arcLast?: InspectRecord }).__arcLast = record;
    }
  };

  const teardown = (): void => {
    if (!session) return;
    const current = session;
    session = null;
    if (current.rafId !== null) cancelAnimationFrame(current.rafId);
    current.rafId = null;
    current.card?.destroy();
    current.abort.abort();
    current.mounted.destroy();
    const focusTarget = current.restoreFocus;
    if (focusTarget instanceof HTMLElement && focusTarget.isConnected) {
      focusTarget.focus({ preventScroll: true });
    }
  };

  const positionLockedUI = (): void => {
    if (!session || session.mode !== "locked" || !session.lock) return;
    const { element } = session.lock;
    const highlight = session.highlight;
    const card = session.card;
    if (!element.isConnected) {
      if (highlight) highlight.hidden = true;
      return;
    }
    const rect = element.getBoundingClientRect();
    if (highlight) {
      highlight.hidden = false;
      highlight.style.left = `${rect.left}px`;
      highlight.style.top = `${rect.top}px`;
      highlight.style.width = `${rect.width}px`;
      highlight.style.height = `${rect.height}px`;
    }
    if (card) {
      const cardRect = card.element.getBoundingClientRect();
      const point = placeCard(
        { x: rect.left, y: rect.top, width: rect.width, height: rect.height },
        { width: cardRect.width || 320, height: cardRect.height || 200 },
        { width: window.innerWidth, height: window.innerHeight },
      );
      card.element.style.left = `${point.x}px`;
      card.element.style.top = `${point.y}px`;
    }
  };

  /**
   * Re-reads layout and media source after a resize. If the source or intrinsic size changed
   * (for example a responsive `<picture>` / `srcset` switching candidates), replaces natural
   * facts and re-probes; otherwise updates only box, fit and DPR while keeping completed probes.
   */
  const refreshLayout = (): void => {
    if (!session?.lock) return;
    const lock = session.lock;
    if (!lock.element.isConnected) return;
    const fresh = collectFacts(lock.element, lock.kind);
    const probeChanged = !sameProbe(fresh.probe, lock.probe);
    // For backgrounds and image inputs, `collectFacts` reports natural=null until probed; ignore
    // that expected difference when the probe request itself is unchanged.
    const naturalChanged =
      fresh.facts.natural !== null &&
      (!sameNatural(fresh.facts.natural, lock.facts.natural) ||
        fresh.facts.naturalSource !== lock.facts.naturalSource);

    if (probeChanged || naturalChanged) {
      lock.facts = fresh.facts;
      lock.probe = fresh.probe;
      lock.file = null;
      lock.probeState = fresh.probe ? "pending" : "none";
      lock.probeGen = (lock.probeGen ?? 0) + 1;
      renderLocked(false);
      if (fresh.probe) refineProbe(fresh.probe);
      return;
    }

    if (sameLayout(fresh.facts, lock.facts)) return;
    lock.facts = {
      ...lock.facts,
      box: fresh.facts.box,
      fit: fresh.facts.fit,
      dpr: fresh.facts.dpr,
    };
    renderLocked(false);
  };

  const scheduleFrame = (): void => {
    if (!session || session.rafId !== null) return;
    const owner = session;
    owner.rafId = requestAnimationFrame(() => {
      owner.rafId = null;
      if (session !== owner) return;
      if (owner.mode === "picking") {
        if (owner.pointer && owner.hud) {
          if (owner.rectCacheDirty) refreshRectCache();
          const pick = pickAtPoint(owner.pointer.x, owner.pointer.y, {
            host: owner.mounted.host,
            rectCache: owner.rectCache,
          });
          owner.hud.setText(hudText(pick));
          owner.hud.moveTo(owner.pointer);
        }
      } else {
        if (owner.layoutDirty) {
          owner.layoutDirty = false;
          refreshLayout();
        }
        positionLockedUI();
      }
    });
  };

  const refreshRectCache = (): void => {
    if (!session) return;
    session.rectCache = buildRectCache(document, session.mounted.host);
    session.rectCacheDirty = false;
  };

  const refineProbe = (probe: ProbeRequest): void => {
    if (!session?.lock) return;
    const owner = session;
    const lock = session.lock;
    const gen = (lock.probeGen ?? 0) + 1;
    lock.probeGen = gen;
    lock.probeState = "pending";
    void probeNaturalSize(probe.url).then((size) => {
      if (session !== owner || owner.lock !== lock || lock.probeGen !== gen) return;
      if (size) {
        lock.file = { w: size.w, h: size.h };
        lock.probeState = "done";
        if (probe.origin === "input") {
          // An image button's file pixels are its intrinsic size.
          lock.facts = { ...lock.facts, natural: { w: size.w, h: size.h }, naturalSource: "file" };
        } else if (probe.origin === "url" || probe.origin === "image-set") {
          // A background's intrinsic CSS size is its file size divided by the candidate density.
          const res = probe.res !== null && probe.res > 0 ? probe.res : 1;
          lock.facts = {
            ...lock.facts,
            natural: { w: size.w / res, h: size.h / res },
            naturalSource: "file",
          };
        }
        // Responsive <img>: keep the browser's intrinsic size for fit; file pixels are shown.
      } else {
        lock.probeState = "failed";
      }
      renderLocked(false);
    });
  };

  function renderLocked(focus: boolean): void {
    if (!session?.lock || !session.card) return;
    const { model, record } = buildModel(session.lock);
    session.card.setModel(model);
    positionLockedUI();
    if (focus) session.card.focusFirst();
    emitRecord(record);
  }

  const toPicking = (notice: string | null): void => {
    if (!session) return;
    session.card?.destroy();
    session.card = null;
    session.lock = null;
    if (session.highlight) {
      session.highlight.remove();
      session.highlight = null;
    }
    session.mode = "picking";

    const overlay = document.createElement("div");
    overlay.className = "arc-overlay";
    overlay.tabIndex = -1;
    session.container.appendChild(overlay);
    session.overlay = overlay;

    const hud = createHud(session.container);
    hud.setText(notice ?? "Hover an image or video");
    hud.show();
    session.hud = hud;

    const signal = session.abort.signal;
    // Keep picker pointer/click interactions away from page listeners, while leaving native wheel
    // and touch scrolling intact so users can scroll to media lower on the page while picking.
    for (const type of PICKER_BLOCKED_EVENTS) {
      overlay.addEventListener(
        type,
        (event) => {
          event.stopPropagation();
          if (type !== "pointermove" && type !== "mousemove" && event.cancelable) {
            event.preventDefault();
          }
        },
        { signal },
      );
    }
    for (const type of PICKER_SCROLL_EVENTS) {
      overlay.addEventListener(
        type,
        (event) => {
          event.stopPropagation();
        },
        { passive: true, signal },
      );
    }
    overlay.addEventListener(
      "mousemove",
      (event) => {
        if (!session) return;
        session.pointer = { x: event.clientX, y: event.clientY };
        scheduleFrame();
      },
      { signal },
    );
    overlay.addEventListener(
      "click",
      (event) => {
        if (!session) return;
        // Geometry may have moved since the last rebuild (scroll, resize): rebuild first.
        if (session.rectCacheDirty) refreshRectCache();
        const pick = pickAtPoint(event.clientX, event.clientY, {
          host: session.mounted.host,
          rectCache: session.rectCache,
        });
        if (pick.kind !== "none" && pick.kind !== "iframe") {
          lockElement(pick.element, pick.kind, 1);
        }
      },
      { signal },
    );
    overlay.addEventListener("contextmenu", () => teardown(), { signal });

    refreshRectCache();
  };

  function lockElement(element: Element, kind: MediaKind, duplicates: number): void {
    if (!session) return;
    session.mode = "locked";
    if (session.overlay) {
      session.overlay.remove();
      session.overlay = null;
    }
    if (session.hud) {
      session.hud.hide();
      session.hud.element.remove();
      session.hud = null;
    }

    const collected = collectFacts(element, kind);
    const lock: LockState = {
      element,
      kind,
      duplicates,
      facts: collected.facts,
      probe: collected.probe,
      probeState: collected.probe ? "pending" : "none",
      file: null,
    };
    session.lock = lock;

    const highlight = document.createElement("div");
    highlight.className = "arc-highlight";
    session.container.appendChild(highlight);
    session.highlight = highlight;

    const card = createCard(session.container, {
      onClose: () => teardown(),
      onPickAnother: () => toPicking(null),
    });
    session.card = card;

    // Focus moves into the card exactly once, on lock; later refreshes preserve focus.
    renderLocked(true);

    if (collected.probe) {
      refineProbe(collected.probe);
    }

    // Responsive <img> candidates (<picture> / srcset) may finish loading AFTER a resize frame:
    // refresh layout, natural size and probe whenever the locked image fires `load`.
    if (kind === "image" && element instanceof HTMLImageElement) {
      const owner = session;
      element.addEventListener(
        "load",
        () => {
          if (session !== owner || owner.lock !== lock) return;
          refreshLayout();
        },
        { signal: session.abort.signal },
      );
    }

    // Video dimensions may arrive late or switch on adaptive stream resize: refresh cleanly.
    if (kind === "video" && element instanceof HTMLVideoElement) {
      const owner = session;
      const onVideoChange = () => {
        if (session !== owner || owner.lock !== lock) return;
        refreshLayout();
      };
      element.addEventListener("loadedmetadata", onVideoChange, { signal: session.abort.signal });
      element.addEventListener("resize", onVideoChange, { signal: session.abort.signal });
    }
  }

  const startSession = (): Session => {
    teardown();
    // Remember focus before anything is mounted, including focus inside open shadow roots.
    const restoreFocus = deepActiveElement();
    const mounted = mountHost();
    const abort = new AbortController();
    const container = rootContainer(mounted.root);
    const newSession: Session = {
      abort,
      mounted,
      container,
      restoreFocus,
      mode: "picking",
      overlay: null,
      hud: null,
      card: null,
      highlight: null,
      lock: null,
      rectCache: [],
      rectCacheDirty: true,
      layoutDirty: false,
      rafId: null,
      pointer: null,
    };
    session = newSession;

    const signal = abort.signal;
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          event.preventDefault();
          teardown();
        }
      },
      { capture: true, signal },
    );
    window.addEventListener("pagehide", () => teardown(), { signal });
    window.addEventListener(
      "scroll",
      () => {
        if (session !== newSession) return;
        newSession.rectCacheDirty = true;
        scheduleFrame();
      },
      { capture: true, signal },
    );
    window.addEventListener(
      "resize",
      () => {
        if (session !== newSession) return;
        newSession.rectCacheDirty = true;
        newSession.layoutDirty = true;
        scheduleFrame();
      },
      { signal },
    );

    const interval = window.setInterval(() => {
      if (session === newSession && newSession.mode === "picking") refreshRectCache();
    }, 500);
    signal.addEventListener("abort", () => window.clearInterval(interval));

    return newSession;
  };

  const run = (request: LaunchRequest): { ok: boolean } => {
    try {
      startSession();
      if (request.mode === "resolve") {
        const outcome = resolveTarget({ mediaType: request.mediaType, srcUrl: request.srcUrl });
        if (outcome.kind === "element") {
          lockElement(outcome.element, outcome.mediaKind, outcome.duplicates);
        } else {
          toPicking(outcome.notice);
        }
      } else {
        toPicking(request.notice === "frame-blocked" ? FRAME_BLOCKED_NOTICE : null);
      }
      return { ok: session !== null };
    } catch {
      teardown();
      return { ok: false };
    }
  };

  return { run, teardown };
}
