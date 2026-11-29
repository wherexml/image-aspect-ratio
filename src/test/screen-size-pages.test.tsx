// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const analytics = vi.hoisted(() => ({
  trackInteractionEvent: vi.fn(),
  useToolTracking: vi.fn(),
}));

vi.mock("@/lib/tool-analytics", async importOriginal => {
  const actual = await importOriginal<typeof import("@/lib/tool-analytics")>();
  return {
    ...actual,
    trackInteractionEvent: analytics.trackInteractionEvent,
    useToolTracking: analytics.useToolTracking,
  };
});

vi.mock("@tanstack/react-router", async importOriginal => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({ to, children, className }: { to: string; children?: ReactNode; className?: string }) =>
      createElement("a", { href: to, className }, children),
  };
});

vi.mock("@/components/v3/V3PageShell", () => ({
  V3PageShell: ({ children }: { children?: ReactNode }) => createElement("div", null, children),
}));

vi.mock("@/components/v2/AspectRatioCalculatorV2", () => ({
  AspectRatioCalculatorV2: () => createElement("div", { "data-testid": "mock-calc" }),
}));

import { ScreenSizeCalculator, type ScreenSizeRatio } from "@/components/v3/ScreenSizeCalculator";
import guide from "@/content/aspect-ratio-guide.json";
import { GUIDE_FAQS } from "@/content/guide-faqs";
import { frac } from "@/lib/ratio";
import { SIXTEEN_NINE_SCREEN_ROWS, ULTRAWIDE_SCREEN_ROWS, deriveScreenSize, inchesFromCm } from "@/lib/screen-size";
import { seoScripts } from "@/lib/seo";
import { Route as SixteenNineRoute } from "@/routes/16-9-aspect-ratio-calculator";
import { Route as UltrawideRoute } from "@/routes/ultrawide-aspect-ratio-calculator";

type FaqEntity = { "@type": string; name: string; acceptedAnswer: { "@type": string; text: string } };
type FaqPair = { question: string; answer: string };

function readRouteHeadFaqs(route: typeof SixteenNineRoute | typeof UltrawideRoute): {
  graph: Record<string, unknown>[];
  faqs: FaqPair[];
} {
  const head = route.options.head!({} as never) as { scripts: { type: string; children: string }[] };
  expect(head.scripts).toHaveLength(1);
  expect(head.scripts[0]!.type).toBe("application/ld+json");
  const graph = (JSON.parse(head.scripts[0]!.children) as { "@graph": Record<string, unknown>[] })["@graph"];
  const faqNode = graph.at(-1)!;
  expect(faqNode["@type"]).toBe("FAQPage");
  const entities = faqNode["mainEntity"] as FaqEntity[];
  return {
    graph,
    faqs: entities.map(e => ({ question: e.name, answer: e.acceptedAnswer.text })),
  };
}

const SIXTEEN_NINE_HEAD = readRouteHeadFaqs(SixteenNineRoute);
const ULTRAWIDE_HEAD = readRouteHeadFaqs(UltrawideRoute);
const SIXTEEN_NINE_FAQS = SIXTEEN_NINE_HEAD.faqs;
const ULTRAWIDE_FAQS = ULTRAWIDE_HEAD.faqs;

const SIXTEEN_NINE_RATIOS: ScreenSizeRatio[] = [{ id: "16:9", label: "16:9", w: 16, h: 9 }];
const ULTRAWIDE_RATIOS: ScreenSizeRatio[] = [
  { id: "43:18", label: "43:18", note: "3440 × 1440", w: 43, h: 18 },
  { id: "64:27", label: "64:27", note: "2560 × 1080, 5120 × 2160", w: 64, h: 27 },
  { id: "12:5", label: "12:5", note: "3840 × 1600", w: 12, h: 5 },
  { id: "32:9", label: "32:9", note: "5120 × 1440", w: 32, h: 9 },
  { id: "7:3", label: "7:3", note: "Strict 21:9", w: 7, h: 3 },
];

const renderSixteenNine = () =>
  render(<ScreenSizeCalculator tool="16_9" ratios={SIXTEEN_NINE_RATIOS} defaultDiagonal="27" />);
const renderUltrawide = () =>
  render(<ScreenSizeCalculator tool="ultrawide" ratios={ULTRAWIDE_RATIOS} defaultDiagonal="34" />);

const result = () => screen.getByTestId("screen-size-result").textContent ?? "";
const diagonal = () => screen.getByTestId("screen-size-diagonal") as HTMLInputElement;
const enter = (value: string) => fireEvent.input(diagonal(), { target: { value } });
const alertText = () => screen.queryByRole("alert")?.textContent ?? null;

const row16 = (d: number) => SIXTEEN_NINE_SCREEN_ROWS.find(r => r.diagonalIn === d)!;
const rowUw = (resolution: string) => ULTRAWIDE_SCREEN_ROWS.find(r => r.resolution === resolution)!;

beforeEach(() => {
  analytics.trackInteractionEvent.mockClear();
  analytics.useToolTracking.mockClear();
});

describe("ScreenSizeCalculator", () => {
  it("16:9 default render shows the 27 in values and no ratio picker or 16:9 line", () => {
    const { container } = renderSixteenNine();
    expect(diagonal().value).toBe("27");
    expect(result()).toContain("23.53 × 13.24 in");
    expect(result()).toContain("59.8 × 33.6 cm");
    expect(result()).toContain("Area 311.5 sq in");
    expect(result()).not.toContain("16:9 picture");
    expect(container.querySelectorAll('[data-testid^="screen-size-ratio-"]')).toHaveLength(0);
    expect(screen.getByTestId("screen-size-result")).toHaveAttribute("aria-live", "polite");
  });

  it("ultrawide default render shows the 34 in 43:18 values and the 16:9 line", () => {
    renderUltrawide();
    expect(diagonal().value).toBe("34");
    expect(result()).toContain("31.36 × 13.13 in");
    expect(result()).toContain("79.7 × 33.3 cm");
    expect(result()).toContain(`Area ${rowUw("3440 × 1440").areaSqIn} sq in`);
    expect(screen.getByTestId("screen-size-sixteen-nine").textContent).toBe(
      "16:9 picture: 23.34 in wide, 4.01 in bars each side, same as a 26.78 in 16:9 screen.",
    );
    expect(screen.getByRole("radiogroup", { name: "Screen ratio" })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Diagonal unit" })).toBe(screen.getByTestId("screen-size-unit"));
  });

  it("typing 120 on the 16:9 widget shows the 120 in size", () => {
    renderSixteenNine();
    enter("120");
    expect(result()).toContain("104.59 × 58.83 in");
    expect(result()).toContain("265.7 × 149.4 cm");
  });

  it("switching to cm with text 100 shows 34.31 × 19.30 in and keeps the text", () => {
    renderSixteenNine();
    enter("100");
    fireEvent.click(screen.getByTestId("screen-size-unit-cm"));
    expect(diagonal().value).toBe("100");
    expect(result()).toContain("34.31 × 19.30 in");
    expect(result()).toContain("87.2 × 49.0 cm");
  });

  it("unit switch with 34 reinterprets the text as 34 cm", () => {
    renderSixteenNine();
    enter("34");
    fireEvent.click(screen.getByTestId("screen-size-unit-cm"));
    expect(diagonal().value).toBe("34");
    const expected = deriveScreenSize(16n, 9n, inchesFromCm(frac(34n)));
    expect(result()).toContain(`${expected.widthIn} × ${expected.heightIn} in`);
    expect(result()).toContain(`${expected.widthCm} × ${expected.heightCm} cm`);
  });

  it("selecting 32:9 and typing 49 shows the super ultrawide size and the 16:9 line", () => {
    renderUltrawide();
    fireEvent.click(screen.getByTestId("screen-size-ratio-32:9"));
    enter("49");
    expect(result()).toContain("47.17 × 13.27 in");
    const line = screen.getByTestId("screen-size-sixteen-nine").textContent ?? "";
    expect(line).toContain("23.58");
    expect(line).toContain("11.79");
    expect(line).toContain("27.06");
  });

  it("7:3 on the ultrawide widget shows the 16:9 line", () => {
    renderUltrawide();
    fireEvent.click(screen.getByTestId("screen-size-ratio-7:3"));
    expect(screen.getByTestId("screen-size-sixteen-nine")).toBeInTheDocument();
  });

  it("parse errors show the parsePositive message, a dash result and aria-invalid", () => {
    renderSixteenNine();
    for (const [text, message] of [
      ["", "Required"],
      ["abc", "Enter a number"],
      ["-5", "Must be positive"],
      ["0", "Must be greater than 0"],
      ["1.1234567", "Max 6 decimals"],
    ] as const) {
      enter(text);
      expect(alertText(), text).toBe(message);
      expect(screen.getByTestId("screen-size-result").querySelector(".text-2xl")?.textContent).toBe("—");
      expect(result()).not.toContain(" cm");
      expect(diagonal()).toHaveAttribute("aria-invalid", "true");
    }
    enter("27");
    expect(alertText()).toBeNull();
    expect(diagonal().getAttribute("aria-invalid")).not.toBe("true");
  });

  it("enforces the 1 to 1000 in range", () => {
    renderSixteenNine();
    for (const text of ["0.5", "1001"]) {
      enter(text);
      expect(alertText(), text).toBe("Enter a diagonal from 1 to 1000 in.");
      expect(diagonal()).toHaveAttribute("aria-invalid", "true");
      expect(diagonal()).toHaveAccessibleDescription("Enter a diagonal from 1 to 1000 in.");
    }
    for (const text of ["1", "1000"]) {
      enter(text);
      expect(alertText(), text).toBeNull();
      expect(diagonal().getAttribute("aria-invalid")).not.toBe("true");
    }
  });

  it("enforces the 2.54 to 2540 cm range", () => {
    renderSixteenNine();
    fireEvent.click(screen.getByTestId("screen-size-unit-cm"));
    for (const text of ["2.5", "2541"]) {
      enter(text);
      expect(alertText(), text).toBe("Enter a diagonal from 2.54 to 2540 cm.");
      expect(diagonal()).toHaveAttribute("aria-invalid", "true");
      expect(diagonal()).toHaveAccessibleDescription("Enter a diagonal from 2.54 to 2540 cm.");
    }
    for (const text of ["2.54", "2540"]) {
      enter(text);
      expect(alertText(), text).toBeNull();
      expect(diagonal().getAttribute("aria-invalid")).not.toBe("true");
    }
    enter("2540");
    const max = deriveScreenSize(16n, 9n, frac(1000n));
    expect(result()).toContain(`${max.widthIn} × ${max.heightIn} in`);
  });
});

describe("ScreenSizeCalculator analytics", () => {
  it("three valid edits send exactly one preset_select", () => {
    renderSixteenNine();
    enter("30");
    enter("31");
    enter("32");
    expect(analytics.trackInteractionEvent).toHaveBeenCalledTimes(1);
    expect(analytics.trackInteractionEvent).toHaveBeenCalledWith("preset_select", {
      tool: "16_9",
      calculation_mode: "solve",
      preset: "screen_size",
    });
  });

  it("an invalid first edit sends nothing; the first valid edit after it sends one", () => {
    renderUltrawide();
    enter("abc");
    expect(analytics.trackInteractionEvent).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("screen-size-ratio-12:5"));
    expect(analytics.trackInteractionEvent).not.toHaveBeenCalled();
    enter("38");
    fireEvent.click(screen.getByTestId("screen-size-ratio-32:9"));
    fireEvent.click(screen.getByTestId("screen-size-unit-cm"));
    expect(analytics.trackInteractionEvent).toHaveBeenCalledTimes(1);
    expect(analytics.trackInteractionEvent).toHaveBeenCalledWith("preset_select", {
      tool: "ultrawide",
      calculation_mode: "solve",
      preset: "screen_size",
    });
  });

  it("the default render sends nothing and never sends tool_first_interact", () => {
    renderSixteenNine();
    expect(analytics.trackInteractionEvent).not.toHaveBeenCalled();
    enter("40");
    fireEvent.click(screen.getByTestId("screen-size-unit-cm"));
    const names = analytics.trackInteractionEvent.mock.calls.map(call => call[0]);
    expect(names).not.toContain("tool_first_interact");
    expect(analytics.useToolTracking).not.toHaveBeenCalled();
    const src = readFileSync(resolve(process.cwd(), "src/components/v3/ScreenSizeCalculator.tsx"), "utf8");
    expect(src).not.toContain("useToolTracking");
  });
});

describe("FAQ text matches the lib output", () => {
  const r27 = row16(27);
  const r100 = row16(100);
  const r120 = row16(120);
  const uw34 = rowUw("3440 × 1440");
  const uw49 = rowUw("5120 × 1440");
  const sixteenNineText = SIXTEEN_NINE_FAQS.map(f => f.answer).join(" ");
  const ultrawideText = ULTRAWIDE_FAQS.map(f => f.answer).join(" ");

  it("has four questions on each page matching the rendered disclosures", () => {
    expect(SIXTEEN_NINE_FAQS).toHaveLength(4);
    expect(ULTRAWIDE_FAQS).toHaveLength(4);

    for (const [route, expected, sectionId] of [
      [SixteenNineRoute, SIXTEEN_NINE_FAQS, "sixteen-nine-questions"],
      [UltrawideRoute, ULTRAWIDE_FAQS, "ultrawide-questions"],
    ] as const) {
      const Page = route.options.component!;
      const { container, unmount } = render(createElement(Page));
      const heading = container.querySelector(`#${sectionId}`);
      expect(heading, sectionId).not.toBeNull();
      const details = Array.from(heading!.closest("section")!.querySelectorAll("details"));
      expect(details).toHaveLength(expected.length);
      details.forEach((d, i) => {
        expect(d.querySelector("summary")!.textContent).toBe(expected[i]!.question);
        expect(d.querySelector("p")!.textContent).toBe(expected[i]!.answer);
      });
      unmount();
    }
  });

  it("16:9 answers use the computed sizes", () => {
    const pairs: [string, string][] = [
      ["23.53", r27.widthIn],
      ["13.24", r27.heightIn],
      ["59.8", r27.widthCm],
      ["33.6", r27.heightCm],
      ["104.59", r120.widthIn],
      ["58.83", r120.heightIn],
      ["265.7", r120.widthCm],
      ["149.4", r120.heightCm],
      ["87.16", r100.widthIn],
      ["49.03", r100.heightIn],
      ["221.4", r100.widthCm],
      ["124.5", r100.heightCm],
    ];
    for (const [value, computed] of pairs) {
      expect(computed).toBe(value);
      expect(sixteenNineText).toContain(value);
    }
  });

  it("ultrawide answers use the computed sizes", () => {
    const pairs: [string, string][] = [
      ["31.36", uw34.widthIn],
      ["13.13", uw34.heightIn],
      ["23.34", uw34.pictureWidthIn],
      ["4.01", uw34.barEachSideIn],
      ["26.78", uw34.equivalentDiagonalIn],
      ["47.17", uw49.widthIn],
      ["13.27", uw49.heightIn],
      ["119.8", uw49.widthCm],
      ["33.7", uw49.heightCm],
      ["23.58", uw49.pictureWidthIn],
      ["27.06", uw49.equivalentDiagonalIn],
      ["23.53", r27.widthIn],
      ["13.24", r27.heightIn],
    ];
    for (const [value, computed] of pairs) {
      expect(computed).toBe(value);
      expect(ultrawideText).toContain(value);
    }
  });

  it("the stated differences are 0.11 in and 7.83 in", () => {
    const h = (v: string) => BigInt(v.replace(".", ""));
    expect(h(r27.heightIn) - h(uw34.heightIn)).toBe(11n);
    expect(h(uw34.widthIn) - h(r27.widthIn)).toBe(783n);
    expect(ultrawideText).toContain("about 0.11 in");
    expect(ultrawideText).toContain("about 7.83 in wider");
  });
});

describe("guide FAQ parity", () => {
  it("GUIDE_FAQS equals the heading and paragraph pairs of the JSON faq section", () => {
    const section = guide.sections.find(s => s.id === "faq")!;
    const pairs: { question: string; answer: string }[] = [];
    section.blocks.forEach((block, i) => {
      if (block.kind !== "heading") return;
      const next = section.blocks[i + 1];
      expect(next?.kind).toBe("paragraph");
      pairs.push({ question: block.text ?? "", answer: next?.text ?? "" });
    });
    expect(pairs).toHaveLength(5);
    expect(GUIDE_FAQS).toEqual(pairs);
  });
});

describe("FAQPage JSON-LD", () => {
  type Graph = Record<string, unknown>[];
  const graphOf = (scripts: { type: string; children: string }[]): Graph => {
    expect(scripts).toHaveLength(1);
    expect(scripts[0]!.type).toBe("application/ld+json");
    return (JSON.parse(scripts[0]!.children) as { "@graph": Graph })["@graph"];
  };

  const cases = [
    {
      path: "/16-9-aspect-ratio-calculator" as const,
      title: "16:9 Aspect Ratio Calculator — Width & Height in Pixels",
      tool: true,
      updated: "2026-11-29",
      faqs: SIXTEEN_NINE_FAQS,
      count: 4,
      second: "WebApplication",
    },
    {
      path: "/ultrawide-aspect-ratio-calculator" as const,
      title: "Ultrawide Aspect Ratio Calculator — True Pixel Ratios & 21:9",
      tool: true,
      updated: "2026-11-29",
      faqs: ULTRAWIDE_FAQS,
      count: 4,
      second: "WebApplication",
    },
    {
      path: "/what-is-aspect-ratio" as const,
      title: "What Is Aspect Ratio? A Visual Guide with Examples",
      tool: false,
      updated: "2026-11-29",
      faqs: GUIDE_FAQS,
      count: 5,
      second: "WebPage",
    },
  ];

  for (const c of cases) {
    it(`${c.path} emits one script with FAQPage last and ${c.count} questions`, () => {
      const graph = graphOf(seoScripts(c.title, "Description", c.path, c.tool, c.updated, c.faqs));
      const without = graphOf(seoScripts(c.title, "Description", c.path, c.tool, c.updated));
      expect(graph[0]!["@type"]).toBe("WebSite");
      expect(graph[1]!["@type"]).toBe(c.second);
      expect(graph.slice(0, -1)).toEqual(without);
      const faq = graph.at(-1)!;
      expect(faq["@type"]).toBe("FAQPage");
      const entities = faq["mainEntity"] as { name: string; acceptedAnswer: { text: string } }[];
      expect(entities).toHaveLength(c.count);
      entities.forEach((q, i) => {
        expect(q.name).toBe(c.faqs[i]!.question);
        expect(q.acceptedAnswer.text).toBe(c.faqs[i]!.answer);
      });
    });
  }
});

describe("source contracts", () => {
  const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf8");

  it("guide-faqs.ts has no import statement and calculator routes export only Route", () => {
    const guideSrc = read("src/content/guide-faqs.ts");
    expect(guideSrc).not.toMatch(/\bimport\b/);
    expect(guideSrc).not.toMatch(/\brequire\s*\(/);

    for (const routeFile of [
      "src/routes/16-9-aspect-ratio-calculator.tsx",
      "src/routes/ultrawide-aspect-ratio-calculator.tsx",
    ]) {
      const exports = Array.from(read(routeFile).matchAll(/^export\s+(?:const|function|type)\s+(\w+)/gm)).map(
        m => m[1],
      );
      expect(exports, routeFile).toEqual(["Route"]);
    }
  });

  const ROUTES = [
    {
      file: "src/routes/16-9-aspect-ratio-calculator.tsx",
      call: 'seoScripts(TITLE, DESCRIPTION, PATH, true, "2026-11-29", SIXTEEN_NINE_FAQS)',
    },
    {
      file: "src/routes/ultrawide-aspect-ratio-calculator.tsx",
      call: 'seoScripts(TITLE, DESCRIPTION, "/ultrawide-aspect-ratio-calculator", true, "2026-11-29", ULTRAWIDE_FAQS)',
    },
    {
      file: "src/routes/what-is-aspect-ratio.tsx",
      call: 'seoScripts(TITLE, DESCRIPTION, "/what-is-aspect-ratio", false, UPDATED, GUIDE_FAQS)',
    },
  ];

  for (const { file, call } of ROUTES) {
    it(`${file} head uses only @/lib/seo and @/content/* imports`, () => {
      const src = read(file);
      const head = src.match(/head:\s*\(\)\s*=>\s*\(\{([\s\S]*?)\n\s*\}\),/)?.[1];
      expect(head, file).toBeDefined();
      expect(head).toContain(call);
      expect(head).not.toMatch(/screen-size|ScreenSizeCalculator/);

      const imported = new Map<string, string>();
      for (const m of src.matchAll(/^import\s+(?!["'])([^;]*?)\s+from\s+"([^"]+)";/gm)) {
        const names = m[1]!.replace(/[{}]/g, " ").split(",");
        for (const raw of names) {
          const name = raw.trim().replace(/^type\s+/, "").split(/\s+as\s+/).pop()!.trim();
          if (name) imported.set(name, m[2]!);
        }
      }
      expect(imported.size).toBeGreaterThan(0);
      for (const [name, from] of imported) {
        if (!new RegExp(`\\b${name}\\b`).test(head!)) continue;
        expect(from === "@/lib/seo" || from.startsWith("@/content/"), `${file}: ${name} from ${from}`).toBe(true);
      }
    });
  }
});
