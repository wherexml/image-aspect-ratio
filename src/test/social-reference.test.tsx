import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const originState = vi.hoisted(() => ({ origin: "https://example.com" as string | null }));

vi.mock("@/lib/site", async importOriginal => {
  const actual = await importOriginal<typeof import("@/lib/site")>();
  return {
    ...actual,
    canonicalUrl: (path: Parameters<typeof actual.canonicalUrl>[0], config?: Parameters<typeof actual.canonicalUrl>[1]) =>
      config ? actual.canonicalUrl(path, config) : originState.origin ? `${originState.origin}${path}` : null,
  };
});

vi.mock("@tanstack/react-router", async importOriginal => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  const { createElement } = await import("react");
  return {
    ...actual,
    Link: ({ to, children, className }: { to: string; children?: ReactNode; className?: string }) =>
      createElement("a", { href: to, className }, children),
  };
});

import { SocialPlatformStudioV2 } from "@/components/v2/SocialRatioV2";
import { HUB_FAQS, SocialHubReference, SocialPlatformReference } from "@/components/v3/SocialReference";
import { IMAGE_PLACEMENTS, PLACEMENTS_CHECKED } from "@/content/image-placements";
import { SOCIAL_PAGES, SOCIAL_UPDATED, type SocialRatioPage } from "@/content/social-ratios";
import { CONTENT_UPDATED, seoScripts } from "@/lib/seo";
import { SITE_PAGES } from "@/lib/site";
import { deriveLadderRow, deriveReframeRow } from "@/lib/social-specs";

type Path = SocialRatioPage["path"];
const PATHS: Path[] = [
  "/tiktok-aspect-ratio",
  "/youtube-aspect-ratio",
  "/instagram-reel-aspect-ratio",
  "/instagram-story-aspect-ratio",
  "/youtube-shorts-aspect-ratio",
];
const LADDER_ROWS: Record<Path, number> = {
  "/tiktok-aspect-ratio": 5,
  "/youtube-aspect-ratio": 6,
  "/instagram-reel-aspect-ratio": 4,
  "/instagram-story-aspect-ratio": 4,
  "/youtube-shorts-aspect-ratio": 4,
};
const WITH_SAFE_AREA: Path[] = ["/tiktok-aspect-ratio", "/instagram-reel-aspect-ratio", "/youtube-shorts-aspect-ratio"];
const SOURCED_STATUS = ["Listed by source", "Ad minimum", "Ad recommendation"];

const page = (path: Path) => SOCIAL_PAGES.find(p => p.path === path)!;

type Graph = Record<string, unknown>[];
function graphOf(scripts: { type: string; children: string }[]): Graph {
  expect(scripts).toHaveLength(1);
  expect(scripts[0]!.type).toBe("application/ld+json");
  return (JSON.parse(scripts[0]!.children) as { "@graph": Graph })["@graph"];
}

// Frozen baseline snapshots captured verbatim from commit 0e0c2e7 (before the faqs parameter).
const BASELINE_0E0C2E7 = {
  withOrigin: {
    sixteenNine: [
      {
        type: "application/ld+json",
        children:
          '{"@context":"https://schema.org","@graph":[{"@type":"WebSite","name":"Image Aspect Ratio Calculator","alternateName":"Image Aspect Ratio","inLanguage":"en","sameAs":["https://github.com/wherexml/image-aspect-ratio"],"author":{"@type":"Person","name":"wherexml","url":"https://github.com/wherexml"},"@id":"https://example.com/#website","url":"https://example.com/"},{"@type":"WebApplication","name":"16:9 Aspect Ratio Calculator","description":"Enter a width or height to get the matching 16:9 size in whole pixels, with exact and rounded results. Apply 720p, 1080p, 1440p or 4K in one click.","inLanguage":"en","author":{"@type":"Person","name":"wherexml","url":"https://github.com/wherexml"},"dateModified":"2026-11-29","@id":"https://example.com/16-9-aspect-ratio-calculator#app","url":"https://example.com/16-9-aspect-ratio-calculator","applicationCategory":"UtilitiesApplication","operatingSystem":"Any","browserRequirements":"Requires JavaScript and a modern web browser","isAccessibleForFree":true,"offers":{"@type":"Offer","price":0,"priceCurrency":"USD"},"mainEntityOfPage":{"@id":"https://example.com/16-9-aspect-ratio-calculator#page"}},{"@type":"WebPage","name":"16:9 Aspect Ratio Calculator — Width & Height in Pixels","description":"Enter a width or height to get the matching 16:9 size in whole pixels, with exact and rounded results. Apply 720p, 1080p, 1440p or 4K in one click.","inLanguage":"en","dateModified":"2026-11-29","@id":"https://example.com/16-9-aspect-ratio-calculator#page","url":"https://example.com/16-9-aspect-ratio-calculator","mainEntity":{"@id":"https://example.com/16-9-aspect-ratio-calculator#app"},"isPartOf":{"@id":"https://example.com/#website"},"breadcrumb":{"@id":"https://example.com/16-9-aspect-ratio-calculator#breadcrumb"}},{"@type":"BreadcrumbList","@id":"https://example.com/16-9-aspect-ratio-calculator#breadcrumb","itemListElement":[{"@type":"ListItem","position":1,"name":"Image ratio","item":"https://example.com/"},{"@type":"ListItem","position":2,"name":"16:9 calculator","item":"https://example.com/16-9-aspect-ratio-calculator"}]}]}',
      },
    ],
    about: [
      {
        type: "application/ld+json",
        children:
          '{"@context":"https://schema.org","@graph":[{"@type":"WebSite","name":"Image Aspect Ratio Calculator","alternateName":"Image Aspect Ratio","inLanguage":"en","sameAs":["https://github.com/wherexml/image-aspect-ratio"],"author":{"@type":"Person","name":"wherexml","url":"https://github.com/wherexml"},"@id":"https://example.com/#website","url":"https://example.com/"},{"@type":"WebPage","name":"About — Image Aspect Ratio Calculator","description":"About Aspect Ratio Calculator: image ratio and dimension tools, video and ultrawide calculators, how results are calculated, and preview limits.","inLanguage":"en","author":{"@type":"Person","name":"wherexml","url":"https://github.com/wherexml"},"dateModified":"2026-11-22","@id":"https://example.com/about#page","url":"https://example.com/about","isPartOf":{"@id":"https://example.com/#website"},"breadcrumb":{"@id":"https://example.com/about#breadcrumb"}},{"@type":"BreadcrumbList","@id":"https://example.com/about#breadcrumb","itemListElement":[{"@type":"ListItem","position":1,"name":"Image ratio","item":"https://example.com/"},{"@type":"ListItem","position":2,"name":"About","item":"https://example.com/about"}]}]}',
      },
    ],
  },
  withoutOrigin: {
    sixteenNine: [
      {
        type: "application/ld+json",
        children:
          '{"@context":"https://schema.org","@graph":[{"@type":"WebSite","name":"Image Aspect Ratio Calculator","alternateName":"Image Aspect Ratio","inLanguage":"en","sameAs":["https://github.com/wherexml/image-aspect-ratio"],"author":{"@type":"Person","name":"wherexml","url":"https://github.com/wherexml"}},{"@type":"WebApplication","name":"16:9 Aspect Ratio Calculator","description":"Enter a width or height to get the matching 16:9 size in whole pixels, with exact and rounded results. Apply 720p, 1080p, 1440p or 4K in one click.","inLanguage":"en","author":{"@type":"Person","name":"wherexml","url":"https://github.com/wherexml"},"dateModified":"2026-11-29","applicationCategory":"UtilitiesApplication","operatingSystem":"Any","browserRequirements":"Requires JavaScript and a modern web browser","isAccessibleForFree":true,"offers":{"@type":"Offer","price":0,"priceCurrency":"USD"}},{"@type":"WebPage","name":"16:9 Aspect Ratio Calculator — Width & Height in Pixels","description":"Enter a width or height to get the matching 16:9 size in whole pixels, with exact and rounded results. Apply 720p, 1080p, 1440p or 4K in one click.","inLanguage":"en","dateModified":"2026-11-29"}]}',
      },
    ],
    about: [
      {
        type: "application/ld+json",
        children:
          '{"@context":"https://schema.org","@graph":[{"@type":"WebSite","name":"Image Aspect Ratio Calculator","alternateName":"Image Aspect Ratio","inLanguage":"en","sameAs":["https://github.com/wherexml/image-aspect-ratio"],"author":{"@type":"Person","name":"wherexml","url":"https://github.com/wherexml"}},{"@type":"WebPage","name":"About — Image Aspect Ratio Calculator","description":"About Aspect Ratio Calculator: image ratio and dimension tools, video and ultrawide calculators, how results are calculated, and preview limits.","inLanguage":"en","author":{"@type":"Person","name":"wherexml","url":"https://github.com/wherexml"},"dateModified":"2026-11-22"}]}',
      },
    ],
  },
};

const SIXTEEN_NINE = {
  title: "16:9 Aspect Ratio Calculator — Width & Height in Pixels",
  description:
    "Enter a width or height to get the matching 16:9 size in whole pixels, with exact and rounded results. Apply 720p, 1080p, 1440p or 4K in one click.",
};
const ABOUT = {
  title: "About — Image Aspect Ratio Calculator",
  description:
    "About Aspect Ratio Calculator: image ratio and dimension tools, video and ultrawide calculators, how results are calculated, and preview limits.",
};
const HUB = {
  title: "Social Media Aspect Ratios — Instagram, YouTube & TikTok",
  description:
    "Find aspect ratios, safe zones, and pixel dimensions for Instagram Reels, Stories, 3:4 grids, YouTube videos & Shorts, TikTok, and 1200×630 OG cards.",
};

afterEach(() => {
  originState.origin = "https://example.com";
});

describe("SocialPlatformReference", () => {
  it("renders two tables with the expected rows and a safe area only on TikTok, Reels and Shorts", () => {
    for (const path of PATHS) {
      const { container, unmount } = render(<SocialPlatformReference path={path} />);
      const tables = container.querySelectorAll("table");
      expect(tables, path).toHaveLength(2);
      expect(tables[0]!.querySelectorAll("tbody tr"), path).toHaveLength(LADDER_ROWS[path]);
      expect(tables[1]!.querySelectorAll("tbody tr"), path).toHaveLength(5);
      for (const table of Array.from(tables)) {
        const region = table.closest('[role="region"]')!;
        expect(region.getAttribute("tabindex")).toBe("0");
        expect(container.querySelector(`#${region.getAttribute("aria-labelledby")}`)?.tagName).toBe("H2");
        expect(table.querySelectorAll('th[scope="col"]').length).toBeGreaterThan(0);
        expect(table.querySelectorAll('tbody th[scope="row"]').length).toBe(table.querySelectorAll("tbody tr").length);
      }

      const safe = screen.queryByTestId("social-ref-safe");
      if (WITH_SAFE_AREA.includes(path)) {
        expect(safe, path).not.toBeNull();
        const svg = safe!.querySelector("svg")!;
        expect(svg.getAttribute("role")).toBe("img");
        expect(svg.querySelector("title")?.textContent).toBeTruthy();
        expect(svg.querySelector("desc")?.textContent).toBeTruthy();
        expect(safe!.textContent).toContain("Planning guide on a 1080 × 1920 frame.");
        expect(safe!.textContent!.toLowerCase()).not.toContain("official");
        expect(safe!.querySelector('a[href="/safe-zone-checker"]')?.textContent).toBe(
          "Test a real frame in the safe zone checker",
        );
      } else {
        expect(safe, path).toBeNull();
      }

      expect(screen.getByTestId("social-ref-tools").querySelectorAll("li")).toHaveLength(3);
      expect(container.textContent).toContain(`${page(path).name} sizes in pixels`);
      unmount();
    }
  });

  it("shows the safe area numbers in the description list", () => {
    const expected: [Path, string][] = [
      ["/tiktok-aspect-ratio", "848 × 1180 px"],
      ["/instagram-reel-aspect-ratio", "888 × 1060 px"],
      ["/youtube-shorts-aspect-ratio", "864 × 1188 px"],
    ];
    for (const [path, safeSize] of expected) {
      const { unmount } = render(<SocialPlatformReference path={path} />);
      const block = screen.getByTestId("social-ref-safe");
      const dl = block.querySelector("dl")!;
      expect(dl.textContent).toContain(safeSize);
      for (const text of Array.from(block.querySelectorAll("svg text"))) {
        for (const num of text.textContent!.match(/\d+/g) ?? []) expect(dl.textContent).toContain(num);
      }
      const reels = path === "/instagram-reel-aspect-ratio";
      expect(block.textContent!.includes("1080 × 1440"), path).toBe(reels);
      expect(block.querySelectorAll('line[stroke="#0EA5E9"], g[stroke="#0EA5E9"] line').length > 0).toBe(reels);
      unmount();
    }
  });

  it("links every sourced status to a URL from the page sources", () => {
    for (const path of PATHS) {
      const p = page(path);
      const urls = p.sources.map(s => s.url);
      const { container, unmount } = render(<SocialPlatformReference path={path} />);
      const statusCells = Array.from(container.querySelectorAll("table")[0]!.querySelectorAll("tbody tr td:last-child"));
      const sourced = statusCells.filter(td => SOURCED_STATUS.includes(td.textContent!));
      expect(sourced.length).toBe(p.ladder!.filter(r => r.source !== undefined).length);
      for (const td of sourced) {
        const a = td.querySelector("a");
        expect(a, `${path} ${td.textContent}`).not.toBeNull();
        expect(urls).toContain(a!.getAttribute("href"));
        expect(a!.getAttribute("target")).toBe("_blank");
        expect(a!.getAttribute("rel")).toBe("noopener noreferrer");
      }
      for (const td of statusCells.filter(td => td.textContent === "Example canvas")) {
        expect(td.querySelector("a")).toBeNull();
      }
      unmount();
    }
  });

  it("cites the Shorts thumbnail image record without adding a page source", () => {
    const shorts = page("/youtube-shorts-aspect-ratio");
    const record = IMAGE_PLACEMENTS.find(p => p.id === "youtube-shorts-thumbnail")!;
    expect(shorts.sources.map(s => s.url)).not.toContain(record.source);
    render(<SocialPlatformReference path="/youtube-shorts-aspect-ratio" />);
    const link = screen.getByText("Image asset").closest("a")!;
    expect(link.getAttribute("href")).toBe(record.source);
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("keeps internal links inside SITE_PAGES and away from preview, home and calculator routes", () => {
    for (const path of PATHS) {
      const { container, unmount } = render(<SocialPlatformReference path={path} />);
      const internal = Array.from(container.querySelectorAll("a"))
        .map(a => a.getAttribute("href")!)
        .filter(href => href.startsWith("/"));
      expect(internal.length).toBeGreaterThan(0);
      for (const href of internal) {
        expect((SITE_PAGES as readonly string[]).includes(href), href).toBe(true);
        expect(href.startsWith("/v2")).toBe(false);
        expect(href.startsWith("/v3")).toBe(false);
        expect(href).not.toBe("/");
        expect(href).not.toBe("/calculator");
      }
      unmount();
    }
  });
});

describe("FAQPage JSON-LD", () => {
  it("appends one FAQPage node whose text equals the visible questions on every platform page", () => {
    for (const path of PATHS) {
      const p = page(path);
      const graph = graphOf(seoScripts(p.title, p.description, p.path, true, SOCIAL_UPDATED, p.questions));
      expect(graph[0]!["@type"]).toBe("WebSite");
      expect(graph[1]!["@type"]).toBe("WebApplication");
      const faq = graph.at(-1)!;
      expect(faq["@type"]).toBe("FAQPage");
      expect(graph.filter(n => n["@type"] === "FAQPage")).toHaveLength(1);
      expect(faq["@id"]).toBe(`https://example.com${path}#faq`);
      expect(faq["url"]).toBe(`https://example.com${path}`);
      const entities = faq["mainEntity"] as { "@type": string; name: string; acceptedAnswer: { "@type": string; text: string } }[];
      expect(entities.length).toBe(p.questions.length);
      expect(entities.length).toBe(5);

      const { container, unmount } = render(
        <SocialPlatformStudioV2 path={path} reference={<SocialPlatformReference path={path} />} />,
      );
      const visible = Array.from(container.querySelectorAll("details")).filter(d => d.classList.contains("border-b"));
      expect(visible).toHaveLength(5);
      entities.forEach((entity, i) => {
        expect(entity["@type"]).toBe("Question");
        expect(entity.acceptedAnswer["@type"]).toBe("Answer");
        expect(entity.name).toBe(visible[i]!.querySelector("summary")!.textContent);
        expect(entity.acceptedAnswer.text).toBe(visible[i]!.querySelector("p")!.textContent);
        expect(entity.name).toBe(p.questions[i]!.question);
        expect(entity.acceptedAnswer.text).toBe(p.questions[i]!.answer);
      });
      unmount();

      // Without reference (/v2/* routes), keep the original 3 FAQ disclosures and no v3-table.
      const v2Render = render(<SocialPlatformStudioV2 path={path} />);
      const v2Visible = Array.from(v2Render.container.querySelectorAll("details")).filter(d =>
        d.classList.contains("border-b"),
      );
      expect(v2Visible).toHaveLength(3);
      expect(v2Render.container.querySelectorAll(".v3-table")).toHaveLength(0);
      v2Render.unmount();
    }
  });

  it("leaves output unchanged without faqs and omits identity URLs without an origin", () => {
    for (const [origin, expected] of [
      ["https://example.com", BASELINE_0E0C2E7.withOrigin],
      [null, BASELINE_0E0C2E7.withoutOrigin],
    ] as const) {
      originState.origin = origin;
      expect(
        seoScripts(SIXTEEN_NINE.title, SIXTEEN_NINE.description, "/16-9-aspect-ratio-calculator", true, "2026-11-29"),
      ).toEqual(expected.sixteenNine);
      expect(seoScripts(ABOUT.title, ABOUT.description, "/about", false)).toEqual(expected.about);
      expect(seoScripts(ABOUT.title, ABOUT.description, "/about", false, CONTENT_UPDATED, [])).toEqual(expected.about);
    }

    originState.origin = null;
    const p = page("/tiktok-aspect-ratio");
    const faq = graphOf(seoScripts(p.title, p.description, p.path, true, SOCIAL_UPDATED, p.questions)).at(-1)!;
    expect(faq["@type"]).toBe("FAQPage");
    expect(faq["@id"]).toBeUndefined();
    expect(faq["url"]).toBeUndefined();
    expect((faq["mainEntity"] as unknown[]).length).toBe(5);
  });

  it("escapes < in FAQ text inside the single script", () => {
    const [script] = seoScripts("A — B", "C", "/about", false, CONTENT_UPDATED, [{ question: "Is 1 < 2?", answer: "<b>Yes</b>" }]);
    expect(script!.children).not.toContain("<");
    expect(graphOf([script!]).at(-1)!["mainEntity"]).toEqual([
      { "@type": "Question", name: "Is 1 < 2?", acceptedAnswer: { "@type": "Answer", text: "<b>Yes</b>" } },
    ]);
  });
});

describe("SocialHubReference", () => {
  it("renders five platform rows and three questions", () => {
    const { container } = render(<SocialHubReference />);
    const rows = container.querySelectorAll("table tbody tr");
    expect(rows).toHaveLength(5);
    const hrefs = Array.from(rows).map(r => r.querySelector("a")!.getAttribute("href"));
    expect(hrefs).toEqual(SOCIAL_PAGES.map(p => p.path));
    expect(rows[0]!.textContent).toContain("1080 × 1920");
    expect(rows[0]!.textContent).toContain("9:16");
    expect(rows[0]!.textContent).toContain("2.07 MP");
    expect(rows[1]!.textContent).toContain("16:9");
    const details = container.querySelectorAll("details");
    expect(details).toHaveLength(3);
    details.forEach((d, i) => {
      expect(d.querySelector("summary")!.textContent).toBe(HUB_FAQS[i]!.question);
      expect(d.querySelector("p")!.textContent).toBe(HUB_FAQS[i]!.answer);
    });
  });

  it("keeps the hub WebPage node and appends a three-question FAQPage", () => {
    const graph = graphOf(seoScripts(HUB.title, HUB.description, "/social-media", false, PLACEMENTS_CHECKED, HUB_FAQS));
    expect(graph[0]!["@type"]).toBe("WebSite");
    expect(graph[1]!["@type"]).toBe("WebPage");
    const faq = graph.at(-1)!;
    expect(faq["@type"]).toBe("FAQPage");
    expect((faq["mainEntity"] as unknown[]).length).toBe(3);
  });
});

describe("SocialPlatformStudioV2 divisibility", () => {
  it("shows W ÷8 and H ÷16 for the default TikTok frame", () => {
    render(<SocialPlatformStudioV2 path="/tiktok-aspect-ratio" />);
    const chips = screen.getByTestId("v2-social-divisibility").textContent;
    expect(chips).toContain("W ÷8");
    expect(chips).toContain("H ÷16");
    expect(screen.queryByTestId("v2-social-even-suggestion")).toBeNull();
    expect(screen.getByTestId("v2-social-result").textContent).toContain("1,080 × 1,920 px");
  });

  it("suggests the nearest even frame for an odd YouTube width", () => {
    render(<SocialPlatformStudioV2 path="/youtube-aspect-ratio" />);
    fireEvent.input(screen.getByTestId("v2-social-px-input"), { target: { value: "1001" } });
    expect(screen.getByTestId("v2-social-result").textContent).toContain("1,001 × 563 px");
    expect(screen.getByTestId("v2-social-divisibility").textContent).toContain("W odd");
    expect(screen.getByTestId("v2-social-even-suggestion").textContent).toContain("1,002 × 564");
  });

  it("hides chips and the even line for decimal input", () => {
    render(<SocialPlatformStudioV2 path="/tiktok-aspect-ratio" />);
    fireEvent.input(screen.getByTestId("v2-social-px-input"), { target: { value: "1080.5" } });
    expect(screen.queryByTestId("v2-social-divisibility")).toBeNull();
    expect(screen.queryByTestId("v2-social-even-suggestion")).toBeNull();
  });

  it("renders the reference only when passed and derives the checked date", () => {
    const { container, unmount } = render(<SocialPlatformStudioV2 path="/tiktok-aspect-ratio" />);
    expect(container.querySelector("table")).toBeNull();
    const time = container.querySelector(`time[datetime="${SOCIAL_UPDATED}"]`)!;
    const expected = new Date(`${SOCIAL_UPDATED}T00:00:00Z`).toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
    expect(time.textContent).toBe(expected);
    expect(expected).toBe("November 4, 2026");
    unmount();

    const { container: withRef } = render(
      <SocialPlatformStudioV2
        path="/tiktok-aspect-ratio"
        reference={<SocialPlatformReference path="/tiktok-aspect-ratio" />}
      />,
    );
    const ref = withRef.querySelector('[data-testid="social-ref"]')!;
    const calc = withRef.querySelector('section[aria-labelledby="v2-social-calc-heading"]')!;
    expect(calc.compareDocumentPosition(ref) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(ref.nextElementSibling?.classList.contains("grid")).toBe(true);
  });
});

describe("FAQ numbers match the derived tables", () => {
  const vertical = { width: 1080, height: 1920 };
  const answers = (path: Path) => page(path).questions.map(q => q.answer).join(" ");

  it("uses the derived kept percentages, megapixels and bar sizes", () => {
    const wide = deriveReframeRow({ width: 1920, height: 1080 }, vertical);
    expect(wide.kept).toBe("31.64%");
    expect(answers("/tiktok-aspect-ratio")).toContain(wide.kept);
    expect(answers("/instagram-reel-aspect-ratio")).toContain(wide.kept);
    expect(HUB_FAQS[1]!.answer).toContain(wide.kept);
    expect(wide.fill).toContain("656.25");
    expect(answers("/tiktok-aspect-ratio")).toContain("656.25 px");

    const classic = deriveReframeRow({ width: 1440, height: 1080 }, vertical);
    expect(classic.kept).toBe("42.19%");
    expect(answers("/instagram-reel-aspect-ratio")).toContain(classic.kept);

    const square = deriveReframeRow({ width: 1080, height: 1080 }, vertical);
    expect(square.kept).toBe("56.25%");
    expect(answers("/instagram-reel-aspect-ratio")).toContain(square.kept);
    expect(answers("/youtube-shorts-aspect-ratio")).toContain(square.kept);
    expect(square.fit).toContain("420 px bars");
    expect(answers("/youtube-shorts-aspect-ratio")).toContain("420 px");

    const feed = deriveReframeRow({ width: 1080, height: 1350 }, vertical);
    expect(feed.kept).toBe("70.31%");
    expect(feed.fill).toContain("759.38");
    expect(answers("/instagram-story-aspect-ratio")).toContain(feed.kept);
    expect(answers("/instagram-story-aspect-ratio")).toContain("759.38");
    expect(answers("/instagram-story-aspect-ratio")).toContain("285 px");

    const tall = deriveReframeRow({ width: 1080, height: 1920 }, { width: 1920, height: 1080 });
    expect(tall.fit).toContain("607.5 × 1080 px · 656.25 px bars left & right");
    expect(answers("/youtube-aspect-ratio")).toContain("607.5 × 1080 px with 656.25 px bars on the left and right");

    const large = deriveLadderRow({ width: 1440, height: 2560, label: "x", status: "example" });
    const hd = deriveLadderRow({ width: 1080, height: 1920, label: "x", status: "example" });
    expect(large.megapixels).toBe("3.69");
    expect(hd.megapixels).toBe("2.07");
    expect(answers("/instagram-story-aspect-ratio")).toContain("3.69");
    expect(answers("/instagram-story-aspect-ratio")).toContain("2.07");
  });

  it("appends exactly two reviewed questions to every page", () => {
    for (const path of PATHS) expect(page(path).questions, path).toHaveLength(5);
    expect(page("/tiktok-aspect-ratio").questions[3]!.question).toBe("What are the exact 9:16 TikTok sizes in pixels?");
    expect(page("/youtube-aspect-ratio").questions[4]!.question).toBe(
      "Do 1280 × 720, 1920 × 1080 and 3840 × 2160 have even pixel dimensions?",
    );
    expect(HUB_FAQS).toHaveLength(3);
  });
});
