import { createFileRoute, Link } from "@tanstack/react-router";
import { AspectRatioCalculatorV2 } from "@/components/v2/AspectRatioCalculatorV2";
import { V3PageShell } from "@/components/v3/V3PageShell";
import { previewSeoMeta, seoLinks, seoScripts } from "@/lib/seo";
import {
  PROPORTION_STRIP,
  ULTRAWIDE_SPECS,
  UWQHD_EXTRA_WIDTH_VS_STRICT,
  type UltrawideSpec,
} from "@/lib/ultrawide-specs";

const TITLE = "Ultrawide Aspect Ratio Calculator — True Pixel Ratios & 21:9";
const DESCRIPTION =
  "Free ultrawide aspect ratio calculator. Scale 3440×1440 (43:18) and 2560×1080 (64:27) vs. strict 21:9, or inspect ultrawide screenshots locally with zero upload.";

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
    scripts: seoScripts(TITLE, DESCRIPTION, "/ultrawide-aspect-ratio-calculator", true, "2026-11-30"),
    meta: previewSeoMeta(TITLE, DESCRIPTION, "/ultrawide-aspect-ratio-calculator"),
    links: seoLinks("/ultrawide-aspect-ratio-calculator"),
  }),
  component: UltrawidePage,
});

function UltrawidePage() {
  return (
    <V3PageShell
      title="Ultrawide Aspect Ratio Calculator"
      hero={{
        title: (
          <>
            Ultrawide Aspect Ratio <span className="text-primary">Calculator</span>
          </>
        ),
        description: "Scale using your screen’s actual pixel ratio, or choose strict 21:9.",
      }}
    >
      <AspectRatioCalculatorV2 variant="ultrawide" />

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
