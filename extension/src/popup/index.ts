// Popup entry, bundled as a classic IIFE and loaded at the end of popup.html. It wires the tab
// list (role="tablist" with arrow-key navigation), restores the last tab, renders the inline
// brand mark, and adds the footer links (spec §4.2).

import { webLink } from "../shared/links";
import { isPrivateContext, localStore, sessionStore } from "../shared/platform";
import { scopedKey, STORAGE_KEYS } from "../shared/types";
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

  const calculatorTab = createCalculatorTab();
  const inspectTab = createInspectTab({
    onUseInCalculator: (record) => {
      void selector.select("calculator").then(() => calculatorTab.setFromRecord(record));
    },
  });

  const entries: TabEntry[] = [
    {
      id: "inspect",
      label: "Inspect",
      panel: inspectTab.element,
      refresh: inspectTab.refresh,
      tabButton: el("button", { className: "tab", text: "Inspect" }),
    },
    {
      id: "calculator",
      label: "Calculator",
      panel: calculatorTab.element,
      refresh: calculatorTab.refresh,
      tabButton: el("button", { className: "tab", text: "Calculator" }),
    },
  ];

  const privateContext = isPrivateContext();
  const tabStore = privateContext ? sessionStore : localStore;
  const tabKey = scopedKey(STORAGE_KEYS.tab, privateContext);
  const selector = createTabSelector(entries, tabStore, tabKey);

  const header = el("div", { className: "header" });
  header.appendChild(brandMark());
  header.appendChild(el("h1", { text: "Aspect Ratio" }));

  const tablist = el("div", { className: "tablist" });
  tablist.setAttribute("role", "tablist");
  tablist.setAttribute("aria-label", "Views");
  header.appendChild(tablist);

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

  const footer = el("div", { className: "footer" });
  for (const spec of [
    webLink("Open full calculator", "/calculator", "popup", "calculator"),
    webLink("Privacy", "/privacy", "popup", "privacy"),
  ]) {
    const anchor = el("a", { text: spec.label });
    anchor.href = spec.href;
    anchor.target = spec.target;
    anchor.rel = spec.rel;
    footer.appendChild(anchor);
  }

  // Polite live region for copy results (see dom.ts copyText).
  const live = el("p", { className: "sr-only" });
  live.id = "live";
  live.setAttribute("aria-live", "polite");

  app.append(header, inspectTab.element, calculatorTab.element, footer, live);

  void (async () => {
    const saved = await tabStore.get<string>(tabKey).catch(() => undefined);
    const initial = entries.some((entry) => entry.id === saved) ? (saved as string) : "inspect";
    // A click during startup wins over the restored tab.
    if (selector.current() === null) await selector.select(initial);
  })();
}

mount();
