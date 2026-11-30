// Popup entry, bundled as a classic IIFE and loaded at the end of popup.html. It renders a
// compact two-row header (brand + language selector, then full-width Inspect / Calculator tabs),
// restores the last tab and language preference, and updates every surface immediately on change.

import {
  getMessages,
  isLocalePref,
  loadResolvedLocale,
  LOCALE_ENDONYMS,
  resolveLocale,
  saveLocalePref,
  SUPPORTED_LOCALES,
} from "../shared/i18n";
import { webLink } from "../shared/links";
import {
  hasChrome,
  isPrivateContext,
  localStore,
  sendMessage,
  sessionStore,
} from "../shared/platform";
import { scopedKey, STORAGE_KEYS, type Locale, type LocalePref } from "../shared/types";
import { createCalculatorTab } from "./calculator-tab";
import { createInspectTab } from "./inspect-tab";
import { el, svgEl } from "./dom";
import { createTabSelector } from "./tabs";

interface TabEntry {
  id: string;
  label: string;
  panel: HTMLElement;
  refresh(): Promise<void>;
  tabButton: HTMLButtonElement;
}

function brandMark(): SVGElement {
  const svg = svgEl("svg", {
    class: "mark",
    viewBox: "0 0 28 28",
    "aria-hidden": "true",
    focusable: "false",
  });
  svg.appendChild(
    svgEl("rect", {
      class: "mark-frame",
      x: "2",
      y: "7",
      width: "24",
      height: "14",
      rx: "2",
      fill: "none",
      "stroke-width": "2",
    }),
  );
  svg.appendChild(
    svgEl("rect", { class: "mark-bar", x: "9", y: "3", width: "10", height: "22", rx: "2" }),
  );
  return svg;
}

function mount(): void {
  const app = document.getElementById("app");
  if (!app) return;

  let currentPref: LocalePref = "auto";
  let currentLocale: Locale = resolveLocale("auto");

  const calculatorTab = createCalculatorTab(currentLocale);
  const inspectTab = createInspectTab(
    {
      onUseInCalculator: (record) => {
        void selector.select("calculator").then(() => calculatorTab.setFromRecord(record));
      },
    },
    currentLocale,
  );

  const inspectTabBtn = el("button", {
    className: "tab",
    text: getMessages(currentLocale).tabInspect,
  });
  const calcTabBtn = el("button", {
    className: "tab",
    text: getMessages(currentLocale).tabCalculator,
  });

  const entries: TabEntry[] = [
    {
      id: "inspect",
      label: "Inspect",
      panel: inspectTab.element,
      refresh: inspectTab.refresh,
      tabButton: inspectTabBtn,
    },
    {
      id: "calculator",
      label: "Calculator",
      panel: calculatorTab.element,
      refresh: calculatorTab.refresh,
      tabButton: calcTabBtn,
    },
  ];

  const privateContext = isPrivateContext();
  const tabStore = privateContext ? sessionStore : localStore;
  const tabKey = scopedKey(STORAGE_KEYS.tab, privateContext);
  const selector = createTabSelector(entries, tabStore, tabKey);

  const header = el("div", { className: "header" });
  const topbar = el("div", { className: "topbar" });
  const brand = el("div", { className: "brand" });
  const titleEl = el("h1", { text: getMessages(currentLocale).appTitle });
  brand.append(brandMark(), titleEl);

  const langSelect = el("select", { className: "lang-select" });
  langSelect.id = "arc-lang-select";
  langSelect.setAttribute("aria-label", getMessages(currentLocale).languageLabel);
  const autoOpt = el("option", { text: getMessages(currentLocale).autoLanguage });
  autoOpt.value = "auto";
  langSelect.appendChild(autoOpt);
  for (const code of SUPPORTED_LOCALES) {
    const opt = el("option", { text: LOCALE_ENDONYMS[code] });
    opt.value = code;
    langSelect.appendChild(opt);
  }
  langSelect.value = currentPref;

  topbar.append(brand, langSelect);

  const tablist = el("div", { className: "tablist" });
  tablist.setAttribute("role", "tablist");
  tablist.setAttribute("aria-label", getMessages(currentLocale).viewsLabel);

  entries.forEach((entry, index) => {
    const tab = entry.tabButton;
    tab.type = "button";
    tab.id = `tab-${entry.id}`;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", entry.panel.id);
    tab.setAttribute("aria-selected", "false");
    entry.panel.setAttribute("aria-labelledby", tab.id);
    tab.addEventListener("click", () => void selector.select(entry.id));
    tab.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      const step = event.key === "ArrowRight" ? 1 : -1;
      const next = entries[(index + step + entries.length) % entries.length];
      if (next) {
        next.tabButton.focus();
        void selector.select(next.id);
      }
    });
    tablist.appendChild(tab);
  });

  header.append(topbar, tablist);

  const footer = el("div", { className: "footer" });
  const renderFooter = (locale: Locale): void => {
    const m = getMessages(locale);
    footer.replaceChildren();
    for (const spec of [
      webLink(m.footerCalculator, "/calculator", "popup", "calculator"),
      webLink(m.footerPrivacy, "/privacy", "popup", "privacy"),
    ]) {
      const anchor = el("a", { text: spec.label });
      anchor.href = spec.href;
      anchor.target = spec.target;
      anchor.rel = spec.rel;
      footer.appendChild(anchor);
    }
  };
  renderFooter(currentLocale);

  const applyLocale = (pref: LocalePref, locale: Locale): void => {
    currentPref = pref;
    currentLocale = locale;
    document.documentElement.lang = locale;
    const m = getMessages(locale);
    document.title = m.appTitle;
    titleEl.textContent = m.appTitle;
    langSelect.setAttribute("aria-label", m.languageLabel);
    autoOpt.textContent = m.autoLanguage;
    langSelect.value = pref;
    tablist.setAttribute("aria-label", m.viewsLabel);
    inspectTabBtn.textContent = m.tabInspect;
    calcTabBtn.textContent = m.tabCalculator;
    inspectTab.setLocale(locale);
    calculatorTab.setLocale(locale);
    renderFooter(locale);
  };

  langSelect.addEventListener("change", () => {
    const raw = langSelect.value;
    if (!isLocalePref(raw)) return;
    const nextLocale = resolveLocale(raw);
    applyLocale(raw, nextLocale);
    void saveLocalePref(raw).then(() => {
      if (hasChrome()) {
        void sendMessage({ type: "arc:lang-changed", pref: raw }).catch(() => undefined);
      }
    });
  });

  const live = el("p", { className: "sr-only" });
  live.id = "live";
  live.setAttribute("aria-live", "polite");

  app.append(header, inspectTab.element, calculatorTab.element, footer, live);

  void (async () => {
    const [{ pref, locale }, savedTab] = await Promise.all([
      loadResolvedLocale().catch(() => ({
        pref: "auto" as LocalePref,
        locale: resolveLocale("auto"),
      })),
      tabStore.get<string>(tabKey).catch(() => undefined),
    ]);
    applyLocale(pref, locale);
    const initial = entries.some((entry) => entry.id === savedTab)
      ? (savedTab as string)
      : "inspect";
    if (selector.current() === null) await selector.select(initial);
  })();
}

mount();
