import { Link } from "@tanstack/react-router";
import { SAFE_ZONE_SPECS, type SafeZonePlatformId } from "@/lib/safe-zone-specs";

const FRAME_W = 1080;
const FRAME_H = 1920;

const linkClass =
  "font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-primary hover:decoration-primary";

type CheatSheetRow = {
  platform: string;
  to:
    | "/youtube-aspect-ratio"
    | "/tiktok-aspect-ratio"
    | "/instagram-reel-aspect-ratio"
    | "/instagram-story-aspect-ratio"
    | "/youtube-shorts-aspect-ratio"
    | "/fit-photo-to-instagram"
    | "/ultrawide-aspect-ratio-calculator"
    | "/16-9-aspect-ratio-calculator";
  ratio: string;
  resolution: string;
  safeTip: string;
};

const VIDEO_PLATFORM_CHEAT_SHEET: readonly CheatSheetRow[] = [
  {
    platform: "YouTube Standard / 4K UHD",
    to: "/youtube-aspect-ratio",
    ratio: "16:9",
    resolution: "1920 × 1080 · 3840 × 2160",
    safeTip: "Native widescreen player; thumbnails use 1280 × 720 or 1920 × 1080.",
  },
  {
    platform: "TikTok Vertical Video",
    to: "/tiktok-aspect-ratio",
    ratio: "9:16",
    resolution: "1080 × 1920",
    safeTip: "Keep subtitles inside 848 × 1180 px (clear bottom 560 px & right 168 px).",
  },
  {
    platform: "Instagram Reels",
    to: "/instagram-reel-aspect-ratio",
    ratio: "9:16 (3:4 grid)",
    resolution: "1080 × 1920",
    safeTip: "Center cover art in 1080 × 1440 px (3:4) and captions clear of bottom 640 px.",
  },
  {
    platform: "YouTube Shorts",
    to: "/youtube-shorts-aspect-ratio",
    ratio: "9:16",
    resolution: "1080 × 1920 · 2160 × 3840",
    safeTip: "Keep key graphics inside 864 × 1188 px (clear bottom 540 px & right 156 px).",
  },
  {
    platform: "Instagram Stories",
    to: "/instagram-story-aspect-ratio",
    ratio: "9:16",
    resolution: "1080 × 1920",
    safeTip: "Leave ~250 px top (progress bar) and bottom (reply field) clear of text.",
  },
  {
    platform: "Instagram & LinkedIn Feed",
    to: "/fit-photo-to-instagram",
    ratio: "4:5",
    resolution: "1080 × 1350",
    safeTip: "Maximizes vertical feed height on mobile without cropping like 9:16.",
  },
  {
    platform: "Ultrawide & CinemaScope Web",
    to: "/ultrawide-aspect-ratio-calculator",
    ratio: "21:9 · 2.39:1",
    resolution: "2560 × 1080 · 3840 × 1608",
    safeTip: "Export native cropped frame instead of baking black bars into 16:9.",
  },
  {
    platform: "AI Video & Image (--ar presets)",
    to: "/16-9-aspect-ratio-calculator",
    ratio: "16:9 · 9:16 · 4:5",
    resolution: "1344 × 768 · 768 × 1344",
    safeTip: "Match Midjourney / Runway / Sora --ar flags to target delivery before upscaling.",
  },
];

/**
 * Visual ratio comparison + 16:9 -> 9:16 center-crop diagram + multi-platform
 * export cheat sheet for /video-aspect-ratio.
 */
export function VideoAspectComparisonFigure() {
  return (
    <div className="space-y-8" data-testid="video-comparison-figure">
      <div className="space-y-1">
        <p className="v3-eyebrow">Visual Ratio Comparison</p>
        <h2
          id="v3-video-visual-comparison"
          className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl"
        >
          Frame Shapes &amp; 16:9 to 9:16 Crop Loss at a Glance
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Compare common delivery containers at matching scale and see why reframing a horizontal
          16:9 timeline to fill a vertical 9:16 phone screen trims 68.36% of the frame width.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Panel A: Proportional Ratio Silhouettes */}
        <figure className="v3-card space-y-3">
          <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-foreground">
            <span>A. Common Video Ratios Overlaid (Same Scale)</span>
            <span className="font-mono text-[11px] font-medium text-muted-foreground">
              2.39:1 · 16:9 · 3:2 · 4:5 · 9:16
            </span>
          </figcaption>
          <svg
            viewBox="0 0 480 260"
            role="img"
            aria-labelledby="video-overlay-svg-title video-overlay-svg-desc"
            className="h-auto w-full"
          >
            <title id="video-overlay-svg-title">
              Proportional comparison of 2.39:1, 16:9, 3:2, 4:5, and 9:16 video aspect ratios
            </title>
            <desc id="video-overlay-svg-desc">
              Nested outlines centered on the same axis comparing CinemaScope 2.39:1, Widescreen
              16:9, Open Gate 3:2, Portrait Feed 4:5, and Vertical 9:16 frames.
            </desc>
            {/* Subtle framing grid */}
            <rect
              x={8}
              y={8}
              width={464}
              height={244}
              rx={12}
              fill="var(--v3-subtle-bg)"
              stroke="var(--v3-card-border)"
              strokeWidth={1}
            />
            <line
              x1={240}
              y1={18}
              x2={240}
              y2={242}
              stroke="var(--v3-card-border)"
              strokeDasharray="4 4"
            />
            <line
              x1={22}
              y1={130}
              x2={458}
              y2={130}
              stroke="var(--v3-card-border)"
              strokeDasharray="4 4"
            />

            {/* 2.39:1 CinemaScope: 382 x 160 centered at (240, 130) */}
            <rect
              x={49}
              y={50}
              width={382}
              height={160}
              rx={4}
              fill="#F59E0B"
              fillOpacity={0.1}
              stroke="#F59E0B"
              strokeWidth={2}
            />
            <text
              x={57}
              y={66}
              fill="#D97706"
              fontSize={11}
              fontWeight={700}
              fontFamily="var(--font-mono)"
            >
              2.39:1 Cinema
            </text>

            {/* 16:9 UHD: 312 x 176 centered at (240, 130) */}
            <rect
              x={84}
              y={42}
              width={312}
              height={176}
              rx={4}
              fill="#0EA5E9"
              fillOpacity={0.11}
              stroke="#0EA5E9"
              strokeWidth={2.2}
            />
            <text
              x={388}
              y={58}
              textAnchor="end"
              fill="#0284C7"
              fontSize={11}
              fontWeight={700}
              fontFamily="var(--font-mono)"
            >
              16:9 UHD
            </text>

            {/* 3:2 Open Gate: 264 x 176 centered at (240, 130) */}
            <rect
              x={108}
              y={42}
              width={264}
              height={176}
              rx={4}
              fill="none"
              stroke="#8B5CF6"
              strokeWidth={1.75}
              strokeDasharray="6 4"
            />
            <text
              x={113}
              y={208}
              fill="#8B5CF6"
              fontSize={9.5}
              fontWeight={700}
              fontFamily="var(--font-mono)"
            >
              3:2 Open
            </text>

            {/* 4:5 Portrait Feed: 168 x 210 centered at (240, 130) */}
            <rect
              x={156}
              y={25}
              width={168}
              height={210}
              rx={4}
              fill="none"
              stroke="currentColor"
              strokeOpacity={0.55}
              strokeWidth={1.6}
              strokeDasharray="4 4"
            />
            <text
              x={316}
              y={227}
              textAnchor="end"
              fill="currentColor"
              fillOpacity={0.8}
              fontSize={10.5}
              fontWeight={700}
              fontFamily="var(--font-mono)"
            >
              4:5 Feed
            </text>

            {/* 9:16 Vertical Social: 122 x 216 centered at (240, 130) */}
            <rect
              x={179}
              y={22}
              width={122}
              height={216}
              rx={6}
              fill="#10B981"
              fillOpacity={0.16}
              stroke="#10B981"
              strokeWidth={2.4}
            />
            <text
              x={240}
              y={124}
              textAnchor="middle"
              fill="currentColor"
              fontSize={13}
              fontWeight={700}
            >
              9:16 Vertical
            </text>
            <text
              x={240}
              y={142}
              textAnchor="middle"
              fill="#059669"
              fontSize={10.5}
              fontWeight={700}
              fontFamily="var(--font-mono)"
            >
              1080 × 1920 px
            </text>
          </svg>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Shooting <strong>3:2 Open Gate</strong> preserves extra top/bottom headroom compared to
            16:9, making dual YouTube + Reels/TikTok delivery much less cramped.
          </p>
        </figure>

        {/* Panel B: Exact 16:9 -> 9:16 Center Crop Math */}
        <figure className="v3-card space-y-3">
          <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-foreground">
            <span>B. 16:9 Master → 9:16 Fill Crop Breakdown</span>
            <span className="font-mono text-[11px] font-medium text-primary">
              31.64% kept · 68.36% cropped
            </span>
          </figcaption>
          <svg
            viewBox="0 0 480 260"
            role="img"
            aria-labelledby="video-crop-svg-title video-crop-svg-desc"
            className="h-auto w-full"
          >
            <title id="video-crop-svg-title">
              16:9 horizontal video cropped to 9:16 vertical showing 31.64 percent kept area
            </title>
            <desc id="video-crop-svg-desc">
              A 1920 by 1080 16:9 frame where the left 656 px and right 656 px bands are shaded red
              as 68.36 percent cropped, leaving the center 608 by 1080 px band highlighted green as
              31.64 percent retained for 9:16 vertical fill.
            </desc>
            <rect
              x={8}
              y={8}
              width={464}
              height={244}
              rx={12}
              fill="var(--v3-subtle-bg)"
              stroke="var(--v3-card-border)"
              strokeWidth={1}
            />

            {/* Full 16:9 source: 384 x 216 -> scale 1px = 5 source px */}
            {/* Top label */}
            <text
              x={240}
              y={29}
              textAnchor="middle"
              fill="currentColor"
              fontSize={11}
              fontWeight={600}
              fontFamily="var(--font-mono)"
            >
              Source 16:9 Timeline — 1920 × 1080 px (100%)
            </text>

            {/* Left discarded band: 656.25 / 1920 * 384 = 131.25px */}
            <rect
              x={48}
              y={40}
              width={131}
              height={176}
              fill="#DC2626"
              fillOpacity={0.22}
              stroke="#DC2626"
              strokeOpacity={0.45}
              strokeWidth={1}
            />
            <text
              x={113}
              y={122}
              textAnchor="middle"
              fill="#DC2626"
              fontSize={12}
              fontWeight={700}
            >
              Cropped
            </text>
            <text
              x={113}
              y={140}
              textAnchor="middle"
              fill="currentColor"
              fontSize={10.5}
              fontFamily="var(--font-mono)"
            >
              −656 px (34.2%)
            </text>

            {/* Right discarded band */}
            <rect
              x={301}
              y={40}
              width={131}
              height={176}
              fill="#DC2626"
              fillOpacity={0.22}
              stroke="#DC2626"
              strokeOpacity={0.45}
              strokeWidth={1}
            />
            <text
              x={367}
              y={122}
              textAnchor="middle"
              fill="#DC2626"
              fontSize={12}
              fontWeight={700}
            >
              Cropped
            </text>
            <text
              x={367}
              y={140}
              textAnchor="middle"
              fill="currentColor"
              fontSize={10.5}
              fontFamily="var(--font-mono)"
            >
              −656 px (34.2%)
            </text>

            {/* Center kept 9:16 slice: 607.5 / 1920 * 384 = 121.5px */}
            <rect
              x={179}
              y={40}
              width={122}
              height={176}
              fill="#10B981"
              fillOpacity={0.22}
              stroke="#10B981"
              strokeWidth={2.5}
            />
            <text
              x={240}
              y={114}
              textAnchor="middle"
              fill="currentColor"
              fontSize={13}
              fontWeight={700}
            >
              9:16 Kept
            </text>
            <text
              x={240}
              y={132}
              textAnchor="middle"
              fill="#059669"
              fontSize={11}
              fontWeight={700}
              fontFamily="var(--font-mono)"
            >
              608 × 1080 px
            </text>
            <text
              x={240}
              y={149}
              textAnchor="middle"
              fill="currentColor"
              fontSize={10.5}
              fontFamily="var(--font-mono)"
            >
              31.64% of width
            </text>

            {/* Outer 16:9 outline */}
            <rect
              x={48}
              y={40}
              width={384}
              height={176}
              rx={4}
              fill="none"
              stroke="currentColor"
              strokeOpacity={0.65}
              strokeWidth={1.5}
            />

            {/* Bottom callout */}
            <text
              x={240}
              y={238}
              textAnchor="middle"
              fill="currentColor"
              fillOpacity={0.78}
              fontSize={10}
              fontFamily="var(--font-mono)"
            >
              Center 1/3 stays visible · 4K 16:9 crops cleanly to 1215 × 2160 px
            </text>
          </svg>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Cropping a 4K UHD (3840 × 2160) 16:9 clip to 9:16 yields <strong>1215 × 2160 px</strong>{" "}
            — still sharper than a 1080 × 1920 vertical timeline without upscaling blur.
          </p>
        </figure>
      </div>

      {/* Multi-Platform Quick Export Cheat Sheet */}
      <div className="space-y-3">
        <div className="space-y-1">
          <p className="v3-eyebrow">Quick Export Cheat Sheet</p>
          <h3 className="font-display text-lg font-bold tracking-tight text-foreground sm:text-xl">
            Platform Video &amp; AI Generation Aspect Ratios
          </h3>
        </div>
        <div className="v3-table-wrap">
          <table className="v3-table">
            <thead>
              <tr>
                <th scope="col" className="whitespace-nowrap">Platform / Workflow</th>
                <th scope="col" className="whitespace-nowrap">Target Ratio</th>
                <th scope="col" className="whitespace-nowrap">Export Size (px)</th>
                <th scope="col">Practical Framing Note</th>
              </tr>
            </thead>
            <tbody>
              {VIDEO_PLATFORM_CHEAT_SHEET.map(row => (
                <tr key={row.platform}>
                  <td className="whitespace-nowrap font-semibold text-foreground">
                    <Link to={row.to} className={linkClass}>
                      {row.platform}
                    </Link>
                  </td>
                  <td className="num whitespace-nowrap font-semibold text-primary">{row.ratio}</td>
                  <td className="num whitespace-nowrap font-medium text-foreground">{row.resolution}</td>
                  <td className="text-muted-foreground">{row.safeTip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

type VerticalPlatformCard = {
  id: SafeZonePlatformId;
  path:
    | "/tiktok-aspect-ratio"
    | "/instagram-reel-aspect-ratio"
    | "/youtube-shorts-aspect-ratio"
    | "/safe-zone-checker";
  name: string;
  badge: string;
  pitfall: string;
  grid34?: boolean;
};

const VERTICAL_CARDS: readonly VerticalPlatformCard[] = [
  {
    id: "tiktok",
    path: "/tiktok-aspect-ratio",
    name: "TikTok",
    badge: "9:16",
    pitfall: "Right action column (168 px) & bottom caption + audio ticker (560 px).",
  },
  {
    id: "reels",
    path: "/instagram-reel-aspect-ratio",
    name: "Instagram Reels",
    badge: "9:16 + 3:4",
    pitfall: "Tallest bottom caption overlay (640 px) plus centered 3:4 (1080 × 1440) profile grid crop.",
    grid34: true,
  },
  {
    id: "shorts",
    path: "/youtube-shorts-aspect-ratio",
    name: "YouTube Shorts",
    badge: "9:16",
    pitfall: "Bottom channel handle + Subscribe bar (540 px) and right remix/like stack (156 px).",
  },
  {
    id: "universal",
    path: "/safe-zone-checker",
    name: "Universal All-3",
    badge: "Cross-Post",
    pitfall: "Single 792 × 1020 px master box that stays unobstructed across TikTok, Reels, and Shorts.",
  },
];

/**
 * Side-by-side 9:16 safe zone comparison SVG + cheat sheet mounted at route level
 * (outside SocialPlatformReference to preserve existing SocialPlatformReference tests).
 */
export function VerticalCrossPlatformComparison({
  currentPath,
}: {
  currentPath:
    | "/tiktok-aspect-ratio"
    | "/instagram-reel-aspect-ratio"
    | "/youtube-shorts-aspect-ratio"
    | "/instagram-story-aspect-ratio"
    | "/social-media";
}) {
  const cardWidth = 180;
  const cardHeight = 320; // exact 9:16 ratio (180 / 320 = 9 / 16)
  const gap = 44;
  const startX = 48;
  const startY = 54;
  const scaleX = cardWidth / FRAME_W;
  const scaleY = cardHeight / FRAME_H;

  return (
    <section
      aria-labelledby="vertical-cross-platform-heading"
      data-testid="vertical-cross-platform-comparison"
      className="mt-10 space-y-6 border-t pt-8"
    >
      <div className="space-y-1">
        <p className="v3-eyebrow">Cross-Platform 9:16 Cheat Sheet</p>
        <h2
          id="vertical-cross-platform-heading"
          className="font-display text-2xl font-bold tracking-tight text-foreground"
        >
          TikTok vs. Instagram Reels vs. YouTube Shorts Safe Zones
        </h2>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          All three short-form apps share a <strong>1080 × 1920 px (9:16)</strong> canvas, but each
          places buttons and captions differently. Cross-posting one edit? Keep subtitles and hook
          titles inside the shared <strong>792 × 1020 px Universal safe box</strong>.
        </p>
      </div>

      {/* Visual Side-by-Side SVG */}
      <figure className="v3-card space-y-3">
        <svg
          viewBox="0 0 948 424"
          role="img"
          aria-labelledby="vertical-compare-svg-title vertical-compare-svg-desc"
          className="h-auto w-full"
        >
          <title id="vertical-compare-svg-title">
            Side-by-side 9:16 UI safe zone comparison for TikTok, Instagram Reels, YouTube Shorts,
            and Universal cross-posting
          </title>
          <desc id="vertical-compare-svg-desc">
            Four proportional 1080 by 1920 vertical phone frames showing red UI danger zones and
            green safe areas: TikTok 848 by 1180 px, Instagram Reels 888 by 1060 px with 3:4 grid
            crop lines, YouTube Shorts 864 by 1188 px, and Universal cross-platform 792 by 1020 px.
          </desc>

          {VERTICAL_CARDS.map((card, index) => {
            const spec = SAFE_ZONE_SPECS[card.id];
            const safeW = FRAME_W - spec.leftPx - spec.rightPx;
            const safeH = FRAME_H - spec.topPx - spec.bottomPx;
            const x = startX + index * (cardWidth + gap);
            const y = startY;
            const topH = spec.topPx * scaleY;
            const botH = spec.bottomPx * scaleY;
            const leftW = spec.leftPx * scaleX;
            const rightW = spec.rightPx * scaleX;
            const innerW = safeW * scaleX;
            const innerH = safeH * scaleY;
            const isActive = card.path === currentPath;

            return (
              <g key={card.id}>
                {/* Platform Header */}
                <text
                  x={x + cardWidth / 2}
                  y={24}
                  textAnchor="middle"
                  fill={isActive ? "var(--brand)" : "currentColor"}
                  fontSize={14}
                  fontWeight={700}
                >
                  {card.name}
                </text>
                <text
                  x={x + cardWidth / 2}
                  y={42}
                  textAnchor="middle"
                  fill="currentColor"
                  fillOpacity={0.65}
                  fontSize={11}
                  fontFamily="var(--font-mono)"
                >
                  {`Safe: ${safeW} × ${safeH} px`}
                </text>

                {/* Phone canvas background */}
                <rect
                  x={x}
                  y={y}
                  width={cardWidth}
                  height={cardHeight}
                  rx={10}
                  fill="var(--v3-subtle-bg)"
                />

                {/* Danger bands */}
                <rect x={x} y={y} width={cardWidth} height={topH} fill="#DC2626" fillOpacity={0.24} />
                <rect
                  x={x}
                  y={y + cardHeight - botH}
                  width={cardWidth}
                  height={botH}
                  fill="#DC2626"
                  fillOpacity={0.24}
                />
                <rect
                  x={x}
                  y={y + topH}
                  width={leftW}
                  height={innerH}
                  fill="#DC2626"
                  fillOpacity={0.24}
                />
                <rect
                  x={x + cardWidth - rightW}
                  y={y + topH}
                  width={rightW}
                  height={innerH}
                  fill="#DC2626"
                  fillOpacity={0.24}
                />

                {/* Instagram Reels 3:4 profile grid crop guide (y = 240..1680) */}
                {card.grid34 && (
                  <g stroke="#0EA5E9" strokeWidth={1.6} strokeDasharray="5 4">
                    <line x1={x} y1={y + 240 * scaleY} x2={x + cardWidth} y2={y + 240 * scaleY} />
                    <line x1={x} y1={y + 1680 * scaleY} x2={x + cardWidth} y2={y + 1680 * scaleY} />
                  </g>
                )}

                {/* Green safe box */}
                <rect
                  x={x + leftW}
                  y={y + topH}
                  width={innerW}
                  height={innerH}
                  fill="#10B981"
                  fillOpacity={0.14}
                  stroke="#10B981"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                />

                {/* Top / Bottom margin labels */}
                <text
                  x={x + cardWidth / 2}
                  y={y + topH / 2 + 4}
                  textAnchor="middle"
                  fill="currentColor"
                  fontSize={10.5}
                  fontWeight={600}
                  fontFamily="var(--font-mono)"
                >
                  {`Top ${spec.topPx}px`}
                </text>
                <text
                  x={x + cardWidth / 2}
                  y={y + cardHeight - botH / 2 + 4}
                  textAnchor="middle"
                  fill="currentColor"
                  fontSize={10.5}
                  fontWeight={600}
                  fontFamily="var(--font-mono)"
                >
                  {`Bottom ${spec.bottomPx}px`}
                </text>

                {/* Safe area center callout */}
                <text
                  x={x + leftW + innerW / 2}
                  y={y + topH + innerH / 2 - 6}
                  textAnchor="middle"
                  fill="currentColor"
                  fontSize={11.5}
                  fontWeight={700}
                >
                  Safe Zone
                </text>
                <text
                  x={x + leftW + innerW / 2}
                  y={y + topH + innerH / 2 + 10}
                  textAnchor="middle"
                  fill="#059669"
                  fontSize={10.5}
                  fontWeight={700}
                  fontFamily="var(--font-mono)"
                >
                  {`${safeW}×${safeH}`}
                </text>
                {card.grid34 && (
                  <text
                    x={x + leftW + innerW / 2}
                    y={y + topH + innerH / 2 + 26}
                    textAnchor="middle"
                    fill="#0284C7"
                    fontSize={9.5}
                    fontWeight={600}
                    fontFamily="var(--font-mono)"
                  >
                    Blue = 3:4 Grid
                  </text>
                )}

                {/* Outer frame border */}
                <rect
                  x={x}
                  y={y}
                  width={cardWidth}
                  height={cardHeight}
                  rx={10}
                  fill="none"
                  stroke={isActive ? "var(--brand)" : "currentColor"}
                  strokeOpacity={isActive ? 1 : 0.45}
                  strokeWidth={isActive ? 2.6 : 1.4}
                />

                {/* Footer summary pill */}
                <text
                  x={x + cardWidth / 2}
                  y={y + cardHeight + 22}
                  textAnchor="middle"
                  fill="currentColor"
                  fillOpacity={0.75}
                  fontSize={10.5}
                  fontFamily="var(--font-mono)"
                >
                  {`L ${spec.leftPx} · R ${spec.rightPx} px`}
                </text>
                {isActive && (
                  <text
                    x={x + cardWidth / 2}
                    y={y + cardHeight + 38}
                    textAnchor="middle"
                    fill="var(--brand)"
                    fontSize={10}
                    fontWeight={700}
                    fontFamily="var(--font-mono)"
                  >
                    CURRENT PAGE
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            Red = app UI &amp; caption overlap · Green dashed = unobstructed text zone · Blue dashed
            = Instagram 3:4 (1080 × 1440 px) grid preview.
          </span>
          <Link to="/safe-zone-checker" className={linkClass}>
            Overlay on your real 9:16 frame →
          </Link>
        </figcaption>
      </figure>

      {/* Cross-Platform Comparison Cheat Sheet Table */}
      <div
        className="v3-table-wrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        tabIndex={0}
        role="region"
        aria-label="Vertical platform safe zone comparison table"
      >
        <table className="v3-table">
          <thead>
            <tr>
              <th scope="col" className="whitespace-nowrap">Platform</th>
              <th scope="col" className="whitespace-nowrap">Canvas (px)</th>
              <th scope="col" className="whitespace-nowrap">Top / Bottom</th>
              <th scope="col" className="whitespace-nowrap">Left / Right</th>
              <th scope="col" className="whitespace-nowrap">Safe Box (px)</th>
              <th scope="col">Primary Layout Watchout</th>
            </tr>
          </thead>
          <tbody>
            {VERTICAL_CARDS.map(card => {
              const spec = SAFE_ZONE_SPECS[card.id];
              const safeW = FRAME_W - spec.leftPx - spec.rightPx;
              const safeH = FRAME_H - spec.topPx - spec.bottomPx;
              return (
                <tr key={card.id}>
                  <td className="whitespace-nowrap font-semibold text-foreground">
                    {card.path === currentPath ? (
                      <span>{card.name}</span>
                    ) : (
                      <Link to={card.path} className={linkClass}>
                        {card.name}
                      </Link>
                    )}
                  </td>
                  <td className="num whitespace-nowrap font-medium text-foreground">1080 × 1920</td>
                  <td className="num whitespace-nowrap text-muted-foreground">
                    {spec.topPx} / {spec.bottomPx} px
                  </td>
                  <td className="num whitespace-nowrap text-muted-foreground">
                    {spec.leftPx} / {spec.rightPx} px
                  </td>
                  <td className="num whitespace-nowrap font-semibold text-primary">
                    {safeW} × {safeH}
                  </td>
                  <td className="text-muted-foreground">{card.pitfall}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        Working from a horizontal 16:9 timeline?{" "}
        <Link to="/video-aspect-ratio" className={linkClass}>
          Simulate 16:9 to 9:16 Fit/Fill crop loss in Video Aspect Ratio Simulator
        </Link>{" "}
        or{" "}
        <Link to="/safe-zone-checker" className={linkClass}>
          export a transparent 1080 × 1920 PNG overlay for CapCut and Premiere
        </Link>
        .
      </p>
    </section>
  );
}

/**
 * Visual comparison of how widescreen, cinema, square, and vertical uploads
 * fit inside a standard 16:9 YouTube player, mounted on /youtube-aspect-ratio.
 */
export function LandscapeReframeDiagram() {
  const youtubeRows = [
    {
      format: "Standard Video (1080p / 4K UHD)",
      ratio: "16:9",
      pixels: "1920 × 1080 · 3840 × 2160",
      playerBehavior: "100% native fit on desktop, TV, and mobile landscape.",
      to: "/16-9-aspect-ratio-calculator" as const,
    },
    {
      format: "Custom Video Thumbnail",
      ratio: "16:9",
      pixels: "1280 × 720 · 1920 × 1080",
      playerBehavior: "Keep text clear of bottom-right timestamp pill (~140 × 44 px on 1280 × 720).",
      to: "/change-image-aspect-ratio" as const,
    },
    {
      format: "YouTube Shorts Vertical",
      ratio: "9:16",
      pixels: "1080 × 1920 · 2160 × 3840",
      playerBehavior: "Opens in vertical Shorts shelf; pillarboxed (31.6% width) if forced into 16:9.",
      to: "/youtube-shorts-aspect-ratio" as const,
    },
    {
      format: "Ultrawide / CinemaScope Upload",
      ratio: "21:9 · 2.39:1",
      pixels: "2560 × 1080 · 3840 × 1608",
      playerBehavior: "YouTube adapts desktop player height; adds letterbox bars on 16:9 TVs.",
      to: "/ultrawide-aspect-ratio-calculator" as const,
    },
    {
      format: "Channel Banner Art",
      ratio: "16:9 (TV)",
      pixels: "2560 × 1440 (safe 1546 × 423)",
      playerBehavior: "Center logos and text inside 1546 × 423 px so phone & desktop never clip.",
      to: "/video-aspect-ratio" as const,
    },
  ];

  return (
    <section
      aria-labelledby="youtube-reframe-heading"
      data-testid="youtube-landscape-comparison"
      className="mt-10 space-y-6 border-t pt-8"
    >
      <div className="space-y-1">
        <p className="v3-eyebrow">YouTube Player Visual Guide</p>
        <h2
          id="youtube-reframe-heading"
          className="font-display text-2xl font-bold tracking-tight text-foreground"
        >
          How Different Video Ratios Sit Inside a 16:9 YouTube Player
        </h2>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          Compare native 16:9 widescreen against 21:9 cinema, 4:3 archival clips, and 9:16 vertical
          uploads before exporting your timeline or channel artwork.
        </p>
      </div>

      <figure className="v3-card space-y-3">
        <svg
          viewBox="0 0 880 230"
          role="img"
          aria-labelledby="yt-player-svg-title yt-player-svg-desc"
          className="h-auto w-full"
        >
          <title id="yt-player-svg-title">
            Comparison of 16:9, 21:9, 4:3, and 9:16 clips placed inside a 16:9 YouTube player
          </title>
          <desc id="yt-player-svg-desc">
            Four 16:9 player boxes side by side showing 16:9 filling 100 percent, 21:9 letterboxed
            at 75 percent height, 4:3 pillarboxed at 75 percent width, and 9:16 vertical pillarboxed
            at 31.6 percent width.
          </desc>

          {[
            {
              label: "16:9 Native",
              sub: "1920 × 1080 · 100% fill",
              x: 20,
              inner: { x: 0, y: 0, w: 192, h: 108 },
              color: "#10B981",
            },
            {
              label: "21:9 Cinema",
              sub: "2560 × 1080 · Letterbox on TV",
              x: 236,
              inner: { x: 0, y: 13.5, w: 192, h: 81 },
              color: "#0EA5E9",
            },
            {
              label: "4:3 Archival",
              sub: "1440 × 1080 · 75% width",
              x: 452,
              inner: { x: 24, y: 0, w: 144, h: 108 },
              color: "#F59E0B",
            },
            {
              label: "9:16 Vertical",
              sub: "1080 × 1920 · 31.6% in 16:9",
              x: 668,
              inner: { x: 65.6, y: 0, w: 60.8, h: 108 },
              color: "#8B5CF6",
            },
          ].map(item => (
            <g key={item.label}>
              <text
                x={item.x + 96}
                y={28}
                textAnchor="middle"
                fill="currentColor"
                fontSize={13.5}
                fontWeight={700}
              >
                {item.label}
              </text>
              {/* Outer 16:9 player viewport */}
              <rect
                x={item.x}
                y={42}
                width={192}
                height={108}
                rx={6}
                fill="currentColor"
                fillOpacity={0.12}
                stroke="currentColor"
                strokeOpacity={0.45}
                strokeWidth={1.4}
              />
              {/* Fitted video frame */}
              <rect
                x={item.x + item.inner.x}
                y={42 + item.inner.y}
                width={item.inner.w}
                height={item.inner.h}
                rx={3}
                fill={item.color}
                fillOpacity={0.28}
                stroke={item.color}
                strokeWidth={2}
              />
              <text
                x={item.x + 96}
                y={100}
                textAnchor="middle"
                fill="currentColor"
                fontSize={11}
                fontWeight={700}
                fontFamily="var(--font-mono)"
              >
                {item.label.split(" ")[0]}
              </text>
              <text
                x={item.x + 96}
                y={174}
                textAnchor="middle"
                fill="currentColor"
                fillOpacity={0.75}
                fontSize={10.5}
                fontFamily="var(--font-mono)"
              >
                {item.sub}
              </text>
            </g>
          ))}

          <text
            x={440}
            y={212}
            textAnchor="middle"
            fill="currentColor"
            fillOpacity={0.7}
            fontSize={11}
          >
            Shaded outer area shows black letterbox/pillarbox bars on a standard 16:9 TV or embedded
            player.
          </text>
        </svg>
      </figure>

      <div
        className="v3-table-wrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        tabIndex={0}
        role="region"
        aria-label="YouTube format and thumbnail quick cheat sheet"
      >
        <table className="v3-table">
          <thead>
            <tr>
              <th scope="col" className="whitespace-nowrap">YouTube Asset</th>
              <th scope="col" className="whitespace-nowrap">Ratio</th>
              <th scope="col" className="whitespace-nowrap">Dimensions (px)</th>
              <th scope="col">Player &amp; Safe-Zone Note</th>
            </tr>
          </thead>
          <tbody>
            {youtubeRows.map(row => (
              <tr key={row.format}>
                <td className="whitespace-nowrap font-semibold text-foreground">
                  <Link to={row.to} className={linkClass}>
                    {row.format}
                  </Link>
                </td>
                <td className="num whitespace-nowrap font-semibold text-primary">{row.ratio}</td>
                <td className="num whitespace-nowrap font-medium text-foreground">{row.pixels}</td>
                <td className="text-muted-foreground">{row.playerBehavior}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
