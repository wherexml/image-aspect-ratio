import { createFileRoute } from "@tanstack/react-router";
import { BookOpen, Calculator, Film, Image as ImageIcon, Maximize2, ShieldCheck } from "lucide-react";
import { StudioFrameEditorV2 } from "@/components/v2/StudioFrameEditorV2";
import {
  buildV3RouteHead,
  V3Editorial,
  type V3FaqItem,
  type V3FeatureItem,
  type V3StepItem,
} from "@/components/v3/V3Editorial";
import { V3PageShell } from "@/components/v3/V3PageShell";

const PAGE_TITLE = "Change Image Aspect Ratio — Free Aspect Ratio Changer";
const DESCRIPTION =
  "Free aspect ratio changer to crop or pad photos to 1:1, 4:5, 9:16, 16:9 or custom ratios. Export PNG, JPG, WebP, or a 6-size social ZIP locally.";

const STEPS: readonly V3StepItem[] = [
  {
    title: "Select a target aspect ratio",
    description:
      "Pick a named preset such as 4:5 IG Portrait, 9:16 Reels / Story, 16:9 YouTube / HD, 4:3 Slides / iPad or 21:9 Cinema / Wide, or choose Custom to enter any W : H proportion.",
  },
  {
    title: "Choose Fit whole or Crop to fill",
    description:
      "Keep 100% of your photo with clean solid, blurred, or transparent margins, or crop to cover the frame and drag to re-center.",
  },
  {
    title: "Set the width and download",
    description:
      "Tap a width chip that gives an exact whole-pixel height, or type any whole-pixel width that keeps both sides within 4096 px. Choose PNG, JPG or WebP, check the encoded file size, then download one image or a 6-size social pack ZIP.",
  },
];

const FEATURES: readonly V3FeatureItem[] = [
  {
    title: "Zero Stretching or Squashing",
    description:
      "Source proportions are strictly preserved using exact rational math. Switch freely between letterboxed padding and edge-to-edge cropping.",
  },
  {
    title: "Named Presets & Exact Width Chips",
    description:
      "Each ratio shows its typical use, and its width chips (for example 800, 1080, 1440 and 2160 px at 4:5) always produce a whole-pixel height with no rounding.",
  },
  {
    title: "PNG, JPG & WebP with Real File Size",
    description:
      "Set JPG or WebP quality from 10% to 100% and see the real encoded size of your current settings. WebP appears only when your browser can encode it.",
  },
  {
    title: "6-Size Social Pack ZIP",
    description:
      "Export IG Portrait, Square Post, Story / Reel, YouTube / HD, OG / Link Card and Slide / Tablet sizes in one ZIP, each centered with your current Fit or Fill, background, format and quality.",
  },
  {
    title: "Ambient Photo Blur & Alpha Backdrops",
    description:
      "Fill letterbox bars with a soft blurred echo of your own photo, a transparent background (kept in PNG and WebP), or any custom hex color.",
  },
  {
    title: "Private Local Browser Encoding",
    description:
      "Photos up to 20 MB and 50 MP are framed and encoded inside your browser, including the ZIP. Personal photos and campaign drafts never upload.",
  },
];

const PLATFORM_TABLE = [
  {
    destination: "Instagram Feed Portrait / Grid",
    ratio: "4:5 · 3:4",
    pixels: "1080 × 1350 / 1080 × 1440 px",
    notes: "4:5 classic portrait & 3:4 native profile grid (official 1.91:1–3:4 range)",
  },
  {
    destination: "Instagram / LinkedIn Square",
    ratio: "1:1",
    pixels: "1080 × 1080 px",
    notes: "Classic square post, avatar frame, and carousel card",
  },
  {
    destination: "Stories, Reels, TikTok & Shorts",
    ratio: "9:16",
    pixels: "1080 × 1920 px",
    notes: "Full-screen vertical mobile frame",
  },
  {
    destination: "YouTube Thumbnail & Widescreen",
    ratio: "16:9",
    pixels: "1920 × 1080 px",
    notes: "Full HD video cover, presentation slide, and hero image",
  },
  {
    destination: "Open Graph / X / LinkedIn Link",
    ratio: "1.91:1 (40:21)",
    pixels: "1200 × 630 px",
    notes: "Standard social link-preview card (og:image)",
  },
  {
    destination: "Classic Presentation & Tablet",
    ratio: "4:3",
    pixels: "1600 × 1200 px",
    notes: "Editorial photo frame, iPad canvas, and traditional decks",
  },
] as const;

const FAQS: readonly V3FaqItem[] = [
  {
    question: "How do I change an image’s aspect ratio without stretching it?",
    answer:
      "You have two distortion-free choices: Fit whole image keeps the entire photo intact and fills the extra space with a solid color, blurred photo backdrop, or transparency; Crop to fill enlarges the photo to cover the new frame so you can drag to position the subject.",
  },
  {
    question: "What pixel size should I use for Instagram posts?",
    answer:
      "Use 1080 × 1350 px (4:5 portrait) for maximum vertical feed presence, 1080 × 1080 px (1:1) for square posts, and 1080 × 1920 px (9:16) for Stories and Reels.",
  },
  {
    question: "Why does JPG export turn transparent margins white?",
    answer:
      "The JPEG format has no alpha transparency channel, so empty margins export as solid white. PNG and WebP keep transparent padding around a fitted image.",
  },
  {
    question: "Can I enter a custom pixel width like 1200 px or 2560 px?",
    answer:
      "Yes. Type any whole-pixel width into Width (px) that keeps both width and the calculated height between 1 and 4096 px (for example, up to 2304 px wide at 9:16). The width chips under each preset are widths whose height is an exact whole pixel.",
  },
  {
    question: "How does the quality setting and file size readout work?",
    answer:
      "JPG and WebP show a Quality slider from 10% to 100% (default 92%). Shortly after you change a setting, the editor encodes the image in your browser and shows the real file size next to the export dimensions; it is measured, not estimated. PNG is lossless and has no quality setting.",
  },
  {
    question: "What is in the Social Pack ZIP?",
    answer:
      "Up to six sizes: 1080 × 1350 (4:5), 1080 × 1080 (1:1), 1080 × 1920 (9:16), 1920 × 1080 (16:9), 1200 × 630 (40:21, ≈ 1.91:1) and 1600 × 1200 (4:3). Each size is centered with your current Fit or Fill choice, background, format and quality. Custom pan and zoom apply to the single download only.",
  },
];

export const Route = createFileRoute("/change-image-aspect-ratio")({
  head: () =>
    buildV3RouteHead({
    forceNoindex: false,
      title: PAGE_TITLE,
      description: DESCRIPTION,
      canonicalPath: "/change-image-aspect-ratio",
      appName: "Change Image Aspect Ratio",
      howToTitle: "How to Change an Image Aspect Ratio Without Distortion",
      steps: STEPS,
      faqs: FAQS,
    }),
  component: ChangeImageAspectRatioV3Page,
});

function ChangeImageAspectRatioV3Page() {
  return (
    <V3PageShell
      title="Change Image Aspect Ratio"
      hero={{
        title: (
          <>
            Change Image <span className="text-primary">Aspect Ratio</span>
          </>
        ),
        description:
          "Crop or pad a photo to 1:1, 4:5, 9:16, 16:9 or any custom ratio in your browser, then download a PNG, JPG or WebP, or a 6-size social pack ZIP.",
      }}
    >
      <StudioFrameEditorV2 mode="ratio" />

      <V3Editorial
        overview={{
          eyebrow: "Offline Browser Framing & Export",
          heading: "Convert Any Photo to Exact Social & Web Dimensions Locally",
          lead: "Every platform crops differently: a 3:2 camera shot loses its edges in an Instagram 4:5 portrait feed, while a vertical phone capture gets sliced in a 16:9 thumbnail. Unlike formula-only calculators or AI chat boxes, this offline editor detects off-by-one pixel mismatches (like 1200 × 801), shows real encoded file bytes, and exports whole-pixel PNG, JPG, WebP, or 6-size ZIP archives without uploading your photo.",
        }}
        shortcuts={{
          heading: "Editor Shortcuts",
          items: [
            { keys: ["⌘/Ctrl", "O"], action: "Choose / replace" },
            { keys: ["⌘/Ctrl", "V"], action: "Paste image" },
            { keys: ["⌫ / Del"], action: "Remove (undoable)" },
            { keys: ["F"], action: "Toggle Fit / Fill" },
            { keys: ["+", "-", "0"], action: "Zoom / reset" },
            { keys: ["⌘/Ctrl", "S"], action: "Download" },
            { keys: ["⇧⌘/Ctrl", "C"], action: "Copy PNG" },
            { keys: ["?"], action: "All shortcuts" },
          ],
        }}
        howTo={{
          heading: "How to Change Image Aspect Ratio",
          steps: STEPS,
        }}
        features={{
          heading: "Designed for Fast Social & Publishing Workflows",
          items: FEATURES,
        }}
        referenceSection={
          <section aria-labelledby="v3-social-sizes-heading" className="space-y-4">
            <div className="space-y-1">
              <p className="v3-eyebrow">Reference Sizes</p>
              <h2
                id="v3-social-sizes-heading"
                className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl"
              >
                Popular Social Media &amp; Web Pixel Dimensions
              </h2>
            </div>

            <div className="v3-table-wrap">
              <table className="v3-table">
                <thead>
                  <tr>
                    <th scope="col">Destination</th>
                    <th scope="col">Aspect Ratio</th>
                    <th scope="col">Recommended Pixels</th>
                  </tr>
                </thead>
                <tbody>
                  {PLATFORM_TABLE.map(row => (
                    <tr key={row.destination}>
                      <td>
                        <div className="font-semibold text-foreground">{row.destination}</div>
                        <div className="text-xs text-muted-foreground">{row.notes}</div>
                      </td>
                      <td className="num font-semibold text-foreground whitespace-nowrap">
                        {row.ratio}
                      </td>
                      <td className="num font-medium text-foreground whitespace-nowrap">
                        {row.pixels}
                      </td>
                    </tr>
                  ))}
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
              to: "/make-image-square",
              title: "Make Image Square",
              description:
                "Pad or crop any landscape or portrait photo into a clean 1:1 square avatar or post.",
              icon: <Maximize2 className="h-4 w-4" />,
            },
            {
              to: "/",
              title: "Image Aspect Ratio Calculator",
              description:
                "Check any photo’s exact reduced ratio, 300 DPI print size, and nearest standard frame.",
              icon: <ImageIcon className="h-4 w-4" />,
            },
            {
              to: "/calculator",
              title: "Aspect Ratio Calculator",
              description:
                "Calculate missing widths, heights, and exact fractions for any custom resolution.",
              icon: <Calculator className="h-4 w-4" />,
            },
            {
              to: "/video-aspect-ratio",
              title: "Video Aspect Ratio Simulator",
              description:
                "Compare 16:9 widescreen, 9:16 vertical crop retention, and DCI 4K framing.",
              icon: <Film className="h-4 w-4" />,
            },
            {
              to: "/safe-zone-checker",
              title: "Safe Zone Checker (9:16)",
              description:
                "Verify TikTok, Reels, and Shorts button & caption overlaps on local vertical frames.",
              icon: <ShieldCheck className="h-4 w-4" />,
            },
            {
              to: "/what-is-aspect-ratio",
              title: "What Is Aspect Ratio?",
              description:
                "Visual guide explaining exact ratios, Fit vs. Fill padding, and common dimensions.",
              icon: <BookOpen className="h-4 w-4" />,
            },
          ],
        }}
      />
    </V3PageShell>
  );
}
