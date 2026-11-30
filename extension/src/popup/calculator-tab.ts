// Calculator tab (spec §4.2). Original size with swap and parsePositive validation, an exact
// ratio/decimal/MP/match readout, target ratio chips, a Set width/Set height segmented control
// with an exact-or-rounded solved side, a copy row, and "Use last inspected". Only validated
// inputs persist (calc-state.ts): to local storage (arc.calc) in a normal window, to session
// storage under a private key in a private window. All exact maths come from src/lib/ratio via
// analyze and solve.

import { analyzeNatural } from "../shared/analyze";
import { copyCss, copySize, copySummary } from "../shared/format";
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
}

/** Builds the Calculator tab panel. */
export function createCalculatorTab(): CalculatorTab {
  const state: CalcState = { ...DEFAULT_STATE };
  let lastRecord: InspectRecord | null = null;
  let loaded = false;

  const element = el("section", { className: "panel" });
  element.id = "panel-calculator";
  element.setAttribute("role", "tabpanel");
  element.setAttribute("aria-label", "Calculator");

  // Original size. Every input has a programmatic label and an associated error message.
  element.appendChild(el("p", { className: "section-title", text: "Original size" }));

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

  const widthParts = field("width", "Width");
  const heightParts = field("height", "Height");
  const widthInput = widthParts.input;
  const heightInput = heightParts.input;
  const widthError = widthParts.error;
  const heightError = heightParts.error;
  const widthField = widthParts.wrap;
  const heightField = heightParts.wrap;

  const swap = button("\u21C4", "swap");
  swap.setAttribute("aria-label", "Swap width and height");

  const sizeRow = el("div", { className: "size-row" });
  sizeRow.append(widthField, swap, heightField);
  element.appendChild(sizeRow);

  const resultLine = el("div", { className: "panel" });
  element.appendChild(resultLine);

  // Target ratio.
  element.appendChild(el("p", { className: "section-title", text: "Target ratio" }));
  const chipsHost = el("div", { className: "chips" });
  const chipButtons = new Map<string, HTMLButtonElement>();
  for (const chip of CHIPS) {
    const node = button(chip.label, "pill");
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

  // New size.
  element.appendChild(el("p", { className: "section-title", text: "New size" }));
  const segmented = el("div", { className: "segmented" });
  const setWidthSeg = button("Set width", "seg");
  const setHeightSeg = button("Set height", "seg");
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

  const newParts = field("new", "Set width");
  const newInput = newParts.input;
  const newError = newParts.error;
  const newLabel = newParts.label;
  element.appendChild(newParts.wrap);

  const newResult = el("p", { className: "line mono" });
  element.appendChild(newResult);

  const copyHost = el("div", { className: "row" });
  element.appendChild(copyHost);

  const useLast = button("Use last inspected", "btn-text");
  useLast.hidden = true;
  useLast.addEventListener("click", () => {
    if (lastRecord) setFromRecord(lastRecord);
  });
  element.appendChild(useLast);

  function persist(): void {
    state.width = widthInput.value;
    state.height = heightInput.value;
    state.newValue = newInput.value;
    // Invalid drafts stay in memory (the inputs); only sanitised values are stored.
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
    showError(input, errorNode, parsed.ok ? "" : parsed.error);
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
    if (!analysis) return;
    if (analysis.ratio !== null) {
      resultLine.appendChild(el("p", { className: "ratio-big mono", text: analysis.ratio }));
    }
    const parts = [analysis.decimal, analysis.orientation].filter(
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
      const text =
        analysis.match.kind === "exact"
          ? `Exact ${analysis.match.label}`
          : `Near ${analysis.match.label} · ${analysis.match.adjustment}`;
      resultLine.appendChild(el("p", { className: "line", text }));
    }
  }

  function renderNewSize(width: Frac | null, height: Frac | null): void {
    newResult.textContent = "";
    const ratio = targetRatio(width, height);
    // A nonempty invalid new size shows its parse error instead of failing silently.
    const parsed = readField(newInput, newError);
    if (!ratio || parsed === null) return;
    const solveFor = state.setSide === "width" ? "height" : "width";
    const solved = solve(ratio[0], ratio[1], parsed, solveFor);
    const sideLabel = solveFor === "height" ? "Height" : "Width";
    if (isInteger(solved)) {
      newResult.textContent = `${sideLabel} ${solved.n}`;
    } else {
      const rounded = (2n * solved.n + solved.d) / (2n * solved.d);
      const dec = toDecimal(solved, 6);
      const fracPart =
        dec.nonRepeat + (dec.repeat ? `(${dec.repeat})` : "") + (dec.truncated ? "…" : "");
      const exactText = fracPart ? `${dec.int}.${fracPart}` : dec.int;
      newResult.textContent = `${sideLabel} ${rounded} px (exact ${exactText})`;
    }
  }

  function renderCopyRow(
    analysis: RatioAnalysis | null,
    width: Frac | null,
    height: Frac | null,
  ): void {
    clear(copyHost);
    if (!analysis || !width || !height) return;
    const w = approxNumber(width);
    const h = approxNumber(height);
    if (!Number.isInteger(w) || !Number.isInteger(h)) return;

    const sizeText = copySize(w, h);
    const sizeButton = button(sizeText, "btn-copy");
    sizeButton.addEventListener("click", () => copyText(sizeText, sizeButton, sizeText));
    copyHost.appendChild(sizeButton);

    if (analysis.ratio !== null) {
      const ratioButton = button(analysis.ratio, "btn-copy");
      const ratioLabel = analysis.ratio;
      ratioButton.addEventListener("click", () => copyText(ratioLabel, ratioButton, ratioLabel));
      copyHost.appendChild(ratioButton);

      const cssButton = button("CSS", "btn-copy");
      const cssText = copyCss(analysis.ratio);
      cssButton.addEventListener("click", () => copyText(cssText, cssButton, "CSS"));
      copyHost.appendChild(cssButton);

      if (analysis.decimal !== null && analysis.megapixels !== null) {
        const summaryText = copySummary({
          w,
          h,
          ratio: analysis.ratio,
          decimal: analysis.decimal,
          megapixels: analysis.megapixels,
        });
        const summaryButton = button("Summary", "btn-copy");
        summaryButton.addEventListener("click", () =>
          copyText(summaryText, summaryButton, "Summary"),
        );
        copyHost.appendChild(summaryButton);
      }
    }
  }

  function render(): void {
    const width = readField(widthInput, widthError);
    const height = readField(heightInput, heightError);

    for (const [id, node] of chipButtons) {
      node.setAttribute("aria-pressed", id === state.target ? "true" : "false");
    }
    setWidthSeg.setAttribute("aria-pressed", state.setSide === "width" ? "true" : "false");
    setHeightSeg.setAttribute("aria-pressed", state.setSide === "height" ? "true" : "false");
    newLabel.textContent = state.setSide === "width" ? "Set width" : "Set height";

    const analysis =
      width && height ? analyzeNatural(approxNumber(width), approxNumber(height)) : null;

    renderResultLine(analysis);
    renderNewSize(width, height);
    renderCopyRow(analysis, width, height);
    useLast.hidden = lastRecord === null || transferableSize(lastRecord) === null;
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
      // Load once per popup; later refreshes keep in-memory drafts, valid or not.
      loaded = true;
      const { store, key } = calcLocation(privateContext);
      let saved: unknown;
      try {
        saved = await store.get<unknown>(key);
      } catch {
        saved = undefined;
      }
      // Saved values are validated on read; invalid legacy values are purged from storage right away.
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

  return { element, refresh, setFromRecord };
}
