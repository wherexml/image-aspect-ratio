"use client";

import { Check, Copy } from "lucide-react";
import { useMemo, useState } from "react";
import {
  div,
  fmtInt,
  frac,
  gcd,
  isInteger,
  mul,
  parsePositive,
  roundFrac,
  simplifyRatio,
  solve,
  type Frac,
} from "@/lib/ratio";
import { copyTextSafe } from "@/lib/v2-clipboard";

type GuideCalcTab = "find" | "solve";
type KnownSide = "width" | "height";

const WORKED_PRESETS = [
  { id: "1080p", label: "1920 × 1080", badge: "16:9", w: "1920", h: "1080" },
  { id: "4x5", label: "1080 × 1350", badge: "4:5", w: "1080", h: "1350" },
  { id: "phone", label: "4032 × 3024", badge: "4:3", w: "4032", h: "3024" },
] as const;

const TARGET_RATIOS = [
  { id: "16:9", w: 16n, h: 9n },
  { id: "4:5", w: 4n, h: 5n },
  { id: "4:3", w: 4n, h: 3n },
  { id: "3:2", w: 3n, h: 2n },
  { id: "1:1", w: 1n, h: 1n },
  { id: "9:16", w: 9n, h: 16n },
  { id: "21:9", w: 21n, h: 9n },
] as const;

function formatFixed2(f: Frac): string {
  const scaled = roundFrac(mul(f, frac(100n)));
  const intPart = scaled / 100n;
  const fracPart = (scaled % 100n).toString().padStart(2, "0").replace(/0+$/, "");
  return fracPart ? `${intPart}.${fracPart}` : intPart.toString();
}

export function GuideRatioCalculator() {
  const [tab, setTab] = useState<GuideCalcTab>("find");
  const [widthInput, setWidthInput] = useState("1920");
  const [heightInput, setHeightInput] = useState("1080");

  const [selectedRatioId, setSelectedRatioId] = useState<(typeof TARGET_RATIOS)[number]["id"]>("16:9");
  const [knownSide, setKnownSide] = useState<KnownSide>("width");
  const [knownInput, setKnownInput] = useState("1200");
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const findResult = useMemo(() => {
    const pw = parsePositive(widthInput);
    if (!pw.ok) {
      return { ok: false as const, error: `Width: ${pw.error}` };
    }
    const ph = parsePositive(heightInput);
    if (!ph.ok) {
      return { ok: false as const, error: `Height: ${ph.error}` };
    }
    const [rw, rh] = simplifyRatio(pw.value, ph.value);
    const ratioStr = `${rw}:${rh}`;
    const decimal = `${formatFixed2(div(pw.value, ph.value))}:1`;
    const bothIntegers = isInteger(pw.value) && isInteger(ph.value);
    const divisor = bothIntegers ? gcd(pw.value.n, ph.value.n) : null;
    const stepLine =
      divisor !== null
        ? `GCD(${fmtInt(pw.value.n)}, ${fmtInt(ph.value.n)}) = ${fmtInt(divisor)}  →  ${fmtInt(pw.value.n)} ÷ ${fmtInt(divisor)} = ${rw},  ${fmtInt(ph.value.n)} ÷ ${fmtInt(divisor)} = ${rh}`
        : `${widthInput.trim()} ÷ ${heightInput.trim()} reduces cleanly to ${ratioStr}`;
    return {
      ok: true as const,
      ratioStr,
      decimal,
      stepLine,
      copyValue: ratioStr,
    };
  }, [widthInput, heightInput]);

  const solveResult = useMemo(() => {
    const target = TARGET_RATIOS.find(r => r.id === selectedRatioId) ?? TARGET_RATIOS[0];
    const pk = parsePositive(knownInput);
    if (!pk.ok) {
      return { ok: false as const, error: `${knownSide === "width" ? "Width" : "Height"}: ${pk.error}` };
    }
    const missingSide: KnownSide = knownSide === "width" ? "height" : "width";
    const solved = solve(frac(target.w), frac(target.h), pk.value, missingSide);
    const rounded = roundFrac(solved);
    const exact = isInteger(solved) && isInteger(pk.value);
    const wPx = knownSide === "width" ? roundFrac(pk.value) : rounded;
    const hPx = knownSide === "width" ? rounded : roundFrac(pk.value);
    const formulaOp = exact ? `= ${fmtInt(rounded)}` : `≈ ${formatFixed2(solved)}`;
    const formula =
      knownSide === "width"
        ? `${knownInput.trim()} × ${target.h} ÷ ${target.w} ${formulaOp} px`
        : `${knownInput.trim()} × ${target.w} ÷ ${target.h} ${formulaOp} px`;
    return {
      ok: true as const,
      targetLabel: target.id,
      missingSide,
      exact,
      roundedLabel: `${fmtInt(rounded)} px`,
      exactDecimal: formatFixed2(solved),
      pairLabel: `${fmtInt(wPx)} × ${fmtInt(hPx)} px`,
      copyValue: `${wPx} × ${hPx}`,
      formula,
    };
  }, [selectedRatioId, knownSide, knownInput]);

  const handleCopy = async (value: string) => {
    if (await copyTextSafe(value)) {
      setCopiedText(value);
      window.setTimeout(() => {
        setCopiedText(current => (current === value ? null : current));
      }, 1500);
    }
  };

  return (
    <div className="ratio-guide-calc" data-testid="guide-inline-calculator" role="region" aria-label="Interactive aspect ratio calculator">
      <div className="ratio-guide-calc-head">
        <div>
          <p className="ratio-guide-calc-kicker">INTERACTIVE CALCULATOR</p>
          <p className="ratio-guide-calc-sub">Calculate a ratio or solve a missing pixel dimension right here.</p>
        </div>
        <div className="ratio-guide-calc-tabs" role="tablist" aria-label="Calculator mode">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "find"}
            className={tab === "find" ? "is-active" : undefined}
            onClick={() => setTab("find")}
          >
            Find ratio
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "solve"}
            className={tab === "solve" ? "is-active" : undefined}
            onClick={() => setTab("solve")}
          >
            Solve size
          </button>
        </div>
      </div>

      {tab === "find" ? (
        <div className="ratio-guide-calc-body">
          <div className="ratio-guide-calc-chips" aria-label="Worked example presets">
            {WORKED_PRESETS.map(preset => {
              const active = widthInput.trim() === preset.w && heightInput.trim() === preset.h;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`ratio-guide-chip${active ? " is-active" : ""}`}
                  onClick={() => {
                    setWidthInput(preset.w);
                    setHeightInput(preset.h);
                  }}
                >
                  <span>{preset.label}</span>
                  <em>{preset.badge}</em>
                </button>
              );
            })}
          </div>

          <div className="ratio-guide-calc-inputs">
            <label className="ratio-guide-field">
              <span>Width (px)</span>
              <input
                type="text"
                inputMode="decimal"
                value={widthInput}
                onChange={e => setWidthInput(e.target.value)}
                aria-label="Image width in pixels"
              />
            </label>
            <label className="ratio-guide-field">
              <span>Height (px)</span>
              <input
                type="text"
                inputMode="decimal"
                value={heightInput}
                onChange={e => setHeightInput(e.target.value)}
                aria-label="Image height in pixels"
              />
            </label>
          </div>

          {findResult.ok ? (
            <div className="ratio-guide-calc-output" aria-live="polite">
              <div className="ratio-guide-calc-metrics">
                <div>
                  <span className="ratio-guide-calc-label">Reduced ratio</span>
                  <strong className="num ratio-guide-calc-value">{findResult.ratioStr}</strong>
                </div>
                <div>
                  <span className="ratio-guide-calc-label">Decimal</span>
                  <strong className="num ratio-guide-calc-value">{findResult.decimal}</strong>
                </div>
                <button
                  type="button"
                  className="ratio-guide-copy-btn"
                  onClick={() => handleCopy(findResult.copyValue)}
                >
                  {copiedText === findResult.copyValue ? (
                    <Check size={14} aria-hidden="true" />
                  ) : (
                    <Copy size={14} aria-hidden="true" />
                  )}
                  {copiedText === findResult.copyValue ? "Copied" : "Copy ratio"}
                </button>
              </div>
              <code className="ratio-guide-calc-steps">{findResult.stepLine}</code>
            </div>
          ) : (
            <p className="ratio-guide-calc-error" role="alert">
              {findResult.error}
            </p>
          )}
        </div>
      ) : (
        <div className="ratio-guide-calc-body">
          <div className="ratio-guide-calc-chips" role="group" aria-label="Target aspect ratio">
            {TARGET_RATIOS.map(r => (
              <button
                key={r.id}
                type="button"
                className={`ratio-guide-chip${selectedRatioId === r.id ? " is-active" : ""}`}
                onClick={() => setSelectedRatioId(r.id)}
              >
                <span>{r.id}</span>
              </button>
            ))}
          </div>

          <div className="ratio-guide-calc-inputs">
            <label className="ratio-guide-field">
              <span>Known side</span>
              <select
                value={knownSide}
                onChange={e => setKnownSide(e.target.value as KnownSide)}
                aria-label="Known side"
              >
                <option value="width">Width (solve height)</option>
                <option value="height">Height (solve width)</option>
              </select>
            </label>
            <label className="ratio-guide-field">
              <span>{knownSide === "width" ? "Known width (px)" : "Known height (px)"}</span>
              <input
                type="text"
                inputMode="decimal"
                value={knownInput}
                onChange={e => setKnownInput(e.target.value)}
                aria-label="Known dimension in pixels"
              />
            </label>
          </div>

          {solveResult.ok ? (
            <div className="ratio-guide-calc-output" aria-live="polite">
              <div className="ratio-guide-calc-metrics">
                <div>
                  <span className="ratio-guide-calc-label">
                    {solveResult.missingSide === "height" ? "Matching height" : "Matching width"}
                  </span>
                  <strong className="num ratio-guide-calc-value">{solveResult.roundedLabel}</strong>
                </div>
                <div>
                  <span className="ratio-guide-calc-label">
                    {solveResult.exact ? "Exact size" : `Rounded (exact ${solveResult.exactDecimal})`}
                  </span>
                  <strong className="num ratio-guide-calc-value">{solveResult.pairLabel}</strong>
                </div>
                <button
                  type="button"
                  className="ratio-guide-copy-btn"
                  onClick={() => handleCopy(solveResult.copyValue)}
                >
                  {copiedText === solveResult.copyValue ? (
                    <Check size={14} aria-hidden="true" />
                  ) : (
                    <Copy size={14} aria-hidden="true" />
                  )}
                  {copiedText === solveResult.copyValue ? "Copied" : "Copy size"}
                </button>
              </div>
              <code className="ratio-guide-calc-steps">{solveResult.formula}</code>
            </div>
          ) : (
            <p className="ratio-guide-calc-error" role="alert">
              {solveResult.error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
