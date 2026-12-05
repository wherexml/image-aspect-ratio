import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { AspectRatioCalculatorV2 } from "@/components/v2/AspectRatioCalculatorV2";
import { ScreenSizeCalculator } from "@/components/v3/ScreenSizeCalculator";
import { V3PageShell } from "@/components/v3/V3PageShell";
import { SIXTEEN_NINE_SCREEN_ROWS } from "@/lib/screen-size";
import { previewSeoMeta, seoLinks, seoScripts } from "@/lib/seo";
import { FULL_HD_SCALE_ROWS, NEAR_SIXTEEN_NINE_SPECS, SIXTEEN_NINE_SPECS } from "@/lib/sixteen-nine-specs";
import { copyTextSafe } from "@/lib/v2-clipboard";

const PATH = "/16-9-aspect-ratio-calculator";
const TITLE = "16:9 Aspect Ratio Calculator — 1920×1080 & Pixel Dimensions";
const DESCRIPTION =
  "Calculate exact 16:9 aspect ratio dimensions in pixels. Check 1920×1080 (Full HD 1080p), 1280×720, 2560×1440, and 3840×2160 sizes with exact math and rounding.";

const SIXTEEN_NINE_FAQS: readonly { question: string; answer: string }[] = [
  {
    question: "How wide and tall is a 27-inch 16:9 monitor?",
    answer:
      "A 27-inch 16:9 screen is about 23.53 in wide and 13.24 in tall (59.8 × 33.6 cm). These figures cover the visible panel only, worked out from the diagonal; bezels and stands add to the outside size.",
  },
  {
    question: "How big is a 120-inch 16:9 projector screen?",
    answer:
      "A 120-inch 16:9 image is about 104.59 in wide and 58.83 in tall (265.7 × 149.4 cm). A 100-inch image is about 87.16 × 49.03 in (221.4 × 124.5 cm).",
  },
  {
    question: "How do I calculate 16:9 width and height from a diagonal?",
    answer:
      "Multiply the diagonal by 16 ÷ √337 for the width and by 9 ÷ √337 for the height, where √337 ≈ 18.3576 comes from 16² + 9². That is about 0.8716 and 0.4903 of the diagonal. Multiply inches by 2.54 for centimetres.",
  },
  {
    question: "Does a 16:9 screen's size in inches depend on its resolution?",
    answer:
      "No. A 27-inch 16:9 panel has the same physical width and height at 1920 × 1080 or 3840 × 2160. Resolution changes pixel density, not the shape or size of the panel.",
  },
  {
    question: "What aspect ratio is 1920 × 1080?",
    answer:
      "1920 × 1080 is an exact 16:9 widescreen aspect ratio (about 1.78:1). Dividing both dimensions by their greatest common divisor (120) gives 16 and 9, for 2,073,600 total pixels (2.07 megapixels).",
  },
  {
    question: "How big is 1920 × 1080 in inches at 300 DPI?",
    answer:
      "At 300 DPI, a 1920 × 1080 image prints at 6.40 × 3.60 inches (16.26 × 9.14 cm). At 150 DPI for larger viewing distances, the same pixel dimensions print at 12.80 × 7.20 inches.",
  },
];

const proseLinkClass =
  "font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground";

const tableWrapClass =
  "v3-table-wrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

const SIXTEEN_NINE_CALC_SCOPE_CSS = `@media (max-width: 1023.98px) {
  [data-scope="sixteen-nine-calc"] section[aria-label="Calculator"] {
    grid-template-columns: minmax(0, 1fr);
  }
  [data-scope="sixteen-nine-calc"] section[aria-label="Calculator"] > * {
    min-width: 0;
  }
  [data-scope="sixteen-nine-calc"] .v2-calc-box {
    max-width: clamp(160px, calc(100vw - 170px), 390px);
    max-height: calc(clamp(160px, calc(100vw - 170px), 390px) * 9 / 16);
  }
}`;

const SIXTEEN_NINE_RELATED_TOOLS = [
  {
    to: "/calculator",
    title: "Aspect ratio calculator",
    description: "Solve any width, height, or custom ratio beyond 16:9.",
  },
  {
    to: "/video-aspect-ratio",
    title: "Video aspect ratio",
    description: "Compare how 16:9 and 9:16 footage fits different screens.",
  },
  {
    to: "/youtube-aspect-ratio",
    title: "YouTube aspect ratio",
    description: "Check 16:9 landscape upload sizes and player framing.",
  },
  {
    to: "/change-image-aspect-ratio",
    title: "Change image aspect ratio",
    description: "Crop or pad a local image to 16:9 and download it.",
  },
  {
    to: "/ultrawide-aspect-ratio-calculator",
    title: "Ultrawide aspect ratio calculator",
    description: "See exact ratios for 3440 × 1440, 2560 × 1080 and strict 21:9.",
  },
  {
    to: "/what-is-aspect-ratio",
    title: "What is aspect ratio?",
    description: "A visual guide to proportions, pixel dimensions and framing.",
  },
] as const;

export const Route = createFileRoute("/16-9-aspect-ratio-calculator")({
  head: () => ({
    scripts: seoScripts(TITLE, DESCRIPTION, PATH, true, "2026-12-05", SIXTEEN_NINE_FAQS),
    meta: previewSeoMeta(TITLE, DESCRIPTION, PATH),
    links: seoLinks(PATH),
    styles: [{ children: SIXTEEN_NINE_CALC_SCOPE_CSS }],
  }),
  component: SixteenNinePage,
});

function SixteenNinePage() {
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
      title="16:9 Aspect Ratio Calculator"
      hero={{
        title: (
          <>
            16:9 Aspect Ratio <span className="text-primary">Calculator</span>
          </>
        ),
        description:
          "Enter a known width or height to solve exact 16:9 widescreen pixel dimensions for 1920 × 1080 (Full HD), 720p, 1440p, and 4K.",
      }}
    >
      <div data-scope="sixteen-nine-calc">
        <AspectRatioCalculatorV2 variant="16:9" />
      </div>

      <section
        className="mt-12 space-y-4"
        aria-labelledby="1920x1080-aspect-ratio"
        data-testid="full-hd-1920x1080-section"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="1920x1080-aspect-ratio" className="font-display text-2xl font-bold">
            1920 × 1080 aspect ratio (Full HD 1080p)
          </h2>
          <span className="num rounded-md border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground">
            1920 ÷ 120 : 1080 ÷ 120 = 16:9
          </span>
        </div>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          <strong className="font-semibold text-foreground">1920 × 1080</strong> is an exact{" "}
          <strong className="font-semibold text-foreground">16:9</strong> widescreen resolution
          (decimal ≈ 1.78:1). Its greatest common divisor is 120, giving 16 units of width for
          every 9 units of height. Flipping the dimensions to 1080 × 1920 produces the vertical
          9:16 inverse used by Shorts, Reels, and TikTok — compare how 16:9 and 9:16 frames fit in
          the{" "}
          <Link to="/video-aspect-ratio" className={proseLinkClass}>
            video aspect ratio simulator
          </Link>
          .
        </p>

        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border bg-card p-4">
            <dt className="text-xs font-medium text-muted-foreground">Exact ratio</dt>
            <dd className="num mt-1 text-xl font-bold text-foreground">16:9</dd>
            <p className="mt-0.5 text-xs text-muted-foreground">Decimal ≈ 1.78:1 (GCD 120)</p>
          </div>
          <div className="rounded-xl border bg-card p-4">
            <dt className="text-xs font-medium text-muted-foreground">Total pixels</dt>
            <dd className="num mt-1 text-xl font-bold text-foreground">2,073,600 px</dd>
            <p className="mt-0.5 text-xs text-muted-foreground">2.07 megapixels (Full HD)</p>
          </div>
          <div className="rounded-xl border bg-card p-4">
            <dt className="text-xs font-medium text-muted-foreground">Codec block fit</dt>
            <dd className="num mt-1 text-xl font-bold text-foreground">÷16 / ÷8</dd>
            <p className="mt-0.5 text-xs text-muted-foreground">1920 ÷ 16 exact; 1080 coded as 1088</p>
          </div>
          <div className="rounded-xl border bg-card p-4">
            <dt className="text-xs font-medium text-muted-foreground">Print at 300 DPI</dt>
            <dd className="num mt-1 text-xl font-bold text-foreground">6.40 × 3.60 in</dd>
            <p className="mt-0.5 text-xs text-muted-foreground">16.26 × 9.14 cm (12.8 × 7.2 in @ 150)</p>
          </div>
        </dl>

        <div className={tableWrapClass} tabIndex={0} role="region" aria-label="1920 × 1080 scaled equivalents">
          <table className="v3-table">
            <thead>
              <tr>
                <th scope="col" className="whitespace-nowrap">Scale vs 1080p</th>
                <th scope="col" className="whitespace-nowrap">Standard</th>
                <th scope="col" className="whitespace-nowrap">Dimensions (px)</th>
                <th scope="col" className="whitespace-nowrap">300 DPI print</th>
                <th scope="col" className="whitespace-nowrap">Typical use</th>
                <th scope="col" className="whitespace-nowrap text-right">Copy</th>
              </tr>
            </thead>
            <tbody>
              {FULL_HD_SCALE_ROWS.map(row => {
                const isCopied = copiedKey === row.copyText;
                return (
                  <tr key={row.resolution}>
                    <td className="num whitespace-nowrap font-medium text-foreground">{row.scaleLabel}</td>
                    <th scope="row" className="whitespace-nowrap py-2.5 pr-3 text-left font-medium text-foreground">
                      {row.standard}
                    </th>
                    <td className="num whitespace-nowrap font-semibold text-foreground">{row.resolution}</td>
                    <td className="num whitespace-nowrap">{row.print300DpiIn}</td>
                    <td className="text-muted-foreground">{row.useCase}</td>
                    <td className="whitespace-nowrap text-right">
                      <button
                        type="button"
                        onClick={() => handleCopySize(row.copyText)}
                        aria-label={`Copy ${row.copyText}`}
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

      <section className="mt-12 space-y-4" aria-labelledby="sixteen-nine-table">
        <h2 id="sixteen-nine-table" className="font-display text-2xl font-bold">
          Common 16:9 resolutions
        </h2>
        <div className={tableWrapClass} tabIndex={0} role="region" aria-labelledby="sixteen-nine-table">
          <table className="v3-table">
            <thead>
              <tr>
                <th scope="col" className="whitespace-nowrap">Standard</th>
                <th scope="col" className="whitespace-nowrap">Dimensions (px)</th>
                <th scope="col" className="whitespace-nowrap">Megapixels</th>
                <th scope="col" className="whitespace-nowrap">Width</th>
                <th scope="col" className="whitespace-nowrap">Height</th>
              </tr>
            </thead>
            <tbody>
              {SIXTEEN_NINE_SPECS.map(spec => (
                <tr key={spec.resolution}>
                  <th scope="row" className="whitespace-nowrap py-2.5 pr-3 text-left font-medium text-foreground">
                    {spec.standard}
                  </th>
                  <td className="num whitespace-nowrap font-semibold text-foreground">{spec.resolution}</td>
                  <td className="num whitespace-nowrap">{spec.megapixels} MP</td>
                  <td className="num whitespace-nowrap">{spec.widthDivisibility}</td>
                  <td className="num whitespace-nowrap">{spec.heightDivisibility}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="max-w-3xl text-xs text-muted-foreground">
          Every listed resolution reduces to exactly 16:9. Megapixels are rounded to two decimals.
          The Width and Height columns show the highest power-of-two factor up to 16 (÷16, ÷8, ÷4,
          ÷2, or odd).
        </p>
      </section>

      <section className="mt-12 space-y-4" aria-labelledby="sixteen-nine-screen-size">
        <h2 id="sixteen-nine-screen-size" className="font-display text-2xl font-bold">
          16:9 screen size in inches and centimetres
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          A 16:9 screen’s width and height follow from its diagonal alone: about 0.8716 and 0.4903
          of the diagonal. The figures cover the visible panel only; bezels and stands add to the
          outside size.
        </p>
        <ScreenSizeCalculator
          tool="16_9"
          ratios={[{ id: "16:9", label: "16:9", w: 16, h: 9 }]}
          defaultDiagonal="27"
        />
        <div className={tableWrapClass} tabIndex={0} role="region" aria-labelledby="sixteen-nine-screen-size">
          <table className="v3-table">
            <thead>
              <tr>
                <th scope="col" className="whitespace-nowrap">Diagonal</th>
                <th scope="col" className="whitespace-nowrap">Width (in)</th>
                <th scope="col" className="whitespace-nowrap">Height (in)</th>
                <th scope="col" className="whitespace-nowrap">Width (cm)</th>
                <th scope="col" className="whitespace-nowrap">Height (cm)</th>
                <th scope="col" className="whitespace-nowrap">Area (sq in)</th>
              </tr>
            </thead>
            <tbody>
              {SIXTEEN_NINE_SCREEN_ROWS.map(row => (
                <tr key={row.diagonalIn}>
                  <th scope="row" className="num whitespace-nowrap py-2.5 pr-3 text-left font-medium text-foreground">
                    {row.diagonalIn} in
                  </th>
                  <td className="num whitespace-nowrap font-semibold text-foreground">{row.widthIn}</td>
                  <td className="num whitespace-nowrap font-semibold text-foreground">{row.heightIn}</td>
                  <td className="num whitespace-nowrap">{row.widthCm}</td>
                  <td className="num whitespace-nowrap">{row.heightCm}</td>
                  <td className="num whitespace-nowrap">{row.areaSqIn}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="max-w-3xl text-xs text-muted-foreground">
          Flat 16:9 rectangle geometry. Inches are rounded to two decimals and centimetres to one;
          1 in = 2.54 cm exactly.
        </p>
      </section>

      <section className="mt-12 space-y-4" aria-labelledby="sixteen-nine-near-ratios">
        <h2 id="sixteen-nine-near-ratios" className="font-display text-2xl font-bold">
          Not quite 16:9: 1366 × 768 and 854 × 480
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          These sizes are often sold or labeled as 16:9, but their pixel ratios do not reduce to
          16:9. At their native height, an exact 16:9 frame would need a fractional width, so the
          real panels or video frames are rounded up by a fraction of a pixel. See{" "}
          <Link to="/exact-fractions-vs-rounded-pixels" className={proseLinkClass}>
            exact fractions vs rounded pixels
          </Link>{" "}
          for how that rounding works.
        </p>
        <div className={tableWrapClass} tabIndex={0} role="region" aria-labelledby="sixteen-nine-near-ratios">
          <table className="v3-table">
            <thead>
              <tr>
                <th scope="col" className="whitespace-nowrap">Resolution</th>
                <th scope="col" className="whitespace-nowrap">Common name</th>
                <th scope="col" className="whitespace-nowrap">Exact ratio</th>
                <th scope="col" className="whitespace-nowrap">Decimal</th>
                <th scope="col" className="whitespace-nowrap">Strict 16:9 width at height</th>
              </tr>
            </thead>
            <tbody>
              {NEAR_SIXTEEN_NINE_SPECS.map(spec => (
                <tr key={spec.resolution}>
                  <th scope="row" className="num whitespace-nowrap py-2.5 pr-3 text-left font-medium text-foreground">
                    {spec.resolution}
                  </th>
                  <td className="whitespace-nowrap">{spec.standard}</td>
                  <td className="num whitespace-nowrap">{spec.exactRatio}</td>
                  <td className="num whitespace-nowrap">{spec.decimalRatio}</td>
                  <td className="num whitespace-nowrap">
                    {spec.trueSixteenNineWidthAtHeight}{" "}
                    <span className="text-muted-foreground">({spec.widthDifferenceAtHeight} actual)</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="max-w-3xl text-xs text-muted-foreground">
          Strict 16:9 widths are solved at each size’s native height and rounded to two decimals
          (marked ≈). The value in parentheses is the actual width minus that strict width.
        </p>
      </section>

      <section className="mt-12 space-y-4" aria-labelledby="sixteen-nine-why-1080">
        <h2 id="sixteen-nine-why-1080" className="font-display text-2xl font-bold">
          Why 1920 × 1080 height is divisible by 8, not 16
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          1920 = 16 × 120, so the width divides evenly by 16. The height is 1080 = 8 × 135, and
          1080 ÷ 16 = 67.5, so it divides by 8 but not by 16.
        </p>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Every exact 16:9 size is 16k × 9k for some whole number k. Because 9 is odd, the height
          divides by 16 only when k does, which means the width is a multiple of 16 × 16 = 256. So
          both width and height are divisible by 16 only when the width is a multiple of 256, as in
          1024 × 576, 1280 × 720, 2560 × 1440 and 3840 × 2160.
        </p>
      </section>

      <section className="mt-12 space-y-4" aria-labelledby="sixteen-nine-divisibility">
        <h2 id="sixteen-nine-divisibility" className="font-display text-2xl font-bold">
          When divisibility by 8 or 16 matters
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Whether a frame needs even dimensions or internal padding depends on the encoder and
          pixel format. Common 4:2:0 chroma subsampling (such as YUV 4:2:0) requires even widths
          and heights, so odd dimensions like 560 × 315 are rejected by 4:2:0 exporters even though
          4:4:4 formats accept them.
        </p>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Block-based codecs also split frames into 8 × 8 or 16 × 16 blocks. When a dimension is
          not a multiple of the block size, an encoder can pad the coded frame internally and signal
          a crop window for playback—for example, 1080p is commonly coded as 1088 lines and cropped
          back to 1080. When choosing a custom export or proxy size, picking dimensions divisible
          by 16 on both axes aligns with common 16 × 16 block grids without internal padding.
        </p>
      </section>

      <section className="mt-12 space-y-4" aria-labelledby="sixteen-nine-questions">
        <h2 id="sixteen-nine-questions" className="font-display text-2xl font-bold">
          16:9 &amp; 1920 × 1080 questions
        </h2>
        <div className="max-w-3xl">
          {SIXTEEN_NINE_FAQS.map(q => (
            <details key={q.question} className="border-b py-4">
              <summary className="cursor-pointer text-sm font-semibold leading-6">{q.question}</summary>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{q.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="sixteen-nine-related-tools"
        data-testid="sixteen-nine-internal-links"
        className="mt-14 space-y-4"
      >
        <h2 id="sixteen-nine-related-tools" className="font-display text-2xl font-bold tracking-tight">
          Related calculators and guides
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SIXTEEN_NINE_RELATED_TOOLS.map(item => (
            <Link
              key={item.to}
              to={item.to}
              className="group rounded-xl border bg-card p-4 transition-colors hover:border-foreground/30 hover:bg-accent/40"
            >
              <p className="text-sm font-semibold text-foreground underline-offset-4 group-hover:underline">
                {item.title}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.description}</p>
            </Link>
          ))}
        </div>
      </section>
    </V3PageShell>
  );
}
