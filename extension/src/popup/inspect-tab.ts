// Inspect tab: primary "Pick media on this page" button with live shortcut, a 3-step usage
// guide when empty, a launch-failure notice shown once for the matching tab, and the structured
// last-inspected card rebuilt from InspectRecord in the user's chosen language.

import { analyzeMeasured, analyzeRational, decimalToFrac } from "../shared/analyze";
import { fitText } from "../shared/fit";
import {
  copyCss,
  copyRatio,
  copySize,
  copySummary,
  matchText,
  naturalLine as formatNaturalLine,
  renderedText,
  sourceNote,
  viewBoxLine,
} from "../shared/format";
import { failureNoticeText, getMessages } from "../shared/i18n";
import { launch } from "../shared/launch";
import { buildLinks, type LinkSpec } from "../shared/links";
import { isMatchingNotice } from "../shared/notice";
import {
  activeTab,
  commandShortcut,
  hasChrome,
  isPrivateContext,
  sendMessage,
  sessionStore,
} from "../shared/platform";
import {
  noticeKeyForTab,
  scopedKey,
  STORAGE_KEYS,
  type FitState,
  type HandoffDimensions,
  type HandoffFromPopupMessage,
  type InspectRecord,
  type LastInspectedMeta,
  type LaunchFailReason,
  type Locale,
  type RatioAnalysis,
} from "../shared/types";
import { transferableSize } from "./calc-state";
import { button, clear, copyText, el } from "./dom";

/** English fallback map kept exported for compatibility with existing tests. */
export const FAILURE_NOTICES: Record<LaunchFailReason, string> = {
  restricted: failureNoticeText("restricted", "en"),
  "no-tab": failureNoticeText("no-tab", "en"),
  error: failureNoticeText("error", "en"),
};

export interface InspectTabDeps {
  onUseInCalculator(record: InspectRecord): void;
  onOpenAction?(spec: LinkSpec): Promise<void>;
}

function analysisFor(record: InspectRecord, locale: Locale): RatioAnalysis {
  if (
    record.naturalSource === "viewBox" &&
    record.naturalWText !== undefined &&
    record.naturalHText !== undefined
  ) {
    const wf = decimalToFrac(record.naturalWText);
    const hf = decimalToFrac(record.naturalHText);
    if (wf !== null && hf !== null && wf.n > 0n && hf.n > 0n) {
      return analyzeRational(wf, hf);
    }
  }
  if (record.naturalW !== null && record.naturalH !== null) {
    return analyzeMeasured(record.naturalW, record.naturalH, record.naturalSource, locale);
  }
  return {
    ratio: null,
    decimal: null,
    megapixels: null,
    orientation: null,
    match: null,
    hint: null,
  };
}

/** Raster natural size, or null for a missing size or SVG viewBox units. */
function rasterSize(record: InspectRecord): { w: number; h: number } | null {
  if (record.naturalW === null || record.naturalH === null) return null;
  if (record.naturalSource === "viewBox") return null;
  return { w: record.naturalW, h: record.naturalH };
}

function naturalMessage(record: InspectRecord, locale: Locale): string | null {
  const m = getMessages(locale);
  switch (record.kind) {
    case "image":
      return m.imageNotLoaded;
    case "video":
      return m.videoSizeUnavailable;
    case "background":
      return m.naturalSizeUnavailable;
    default:
      return null;
  }
}

function fitPrefix(state: FitState): string {
  if (state === "stretched") return "\u26A0 ";
  if (state === "exact" || state === "unscaled") return "\u2713 ";
  return "";
}

function defaultOpenAction(spec: LinkSpec, expectedTs?: number): Promise<void> {
  if (!hasChrome()) {
    window.open(spec.href, "_blank", "noopener,noreferrer");
    return Promise.resolve();
  }
  const msg: HandoffFromPopupMessage = {
    type: "arc:handoff-from-popup",
    path: spec.path,
    intent: spec.intent,
    wantsImage: spec.carriesImage,
    ...(expectedTs !== undefined ? { expectedTs } : {}),
    ...(spec.preset ? { preset: spec.preset } : {}),
    ...(spec.dimensions ? { dimensions: spec.dimensions } : {}),
  };
  return sendMessage(msg)
    .then(() => {
      window.close();
    })
    .catch(() => {
      window.open(spec.href, "_blank", "noopener,noreferrer");
    });
}

function copySection(
  record: InspectRecord,
  analysis: RatioAnalysis,
  locale: Locale,
): HTMLElement | null {
  const m = getMessages(locale);
  const feedback = { copied: m.copied, copyFailed: m.copyFailed };
  const row = el("div", { className: "row" });
  const raster = rasterSize(record);

  if (raster) {
    const raw = copySize(raster.w, raster.h);
    const label = m.copySizeLabel(raw);
    const node = button(label, "btn-copy");
    node.title = raw;
    node.addEventListener("click", () => void copyText(raw, node, label, feedback));
    row.appendChild(node);
  }
  if (analysis.ratio !== null) {
    const raw = copyRatio(analysis.ratio);
    const label = m.copyRatioLabel(raw);
    const node = button(label, "btn-copy");
    node.title = raw;
    node.addEventListener("click", () => void copyText(raw, node, label, feedback));
    row.appendChild(node);

    const cssText = copyCss(analysis.ratio);
    const cssNode = button(m.copyCssLabel, "btn-copy");
    cssNode.title = cssText;
    cssNode.addEventListener(
      "click",
      () => void copyText(cssText, cssNode, m.copyCssLabel, feedback),
    );
    row.appendChild(cssNode);
  }
  if (
    raster &&
    analysis.ratio !== null &&
    analysis.decimal !== null &&
    analysis.megapixels !== null
  ) {
    const summaryText = copySummary({
      w: raster.w,
      h: raster.h,
      ratio: analysis.ratio,
      decimal: analysis.decimal,
      megapixels: analysis.megapixels,
    });
    const node = button(m.copySummaryLabel, "btn-copy");
    node.title = summaryText;
    node.addEventListener(
      "click",
      () => void copyText(summaryText, node, m.copySummaryLabel, feedback),
    );
    row.appendChild(node);
  }
  if (row.childElementCount === 0) return null;

  const wrap = el("div", { className: "section-block" });
  wrap.append(el("p", { className: "section-title", text: m.labelCopy }), row);
  return wrap;
}

/** Builds the localized structured card for a stored record. Exported for tests. */
export function renderCard(
  record: InspectRecord,
  deps: InspectTabDeps,
  locale: Locale = "en",
  canCarryImage: boolean = false,
): HTMLElement {
  const m = getMessages(locale);
  const analysis = analysisFor(record, locale);
  const card = el("div", { className: "card" });

  card.appendChild(el("span", { className: "chip", text: m.kinds[record.kind] }));

  if (analysis.ratio !== null || analysis.decimal !== null || analysis.orientation !== null) {
    const hero = el("div", { className: "hero" });
    if (analysis.ratio !== null) {
      hero.appendChild(el("p", { className: "ratio-big mono", text: analysis.ratio }));
    }
    const localizedOrient = analysis.orientation ? m.orientations[analysis.orientation] : null;
    const parts = [analysis.decimal, localizedOrient].filter((v): v is string => v !== null);
    if (parts.length > 0) {
      hero.appendChild(el("p", { className: "hero-sub mono", text: parts.join(" · ") }));
    }
    card.appendChild(hero);
  }

  const facts = el("div", { className: "facts" });
  const addFact = (label: string, value: string, note?: string | null, mono?: boolean): void => {
    const row = el("div", { className: "fact-row" });
    row.appendChild(el("span", { className: "fact-label", text: label }));
    const valWrap = el("div", { className: "fact-val-wrap" });
    valWrap.appendChild(
      el("span", { className: mono ? "fact-val mono" : "fact-val", text: value }),
    );
    if (note) valWrap.appendChild(el("span", { className: "fact-note", text: note }));
    row.appendChild(valWrap);
    facts.appendChild(row);
  };

  if (record.naturalW !== null && record.naturalH !== null) {
    const text =
      record.naturalSource === "viewBox"
        ? record.naturalWText && record.naturalHText
          ? `${record.naturalWText} × ${record.naturalHText} ${m.viewBoxUnits}`
          : viewBoxLine(record.naturalW, record.naturalH, locale)
        : formatNaturalLine(record.naturalW, record.naturalH, analysis.megapixels);
    addFact(m.labelOriginal, text, sourceNote(record, locale), true);
  } else {
    const message = naturalMessage(record, locale);
    if (message !== null) addFact(m.labelOriginal, message);
  }

  addFact(
    m.labelRendered,
    renderedText(record.renderedW, record.renderedH, record.dpr, locale),
    null,
    true,
  );

  const matched = analysis.match ? matchText(analysis.match, locale) : null;
  if (matched !== null || analysis.hint !== null) {
    addFact(m.labelStandard, matched ?? analysis.hint ?? "", matched ? analysis.hint : null);
  }
  card.appendChild(facts);

  const fit = el("p", {
    className: "fit",
    text: `${fitPrefix(record.fitState)}${fitText(
      {
        state: record.fitState,
        kind: record.kind,
        fit: record.fit,
        stretchPct: record.stretchPct,
        visiblePct: record.visiblePct,
        direction: record.direction,
      },
      locale,
    )}`,
  });
  fit.setAttribute("data-destructive", record.fitState === "stretched" ? "true" : "false");
  fit.setAttribute("data-state", record.fitState);
  card.appendChild(fit);

  const copies = copySection(record, analysis, locale);
  if (copies) card.appendChild(copies);

  if (transferableSize(record) !== null) {
    const useButton = button(m.useInCalculator, "btn-outline");
    useButton.addEventListener("click", () => deps.onUseInCalculator(record));
    card.appendChild(useButton);
  }

  const raster = rasterSize(record);
  const dims: HandoffDimensions | null = raster
    ? { width: String(raster.w), height: String(raster.h) }
    : null;
  const openAction = deps.onOpenAction ?? ((spec: LinkSpec) => defaultOpenAction(spec, record.ts));

  const links = buildLinks({
    kind: record.kind,
    match: analysis.match,
    ratio: analysis.ratio,
    surface: "popup",
    locale,
    canCarryImage,
    dimensions: dims,
  });
  if (links.length > 0) {
    const webWrap = el("div", { className: "section-block" });
    webWrap.appendChild(
      el("p", {
        className: "section-title",
        text: links.some((item) => item.carriesImage) ? m.labelWebWithImage : m.labelWebTools,
      }),
    );
    const list = el("div", { className: "links" });
    for (const spec of links) {
      const cls = spec.primary ? "action-btn action-btn-primary" : "action-btn";
      if (spec.carriesImage || spec.carriesDims) {
        const btn = el("button", { className: cls });
        btn.type = "button";
        const labelSpan = el("span", { text: spec.label });
        btn.append(labelSpan, el("span", { className: "arrow", text: "\u2197" }));
        btn.addEventListener("click", () => {
          if (btn.disabled) return;
          btn.disabled = true;
          labelSpan.textContent = m.actionOpening;
          void openAction(spec).finally(() => {
            btn.disabled = false;
            labelSpan.textContent = spec.label;
          });
        });
        list.appendChild(btn);
      } else {
        const anchor = el("a", { className: cls });
        anchor.href = spec.href;
        anchor.target = spec.target;
        anchor.rel = spec.rel;
        anchor.append(
          el("span", { text: spec.label }),
          el("span", { className: "arrow", text: "\u2197" }),
        );
        list.appendChild(anchor);
      }
    }
    webWrap.appendChild(list);
    card.appendChild(webWrap);
  }

  return card;
}

function emptyState(locale: Locale): HTMLElement {
  const m = getMessages(locale);
  const guide = el("div", { className: "guide-card" });
  guide.appendChild(el("p", { className: "guide-title", text: m.howToTitle }));
  const list = el("ol", { className: "guide-list" });
  for (const step of [m.howToStep1, m.howToStep2, m.howToStep3]) {
    list.appendChild(el("li", { text: step }));
  }
  guide.appendChild(list);
  return guide;
}

export interface InspectTab {
  element: HTMLElement;
  refresh(): Promise<void>;
  setLocale(locale: Locale): void;
}

/** Builds the Inspect tab panel. */
export function createInspectTab(deps: InspectTabDeps, initialLocale: Locale = "en"): InspectTab {
  let locale: Locale = initialLocale;
  let lastRecord: InspectRecord | undefined;
  let canCarryFromActiveTab = false;
  let lastNoticeReason: LaunchFailReason | null = null;

  const element = el("section", { className: "panel" });
  element.id = "panel-inspect";
  element.setAttribute("role", "tabpanel");
  element.setAttribute("aria-label", getMessages(locale).tabInspect);

  const pick = el("button", { className: "btn-brand" });
  pick.type = "button";
  const pickLabel = el("span", { text: getMessages(locale).pickButton });
  const shortcut = el("span", { className: "shortcut mono" });
  pick.append(pickLabel, shortcut);

  const noticeHost = el("div");
  const body = el("div", { className: "panel" });

  element.append(pick, noticeHost, body);

  const renderNotice = (): void => {
    clear(noticeHost);
    if (lastNoticeReason !== null) {
      noticeHost.appendChild(
        el("p", { className: "notice", text: failureNoticeText(lastNoticeReason, locale) }),
      );
    }
  };

  const renderBody = (): void => {
    body.replaceChildren(
      lastRecord ? renderCard(lastRecord, deps, locale, canCarryFromActiveTab) : emptyState(locale),
    );
  };

  const setLocale = (next: Locale): void => {
    locale = next;
    const m = getMessages(locale);
    element.setAttribute("aria-label", m.tabInspect);
    pickLabel.textContent = m.pickButton;
    renderNotice();
    renderBody();
  };

  pick.addEventListener("click", () => {
    void (async () => {
      pick.disabled = true;
      try {
        const tab = await activeTab();
        const result = await launch(tab?.id, 0, { mode: "pick" });
        if (result.ok) {
          window.close();
        } else {
          lastNoticeReason = result.reason;
          renderNotice();
        }
      } catch {
        lastNoticeReason = "error";
        renderNotice();
      } finally {
        pick.disabled = false;
      }
    })();
  });

  let refreshSeq = 0;

  const refresh = async (): Promise<void> => {
    const seq = ++refreshSeq;
    const privateContext = isPrivateContext();
    const [binding, tab, record, meta] = await Promise.all([
      commandShortcut("pick-media").catch(() => null),
      activeTab().catch(() => undefined),
      sessionStore
        .get<InspectRecord>(scopedKey(STORAGE_KEYS.lastInspected, privateContext))
        .catch(() => undefined),
      sessionStore
        .get<LastInspectedMeta>(scopedKey(STORAGE_KEYS.lastInspectedMeta, privateContext))
        .catch(() => undefined),
    ]);

    let noticeReason: LaunchFailReason | null = null;
    if (tab?.id !== undefined) {
      const tabNoticeKey = noticeKeyForTab(tab.id, privateContext);
      const notice = await sessionStore.get<unknown>(tabNoticeKey).catch(() => undefined);
      if (notice !== undefined) {
        const now = Date.now();
        const expires = (notice as { expires?: unknown } | null)?.expires;
        if (isMatchingNotice(notice, tab.id, now)) {
          noticeReason = (notice as { reason: LaunchFailReason }).reason;
          if (seq === refreshSeq) {
            await sessionStore.remove(tabNoticeKey).catch(() => undefined);
          }
        } else if (typeof expires !== "number" || expires <= now) {
          await sessionStore.remove(tabNoticeKey).catch(() => undefined);
        }
      }
    }

    if (seq !== refreshSeq) return;

    shortcut.textContent = binding ?? "";
    lastNoticeReason = noticeReason;
    lastRecord = record;
    canCarryFromActiveTab = Boolean(
      record && tab?.id !== undefined && meta && meta.tabId === tab.id && meta.ts === record.ts,
    );
    renderNotice();
    renderBody();
  };

  return { element, refresh, setLocale };
}
