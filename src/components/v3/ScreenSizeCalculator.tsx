import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Radio, RadioGroup } from "@ui-sdk/react/radio";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { useId, useMemo, useRef, useState } from "react";
import { parsePositive } from "@/lib/ratio";
import {
  deriveScreenSize,
  deriveSixteenNineInside,
  inchesFromCm,
  type ScreenSize,
  type SixteenNineInside,
} from "@/lib/screen-size";
import { trackInteractionEvent } from "@/lib/tool-analytics";

export type ScreenSizeRatio = { id: string; label: string; note?: string; w: number; h: number };
type Unit = "in" | "cm";

type Computed =
  | { ok: true; size: ScreenSize; inside: SixteenNineInside | null }
  | { ok: false; error: string };

const RANGE_ERROR: Record<Unit, string> = {
  in: "Enter a diagonal from 1 to 1000 in.",
  cm: "Enter a diagonal from 2.54 to 2540 cm.",
};

function compute(text: string, unit: Unit, ratio: ScreenSizeRatio): Computed {
  const parsed = parsePositive(text);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const inches = unit === "cm" ? inchesFromCm(parsed.value) : parsed.value;
  if (inches.n < inches.d || inches.n > 1000n * inches.d) return { ok: false, error: RANGE_ERROR[unit] };
  const w = BigInt(ratio.w);
  const h = BigInt(ratio.h);
  return { ok: true, size: deriveScreenSize(w, h, inches), inside: deriveSixteenNineInside(w, h, inches) };
}

export function ScreenSizeCalculator({
  tool,
  ratios,
  defaultDiagonal,
}: {
  tool: "16_9" | "ultrawide";
  ratios: ScreenSizeRatio[];
  defaultDiagonal: string;
}) {
  const ratioLabelId = useId();
  const [text, setText] = useState(defaultDiagonal);
  const [unit, setUnit] = useState<Unit>("in");
  const [ratioId, setRatioId] = useState(ratios[0]!.id);
  const tracked = useRef(false);

  const ratioFor = (id: string) => ratios.find(r => r.id === id) ?? ratios[0]!;
  const ratio = ratioFor(ratioId);
  const result = useMemo(() => compute(text, unit, ratio), [text, unit, ratio]);

  // One preset_select per mount, on the first edit that gives a valid result.
  const noteEdit = (next: Computed) => {
    if (tracked.current || !next.ok) return;
    tracked.current = true;
    trackInteractionEvent("preset_select", { tool, calculation_mode: "solve", preset: "screen_size" });
  };

  const showInside = result.ok && result.inside !== null && result.inside.barEachSideIn !== "0.00";

  return (
    <div className="v2-panel space-y-4" style={{ maxWidth: "40rem" }} data-testid="screen-size-calculator">
      {ratios.length > 1 && (
        <div className="space-y-2">
          <span className="text-xs font-semibold text-muted-foreground" id={ratioLabelId}>
            Screen ratio
          </span>
          <RadioGroup
            aria-labelledby={ratioLabelId}
            value={ratioId}
            onValueChange={(val: string | null) => {
              if (!val) return;
              const next = ratioFor(val);
              setRatioId(next.id);
              noteEdit(compute(text, unit, next));
            }}
            className="grid grid-cols-2 gap-1.5"
          >
            {ratios.map(r => (
              <Radio
                key={r.id}
                value={r.id}
                className="v2-preset-card v2-preset-card--left"
                data-testid={`screen-size-ratio-${r.id}`}
              >
                <span className="text-xs font-semibold text-foreground">{r.label}</span>
                {r.note !== undefined && <span className="num text-[11px] text-muted-foreground">{r.note}</span>}
              </Radio>
            ))}
          </RadioGroup>
        </div>
      )}

      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-muted-foreground">Unit</span>
          <SegmentedControl
            aria-label="Diagonal unit"
            value={unit}
            onValueChange={val => {
              if (val === "in" || val === "cm") {
                setUnit(val);
                noteEdit(compute(text, val, ratio));
              }
            }}
            className="v2-seg v2-seg--sm"
            data-testid="screen-size-unit"
          >
            <SegmentedControlIndicator className="v2-seg-indicator" />
            <SegmentedControlItem value="in" className="v2-seg-item" data-testid="screen-size-unit-in">
              in
            </SegmentedControlItem>
            <SegmentedControlItem value="cm" className="v2-seg-item" data-testid="screen-size-unit-cm">
              cm
            </SegmentedControlItem>
          </SegmentedControl>
        </div>

        <Field className="v2-field" invalid={!result.ok}>
          <FieldLabel className="v2-field-label">Diagonal</FieldLabel>
          <div className="v2-input-box">
            <Input
              inputMode="decimal"
              autoComplete="off"
              value={text}
              aria-invalid={!result.ok}
              onValueChange={val => {
                setText(val);
                noteEdit(compute(val, unit, ratio));
              }}
              className="v2-input num"
              data-testid="screen-size-diagonal"
            />
            <span className="v2-readout-unit num" aria-hidden="true">
              {unit}
            </span>
          </div>
          {!result.ok && (
            <FieldError role="alert" className="text-xs font-medium text-destructive">
              {result.error}
            </FieldError>
          )}
        </Field>
      </div>

      <div className="v2-result-box space-y-2" aria-live="polite" data-testid="screen-size-result">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Panel size <span className="num text-foreground">{ratio.label}</span>
        </p>
        <p className="num mt-1 break-words text-2xl font-bold leading-tight text-foreground">
          {result.ok ? `${result.size.widthIn} × ${result.size.heightIn} in` : "—"}
        </p>
        {result.ok && (
          <>
            <p className="num mt-1.5 break-words text-xs text-muted-foreground">
              {result.size.widthCm} × {result.size.heightCm} cm
            </p>
            <p className="num mt-1.5 break-words text-xs text-muted-foreground">
              Area {result.size.areaSqIn} sq in
            </p>
            {showInside && result.inside && (
              <p className="num mt-1.5 break-words text-xs text-muted-foreground" data-testid="screen-size-sixteen-nine">
                {`16:9 picture: ${result.inside.pictureWidthIn} in wide, ${result.inside.barEachSideIn} in bars each side, same as a ${result.inside.equivalentDiagonalIn} in 16:9 screen.`}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
