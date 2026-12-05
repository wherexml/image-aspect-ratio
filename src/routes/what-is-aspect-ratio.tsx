import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { ThemeControl } from "@/components/ThemeControl";
import { GuideRatioCalculator } from "@/components/v3/GuideRatioCalculator";
import { previewSeoMeta, seoLinks, seoScripts } from "@/lib/seo";
import guide from "@/content/aspect-ratio-guide.json";
import { GUIDE_FAQS } from "@/content/guide-faqs";
import { formatIsoDateLong, RATIO_PIXEL_REFERENCE } from "@/lib/ratio-pixel-reference";
import anatomy from "../../public/illustrations/aspect-ratio-anatomy.svg?raw";
import shapes from "../../public/illustrations/aspect-ratio-shapes.svg?raw";
import fit from "../../public/illustrations/aspect-ratio-fit.svg?raw";
import "./what-is-aspect-ratio.css";

const TITLE = "What Is Aspect Ratio & How to Calculate It (Examples)";
const DESCRIPTION =
  "Learn what aspect ratio is and how to calculate the aspect ratio of an image with step-by-step GCD formulas, 3 worked examples, and an interactive calculator.";
const UPDATED = "2026-12-05";

const WORKED_EXAMPLES = [
  {
    title: "Full HD video or slide",
    pixels: "1920 × 1080 px",
    gcd: "120",
    mathW: "1920 ÷ 120 = 16",
    mathH: "1080 ÷ 120 = 9",
    ratio: "16:9",
    decimal: "1.78:1",
  },
  {
    title: "Instagram portrait photo",
    pixels: "1080 × 1350 px",
    gcd: "270",
    mathW: "1080 ÷ 270 = 4",
    mathH: "1350 ÷ 270 = 5",
    ratio: "4:5",
    decimal: "0.8:1",
  },
  {
    title: "12 MP phone camera photo",
    pixels: "4032 × 3024 px",
    gcd: "1,008",
    mathW: "4032 ÷ 1008 = 4",
    mathH: "3024 ÷ 1008 = 3",
    ratio: "4:3",
    decimal: "1.33:1",
  },
] as const;

export const Route = createFileRoute("/what-is-aspect-ratio")({
  component: AspectRatioGuide,
  head: () => ({
    meta: previewSeoMeta(TITLE, DESCRIPTION, "/what-is-aspect-ratio"),
    links: seoLinks("/what-is-aspect-ratio"),
    scripts: seoScripts(TITLE, DESCRIPTION, "/what-is-aspect-ratio", false, UPDATED, GUIDE_FAQS),
  }),
});

const sources = {
  definition: { title: "MDN: Aspect ratio", url: "https://developer.mozilla.org/en-US/docs/Glossary/Aspect_ratio" },
  sizing: { title: "Adobe: Image size and resolution", url: "https://helpx.adobe.com/photoshop/using/image-size-resolution.html" },
  video: { title: "YouTube: Video resolution & aspect ratios", url: "https://support.google.com/youtube/answer/6375112?hl=en" },
  crop: { title: "Adobe: Crop tool options", url: "https://helpx.adobe.com/photoshop/desktop/crop-resize-transform/crop-straighten/crop-tool-options.html" },
};
const sectionSources: Record<string, keyof typeof sources> = {
  "reading-a-ratio": "definition", "ratio-vs-resolution": "sizing", "common-ratios": "video", "crop-fit-stretch": "crop",
};
const shortTitles = ["Read a ratio", "Ratio vs. resolution", "Common ratios", "Calculate a ratio", "Crop, fit or stretch", "Choose a ratio", "Questions"];

// Only trusted, repository-owned SVG source is inlined; no user content is accepted.
function Diagram({ source, className = "" }: { source: string; className?: string }) {
  return <div className={`ratio-guide-diagram ${className}`} dangerouslySetInnerHTML={{ __html: source }} />;
}

function AspectRatioGuide() {
  return <div className="ratio-guide">
    <a className="ratio-guide-skip" href="#guide-content">Skip to guide</a>
    <header className="ratio-guide-header">
      <Link to="/" aria-label="Image Aspect Ratio home" className="ratio-guide-brand">
        <img src="/brand-mark.svg" width="28" height="28" alt="" />
        <span>Image Aspect Ratio</span>
      </Link>
      <ThemeControl />
    </header>
    <main id="guide-content" className="ratio-guide-main">
      <article>
        <div className="ratio-guide-hero">
          <div>
            <p className="ratio-guide-eyebrow">THE VISUAL GUIDE</p>
            <h1>What is{" "}<br />aspect ratio<span className="text-primary">?</span></h1>
            <p className="ratio-guide-lead">{guide.intro}</p>
            <Link to="/calculator" className="ratio-guide-action">Calculate a ratio <ArrowUpRight size={18} aria-hidden /></Link>
          </div>
          <figure className="ratio-guide-hero-figure"><Diagram source={anatomy} /></figure>
        </div>
        <div className="ratio-guide-meta">Updated <time dateTime={UPDATED}>{formatIsoDateLong(UPDATED)}</time></div>
        <div className="ratio-guide-layout">
          <aside>
            <nav aria-label="On this page" className="ratio-guide-toc">
              <p>On this page</p>
              {guide.sections.map((section, i) => <a key={section.id} href={`#${section.id}`}><span aria-hidden>{String(i + 1).padStart(2, "0")}</span>{shortTitles[i]}</a>)}
            </nav>
          </aside>
          <div className="ratio-guide-body">
            {guide.sections.map((section, i) => <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`}>
              <div className="ratio-guide-section-label" aria-hidden>{String(i + 1).padStart(2, "0")}</div>
              <h2 id={`${section.id}-title`}>{section.title}</h2>
              {section.id === "common-ratios" && <figure tabIndex={0} role="group" aria-label="Common ratio diagram" className="ratio-guide-figure ratio-guide-shapes"><Diagram source={shapes} /></figure>}
              {section.id === "crop-fit-stretch" && <figure tabIndex={0} role="group" aria-label="Fit, Fill and Stretch diagram" className="ratio-guide-figure ratio-guide-fit"><Diagram source={fit} /></figure>}
              {section.blocks.map((block, index) => block.kind === "heading"
                ? <h3 key={index}>{block.text}</h3>
                : block.kind === "table"
                  ? <div className="ratio-guide-table-wrap" key={index}><table><caption className="sr-only">Common aspect ratios with example dimensions and uses</caption><thead><tr>{block.rows?.[0]?.map(cell => <th scope="col" key={cell}>{cell}</th>)}</tr></thead><tbody>{block.rows?.slice(1).map(row => <tr key={row[0]}>{row.map((cell, cellIndex) => cellIndex === 0 ? <th scope="row" key={cellIndex}>{cell}</th> : <td key={cellIndex}>{cell}</td>)}</tr>)}</tbody></table></div>
                  : <p key={index}>{block.text}</p>)}
              {section.id === "common-ratios" && <>
                <h3 id="pixel-dimensions-by-ratio">Common pixel dimensions by aspect ratio</h3>
                <div className="ratio-guide-table-wrap overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" tabIndex={0} role="region" aria-labelledby="pixel-dimensions-by-ratio">
                  <table>
                    <caption className="sr-only">Common exact pixel dimensions grouped by aspect ratio</caption>
                    <thead><tr>
                      <th scope="col" className="whitespace-nowrap">Ratio</th>
                      <th scope="col" className="whitespace-nowrap">Small</th>
                      <th scope="col" className="whitespace-nowrap">Standard</th>
                      <th scope="col" className="whitespace-nowrap">High-res</th>
                      <th scope="col" className="whitespace-nowrap">Typical use</th>
                    </tr></thead>
                    <tbody>
                      {RATIO_PIXEL_REFERENCE.map(row => <tr key={row.id}>
                        <th scope="row" className="num whitespace-nowrap">{row.ratio}</th>
                        {row.sizes.map(size => <td key={size.label} className="num whitespace-nowrap">{size.label}</td>)}
                        <td>{row.note}</td>
                      </tr>)}
                    </tbody>
                  </table>
                </div>
              </>}
              {section.id === "calculate-aspect-ratio" && (
                <>
                  <div className="ratio-guide-equation" aria-label="Example: at 16 to 9, 1200 pixels wide gives 675 pixels high">
                    <span>16:9</span>
                    <code>1200 × 9 ÷ 16 = 675 px</code>
                  </div>
                  <h3 id="worked-examples">3 worked examples (step-by-step GCD)</h3>
                  <ol className="ratio-guide-examples" data-testid="guide-worked-examples">
                    {WORKED_EXAMPLES.map(example => (
                      <li key={example.pixels} className="ratio-guide-example-card">
                        <div className="ratio-guide-example-top">
                          <span>{example.title}</span>
                          <strong className="num">{example.ratio}</strong>
                        </div>
                        <p className="ratio-guide-example-meta num">
                          {example.pixels} · GCD = {example.gcd} · {example.decimal}
                        </p>
                        <code className="ratio-guide-example-math">
                          {example.mathW}
                          <br />
                          {example.mathH}
                        </code>
                      </li>
                    ))}
                  </ol>
                  <GuideRatioCalculator />
                </>
              )}
              {sectionSources[section.id] && <a className="ratio-guide-source" href={sources[sectionSources[section.id]!].url}>{sources[sectionSources[section.id]!].title} <ArrowUpRight size={13} aria-hidden /></a>}
              {section.id === "calculate-aspect-ratio" && (
                <>
                  <Link className="ratio-guide-related" to="/exact-fractions-vs-rounded-pixels">Why 1366 × 768 isn't exactly 16:9 <ArrowUpRight size={15} aria-hidden /></Link>
                  <Link className="ratio-guide-related" to="/calculator">Open the full-screen aspect ratio calculator <ArrowUpRight size={15} aria-hidden /></Link>
                </>
              )}
              {section.id === "common-ratios" && (
                <>
                  <Link className="ratio-guide-related" to="/16-9-aspect-ratio-calculator">Calculate 16:9 &amp; 1920 × 1080 pixel dimensions <ArrowUpRight size={15} aria-hidden /></Link>
                  <Link className="ratio-guide-related" to="/ultrawide-aspect-ratio-calculator">Check 21:9 &amp; ultrawide monitor ratios <ArrowUpRight size={15} aria-hidden /></Link>
                  <Link className="ratio-guide-related" to="/video-aspect-ratio">Compare 16:9 vs 9:16 video aspect ratios <ArrowUpRight size={15} aria-hidden /></Link>
                </>
              )}
              {section.id === "crop-fit-stretch" && <Link className="ratio-guide-related" to="/make-image-square">Make an image square with padding or crop <ArrowUpRight size={15} aria-hidden /></Link>}
              {section.id === "choosing-a-ratio" && <>
                <Link className="ratio-guide-related" to="/">Check a photo and preview its fit <ArrowUpRight size={15} aria-hidden /></Link>
                <Link className="ratio-guide-related" to="/social-media">Compare social media aspect ratios across platforms <ArrowUpRight size={15} aria-hidden /></Link>
                <Link className="ratio-guide-related" to="/change-image-aspect-ratio">Change an image’s aspect ratio and export locally <ArrowUpRight size={15} aria-hidden /></Link>
              </>}
              {section.id === "faq" && <Link className="ratio-guide-related" to="/video-aspect-ratio">Compare video frames <ArrowUpRight size={15} aria-hidden /></Link>}
            </section>)}
            <section aria-labelledby="guide-tools-title" data-testid="guide-internal-links">
              <div className="ratio-guide-section-label" aria-hidden>TOOLS &amp; GUIDES</div>
              <h2 id="guide-tools-title">Put these aspect ratios to work</h2>
              <p>Use the calculators and platform dimension guides below to apply exact ratios to photos, videos, and vertical feeds.</p>
              <ul className="grid gap-3 sm:grid-cols-2">
                {[
                  { to: "/calculator", label: "Aspect ratio calculator", note: "Solve width or height in pixels" },
                  { to: "/make-image-square", label: "Make image square", note: "Pad or crop to 1:1 locally" },
                  { to: "/video-aspect-ratio", label: "Video aspect ratio simulator", note: "Compare 16:9 & 9:16 screen fit" },
                  { to: "/social-media", label: "All social media sizes", note: "TikTok, Instagram & YouTube hub" },
                  { to: "/tiktok-aspect-ratio", label: "TikTok aspect ratio", note: "9:16 vertical video sizing" },
                  { to: "/instagram-reel-aspect-ratio", label: "Instagram Reel aspect ratio", note: "1080×1920 & cover framing" },
                  { to: "/youtube-shorts-aspect-ratio", label: "YouTube Shorts aspect ratio", note: "Vertical & square geometry" },
                  { to: "/change-image-aspect-ratio", label: "Change image aspect ratio", note: "Crop, pad & export PNG, JPG, WebP or ZIP" },
                  { to: "/16-9-aspect-ratio-calculator", label: "16:9 aspect ratio calculator", note: "Exact 720p, 1080p, 1440p & 4K dimensions" },
                  { to: "/safe-zone-checker", label: "Safe zone checker (9:16)", note: "Check TikTok, Reels & Shorts UI overlays" },
                ].map(item => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      className="flex flex-col rounded-xl border bg-card p-3.5 transition-colors hover:border-foreground/30 hover:bg-accent/40"
                    >
                      <span className="inline-flex items-center gap-1 text-sm font-semibold text-foreground">
                        {item.label} <ArrowUpRight size={14} aria-hidden />
                      </span>
                      <span className="mt-0.5 text-xs text-muted-foreground">{item.note}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
            <section className="ratio-guide-next" aria-labelledby="next-title">
              <h2 id="next-title">Inspect a real photo or calculate dimensions locally.</h2>
              <div className="flex flex-wrap gap-3">
                <Link to="/" className="ratio-guide-action">Inspect a local photo <ArrowUpRight size={18} aria-hidden /></Link>
                <Link to="/calculator" className="ratio-guide-action">Open the calculator <ArrowUpRight size={18} aria-hidden /></Link>
              </div>
            </section>
          </div>
        </div>
      </article>
    </main>
  </div>;
}
