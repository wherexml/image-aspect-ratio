import { createFileRoute, Link } from "@tanstack/react-router";
import { AspectRatioCalculatorV2 } from "@/components/v2/AspectRatioCalculatorV2";
import { V3PageShell } from "@/components/v3/V3PageShell";
import { previewSeoMeta, seoLinks, seoScripts } from "@/lib/seo";
import { NEAR_SIXTEEN_NINE_SPECS, SIXTEEN_NINE_SPECS } from "@/lib/sixteen-nine-specs";

const PATH = "/16-9-aspect-ratio-calculator";
const TITLE = "16:9 Aspect Ratio Calculator — Width & Height in Pixels";
const DESCRIPTION =
  "Enter a width or height to get the matching 16:9 size in whole pixels, with exact and rounded results. Apply 720p, 1080p, 1440p or 4K in one click.";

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
    scripts: seoScripts(TITLE, DESCRIPTION, PATH, true, "2026-11-29"),
    meta: previewSeoMeta(TITLE, DESCRIPTION, PATH),
    links: seoLinks(PATH),
    styles: [{ children: SIXTEEN_NINE_CALC_SCOPE_CSS }],
  }),
  component: SixteenNinePage,
});

function SixteenNinePage() {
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
          "Enter a known width or height to solve exact 16:9 widescreen pixel dimensions for HD, Full HD, QHD, and 4K.",
      }}
    >
      <div data-scope="sixteen-nine-calc">
        <AspectRatioCalculatorV2 variant="16:9" />
      </div>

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
