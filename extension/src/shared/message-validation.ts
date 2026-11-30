// Strict runtime validator for the `arc:inspected` message (spec §2.3). The worker trusts nothing
// from the content script beyond numbers and known enums. It rejects extra fields, non-finite
// numbers, strings in number fields and unknown enum values, which guarantees that no url,
// hostname or title (or any other unexpected key) is ever written to storage.

import { decimalToFrac } from "./analyze";
import type {
  FitDirection,
  FitMode,
  FitState,
  InspectRecord,
  MediaKind,
  NaturalSource,
} from "./types";

const MEDIA_KINDS: ReadonlySet<string> = new Set<MediaKind>([
  "image",
  "video",
  "canvas",
  "svg",
  "background",
]);

const FIT_MODES: ReadonlySet<string> = new Set<FitMode | "custom">([
  "fill",
  "contain",
  "cover",
  "none",
  "scale-down",
  "custom",
]);

const FIT_STATES: ReadonlySet<string> = new Set<FitState>([
  "unknown",
  "exact",
  "stretched",
  "cropped",
  "letterboxed",
  "unscaled",
]);

const FIT_DIRECTIONS: ReadonlySet<string> = new Set<FitDirection>([
  "sides",
  "top-bottom",
  "left-right",
  "wider",
  "taller",
]);

const NATURAL_SOURCES: ReadonlySet<string> = new Set<NaturalSource>([
  "file",
  "density-corrected",
  "stream",
  "bitmap",
  "viewBox",
  "none",
]);

/** Exactly the keys an InspectRecord may carry; any other key rejects the record. */
const RECORD_KEYS: ReadonlySet<string> = new Set<keyof InspectRecord>([
  "kind",
  "naturalW",
  "naturalH",
  "naturalWText",
  "naturalHText",
  "renderedW",
  "renderedH",
  "fit",
  "fitState",
  "stretchPct",
  "visiblePct",
  "direction",
  "naturalSource",
  "density",
  "estimate",
  "dpr",
  "ts",
]);

/** Maximum length of a positive SVG numeric token stored for exact viewBox precision. */
const MAX_NUMERIC_TOKEN_LEN = 64;

function isPositiveSvgNumericToken(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_NUMERIC_TOKEN_LEN) {
    return false;
  }
  const trimmed = value.trim();
  if (trimmed !== value) return false;
  const parsed = decimalToFrac(trimmed);
  return parsed !== null && parsed.n > 0n;
}

/** Upper bounds that no real measurement reaches; anything above is rejected. */
const MAX_PIXELS = 1_000_000;
/** Upper bound for SVG viewBox user units (which are not raster pixels). */
const MAX_VIEWBOX = 1e15;
const MAX_PCT = 1_000_000;
const MAX_DENSITY = 16;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonNegative(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0 && value <= MAX_PIXELS;
}

function isPositiveDimension(value: unknown, max: number = MAX_PIXELS): value is number {
  return isFiniteNumber(value) && value > 0 && value <= max;
}

function isNullableInRange(value: unknown, min: number, max: number, minInclusive: boolean) {
  if (value === null) return true;
  if (!isFiniteNumber(value) || value > max) return false;
  return minInclusive ? value >= min : value > min;
}

function isEnum<T extends string>(value: unknown, allowed: ReadonlySet<string>): value is T {
  return typeof value === "string" && allowed.has(value);
}

/**
 * Returns a validated InspectRecord, or null if the value is not a strictly valid record.
 * Beyond types it enforces semantic bounds: natural dimensions are positive and paired (both or
 * neither), a missing natural size has source `none`, rendered sizes are non-negative (a zero box
 * is legitimate), percentages and densities are in range, and DPR is positive.
 */
export function validateRecord(value: unknown): InspectRecord | null {
  if (!isPlainObject(value)) return null;

  for (const key of Object.keys(value)) {
    if (!RECORD_KEYS.has(key)) return null;
  }

  const record = value as Record<string, unknown>;

  if (!isEnum<MediaKind>(record["kind"], MEDIA_KINDS)) return null;

  if (!isEnum<NaturalSource>(record["naturalSource"], NATURAL_SOURCES)) return null;
  const naturalMax = record["naturalSource"] === "viewBox" ? MAX_VIEWBOX : MAX_PIXELS;
  const naturalW = record["naturalW"];
  const naturalH = record["naturalH"];
  const hasNatural = naturalW !== null || naturalH !== null;
  if (
    hasNatural &&
    !(isPositiveDimension(naturalW, naturalMax) && isPositiveDimension(naturalH, naturalMax))
  ) {
    return null;
  }
  if (hasNatural === (record["naturalSource"] === "none")) return null;

  const rawWText = record["naturalWText"];
  const rawHText = record["naturalHText"];
  const hasText = rawWText !== undefined || rawHText !== undefined;
  if (hasText) {
    if (record["naturalSource"] !== "viewBox" || !hasNatural) return null;
    if (!isPositiveSvgNumericToken(rawWText) || !isPositiveSvgNumericToken(rawHText)) return null;
  }

  if (!isNonNegative(record["renderedW"])) return null;
  if (!isNonNegative(record["renderedH"])) return null;
  if (!isEnum<FitMode | "custom">(record["fit"], FIT_MODES)) return null;
  if (!isEnum<FitState>(record["fitState"], FIT_STATES)) return null;
  if (!isNullableInRange(record["stretchPct"], 0, MAX_PCT, true)) return null;
  if (!isNullableInRange(record["visiblePct"], 0, 100, false)) return null;
  if (record["direction"] !== null && !isEnum<FitDirection>(record["direction"], FIT_DIRECTIONS)) {
    return null;
  }
  if (!isNullableInRange(record["density"], 0, MAX_DENSITY, false)) return null;
  if (typeof record["estimate"] !== "boolean") return null;
  const dpr = record["dpr"];
  if (!isFiniteNumber(dpr) || dpr <= 0 || dpr > MAX_DENSITY) return null;
  const ts = record["ts"];
  if (!isFiniteNumber(ts) || ts < 0) return null;

  const validated: InspectRecord = {
    kind: record["kind"] as MediaKind,
    naturalW: naturalW as number | null,
    naturalH: naturalH as number | null,
    renderedW: record["renderedW"] as number,
    renderedH: record["renderedH"] as number,
    fit: record["fit"] as FitMode | "custom",
    fitState: record["fitState"] as FitState,
    stretchPct: record["stretchPct"] as number | null,
    visiblePct: record["visiblePct"] as number | null,
    direction: record["direction"] as FitDirection | null,
    naturalSource: record["naturalSource"] as NaturalSource,
    density: record["density"] as number | null,
    estimate: record["estimate"] as boolean,
    dpr,
    ts,
  };
  if (hasText) {
    validated.naturalWText = rawWText as string;
    validated.naturalHText = rawHText as string;
  }
  return validated;
}

/** Validates the full `{ type: "arc:inspected", record }` envelope. */
export function validateInspectedMessage(value: unknown): InspectRecord | null {
  if (!isPlainObject(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== 2 || !keys.includes("type") || !keys.includes("record")) return null;
  if (value["type"] !== "arc:inspected") return null;
  return validateRecord(value["record"]);
}
