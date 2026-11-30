import { describe, expect, it } from "vitest";
import { validateInspectedMessage, validateRecord } from "../src/shared/message-validation";
import type { InspectRecord } from "../src/shared/types";

function validRecord(): InspectRecord {
  return {
    kind: "image",
    naturalW: 1600,
    naturalH: 900,
    renderedW: 320,
    renderedH: 180,
    fit: "fill",
    fitState: "exact",
    stretchPct: null,
    visiblePct: null,
    direction: null,
    naturalSource: "file",
    density: null,
    estimate: false,
    dpr: 1,
    ts: 1234567890,
  };
}

describe("validateRecord", () => {
  it("accepts a valid minimal record unchanged", () => {
    const record = validRecord();
    expect(validateRecord(record)).toEqual(record);
  });

  it("keeps a populated diagnosis record", () => {
    const record: InspectRecord = {
      ...validRecord(),
      fitState: "stretched",
      stretchPct: 33.3,
      direction: "taller",
    };
    expect(validateRecord(record)).toEqual(record);
  });

  it("rejects an extra field such as a leaked url", () => {
    expect(validateRecord({ ...validRecord(), url: "https://example.com/a.png" })).toBeNull();
    expect(validateRecord({ ...validRecord(), hostname: "example.com" })).toBeNull();
    expect(validateRecord({ ...validRecord(), title: "A page" })).toBeNull();
  });

  it("rejects a string in a number field", () => {
    expect(validateRecord({ ...validRecord(), naturalW: "1600" })).toBeNull();
    expect(validateRecord({ ...validRecord(), renderedW: "320" })).toBeNull();
  });

  it("rejects non-finite numbers", () => {
    expect(validateRecord({ ...validRecord(), dpr: Number.NaN })).toBeNull();
    expect(validateRecord({ ...validRecord(), renderedW: Number.POSITIVE_INFINITY })).toBeNull();
    expect(validateRecord({ ...validRecord(), ts: Number.NEGATIVE_INFINITY })).toBeNull();
  });

  it("rejects unknown enum values", () => {
    expect(validateRecord({ ...validRecord(), kind: "audio" })).toBeNull();
    expect(validateRecord({ ...validRecord(), fit: "squish" })).toBeNull();
    expect(validateRecord({ ...validRecord(), fitState: "broken" })).toBeNull();
    expect(validateRecord({ ...validRecord(), direction: "up" })).toBeNull();
    expect(validateRecord({ ...validRecord(), naturalSource: "guess" })).toBeNull();
  });

  it("rejects non-object input", () => {
    expect(validateRecord(null)).toBeNull();
    expect(validateRecord("record")).toBeNull();
    expect(validateRecord([validRecord()])).toBeNull();
  });
});

describe("validateInspectedMessage", () => {
  it("unwraps a valid envelope to its record", () => {
    const record = validRecord();
    expect(validateInspectedMessage({ type: "arc:inspected", record })).toEqual(record);
  });

  it("rejects a wrong type, extra keys or an invalid record", () => {
    expect(validateInspectedMessage({ type: "other", record: validRecord() })).toBeNull();
    expect(
      validateInspectedMessage({ type: "arc:inspected", record: validRecord(), extra: 1 }),
    ).toBeNull();
    expect(
      validateInspectedMessage({ type: "arc:inspected", record: { ...validRecord(), kind: "x" } }),
    ).toBeNull();
  });
});

describe("semantic bounds", () => {
  it("accepts a box-only record with no natural size and a zero rendered box", () => {
    const record: InspectRecord = {
      ...validRecord(),
      naturalW: null,
      naturalH: null,
      naturalSource: "none",
      renderedW: 0,
      renderedH: 0,
      fitState: "unknown",
    };
    expect(validateRecord(record)).toEqual(record);
  });

  it("accepts a probed responsive record with a density and an estimate flag", () => {
    const record: InspectRecord = { ...validRecord(), density: 1.5, estimate: true };
    expect(validateRecord(record)).toEqual(record);
  });

  it("accepts large positive SVG viewBox user units and exact SVG numeric tokens while capping raster pixels", () => {
    const svgRecord: InspectRecord = {
      ...validRecord(),
      kind: "svg",
      naturalW: 2_000_000,
      naturalH: 1_000_000,
      naturalWText: "1.0000000000000001",
      naturalHText: "1",
      naturalSource: "viewBox",
    };
    expect(validateRecord(svgRecord)).toEqual(svgRecord);
    expect(validateRecord({ ...validRecord(), naturalW: 2_000_000 })).toBeNull();
    // Arbitrary strings or tokens on non-viewBox records are rejected.
    expect(validateRecord({ ...svgRecord, naturalWText: "https://example.invalid" })).toBeNull();
    expect(
      validateRecord({ ...validRecord(), naturalWText: "1600", naturalHText: "900" }),
    ).toBeNull();
  });

  it("rejects negative or zero dimensions", () => {
    expect(validateRecord({ ...validRecord(), naturalW: -1600 })).toBeNull();
    expect(validateRecord({ ...validRecord(), naturalH: 0 })).toBeNull();
    expect(validateRecord({ ...validRecord(), renderedW: -1 })).toBeNull();
  });

  it("rejects unpaired natural dimensions and a source that contradicts them", () => {
    expect(validateRecord({ ...validRecord(), naturalH: null })).toBeNull();
    expect(validateRecord({ ...validRecord(), naturalSource: "none" })).toBeNull();
    expect(
      validateRecord({ ...validRecord(), naturalW: null, naturalH: null, naturalSource: "file" }),
    ).toBeNull();
  });

  it("rejects a nonpositive DPR or density and impossible percentages", () => {
    expect(validateRecord({ ...validRecord(), dpr: 0 })).toBeNull();
    expect(validateRecord({ ...validRecord(), dpr: -2 })).toBeNull();
    expect(validateRecord({ ...validRecord(), density: 0 })).toBeNull();
    expect(validateRecord({ ...validRecord(), visiblePct: 140 })).toBeNull();
    expect(validateRecord({ ...validRecord(), visiblePct: 0 })).toBeNull();
    expect(validateRecord({ ...validRecord(), stretchPct: -5 })).toBeNull();
    expect(validateRecord({ ...validRecord(), estimate: "yes" })).toBeNull();
  });
});
