// Calculator state rules (spec §4.2), kept pure so they are unit-testable. Only bounded, parsed
// numeric fields and allowlisted choices are ever persisted: an invalid draft (for example a
// pasted URL) stays in popup memory and is stored as an empty field. Saved state is validated
// again on read, so invalid legacy values are discarded. In a private window the state lives in
// session storage under a private key and never reaches the persistent local area.

import { parsePositive } from "../../../src/lib/ratio";
import { localStore, sessionStore, type KeyValueStore } from "../shared/platform";
import { scopedKey, STORAGE_KEYS, type CalcState, type InspectRecord } from "../shared/types";

export interface ChipDef {
  id: string;
  label: string;
  n?: bigint;
  d?: bigint;
}

export const CHIPS: readonly ChipDef[] = [
  { id: "same", label: "Same" },
  { id: "16:9", label: "16:9", n: 16n, d: 9n },
  { id: "9:16", label: "9:16", n: 9n, d: 16n },
  { id: "4:5", label: "4:5", n: 4n, d: 5n },
  { id: "3:4", label: "3:4", n: 3n, d: 4n },
  { id: "3:2", label: "3:2", n: 3n, d: 2n },
  { id: "4:3", label: "4:3", n: 4n, d: 3n },
  { id: "1:1", label: "1:1", n: 1n, d: 1n },
  { id: "21:9", label: "21:9", n: 21n, d: 9n },
  { id: "191:100", label: "1.91:1", n: 191n, d: 100n },
];

export const DEFAULT_STATE: CalcState = {
  width: "",
  height: "",
  target: "same",
  setSide: "width",
  newValue: "",
};

/** Longest numeric field ever persisted (1,000,000 with six decimals fits easily). */
export const MAX_FIELD_LENGTH = 24;

/** A field as it may be persisted: empty, or a bounded value that parsePositive accepts. */
export function sanitizeField(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.length > MAX_FIELD_LENGTH) return "";
  return parsePositive(trimmed).ok ? trimmed : "";
}

/** Validates any stored or in-memory value into a CalcState that is safe to persist. */
export function sanitizeCalcState(value: unknown): CalcState {
  if (typeof value !== "object" || value === null) return { ...DEFAULT_STATE };
  const raw = value as Record<string, unknown>;
  const target =
    typeof raw["target"] === "string" && CHIPS.some((chip) => chip.id === raw["target"])
      ? raw["target"]
      : DEFAULT_STATE.target;
  return {
    width: sanitizeField(raw["width"]),
    height: sanitizeField(raw["height"]),
    target,
    setSide: raw["setSide"] === "height" ? "height" : "width",
    newValue: sanitizeField(raw["newValue"]),
  };
}

/** True when a stored value differs from its sanitised form and must be rewritten immediately. */
export function needsSanitizePersist(raw: unknown, clean: CalcState): boolean {
  if (raw === undefined) return false;
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return true;
  const obj = raw as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length !== 5) return true;
  return (
    obj["width"] !== clean.width ||
    obj["height"] !== clean.height ||
    obj["target"] !== clean.target ||
    obj["setSide"] !== clean.setSide ||
    obj["newValue"] !== clean.newValue
  );
}

/** Where calculator state lives for a browsing context. */
export function calcLocation(privateContext: boolean): { store: KeyValueStore; key: string } {
  return privateContext
    ? { store: sessionStore, key: scopedKey(STORAGE_KEYS.calc, true) }
    : { store: localStore, key: STORAGE_KEYS.calc };
}

/**
 * The natural size a record can hand to the calculator, or null when either dimension is
 * missing or outside what the calculator accepts. Both transfer actions are hidden on null.
 */
export function transferableSize(record: InspectRecord): { w: string; h: string } | null {
  if (record.naturalW === null || record.naturalH === null) return null;
  const w = String(record.naturalW);
  const h = String(record.naturalH);
  return sanitizeField(w) !== "" && sanitizeField(h) !== "" ? { w, h } : null;
}
