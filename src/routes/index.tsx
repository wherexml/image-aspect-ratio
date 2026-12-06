import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { BookOpen, Calculator, Crop, Film, Monitor, Sparkles } from "lucide-react";
import { ImageInspectorV2 } from "@/components/v2/ImageInspectorV2";
import {
  buildV3RouteHead,
  V3Editorial,
  type V3FaqItem,
  type V3FeatureItem,
  type V3StepItem,
} from "@/components/v3/V3Editorial";
import { V3PageShell } from "@/components/v3/V3PageShell";
import { matchImageRatio } from "@/lib/image-ratio-match";
import { frac, roundFrac, simplifyRatio } from "@/lib/ratio";

const PAGE_TITLE = "Image Aspect Ratio Calculator — Photo Dimensions & 300 DPI";
const DESCRIPTION =
  "Free image aspect ratio calculator & finder: check photo pixel dimensions, picture ratio, 300 DPI print size, and Fit/Fill frames locally in browser.";

const STEPS: readonly V3StepItem[] = [
  {
    title: "Drop or paste any image",
    description:
      "Select a JPG, PNG, WebP, GIF, or AVIF file — or paste directly from your clipboard with Cmd+V / Ctrl+V.",
  },
  {
    title: "Read exact & near ratios",
    description:
      "See the reduced mathematical ratio (e.g. 16:9 or 400:267), decimal form, and whether it sits within 3% of a standard frame.",
  },
  {
    title: "Preview Fit/Fill or hand off",
    description:
      "Compare how your photo fits 1:1, 4:5, and 9:16 frames, or send it straight into Make Square, Change Ratio, or Screenshot Beautifier.",
  },
];

const FEATURES: readonly V3FeatureItem[] = [
  {
    title: "True Reduced GCD Ratio",
    description:
      "Reports your file’s genuine mathematical ratio without silently rounding off-by-one crops like 1080 × 1349 into 4:5.",
  },
  {
    title: "Exact-Pixel Near-Ratio Fixes",
    description:
      "Automatically highlights when an awkward ratio like 400:267 (1200 × 801) is within 3% of 3:2, and proposes exact whole-pixel Crop or Pad dimensions.",
  },
  {
    title: "Side-by-Side Frame Previews",
    description:
      "Toggle Fit (keep all) and Fill (crop) across Square, Portrait, and Story frames before editing.",
  },
  {
    title: "One-Click Studio Handoff",
    description:
      "Pass your loaded image and suggested target size straight into Change Ratio, Make Square, or Screenshot Beautifier in memory without re-selecting the file.",
  },
  {
    title: "EXIF-Aware Local Decoding",
    description:
      "Respects phone camera orientation metadata directly in your browser up to 20 MB and 50 megapixels — verified locally beyond static math formulas.",
  },
  {
    title: "Zero Network Transfer",
    description:
      "Your browser reads image dimensions and exports adjusted frames locally on your device — private photos and unreleased designs stay offline.",
  },
];

const NEAR_EXAMPLES: readonly [number, number, string][] = [
  [4032, 3024, "12 MP phone camera photo"],
  [1024, 683, "Photo scaled to a 1024 px width"],
  [1200, 801, "Web export 1 px taller than 3:2"],
  [1080, 1349, "Portrait crop 1 px shorter than 4:5"],
  [3840, 2160, "4K UHD video frame"],
  [1170, 2532, "Modern iPhone screenshot"],
];

function summarizeExample(w: number, h: number) {
  const wf = frac(BigInt(w));
  const hf = frac(BigInt(h));
  const [a, b] = simplifyRatio(wf, hf);
  const decScaled = roundFrac({ n: a * 100n, d: b });
  const decStr = `${decScaled / 100n}.${(decScaled % 100n).toString().padStart(2, "0")}`.replace(
    /\.?0+$/,
    "",
  );
  const match = matchImageRatio(w, h);
  return {
    exact: `${a}:${b}`,
    decimal: `${decScaled * b === a * 100n ? "" : "≈"}${decStr}:1`,
    near: match?.kind === "near"
      ? `Near ${match.label} · ${match.adjustment}`
      : match ? `${match.label} exact` : "Custom (outside 3%)",
  };
}

const FAQS: readonly V3FaqItem[] = [
  {
    question: "Why does my cropped photo show an unfamiliar ratio like 400:267?",
    answer:
      "Pixel dimensions are reduced by their greatest common divisor. If a 1200 × 800 (3:2) image is exported at 1200 × 801 by a single extra pixel, 1200 and 801 only share a divisor of 3 — giving 400:267. The inspector flags standard ratios within 3%, shows exact crop or pad target pixels, and hands the photo straight into Change Aspect Ratio for one-click export.",
  },
  {
    question: "Is my photo uploaded when checking or fixing its aspect ratio?",
    answer:
      "No. Unlike cloud converters or AI chat boxes, your browser decodes the file locally on your device, checks EXIF orientation, previews 1:1 / 4:5 / 9:16 Fit and Fill frames, and exports adjusted PNG, JPG, or WebP files without any server transfer.",
  },
  {
    question: "What is the difference between aspect ratio and image resolution?",
    answer:
      "Resolution counts total pixels (such as 1920 × 1080 vs. 3840 × 2160), while aspect ratio describes proportional shape (both are 16:9).",
  },
  {
    question: "Which image formats and file sizes can I inspect?",
    answer:
      "Any browser-decodable image format including JPG, PNG, WebP, GIF, and AVIF up to 20 MB and 50 megapixels.",
  },
];

export function ImageAspectRatioV3Content() {
  const navigate = useNavigate();

  const mapInspectorTargetToRoot = (
    to: "/v2/make-image-square" | "/v2/change-image-aspect-ratio" | "/v2/screenshot-beautifier",
  ) => {
    if (to === "/v2/make-image-square") {
      void navigate({ to: "/make-image-square" });
    } else if (to === "/v2/screenshot-beautifier") {
      void navigate({ to: "/screenshot-beautifier" });
    } else {
      void navigate({ to: "/change-image-aspect-ratio" });
    }
  };

  return (
    <V3PageShell
      title="Image Aspect Ratio"
      hero={{
        title: (
          <>
            Image Aspect Ratio <span className="text-primary">Calculator</span>
          </>
        ),
        description:
          "Instant picture ratio finder: drop or paste any photo to check its pixel dimensions, exact aspect ratio, 300 DPI print size, and Fit/Fill frame previews.",
      }}
    >
      <ImageInspectorV2 onNavigate={mapInspectorTargetToRoot} handoffPrefix="" />

      <V3Editorial
        overview={{
          eyebrow: "Instant File Diagnostics",
          heading: "Know Your Photo’s Exact Picture Ratio & Print Size Before You Crop",
          lead: (
            <>
              Design exports and phone captures often miss standard frames by a single pixel. Use
              this local photo size ratio calculator and aspect ratio finder to calculate aspect
              ratio from width and height, check megapixels and 300 DPI print dimensions, and
              preview 1:1, 4:5, and 9:16 framing. Need to compute dimensions from
              width and height numbers without uploading a file? Open the{" "}
              <Link
                to="/calculator"
                className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground"
              >
                aspect ratio calculator
              </Link>
              , compare screen cropping in the{" "}
              <Link
                to="/video-aspect-ratio"
                className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground"
              >
                video aspect ratio simulator
              </Link>
              , scale{" "}
              <Link
                to="/ultrawide-aspect-ratio-calculator"
                className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground"
              >
                ultrawide 21:9 resolutions
              </Link>
              , or read the visual{" "}
              <Link
                to="/what-is-aspect-ratio"
                className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground"
              >
                aspect ratio guide
              </Link>
              .
            </>
          ),
        }}
        shortcuts={{
          heading: "Keyboard Shortcuts",
          items: [
            { keys: ["⌘/Ctrl", "O"], action: "Choose or replace image" },
            { keys: ["⌘/Ctrl", "V"], action: "Paste from clipboard" },
            { keys: ["⌫ / Del"], action: "Remove image (⌘/Ctrl+Z to undo)" },
            { keys: ["F"], action: "Toggle Fit / Fill" },
            { keys: ["⌘/Ctrl", "C"], action: "Copy exact ratio" },
            { keys: ["?"], action: "All shortcuts" },
          ],
        }}
        howTo={{
          heading: "How to Check an Image’s Aspect Ratio",
          steps: STEPS,
        }}
        features={{
          heading: "Accurate Diagnostics With Zero Guesswork",
          items: FEATURES,
        }}
        referenceSection={
          <section aria-labelledby="v3-unfamiliar-ratios" className="space-y-4">
            <div className="space-y-1">
              <p className="v3-eyebrow">Reference Examples</p>
              <h2
                id="v3-unfamiliar-ratios"
                className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl"
              >
                When an Exact Ratio Looks Unfamiliar
              </h2>
            </div>

            <div className="v3-table-wrap">
              <table className="v3-table">
                <thead>
                  <tr>
                    <th scope="col">Image Size</th>
                    <th scope="col">Exact Ratio</th>
                    <th scope="col">Decimal</th>
                    <th scope="col">Nearest Common Ratio (≤3%)</th>
                  </tr>
                </thead>
                <tbody>
                  {NEAR_EXAMPLES.map(([w, h, source]) => {
                    const s = summarizeExample(w, h);
                    return (
                      <tr key={`${w}x${h}`}>
                        <td>
                          <div className="num font-semibold text-foreground">
                            {w} × {h} px
                          </div>
                          <div className="text-xs text-muted-foreground">{source}</div>
                        </td>
                        <td className="num font-semibold text-foreground">{s.exact}</td>
                        <td className="num text-muted-foreground">{s.decimal}</td>
                        <td className="num text-muted-foreground">{s.near}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        }
        faq={{
          items: FAQS,
        }}
        relatedTools={{
          items: [
            {
              to: "/change-image-aspect-ratio",
              title: "Change Image Aspect Ratio",
              description:
                "Pad or crop any photo to exact Instagram 4:5, Square 1:1, Reels 9:16, or YouTube 16:9 pixels.",
              icon: <Crop className="h-4 w-4" />,
            },
            {
              to: "/screenshot-beautifier",
              title: "Screenshot Beautifier",
              description:
                "Add gradient backgrounds, rounded corners, shadows, and crisp callouts to screenshots.",
              icon: <Sparkles className="h-4 w-4" />,
            },
            {
              to: "/calculator",
              title: "Aspect Ratio Calculator",
              description:
                "Compute missing dimensions from width/height numbers without needing an image file.",
              icon: <Calculator className="h-4 w-4" />,
            },
            {
              to: "/video-aspect-ratio",
              title: "Video Aspect Ratio Simulator",
              description:
                "Compare 16:9 widescreen, 9:16 vertical Reels/Shorts, and DCI 4K crop loss visually.",
              icon: <Film className="h-4 w-4" />,
            },
            {
              to: "/ultrawide-aspect-ratio-calculator",
              title: "Ultrawide 21:9 Calculator",
              description:
                "Compare true 43:18 (3440 × 1440) and 64:27 monitor pixel grids against strict 21:9.",
              icon: <Monitor className="h-4 w-4" />,
            },
            {
              to: "/what-is-aspect-ratio",
              title: "What Is Aspect Ratio?",
              description:
                "Visual guide covering width:height notation, exact vs. rounded pixels, and Fit vs. Fill.",
              icon: <BookOpen className="h-4 w-4" />,
            },
          ],
        }}
      />
    </V3PageShell>
  );
}

export const imageInspectorHead = () =>
  buildV3RouteHead({
    forceNoindex: false,
    title: PAGE_TITLE,
    description: DESCRIPTION,
    canonicalPath: "/",
    appName: "Image Aspect Ratio Calculator",
    howToTitle: "How to Find the Aspect Ratio of an Image",
    steps: STEPS,
    faqs: FAQS,
  });

export const Route = createFileRoute("/")({
  head: imageInspectorHead,
  component: ImageAspectRatioV3Content,
});
