import { describe, expect, it } from "vitest";
import { buildModel, type LockState } from "../src/content/controller";
import { renderCard } from "../src/popup/inspect-tab";
import {
  getMessages,
  isLocalePref,
  LOCALE_ENDONYMS,
  resolveLocale,
  SUPPORTED_LOCALES,
  translateParseError,
} from "../src/shared/i18n";
import type { InspectRecord, MediaFacts } from "../src/shared/types";

describe("locale resolution and validation", () => {
  it("validates locale preferences strictly", () => {
    expect(isLocalePref("auto")).toBe(true);
    for (const code of SUPPORTED_LOCALES) {
      expect(isLocalePref(code)).toBe(true);
      expect(LOCALE_ENDONYMS[code].length).toBeGreaterThan(0);
    }
    expect(isLocalePref("zh")).toBe(false);
    expect(isLocalePref("pt-BR")).toBe(false);
    expect(isLocalePref(null)).toBe(false);
    expect(isLocalePref(123)).toBe(false);
  });

  it("maps browser language tags accurately under auto", () => {
    expect(resolveLocale("auto", "zh-CN")).toBe("zh-CN");
    expect(resolveLocale("auto", "zh_SG")).toBe("zh-CN");
    expect(resolveLocale("auto", "zh-TW")).toBe("zh-TW");
    expect(resolveLocale("auto", "zh-HK")).toBe("zh-TW");
    expect(resolveLocale("auto", "zh-MO")).toBe("zh-TW");
    expect(resolveLocale("auto", "zh-Hant-TW")).toBe("zh-TW");
    expect(resolveLocale("auto", "ja-JP")).toBe("ja");
    expect(resolveLocale("auto", "ko-KR")).toBe("ko");
    expect(resolveLocale("auto", "es-MX")).toBe("es");
    expect(resolveLocale("auto", "fr-CA")).toBe("fr");
    expect(resolveLocale("auto", "de-DE")).toBe("de");
    expect(resolveLocale("auto", "en-US")).toBe("en");
    expect(resolveLocale("auto", "pt-BR")).toBe("en");
  });

  it("honors explicit locale overrides regardless of browser language", () => {
    expect(resolveLocale("ja", "zh-CN")).toBe("ja");
    expect(resolveLocale("en", "zh-CN")).toBe("en");
    expect(resolveLocale("zh-CN", "en-US")).toBe("zh-CN");
  });
});

describe("complete 8-language dictionary coverage", () => {
  it("provides non-empty strings across all 8 locales and all parse errors", () => {
    const parseErrors = [
      "Required",
      "Enter a number",
      "Must be positive",
      "Max 6 decimals",
      "Must be greater than 0",
      "Max 1,000,000",
    ];
    for (const locale of SUPPORTED_LOCALES) {
      const m = getMessages(locale);
      expect(m.appTitle.length).toBeGreaterThan(0);
      expect(m.menuCheck.length).toBeGreaterThan(0);
      expect(m.menuPick.length).toBeGreaterThan(0);
      expect(m.howToTitle.length).toBeGreaterThan(0);
      expect(m.labelCopy.length).toBeGreaterThan(0);
      expect(m.labelOriginal.length).toBeGreaterThan(0);
      expect(m.labelRendered.length).toBeGreaterThan(0);
      expect(m.actionChangeRatioWithImage.length).toBeGreaterThan(0);
      expect(m.fitStretchedTaller("33.3")).toContain("33.3");
      expect(m.fitStretchedWider("25.0")).toContain("25.0");
      for (const raw of parseErrors) {
        expect(translateParseError(raw, m).length).toBeGreaterThan(0);
      }
    }
  });

  it("renders Chinese card model and popup card with labeled sections and stretched warning", () => {
    const facts: MediaFacts = {
      kind: "image",
      natural: { w: 1600, h: 900 },
      naturalSource: "file",
      box: { w: 320, h: 240 },
      fit: "fill",
      dpr: 2,
    };
    const lock: LockState = {
      element: document.createElement("img"),
      kind: "image",
      duplicates: 1,
      facts,
      probe: null,
      probeState: "none",
      file: null,
    };
    const { model, record } = buildModel(lock, 1, "zh-CN");
    expect(model.chipLabel).toBe("图片");
    expect(model.decimalOrientation).toBe("1.778:1 · 横图");
    expect(model.facts.map((f) => f.label)).toEqual(["原图尺寸", "页面显示", "比例参考"]);
    expect(model.fitDestructive).toBe(true);
    expect(model.fitText).toContain("纵向被拉长 33.3%");
    expect(model.strings.copyHeading).toBe("点击复制");
    expect(model.strings.webHeading).toContain("自动带入此图");
    expect(model.links[0]?.label).toBe("带图修改比例 / 裁剪补边");
    expect(model.links[0]?.carriesImage).toBe(true);

    const cardEl = renderCard(
      record as InspectRecord,
      { onUseInCalculator: () => undefined },
      "zh-CN",
      true,
    );
    const text = cardEl.textContent ?? "";
    expect(text).toContain("原图尺寸");
    expect(text).toContain("页面显示");
    expect(text).toContain("点击复制");
    expect(text).toContain("带图修改比例 / 裁剪补边");
  });
});
