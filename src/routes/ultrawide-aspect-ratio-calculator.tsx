import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { AspectRatioCalculatorV2 } from "@/components/v2/AspectRatioCalculatorV2";
import { ScreenSizeCalculator } from "@/components/v3/ScreenSizeCalculator";
import { V3PageShell } from "@/components/v3/V3PageShell";
import { ULTRAWIDE_SCREEN_ROWS } from "@/lib/screen-size";
import { previewSeoMeta, seoLinks, seoScripts } from "@/lib/seo";
import {
  PROPORTION_STRIP,
  TWENTY_ONE_NINE_QUICK_SIZES,
  ULTRAWIDE_SPECS,
  UWQHD_EXTRA_WIDTH_VS_STRICT,
  type UltrawideSpec,
} from "@/lib/ultrawide-specs";
import { copyTextSafe } from "@/lib/v2-clipboard";

const TITLE = "21:9 Aspect Ratio & Ultrawide Calculator — Pixel Sizes";
const DESCRIPTION =
  "21:9 aspect ratio calculator and pixel dimensions guide. Copy exact 2560×1080 (64:27), 3440×1440 (43:18), 3840×1600, and 5120×2160 ultrawide sizes.";

const ULTRAWIDE_FAQS: readonly { question: string; answer: string }[] = [
  {
    question: "How tall is a 34-inch ultrawide compared with a 27-inch 16:9 monitor?",
    answer:
      "A 34-inch 3440 × 1440 (43:18) panel is about 31.36 in wide and 13.13 in tall. A 27-inch 16:9 panel is about 23.53 × 13.24 in, so the two are within about 0.11 in of each other in height while the ultrawide is about 7.83 in wider.",
  },
  {
    question: "How large is a 16:9 video on a 34-inch ultrawide?",
    answer:
      "At full height it is about 23.34 in wide, with bars of about 4.01 in on each side. The picture is the same size as a 16:9 screen with a diagonal of about 26.78 in.",
  },
  {
    question: "How wide is a 49-inch 32:9 super ultrawide?",
    answer:
      "A 49-inch 5120 × 1440 (32:9) panel is about 47.17 in wide and 13.27 in tall (119.8 × 33.7 cm). A 16:9 picture at full height takes half the panel width, about 23.58 in, like a 27.06-inch 16:9 screen.",
  },
  {
    question: "Do these sizes account for curved panels, bezels or stands?",
    answer:
      "No. They are flat-rectangle geometry from the nominal diagonal and the pixel ratio. Curvature, bezels and the stand change the outside dimensions, so check the manufacturer's drawing before measuring a desk.",
  },
  {
    question: "What pixel dimensions are 21:9 aspect ratio?",
    answer:
      "Common 21:9 ultrawide resolutions include 2560 × 1080 (64:27), 3440 × 1440 (43:18), 3840 × 1600 (12:5), and 5120 × 2160 (64:27). Strict mathematical 21:9 (7:3) equals 2520 × 1080 at 1080p height or 3360 × 1440 at 1440p height.",
  },
  {
    question: "What is 21:9 aspect ratio as a decimal?",
    answer:
      "Strict 21:9 reduces to 7:3, which is about 2.33:1. Real ultrawide monitors marketed as 21:9 sit slightly wider: 64:27 (2560 × 1080 and 5120 × 2160) is about 2.37:1, 43:18 (3440 × 1440) is about 2.39:1, and 12:5 (3840 × 1600) is exactly 2.40:1.",
  },
];

/** Prefix rounded values with an approximation sign; exact values stay plain. */
const px = (value: string, exact: boolean) => `${exact ? "" : "≈ "}${value} px`;

const specFor = (resolution: string): UltrawideSpec => {
  const spec = ULTRAWIDE_SPECS.find(s => s.resolution === resolution);
  if (!spec) throw new Error(`Missing ultrawide spec ${resolution}`);
  return spec;
};

const UWQHD = specFor("3440 × 1440");
const UWFHD = specFor("2560 × 1080");
const FIVE_K_TWO_K = specFor("5120 × 2160");
const DQHD = specFor("5120 × 1440");

const proseLinkClass =
  "font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground";

const ULTRAWIDE_CALC_SCOPE_CSS = `@media (max-width: 1023.98px) {
  [data-scope="ultrawide-calc"] section[aria-label="Calculator"] {
    grid-template-columns: minmax(0, 1fr);
  }
  [data-scope="ultrawide-calc"] section[aria-label="Calculator"] > * {
    min-width: 0;
  }
  [data-scope="ultrawide-calc"] .v2-calc-box {
    max-width: clamp(160px, calc(100vw - 170px), 390px);
    max-height: calc(clamp(160px, calc(100vw - 170px), 390px) * 18 / 43);
  }
}`;

const ULTRAWIDE_RELATED_TOOLS = [
  {
    to: "/calculator",
    title: "General aspect ratio calculator",
    description: "Solve any width, height, or custom decimal ratio beyond ultrawide displays.",
  },
  {
    to: "/video-aspect-ratio",
    title: "Video aspect ratio simulator",
    description: "Compare how 16:9 widescreen and 9:16 vertical footage fits different screens.",
  },
  {
    to: "/make-image-square",
    title: "Make image square (1:1)",
    description: "Convert wide screenshots or photos into 1:1 squares with padding or crop.",
  },
  {
    to: "/social-media",
    title: "Social media aspect ratios",
    description: "See pixel dimensions for TikTok, Instagram Reels, Stories, and YouTube.",
  },
  {
    to: "/tiktok-aspect-ratio",
    title: "TikTok aspect ratio",
    description: "Check 9:16 (1080 × 1920) vertical video sizing when repurposing widescreen clips.",
  },
  {
    to: "/instagram-reel-aspect-ratio",
    title: "Instagram Reel aspect ratio",
    description: "Plan 9:16 Reels frames and verify how wide visuals crop on profile grids.",
  },
  {
    to: "/",
    title: "Image aspect ratio checker",
    description: "Drop an ultrawide screenshot to verify pixel ratio & off-by-one crops offline.",
  },
  {
    to: "/what-is-aspect-ratio",
    title: "What is aspect ratio? Visual guide",
    description: "Understand exact ratio math, Fit vs. Fill padding, and common display dimensions.",
  },
] as const;

export const Route = createFileRoute("/ultrawide-aspect-ratio-calculator")({
  head: () => ({
    scripts: seoScripts(TITLE, DESCRIPTION, "/ultrawide-aspect-ratio-calculator", true, "2026-12-05", ULTRAWIDE_FAQS),
    meta: previewSeoMeta(TITLE, DESCRIPTION, "/ultrawide-aspect-ratio-calculator"),
    links: seoLinks("/ultrawide-aspect-ratio-calculator"),
    styles: [{ children: ULTRAWIDE_CALC_SCOPE_CSS }],
  }),
  component: UltrawidePage,
});

function UltrawidePage() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopySize = async (value: string) => {
    if (await copyTextSafe(value)) {
      setCopiedKey(value);
      window.setTimeout(() => {
        setCopiedKey(current => (current === value ? null : current));
      }, 1500);
    }
  };

  return (
    <V3PageShell
      title="21:9 Aspect Ratio & Ultrawide Calculator"
      hero={{
        title: (
          <>
            21:9 Aspect Ratio &amp; <span className="text-primary">Ultrawide Calculator</span>
          </>
        ),
        description:
          "Calculate exact 21:9 pixel dimensions and scale real ultrawide screens (2560 × 1080, 3440 × 1440, 3840 × 1600, 5120 × 2160) or strict 7:3.",
      }}
    >
      <div data-scope="ultrawide-calc">
        <AspectRatioCalculatorV2 variant="ultrawide" />
      </div>

      <section
        className="mt-12 space-y-4"
        aria-labelledby="21-9-pixel-sizes"
        data-testid="twenty-one-nine-quick-table"
      >
        <h2 id="21-9-pixel-sizes" className="font-display text-2xl font-bold">
          21:9 aspect ratio pixel dimensions (quick reference)
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Copy standard 21:9 monitor and widescreen cinema resolutions below. Strict mathematical
          21:9 reduces to <strong className="font-semibold text-foreground">7:3 (≈ 2.33:1)</strong>,
          while commercial monitors use 64:27, 43:18, or 12:5. Planning widescreen video delivery?
          Test framing and crop loss in the{" "}
          <Link to="/video-aspect-ratio" className={proseLinkClass}>
            video aspect ratio simulator
          </Link>
          .
        </p>
        <div
          className="v3-table-wrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          tabIndex={0}
          role="region"
          aria-labelledby="21-9-pixel-sizes"
        >
          <table className="v3-table">
            <thead>
              <tr>
                <th scope="col" className="whitespace-nowrap">Format / Panel</th>
                <th scope="col" className="whitespace-nowrap">Dimensions (px)</th>
                <th scope="col" className="whitespace-nowrap">Exact ratio</th>
                <th scope="col" className="whitespace-nowrap">Megapixels</th>
                <th scope="col" className="whitespace-nowrap">Typical use</th>
                <th scope="col" className="whitespace-nowrap text-right">Copy</th>
              </tr>
            </thead>
            <tbody>
              {TWENTY_ONE_NINE_QUICK_SIZES.map(item => {
                const isCopied = copiedKey === item.copyText;
                return (
                  <tr key={item.resolution}>
                    <th scope="row" className="whitespace-nowrap py-2.5 pr-3 text-left font-medium text-foreground">
                      {item.category}
                    </th>
                    <td className="num whitespace-nowrap font-semibold text-foreground">{item.resolution}</td>
                    <td className="num whitespace-nowrap">
                      {item.exactRatio}{" "}
                      <span className="text-muted-foreground">({item.decimalRatio})</span>
                    </td>
                    <td className="num whitespace-nowrap">{item.megapixels}</td>
                    <td className="text-muted-foreground">{item.useCase}</td>
                    <td className="whitespace-nowrap text-right">
                      <button
                        type="button"
                        onClick={() => handleCopySize(item.copyText)}
                        aria-label={`Copy ${item.copyText}`}
                        className="inline-flex items-center gap-1 rounded-md border bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        {isCopied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                        {isCopied ? "Copied" : "Copy"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-12 space-y-4" aria-labelledby="ultrawide-real-ratios">
        <h2 id="ultrawide-real-ratios" className="font-display text-2xl font-bold">
          21:9 is a category, not every screen’s exact ratio
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          3440 × 1440 reduces to 43:18. Scaling it to 1720 pixels wide gives 720 pixels high. Strict
          21:9 at 3440 wide gives approximately 1474.29 pixels high instead of 1440. For standard
          16:9, 4:3, or custom pixel ratios, use the{" "}
          <Link
            to="/calculator"
            className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground"
          >
            aspect ratio calculator
          </Link>
          .
        </p>
        <div
          className="v3-table-wrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          tabIndex={0}
          role="region"
          aria-labelledby="ultrawide-real-ratios"
        >
          <table className="v3-table">
            <thead>
              <tr>
                <th scope="col" className="whitespace-nowrap">Resolution</th>
                <th scope="col" className="whitespace-nowrap">Exact ratio</th>
                <th scope="col" className="whitespace-nowrap">Half-size</th>
                <th scope="col" className="whitespace-nowrap">Megapixels</th>
                <th scope="col" className="whitespace-nowrap">Strict 21:9 width</th>
                <th scope="col" className="whitespace-nowrap">16:9 content (bars/side)</th>
              </tr>
            </thead>
            <tbody>
              {ULTRAWIDE_SPECS.map(spec => (
                <tr key={spec.resolution}>
                  <td className="num whitespace-nowrap font-medium text-foreground">
                    {spec.resolution}
                  </td>
                  <td className="num whitespace-nowrap">
                    {spec.exactRatio}{" "}
                    <span className="text-muted-foreground">({spec.decimalRatio})</span>
                  </td>
                  <td className="num whitespace-nowrap">{spec.halfSize}</td>
                  <td className="num whitespace-nowrap">{spec.megapixels} MP</td>
                  <td className="num whitespace-nowrap">
                    {px(spec.strict21x9Width, spec.strict21x9WidthIsExact)}
                  </td>
                  <td className="num whitespace-nowrap">
                    {px(spec.sixteenNineContentWidth, spec.sixteenNineContentWidthIsExact)}{" "}
                    <span className="text-muted-foreground">
                      ({px(spec.sixteenNineBarEachSide, spec.sixteenNineBarEachSideIsExact)}/side)
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="max-w-3xl text-xs text-muted-foreground">
          Strict 21:9 and 16:9 widths are solved at each screen’s native height. In those two
          columns, values marked ≈ are rounded to two decimals and unmarked pixel values are exact
          integers. Decimal ratios (in parentheses) and megapixels are rounded to two decimals.
        </p>
      </section>

      <section className="mt-12 space-y-4" aria-labelledby="ultrawide-proportion-strip">
        <h2 id="ultrawide-proportion-strip" className="font-display text-2xl font-bold">
          Visual comparison: 16:9 through 32:9 at equal height
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Each bar shows the width of a frame at the same height, relative to 32:9. Strict 21:9,
          64:27, 43:18 and 12:5 differ by less than 2 percentage points, while 32:9 is twice as
          wide as 16:9.
        </p>
        <figure className="max-w-3xl space-y-3">
          <ul className="space-y-3">
            {PROPORTION_STRIP.map(entry => (
              <li key={entry.label} className="space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
                  <span className="font-medium text-foreground">{entry.label}</span>
                  <span className="num text-muted-foreground">{entry.widthPctLabel} of 32:9</span>
                </div>
                <div
                  className="h-8 rounded-md border border-primary/40 bg-primary/15"
                  style={{ width: `${entry.widthPct}%` }}
                  aria-hidden="true"
                />
              </li>
            ))}
          </ul>
          <figcaption className="text-xs text-muted-foreground">
            Widths are exact ratio quotients divided by 32:9; the drawing rounds only for display.
          </figcaption>
        </figure>
      </section>

      <section className="mt-12 space-y-4" aria-labelledby="ultrawide-ppi">
        <h2 id="ultrawide-ppi" className="font-display text-2xl font-bold">
          Ultrawide pixel density (PPI) by nominal screen size
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Pixel density is the diagonal resolution in pixels divided by the diagonal size in
          inches. These figures use the common nominal size for each panel class.
        </p>
        <div
          className="v3-table-wrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          tabIndex={0}
          role="region"
          aria-labelledby="ultrawide-ppi"
        >
          <table className="v3-table">
            <caption className="caption-bottom px-4 py-3 text-left text-xs text-muted-foreground">
              Nominal diagonal; actual panel dimensions vary slightly by manufacturer.
            </caption>
            <thead>
              <tr>
                <th scope="col" className="whitespace-nowrap">Panel class</th>
                <th scope="col" className="whitespace-nowrap">Resolution</th>
                <th scope="col" className="whitespace-nowrap">Nominal diagonal</th>
                <th scope="col" className="whitespace-nowrap">Pixel density (PPI)</th>
                <th scope="col" className="whitespace-nowrap">Exact ratio</th>
              </tr>
            </thead>
            <tbody>
              {ULTRAWIDE_SPECS.map(spec => (
                <tr key={spec.resolution}>
                  <td className="whitespace-nowrap font-medium text-foreground">
                    {spec.panelClass}
                  </td>
                  <td className="num whitespace-nowrap">{spec.resolution}</td>
                  <td className="num whitespace-nowrap">{spec.nominalDiagonalIn} in</td>
                  <td className="num whitespace-nowrap">{spec.ppi}</td>
                  <td className="num whitespace-nowrap">{spec.exactRatio}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-12 space-y-4" aria-labelledby="ultrawide-screen-size">
        <h2 id="ultrawide-screen-size" className="font-display text-2xl font-bold">
          Ultrawide screen size in inches and centimetres
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Width and height follow from the diagonal and the exact pixel ratio, for the visible flat
          panel only. The 16:9 columns show a 16:9 picture at full screen height and the 16:9 screen
          with the same picture size. For standard monitors and TVs, see{" "}
          <Link to="/16-9-aspect-ratio-calculator" className={proseLinkClass}>
            16:9 screen sizes by diagonal
          </Link>
          .
        </p>
        <ScreenSizeCalculator
          tool="ultrawide"
          defaultDiagonal="34"
          ratios={[
            { id: "43:18", label: "43:18", note: "3440 × 1440", w: 43, h: 18 },
            { id: "64:27", label: "64:27", note: "2560 × 1080, 5120 × 2160", w: 64, h: 27 },
            { id: "12:5", label: "12:5", note: "3840 × 1600", w: 12, h: 5 },
            { id: "32:9", label: "32:9", note: "5120 × 1440", w: 32, h: 9 },
            { id: "7:3", label: "7:3", note: "Strict 21:9", w: 7, h: 3 },
          ]}
        />
        <div
          className="v3-table-wrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          tabIndex={0}
          role="region"
          aria-labelledby="ultrawide-screen-size"
        >
          <table className="v3-table">
            <caption className="caption-bottom px-4 py-3 text-left text-xs text-muted-foreground">
              Nominal diagonal; actual panel dimensions vary slightly by manufacturer.
            </caption>
            <thead>
              <tr>
                <th scope="col" className="whitespace-nowrap">Panel</th>
                <th scope="col" className="whitespace-nowrap">Ratio</th>
                <th scope="col" className="whitespace-nowrap">Nominal diagonal</th>
                <th scope="col" className="whitespace-nowrap">Size (in)</th>
                <th scope="col" className="whitespace-nowrap">Size (cm)</th>
                <th scope="col" className="whitespace-nowrap">16:9 picture width</th>
                <th scope="col" className="whitespace-nowrap">Bar each side</th>
                <th scope="col" className="whitespace-nowrap">Same as 16:9 screen</th>
              </tr>
            </thead>
            <tbody>
              {ULTRAWIDE_SCREEN_ROWS.map(row => (
                <tr key={row.resolution}>
                  <th scope="row" className="num whitespace-nowrap py-2.5 pr-3 text-left font-medium text-foreground">
                    {row.resolution}{" "}
                    <span className="text-muted-foreground">{row.panelClass}</span>
                  </th>
                  <td className="num whitespace-nowrap">{row.exactRatio}</td>
                  <td className="num whitespace-nowrap">{row.nominalDiagonalIn} in</td>
                  <td className="num whitespace-nowrap font-semibold text-foreground">
                    {row.widthIn} × {row.heightIn} in
                  </td>
                  <td className="num whitespace-nowrap">
                    {row.widthCm} × {row.heightCm} cm
                  </td>
                  <td className="num whitespace-nowrap">{row.pictureWidthIn} in</td>
                  <td className="num whitespace-nowrap">
                    {row.barEachSideIn} in{" "}
                    <span className="text-muted-foreground">({row.barEachSideCm} cm)</span>
                  </td>
                  <td className="num whitespace-nowrap">{row.equivalentDiagonalIn} in</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-12 space-y-4" aria-labelledby="ultrawide-is-3440-21-9">
        <h2 id="ultrawide-is-3440-21-9" className="font-display text-2xl font-bold">
          Is 3440 × 1440 really 21:9?
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Not exactly. 3440 × 1440 reduces to {UWQHD.exactRatio} (about {UWQHD.decimalRatio}),
          while strict 21:9 reduces to 7:3 (about 2.33:1). At 1440 pixels high, strict 21:9 is{" "}
          {UWQHD.strict21x9Width} × 1440, so a 3440 × 1440 screen is {UWQHD_EXTRA_WIDTH_VS_STRICT}{" "}
          px wider than a strict 21:9 frame of the same height.
        </p>
        <p className="max-w-3xl text-sm text-muted-foreground">
          2560 × 1080 is a third ratio: {UWFHD.exactRatio} (about {UWFHD.decimalRatio}). It sits
          between strict 7:3 and 43:18, and 5120 × 2160 shares the same {FIVE_K_TWO_K.exactRatio}{" "}
          ratio at double the size. Marketing calls all three 21:9, so scale from the actual pixel
          dimensions when you need an exact fit.
        </p>
      </section>

      <section className="mt-12 space-y-4" aria-labelledby="ultrawide-16-9-video">
        <h2 id="ultrawide-16-9-video" className="font-display text-2xl font-bold">
          16:9 video on an ultrawide monitor
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          A 16:9 video scaled to the full screen height leaves vertical bars on the left and right
          (pillarboxing). On 3440 × 1440, the video is {UWQHD.sixteenNineContentWidth} px wide
          with {UWQHD.sixteenNineBarEachSide} px bars on each side and fills{" "}
          {UWQHD.sixteenNineAreaPercent} of the screen. On 2560 × 1080 and 5120 × 2160 it fills{" "}
          {UWFHD.sixteenNineAreaPercent}, with {UWFHD.sixteenNineBarEachSide} px and{" "}
          {FIVE_K_TWO_K.sixteenNineBarEachSide} px bars per side.
        </p>
        <p className="max-w-3xl text-sm text-muted-foreground">
          On a 5120 × 1440 super ultrawide, 16:9 content fills only {DQHD.sixteenNineAreaPercent}:
          the {DQHD.sixteenNineContentWidth} px picture leaves {DQHD.sixteenNineBarEachSide} px
          on each side. To compare framing for other screens, use the{" "}
          <Link to="/video-aspect-ratio" className={proseLinkClass}>
            video aspect ratio simulator
          </Link>
          .
        </p>
      </section>

      <section className="mt-12 space-y-4" aria-labelledby="ultrawide-questions">
        <h2 id="ultrawide-questions" className="font-display text-2xl font-bold">
          21:9 &amp; ultrawide questions
        </h2>
        <div className="max-w-3xl">
          {ULTRAWIDE_FAQS.map(q => (
            <details key={q.question} className="border-b py-4">
              <summary className="cursor-pointer text-sm font-semibold leading-6">{q.question}</summary>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{q.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="ultrawide-related-tools"
        data-testid="ultrawide-internal-links"
        className="mt-14 space-y-4"
      >
        <h2 id="ultrawide-related-tools" className="font-display text-2xl font-bold tracking-tight">
          Other aspect ratio calculators &amp; social format guides
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Reframing ultrawide gameplay, cinema footage, or desktop captures for standard displays
          and vertical social feeds? Use these calculators and platform guides directly.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ULTRAWIDE_RELATED_TOOLS.map(item => (
            <Link
              key={item.to}
              to={item.to}
              className="group rounded-xl border bg-card p-4 transition-colors hover:border-foreground/30 hover:bg-accent/40"
            >
              <p className="text-sm font-semibold text-foreground underline-offset-4 group-hover:underline">
                {item.title}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {item.description}
              </p>
            </Link>
          ))}
        </div>
      </section>
    </V3PageShell>
  );
}
