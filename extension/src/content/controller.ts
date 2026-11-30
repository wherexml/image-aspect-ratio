// Inspector state machine: idle -> picking -> locked -> idle. A single AbortController owns
// every listener and timer, and the pending animation frame is cancelled on teardown, so
// teardown leaves no extension node or listener behind. Supports live multi-language rendering
// and on-demand local media capture for transferring images into imageaspectratio.com tools.

import { analyzeMeasured, analyzeRational } from "../shared/analyze";
import { classifyFit, fitText } from "../shared/fit";
import {
  copyCss,
  copySummary,
  dimensions,
  matchText,
  naturalLine as formatNaturalLine,
  renderedText,
  sourceNote,
  TIMES,
  viewBoxLine,
} from "../shared/format";
import { getMessages, isLocalePref, loadResolvedLocale, resolveLocale } from "../shared/i18n";
import { buildLinks, type LinkSpec } from "../shared/links";
import { hasChrome, onStorageChanged, sendMessage } from "../shared/platform";
import {
  STORAGE_KEYS,
  type FitDiagnosis,
  type HandoffDimensions,
  type HandoffOpenMessage,
  type InspectRecord,
  type LaunchRequest,
  type Locale,
  type MediaFacts,
  type MediaKind,
  type NaturalSource,
  type NoticeReason,
  type RatioAnalysis,
} from "../shared/types";
import { captureElementImage, type CaptureResult } from "./capture";
import { collectFacts, type ProbeRequest } from "./collect";
import { buildRectCache, pickAtPoint, type PickResult, type RectEntry } from "./pick-at-point";
import { probeNaturalSize } from "./probe";
import { resolveTarget } from "./resolve-target";
import {
  createCard,
  type Card,
  type CardCopyItem,
  type CardFactRow,
  type CardModel,
} from "./ui/card";
import { createHud, type Hud } from "./ui/hud";
import { mountHost, rootContainer, type MountedHost } from "./ui/mount";
import { placeCard } from "./ui/place";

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
  pickingNoticeReason: NoticeReason | null;
  actionPending: boolean;
}

interface LastLockedRef {
  element: Element;
  kind: MediaKind;
  facts: MediaFacts;
  probeUrl: string | null;
  ts: number;
}

const EMPTY_ANALYSIS: RatioAnalysis = {
  ratio: null,
  decimal: null,
  megapixels: null,
  orientation: null,
  match: null,
  hint: null,
};

function naturalMessage(state: LockState, locale: Locale): string | null {
  const m = getMessages(locale);
  if (state.probeState === "pending" && state.probe !== null) return m.measuringFileSize;
  switch (state.facts.kind) {
    case "image":
      return m.imageNotLoaded;
    case "video":
      return m.videoSizeUnavailable;
    case "background":
      if (state.probe === null) return m.backgroundCssBoxOnly;
      return state.probeState === "failed" ? m.naturalSizeUnavailable : m.backgroundCssBoxOnly;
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

/** Builds the localized card view model and the stored record from a locked state. Pure. */
export function buildModel(
  state: LockState,
  now: number = Date.now(),
  locale: Locale = "en",
  actionPending: boolean = false,
): { model: CardModel; record: InspectRecord } {
  const m = getMessages(locale);
  const { facts, duplicates } = state;
  const shown = displayed(state);
  const isViewBox = shown.source === "viewBox";
  const analysis: RatioAnalysis =
    isViewBox && facts.naturalFrac
      ? analyzeRational(facts.naturalFrac.w, facts.naturalFrac.h)
      : shown.natural
        ? analyzeMeasured(shown.natural.w, shown.natural.h, shown.source, locale)
        : EMPTY_ANALYSIS;
  const fit: FitDiagnosis = classifyFit(facts);
  const localizedFitText = fitText(
    {
      state: fit.state,
      kind: facts.kind,
      fit: facts.fit,
      stretchPct: fit.stretchPct,
      visiblePct: fit.visiblePct,
      direction: fit.direction,
    },
    locale,
  );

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

  const localizedOrientation = analysis.orientation ? m.orientations[analysis.orientation] : null;
  const decimalOrientation =
    analysis.decimal && localizedOrientation
      ? `${analysis.decimal} · ${localizedOrientation}`
      : (analysis.decimal ?? localizedOrientation);

  let naturalLineText: string | null;
  if (shown.natural === null) naturalLineText = naturalMessage(state, locale);
  else if (isViewBox) {
    naturalLineText =
      facts.naturalFrac?.wText && facts.naturalFrac?.hText
        ? `${facts.naturalFrac.wText} × ${facts.naturalFrac.hText} ${m.viewBoxUnits}`
        : viewBoxLine(shown.natural.w, shown.natural.h, locale);
  } else {
    naturalLineText = formatNaturalLine(shown.natural.w, shown.natural.h, analysis.megapixels);
  }

  const naturalNote = shown.natural
    ? sourceNote(
        {
          naturalSource: shown.source,
          density: shown.density,
          estimate: shown.estimate,
        },
        locale,
      )
    : null;

  const factRows: CardFactRow[] = [];
  if (naturalLineText !== null) {
    factRows.push({
      label: m.labelOriginal,
      value: naturalLineText,
      note: naturalNote,
      mono: shown.natural !== null,
    });
  }
  factRows.push({
    label: m.labelRendered,
    value: renderedText(facts.box.w, facts.box.h, facts.dpr, locale),
    mono: true,
  });

  const matchLine = analysis.match ? matchText(analysis.match, locale) : null;
  if (matchLine !== null || analysis.hint !== null) {
    factRows.push({
      label: m.labelStandard,
      value: matchLine ?? analysis.hint ?? "",
      note: matchLine !== null ? analysis.hint : null,
    });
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

  const copyItems: CardCopyItem[] = [];
  if (rasterNatural) {
    const sizeText = dimensions(rasterNatural.w, rasterNatural.h);
    copyItems.push({
      key: "copy-size",
      label: m.copySizeLabel(sizeText),
      text: sizeText,
    });
  }
  if (analysis.ratio !== null) {
    copyItems.push({
      key: "copy-ratio",
      label: m.copyRatioLabel(analysis.ratio),
      text: analysis.ratio,
    });
    copyItems.push({
      key: "copy-css",
      label: m.copyCssLabel,
      text: copyCss(analysis.ratio),
    });
  }
  if (summary !== null) {
    copyItems.push({
      key: "copy-summary",
      label: m.copySummaryLabel,
      text: summary,
    });
  }

  const handoffDims: HandoffDimensions | null = rasterNatural
    ? { width: String(rasterNatural.w), height: String(rasterNatural.h) }
    : null;

  const links = buildLinks({
    kind: facts.kind,
    match: analysis.match,
    ratio: analysis.ratio,
    surface: "card",
    locale,
    canCarryImage: true,
    dimensions: handoffDims,
  });

  const model: CardModel = {
    kind: facts.kind,
    chipLabel: m.kinds[facts.kind],
    ratio: analysis.ratio,
    decimalOrientation,
    facts: factRows,
    fitState: fit.state,
    fitText: localizedFitText,
    fitDestructive: fit.destructive,
    duplicatesLine: duplicates > 1 ? m.duplicatesNote(duplicates) : null,
    copyItems,
    links,
    showPickAnother: duplicates > 1,
    actionPending,
    strings: {
      ariaLabel: m.cardAriaLabel,
      closeLabel: m.closeLabel,
      copyHeading: m.labelCopy,
      webHeading: links.some((item) => item.carriesImage) ? m.labelWebWithImage : m.labelWebTools,
      pickAnother: m.pickAnother,
      copied: m.copied,
      copyFailed: m.copyFailed,
      opening: m.actionOpening,
    },
  };

  return { model, record };
}

function hudText(pick: PickResult, locale: Locale): string {
  const m = getMessages(locale);
  if (pick.kind === "none") return m.hudHover;
  if (pick.kind === "iframe") return m.hudIframe;
  const kind: MediaKind = pick.kind;
  const { facts } = collectFacts(pick.element, kind);
  const label = m.kinds[kind];
  if (!facts.natural) {
    return `${Math.round(facts.box.w)} ${TIMES} ${Math.round(facts.box.h)} ${m.hudRenderedShort} · ${label}`;
  }
  const analysis =
    facts.naturalSource === "viewBox" && facts.naturalFrac
      ? analyzeRational(facts.naturalFrac.w, facts.naturalFrac.h)
      : analyzeMeasured(facts.natural.w, facts.natural.h, facts.naturalSource, locale);
  const ratioLabel =
    analysis.match?.kind === "near" ? `≈${analysis.match.label}` : (analysis.ratio ?? "");
  const size = `${facts.natural.w} ${TIMES} ${facts.natural.h}`;
  const unit = facts.naturalSource === "viewBox" ? ` ${m.hudViewBoxShort}` : "";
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
  captureLast(expectedTs?: number): Promise<CaptureResult>;
} {
  let session: Session | null = null;
  let activeLocale: Locale = resolveLocale("auto");
  let lastLocked: LastLockedRef | null = null;

  const pickingHudText = (reason: NoticeReason | null): string => {
    const m = getMessages(activeLocale);
    return reason === "frame-blocked" ? m.noticeFrameBlocked : m.hudHover;
  };

  const refreshActiveUI = (): void => {
    if (!session) return;
    if (session.mode === "locked" && session.lock) {
      renderLocked(false);
    } else if (session.mode === "picking" && session.hud) {
      session.hud.setText(pickingHudText(session.pickingNoticeReason));
    }
  };

  const syncLocaleFromStorage = (): void => {
    void loadResolvedLocale()
      .then(({ locale }) => {
        if (locale !== activeLocale) {
          activeLocale = locale;
          refreshActiveUI();
        }
      })
      .catch(() => undefined);
  };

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

  const waitForPaint = (): Promise<void> =>
    new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });

  const openWebAction = async (spec: LinkSpec): Promise<void> => {
    if (!hasChrome()) {
      window.open(spec.href, "_blank", "noopener,noreferrer");
      return;
    }
    const owner = session;
    if (!owner || owner.actionPending) return;
    owner.actionPending = true;
    if (owner.lock && owner.card) {
      const { model } = buildModel(owner.lock, Date.now(), activeLocale, true);
      owner.card.setModel(model);
    }

    let hidHost = false;
    try {
      const lock = owner.lock;
      const message: HandoffOpenMessage = {
        type: "arc:handoff-open",
        path: spec.path,
        surface: spec.surface,
        intent: spec.intent,
        ...(spec.preset ? { preset: spec.preset } : {}),
        ...(spec.dimensions ? { dimensions: spec.dimensions } : {}),
      };
      if (spec.carriesImage && lock) {
        const captured = await captureElementImage({
          element: lock.element,
          kind: lock.kind,
          facts: lock.facts,
          probeUrl: lock.probe?.url ?? null,
        });
        if (captured.ok) {
          message.image = captured.payload;
        } else if (captured.fallbackCapture) {
          message.fallbackCapture = captured.fallbackCapture;
          // Hide inspector overlay with !important (overrides host `all: initial !important`)
          // and wait for repaint so captureVisibleTab never includes our card.
          if (session === owner) {
            owner.mounted.host.style.setProperty("visibility", "hidden", "important");
            hidHost = true;
            await waitForPaint();
          }
        }
      }
      try {
        await sendMessage(message);
      } catch {
        window.open(spec.href, "_blank", "noopener,noreferrer");
      }
    } finally {
      if (hidHost && session === owner) {
        owner.mounted.host.style.removeProperty("visibility");
      }
      owner.actionPending = false;
      if (session === owner && owner.lock && owner.card) {
        const { model } = buildModel(owner.lock, Date.now(), activeLocale, false);
        owner.card.setModel(model);
        positionLockedUI();
      }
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
        { width: cardRect.width || 336, height: cardRect.height || 260 },
        { width: window.innerWidth, height: window.innerHeight },
      );
      card.element.style.left = `${point.x}px`;
      card.element.style.top = `${point.y}px`;
    }
  };

  const refreshLayout = (): void => {
    if (!session?.lock) return;
    const lock = session.lock;
    if (!lock.element.isConnected) return;
    const fresh = collectFacts(lock.element, lock.kind);
    const probeChanged = !sameProbe(fresh.probe, lock.probe);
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
          owner.hud.setText(hudText(pick, activeLocale));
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
          lock.facts = { ...lock.facts, natural: { w: size.w, h: size.h }, naturalSource: "file" };
        } else if (probe.origin === "url" || probe.origin === "image-set") {
          const res = probe.res !== null && probe.res > 0 ? probe.res : 1;
          lock.facts = {
            ...lock.facts,
            natural: { w: size.w / res, h: size.h / res },
            naturalSource: "file",
          };
        }
      } else {
        lock.probeState = "failed";
      }
      renderLocked(false);
    });
  };

  function renderLocked(focus: boolean): void {
    if (!session?.lock || !session.card) return;
    const { model, record } = buildModel(
      session.lock,
      Date.now(),
      activeLocale,
      session.actionPending,
    );
    lastLocked = {
      element: session.lock.element,
      kind: session.lock.kind,
      facts: session.lock.facts,
      probeUrl: session.lock.probe?.url ?? null,
      ts: record.ts,
    };
    session.card.setModel(model);
    positionLockedUI();
    if (focus) session.card.focusFirst();
    emitRecord(record);
  }

  const toPicking = (noticeReason: NoticeReason | null): void => {
    if (!session) return;
    session.card?.destroy();
    session.card = null;
    session.lock = null;
    session.pickingNoticeReason = noticeReason;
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
    hud.setText(pickingHudText(noticeReason));
    hud.show();
    session.hud = hud;

    const signal = session.abort.signal;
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
    session.pickingNoticeReason = null;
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
      onOpenAction: (spec) => openWebAction(spec),
    });
    session.card = card;

    renderLocked(true);

    if (collected.probe) {
      refineProbe(collected.probe);
    }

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
      pickingNoticeReason: null,
      actionPending: false,
    };
    session = newSession;

    const signal = abort.signal;
    const unsubStorage = onStorageChanged((changes, areaName) => {
      if (areaName !== "local") return;
      const change = changes[STORAGE_KEYS.lang];
      if (!change) return;
      const nextPref = isLocalePref(change.newValue) ? change.newValue : "auto";
      activeLocale = resolveLocale(nextPref);
      refreshActiveUI();
    });
    signal.addEventListener("abort", unsubStorage);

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
    window.addEventListener(
      "pagehide",
      () => {
        lastLocked = null;
        teardown();
      },
      { signal },
    );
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
      syncLocaleFromStorage();
      if (request.mode === "resolve") {
        const outcome = resolveTarget({ mediaType: request.mediaType, srcUrl: request.srcUrl });
        if (outcome.kind === "element") {
          lockElement(outcome.element, outcome.mediaKind, outcome.duplicates);
        } else {
          toPicking(null);
        }
      } else {
        toPicking(request.notice === "frame-blocked" ? "frame-blocked" : null);
      }
      return { ok: session !== null };
    } catch {
      teardown();
      return { ok: false };
    }
  };

  const captureLast = async (expectedTs?: number): Promise<CaptureResult> => {
    if (!lastLocked || !lastLocked.element.isConnected) {
      return { ok: false, fallbackCapture: null };
    }
    if (expectedTs !== undefined && lastLocked.ts !== expectedTs) {
      return { ok: false, fallbackCapture: null };
    }
    const result = await captureElementImage(lastLocked);
    if (!result.ok && result.fallbackCapture && session) {
      // Remove the floating card before the service worker captures the visible tab.
      teardown();
      await waitForPaint();
    }
    return result;
  };

  return { run, teardown, captureLast };
}
