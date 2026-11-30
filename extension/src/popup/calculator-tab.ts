// Calculator tab: original size with swap and parsePositive validation, exact ratio/decimal/MP/
// match readout, target ratio chips, Set width / Set height segmented control with exact-or-
// rounded solved side, labeled copy row, and "Use last inspected", localized across all 8 locales.

import { analyzeNatural } from "../shared/analyze";
import { copyCss, copySize, copySummary, matchText } from "../shared/format";
import { getMessages, translateParseError } from "../shared/i18n";
import { isPrivateContext, sessionStore } from "../shared/platform";
import {
  approxNumber,
  frac,
  isInteger,
  parsePositive,
  solve,
  toDecimal,
  type Frac,
} from "../../../src/lib/ratio";
import {
  scopedKey,
  STORAGE_KEYS,
  type CalcState,
  type InspectRecord,
  type Locale,
  type RatioAnalysis,
} from "../shared/types";
import {
  calcLocation,
  CHIPS,
  DEFAULT_STATE,
  needsSanitizePersist,
  sanitizeCalcState,
  transferableSize,
} from "./calc-state";
import { button, clear, copyText, el } from "./dom";

interface FieldParts {
  wrap: HTMLDivElement;
  input: HTMLInputElement;
  error: HTMLElement;
  label: HTMLLabelElement;
}

export interface CalculatorTab {
  element: HTMLElement;
  refresh(): Promise<void>;
  setFromRecord(record: InspectRecord): void;
  setLocale(locale: Locale): void;
}

/** Builds the Calculator tab panel. */
export function createCalculatorTab(initialLocale: Locale = "en"): CalculatorTab {
  let locale: Locale = initialLocale;
  const state: CalcState = { ...DEFAULT_STATE };
  let lastRecord: InspectRecord | null = null;
  let loaded = false;

  const element = el("section", { className: "panel" });
  element.id = "panel-calculator";
  element.setAttribute("role", "tabpanel");
  element.setAttribute("aria-label", getMessages(locale).tabCalculator);

  const origHeading = el("p", {
    className: "section-title",
    text: getMessages(locale).calcOriginalSize,
  });
  element.appendChild(origHeading);

  const field = (id: string, label: string): FieldParts => {
    const input = el("input", { attrs: { inputmode: "decimal", type: "text" } });
    input.id = `calc-${id}`;
    const error = el("p", { className: "error" });
    error.id = `calc-${id}-error`;
    input.setAttribute("aria-describedby", error.id);
    const labelNode = el("label", { text: label });
    labelNode.htmlFor = input.id;
    const wrap = el("div", { className: "field" });
    wrap.append(labelNode, input, error);
    return { wrap, input, error, label: labelNode };
  };

  const widthParts = field("width", getMessages(locale).calcWidth);
  const heightParts = field("height", getMessages(locale).calcHeight);
  const widthInput = widthParts.input;
  const heightInput = heightParts.input;
  const widthError = widthParts.error;
  const heightError = heightParts.error;

  const swap = button("\u21C4", "swap");
  swap.setAttribute("aria-label", getMessages(locale).calcSwapAria);

  const sizeRow = el("div", { className: "size-row" });
  sizeRow.append(widthParts.wrap, swap, heightParts.wrap);
  element.appendChild(sizeRow);

  const resultLine = el("div", { className: "calc-summary" });
  element.appendChild(resultLine);

  const targetHeading = el("p", {
    className: "section-title",
    text: getMessages(locale).calcTargetRatio,
  });
  element.appendChild(targetHeading);
  const chipsHost = el("div", { className: "chips" });
  const chipButtons = new Map<string, HTMLButtonElement>();
  for (const chip of CHIPS) {
    const label = chip.id === "same" ? getMessages(locale).calcSameRatio : chip.label;
    const node = button(label, "pill");
    node.setAttribute("aria-pressed", "false");
    node.addEventListener("click", () => {
      state.target = chip.id;
      persist();
      render();
    });
    chipButtons.set(chip.id, node);
    chipsHost.appendChild(node);
  }
  element.appendChild(chipsHost);

  const newHeading = el("p", { className: "section-title", text: getMessages(locale).calcNewSize });
  element.appendChild(newHeading);
  const segmented = el("div", { className: "segmented" });
  const setWidthSeg = button(getMessages(locale).calcSetWidth, "seg");
  const setHeightSeg = button(getMessages(locale).calcSetHeight, "seg");
  setWidthSeg.addEventListener("click", () => {
    state.setSide = "width";
    persist();
    render();
  });
  setHeightSeg.addEventListener("click", () => {
    state.setSide = "height";
    persist();
    render();
  });
  segmented.append(setWidthSeg, setHeightSeg);
  element.appendChild(segmented);

  const newParts = field("new", getMessages(locale).calcSetWidth);
  const newInput = newParts.input;
  const newError = newParts.error;
  const newLabel = newParts.label;
  element.appendChild(newParts.wrap);

  const newResult = el("p", { className: "line mono calc-solved" });
  element.appendChild(newResult);

  const copySectionWrap = el("div", { className: "section-block" });
  const copyHeading = el("p", { className: "section-title", text: getMessages(locale).labelCopy });
  const copyHost = el("div", { className: "row" });
  copySectionWrap.append(copyHeading, copyHost);
  element.appendChild(copySectionWrap);

  const useLast = button(getMessages(locale).useLastInspected, "btn-text");
  useLast.hidden = true;
  useLast.addEventListener("click", () => {
    if (lastRecord) setFromRecord(lastRecord);
  });
  element.appendChild(useLast);

  function persist(): void {
    state.width = widthInput.value;
    state.height = heightInput.value;
    state.newValue = newInput.value;
    const { store, key } = calcLocation(isPrivateContext());
    void store.set(key, sanitizeCalcState(state)).catch(() => undefined);
  }

  function showError(input: HTMLInputElement, errorNode: HTMLElement, message: string): void {
    errorNode.textContent = message;
    if (message === "") input.removeAttribute("aria-invalid");
    else input.setAttribute("aria-invalid", "true");
  }

  function readField(input: HTMLInputElement, errorNode: HTMLElement): Frac | null {
    const value = input.value.trim();
    if (value === "") {
      showError(input, errorNode, "");
      return null;
    }
    const parsed = parsePositive(input.value);
    const errMsg = parsed.ok ? "" : translateParseError(parsed.error, getMessages(locale));
    showError(input, errorNode, errMsg);
    return parsed.ok ? parsed.value : null;
  }

  function targetRatio(width: Frac | null, height: Frac | null): [Frac, Frac] | null {
    if (state.target === "same") {
      return width && height ? [width, height] : null;
    }
    const chip = CHIPS.find((candidate) => candidate.id === state.target);
    if (chip?.n !== undefined && chip.d !== undefined) return [frac(chip.n), frac(chip.d)];
    return null;
  }

  function renderResultLine(analysis: RatioAnalysis | null): void {
    clear(resultLine);
    resultLine.hidden = analysis === null;
    if (!analysis) return;
    const m = getMessages(locale);
    if (analysis.ratio !== null) {
      resultLine.appendChild(el("p", { className: "ratio-big mono", text: analysis.ratio }));
    }
    const localizedOrient = analysis.orientation ? m.orientations[analysis.orientation] : null;
    const parts = [analysis.decimal, localizedOrient].filter(
      (value): value is string => value !== null,
    );
    if (parts.length > 0) {
      resultLine.appendChild(el("p", { className: "line mono", text: parts.join(" · ") }));
    }
    if (analysis.megapixels !== null) {
      resultLine.appendChild(
        el("p", { className: "line muted", text: `${analysis.megapixels} MP` }),
      );
    }
    if (analysis.match !== null) {
      resultLine.appendChild(
        el("p", { className: "line", text: matchText(analysis.match, locale) }),
      );
    }
  }

  function renderNewSize(width: Frac | null, height: Frac | null): void {
    const m = getMessages(locale);
    newResult.textContent = "";
    const ratio = targetRatio(width, height);
    const parsed = readField(newInput, newError);
    if (!ratio || parsed === null) return;
    const solveFor = state.setSide === "width" ? "height" : "width";
    const solved = solve(ratio[0], ratio[1], parsed, solveFor);
    const sideLabel = solveFor === "height" ? m.calcHeight : m.calcWidth;
    if (isInteger(solved)) {
      newResult.textContent = m.calcResultInteger(sideLabel, String(solved.n));
    } else {
      const rounded = (2n * solved.n + solved.d) / (2n * solved.d);
      const dec = toDecimal(solved, 6);
      const fracPart =
        dec.nonRepeat + (dec.repeat ? `(${dec.repeat})` : "") + (dec.truncated ? "…" : "");
      const exactText = fracPart ? `${dec.int}.${fracPart}` : dec.int;
      newResult.textContent = m.calcResultRounded(sideLabel, String(rounded), exactText);
    }
  }

  function renderCopyRow(
    analysis: RatioAnalysis | null,
    width: Frac | null,
    height: Frac | null,
  ): void {
    clear(copyHost);
    copySectionWrap.hidden = true;
    if (!analysis || !width || !height) return;
    const w = approxNumber(width);
    const h = approxNumber(height);
    if (!Number.isInteger(w) || !Number.isInteger(h)) return;

    const m = getMessages(locale);
    const feedback = { copied: m.copied, copyFailed: m.copyFailed };
    const sizeText = copySize(w, h);
    const sizeLabel = m.copySizeLabel(sizeText);
    const sizeButton = button(sizeLabel, "btn-copy");
    sizeButton.title = sizeText;
    sizeButton.addEventListener(
      "click",
      () => void copyText(sizeText, sizeButton, sizeLabel, feedback),
    );
    copyHost.appendChild(sizeButton);

    if (analysis.ratio !== null) {
      const ratioRaw = analysis.ratio;
      const ratioLabel = m.copyRatioLabel(ratioRaw);
      const ratioButton = button(ratioLabel, "btn-copy");
      ratioButton.title = ratioRaw;
      ratioButton.addEventListener(
        "click",
        () => void copyText(ratioRaw, ratioButton, ratioLabel, feedback),
      );
      copyHost.appendChild(ratioButton);

      const cssText = copyCss(ratioRaw);
      const cssButton = button(m.copyCssLabel, "btn-copy");
      cssButton.title = cssText;
      cssButton.addEventListener(
        "click",
        () => void copyText(cssText, cssButton, m.copyCssLabel, feedback),
      );
      copyHost.appendChild(cssButton);

      if (analysis.decimal !== null && analysis.megapixels !== null) {
        const summaryText = copySummary({
          w,
          h,
          ratio: ratioRaw,
          decimal: analysis.decimal,
          megapixels: analysis.megapixels,
        });
        const summaryButton = button(m.copySummaryLabel, "btn-copy");
        summaryButton.title = summaryText;
        summaryButton.addEventListener(
          "click",
          () => void copyText(summaryText, summaryButton, m.copySummaryLabel, feedback),
        );
        copyHost.appendChild(summaryButton);
      }
    }
    copySectionWrap.hidden = copyHost.childElementCount === 0;
  }

  function render(): void {
    const m = getMessages(locale);
    const width = readField(widthInput, widthError);
    const height = readField(heightInput, heightError);

    for (const [id, node] of chipButtons) {
      node.setAttribute("aria-pressed", id === state.target ? "true" : "false");
    }
    setWidthSeg.setAttribute("aria-pressed", state.setSide === "width" ? "true" : "false");
    setHeightSeg.setAttribute("aria-pressed", state.setSide === "height" ? "true" : "false");
    newLabel.textContent = state.setSide === "width" ? m.calcSetWidth : m.calcSetHeight;

    const analysis =
      width && height ? analyzeNatural(approxNumber(width), approxNumber(height), locale) : null;

    renderResultLine(analysis);
    renderNewSize(width, height);
    renderCopyRow(analysis, width, height);
    useLast.hidden = lastRecord === null || transferableSize(lastRecord) === null;
  }

  function setLocale(next: Locale): void {
    locale = next;
    const m = getMessages(locale);
    element.setAttribute("aria-label", m.tabCalculator);
    origHeading.textContent = m.calcOriginalSize;
    widthParts.label.textContent = m.calcWidth;
    heightParts.label.textContent = m.calcHeight;
    swap.setAttribute("aria-label", m.calcSwapAria);
    targetHeading.textContent = m.calcTargetRatio;
    const sameChip = chipButtons.get("same");
    if (sameChip) sameChip.textContent = m.calcSameRatio;
    newHeading.textContent = m.calcNewSize;
    setWidthSeg.textContent = m.calcSetWidth;
    setHeightSeg.textContent = m.calcSetHeight;
    copyHeading.textContent = m.labelCopy;
    useLast.textContent = m.useLastInspected;
    render();
  }

  function setFromRecord(record: InspectRecord): void {
    const size = transferableSize(record);
    if (size === null) return;
    widthInput.value = size.w;
    heightInput.value = size.h;
    persist();
    render();
  }

  for (const input of [widthInput, heightInput, newInput]) {
    input.addEventListener("input", () => {
      persist();
      render();
    });
  }
  swap.addEventListener("click", () => {
    const w = widthInput.value;
    widthInput.value = heightInput.value;
    heightInput.value = w;
    persist();
    render();
  });

  const refresh = async (): Promise<void> => {
    const privateContext = isPrivateContext();
    if (!loaded) {
      loaded = true;
      const { store, key } = calcLocation(privateContext);
      let saved: unknown;
      try {
        saved = await store.get<unknown>(key);
      } catch {
        saved = undefined;
      }
      const clean = sanitizeCalcState(saved ?? DEFAULT_STATE);
      if (needsSanitizePersist(saved, clean)) {
        await store.set(key, clean).catch(() => undefined);
      }
      Object.assign(state, clean);
      widthInput.value = state.width;
      heightInput.value = state.height;
      newInput.value = state.newValue;
    }
    try {
      lastRecord =
        (await sessionStore.get<InspectRecord>(
          scopedKey(STORAGE_KEYS.lastInspected, privateContext),
        )) ?? null;
    } catch {
      lastRecord = null;
    }
    render();
  };

  return { element, refresh, setFromRecord, setLocale };
}
