// Inspect tab (spec §4.2): a primary "Pick media on this page" button with the live shortcut, a
// launch-failure notice shown once for the matching tab, and the last inspected card (or an empty
// state) rebuilt from the stored InspectRecord of this browsing context (normal or private).
// Everything is recomputed from numbers and enums; no page-derived strings.

import { analyzeMeasured, analyzeRational, decimalToFrac } from "../shared/analyze";
import { fitText } from "../shared/fit";
import {
  copyCss,
  copyRatio,
  copySize,
  copySummary,
  naturalLine as formatNaturalLine,
  renderedText,
  sourceNote,
  viewBoxLine,
} from "../shared/format";
import { launch } from "../shared/launch";
import { buildLinks } from "../shared/links";
import { isMatchingNotice } from "../shared/notice";
import { activeTab, commandShortcut, isPrivateContext, sessionStore } from "../shared/platform";
import {
  noticeKeyForTab,
  scopedKey,
  STORAGE_KEYS,
  type InspectRecord,
  type LaunchFailReason,
  type MediaKind,
  type RatioAnalysis,
} from "../shared/types";
import { transferableSize } from "./calc-state";
import { button, clear, copyText, el } from "./dom";

const KIND_LABELS: Record<MediaKind, string> = {
  image: "Image",
  video: "Video",
  canvas: "Canvas",
  svg: "SVG",
  background: "Background",
};

/** User-facing text for each launch failure. */
export const FAILURE_NOTICES: Record<LaunchFailReason, string> = {
  restricted: "This page can't be inspected. Open a regular web page and try again.",
  "no-tab": "There is no active tab to inspect.",
  error: "The inspector couldn't start on this page. Reload the page and try again.",
};

export interface InspectTabDeps {
  onUseInCalculator(record: InspectRecord): void;
}

function analysisFor(record: InspectRecord): RatioAnalysis {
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
    return analyzeMeasured(record.naturalW, record.naturalH, record.naturalSource);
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

function naturalMessage(record: InspectRecord): string | null {
  switch (record.kind) {
    case "image":
      return "Image not loaded";
    case "video":
      return "Video size not available yet";
    case "background":
      return "Natural size unavailable";
    default:
      return null;
  }
}

function copyRow(record: InspectRecord, analysis: RatioAnalysis): HTMLElement | null {
  const row = el("div", { className: "row" });
  const raster = rasterSize(record);
  if (raster) {
    const label = copySize(raster.w, raster.h);
    const node = button(label, "btn-copy");
    node.addEventListener("click", () => void copyText(label, node, label));
    row.appendChild(node);
  }
  if (analysis.ratio !== null) {
    const label = copyRatio(analysis.ratio);
    const node = button(label, "btn-copy");
    node.addEventListener("click", () => void copyText(label, node, label));
    row.appendChild(node);

    const cssNode = button("CSS", "btn-copy");
    const cssText = copyCss(analysis.ratio);
    cssNode.addEventListener("click", () => void copyText(cssText, cssNode, "CSS"));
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
    const node = button("Summary", "btn-copy");
    node.addEventListener("click", () => void copyText(summaryText, node, "Summary"));
    row.appendChild(node);
  }
  return row.childElementCount > 0 ? row : null;
}

/** Builds the card for a stored record. Exported for tests. */
export function renderCard(record: InspectRecord, deps: InspectTabDeps): HTMLElement {
  const analysis = analysisFor(record);
  const card = el("div", { className: "card" });

  card.appendChild(el("span", { className: "chip", text: KIND_LABELS[record.kind] }));

  if (analysis.ratio !== null) {
    card.appendChild(el("p", { className: "ratio-big mono", text: analysis.ratio }));
  }
  if (analysis.decimal !== null || analysis.orientation !== null) {
    const parts = [analysis.decimal, analysis.orientation].filter((v): v is string => v !== null);
    card.appendChild(el("p", { className: "line mono", text: parts.join(" · ") }));
  }

  if (record.naturalW !== null && record.naturalH !== null) {
    const text =
      record.naturalSource === "viewBox"
        ? record.naturalWText && record.naturalHText
          ? `${record.naturalWText} × ${record.naturalHText} viewBox units`
          : viewBoxLine(record.naturalW, record.naturalH)
        : formatNaturalLine(record.naturalW, record.naturalH, analysis.megapixels);
    card.appendChild(el("p", { className: "line mono", text }));
    const note = sourceNote(record);
    if (note !== null) card.appendChild(el("p", { className: "line muted", text: note }));
  } else {
    const message = naturalMessage(record);
    if (message !== null) card.appendChild(el("p", { className: "line muted", text: message }));
  }

  card.appendChild(
    el("p", {
      className: "line muted",
      text: renderedText(record.renderedW, record.renderedH, record.dpr),
    }),
  );

  if (analysis.match !== null) {
    const matchText =
      analysis.match.kind === "exact"
        ? `Exact ${analysis.match.label}`
        : `Near ${analysis.match.label} · ${analysis.match.adjustment}`;
    card.appendChild(el("p", { className: "line", text: matchText }));
  }

  if (analysis.hint !== null) {
    card.appendChild(el("p", { className: "line muted", text: analysis.hint }));
  }

  const fit = el("p", {
    className: "line fit",
    text: fitText({
      state: record.fitState,
      kind: record.kind,
      fit: record.fit,
      stretchPct: record.stretchPct,
      visiblePct: record.visiblePct,
      direction: record.direction,
    }),
  });
  fit.setAttribute("data-destructive", record.fitState === "stretched" ? "true" : "false");
  card.appendChild(fit);

  const copies = copyRow(record, analysis);
  if (copies) card.appendChild(copies);

  // Offered only when both dimensions can actually be used by the calculator.
  if (transferableSize(record) !== null) {
    const useButton = button("Use in calculator", "btn-outline");
    useButton.addEventListener("click", () => deps.onUseInCalculator(record));
    card.appendChild(useButton);
  }

  const links = buildLinks({
    kind: record.kind,
    match: analysis.match,
    ratio: analysis.ratio,
    surface: "popup",
  });
  if (links.length > 0) {
    const list = el("div", { className: "links" });
    for (const spec of links) {
      const anchor = el("a", { text: spec.label });
      anchor.href = spec.href;
      anchor.target = spec.target;
      anchor.rel = spec.rel;
      list.appendChild(anchor);
    }
    card.appendChild(list);
  }

  return card;
}

function emptyState(): HTMLElement {
  return el("p", {
    className: "line muted",
    text: "Nothing checked yet. Pick an image or video, or right-click one and choose Check aspect ratio.",
  });
}

export interface InspectTab {
  element: HTMLElement;
  refresh(): Promise<void>;
}

/** Builds the Inspect tab panel. */
export function createInspectTab(deps: InspectTabDeps): InspectTab {
  const element = el("section", { className: "panel" });
  element.id = "panel-inspect";
  element.setAttribute("role", "tabpanel");
  element.setAttribute("aria-label", "Inspect");

  const pick = el("button", { className: "btn-brand" });
  pick.type = "button";
  pick.appendChild(el("span", { text: "Pick media on this page" }));
  const shortcut = el("span", { className: "shortcut mono" });
  pick.appendChild(shortcut);

  const noticeHost = el("div");
  const body = el("div", { className: "panel" });

  element.append(pick, noticeHost, body);

  const showNotice = (text: string): void => {
    clear(noticeHost);
    noticeHost.appendChild(el("p", { className: "notice", text }));
  };

  pick.addEventListener("click", () => {
    void (async () => {
      pick.disabled = true;
      try {
        const tab = await activeTab();
        const result = await launch(tab?.id, 0, { mode: "pick" });
        // Close only after the inspector acknowledged a successful start.
        if (result.ok) {
          window.close();
        } else {
          showNotice(FAILURE_NOTICES[result.reason]);
        }
      } catch {
        showNotice(FAILURE_NOTICES.error);
      } finally {
        pick.disabled = false;
      }
    })();
  });

  let refreshSeq = 0;

  const refresh = async (): Promise<void> => {
    const seq = ++refreshSeq;
    const privateContext = isPrivateContext();
    const [binding, tab, record] = await Promise.all([
      commandShortcut("pick-media").catch(() => null),
      activeTab().catch(() => undefined),
      sessionStore
        .get<InspectRecord>(scopedKey(STORAGE_KEYS.lastInspected, privateContext))
        .catch(() => undefined),
    ]);

    let noticeText: string | null = null;
    if (tab?.id !== undefined) {
      const tabNoticeKey = noticeKeyForTab(tab.id, privateContext);
      const notice = await sessionStore.get<unknown>(tabNoticeKey).catch(() => undefined);
      if (notice !== undefined) {
        const now = Date.now();
        const expires = (notice as { expires?: unknown } | null)?.expires;
        if (isMatchingNotice(notice, tab.id, now)) {
          const reason = (notice as { reason: LaunchFailReason }).reason;
          noticeText = FAILURE_NOTICES[reason];
          if (seq === refreshSeq) {
            await sessionStore.remove(tabNoticeKey).catch(() => undefined);
          }
        } else if (typeof expires !== "number" || expires <= now) {
          await sessionStore.remove(tabNoticeKey).catch(() => undefined);
        }
      }
    }

    // Discard stale completions before mutating any DOM so rapid tab switches never duplicate.
    if (seq !== refreshSeq) return;

    shortcut.textContent = binding ?? "";
    if (noticeText !== null) {
      showNotice(noticeText);
    } else {
      clear(noticeHost);
    }
    body.replaceChildren(record ? renderCard(record, deps) : emptyState());
  };

  return { element, refresh };
}
