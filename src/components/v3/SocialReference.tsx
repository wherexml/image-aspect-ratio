import { Link } from "@tanstack/react-router";
import { IMAGE_PLACEMENTS } from "@/content/image-placements";
import { HUB_FAQS, SOCIAL_PAGES, type SocialRatioPage } from "@/content/social-ratios";
import { SAFE_ZONE_SPECS } from "@/lib/safe-zone-specs";
import {
  deriveLadderRow,
  deriveReframeRow,
  LADDER_STATUS_LABEL,
  type LadderRow,
  type ReframeRow,
} from "@/lib/social-specs";

export { HUB_FAQS };

const proseLinkClass =
  "font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground";

const tableWrapClass =
  "v3-table-wrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

const headingClass = "font-display text-2xl font-bold tracking-tight";
const bodyClass = "text-sm leading-relaxed text-muted-foreground";
const noteClass = "max-w-3xl text-xs text-muted-foreground";
const rowHeaderClass = "whitespace-nowrap py-2.5 pr-3 text-left font-medium text-foreground";
const numRowHeaderClass = "num whitespace-nowrap py-2.5 pr-3 text-left font-medium text-foreground";
const numClass = "num whitespace-nowrap";
const numStrongClass = "num whitespace-nowrap font-semibold text-foreground";

type LadderView = LadderRow & { href?: string | undefined };

function statusHref(page: SocialRatioPage, row: NonNullable<SocialRatioPage["ladder"]>[number]): string | undefined {
  if (row.source !== undefined) return page.sources[row.source]?.url;
  if (row.placement) return IMAGE_PLACEMENTS.find(p => p.id === row.placement)?.source;
  return undefined;
}

// Derived once at module load so invalid sizes fail early.
const DERIVED = new Map<SocialRatioPage["path"], { ladder: LadderView[]; reframe: ReframeRow[] }>(
  SOCIAL_PAGES.map(page => [
    page.path,
    {
      ladder: (page.ladder ?? []).map(row => ({ ...deriveLadderRow(row), href: statusHref(page, row) })),
      reframe: page.reframe ? page.reframe.sources.map(s => deriveReframeRow(s, page.reframe!.target)) : [],
    },
  ]),
);

const HUB_ROWS = SOCIAL_PAGES.map(page => {
  const size = page.sizes[0]!;
  return {
    path: page.path,
    name: page.name,
    row: deriveLadderRow({ width: Number(size.width), height: Number(size.height), label: page.name, status: "example" }),
  };
});

function SizeTable({ page, rows }: { page: SocialRatioPage; rows: LadderView[] }) {
  return (
    <section className="space-y-4" aria-labelledby="social-ref-sizes" data-testid="social-ref-sizes">
      <h2 id="social-ref-sizes" className={headingClass}>
        {page.name} sizes in pixels
      </h2>
      <div className={tableWrapClass} tabIndex={0} role="region" aria-labelledby="social-ref-sizes">
        <table className="v3-table">
          <thead>
            <tr>
              <th scope="col" className="whitespace-nowrap">Size</th>
              <th scope="col" className="whitespace-nowrap">Dimensions (px)</th>
              <th scope="col" className="whitespace-nowrap">Ratio</th>
              <th scope="col" className="whitespace-nowrap">Megapixels</th>
              <th scope="col" className="whitespace-nowrap">Width</th>
              <th scope="col" className="whitespace-nowrap">Height</th>
              <th scope="col" className="whitespace-nowrap">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.dimensions}>
                <th scope="row" className={rowHeaderClass}>
                  {row.label}
                </th>
                <td className={numStrongClass}>{row.dimensions}</td>
                <td className={numClass}>{row.ratio}</td>
                <td className={numClass}>{row.megapixels} MP</td>
                <td className={numClass}>{row.widthDivisibility}</td>
                <td className={numClass}>{row.heightDivisibility}</td>
                <td className="whitespace-nowrap">
                  {row.href ? (
                    <a href={row.href} target="_blank" rel="noopener noreferrer" className={proseLinkClass}>
                      {LADDER_STATUS_LABEL[row.status]}
                    </a>
                  ) : (
                    LADDER_STATUS_LABEL[row.status]
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={noteClass}>
        {'"Example canvas" rows show the same shape at other resolutions; they are not platform requirements.'}
      </p>
    </section>
  );
}

function ReframeTable({ target, rows }: { target: { width: number; height: number }; rows: ReframeRow[] }) {
  return (
    <section className="space-y-4" aria-labelledby="social-ref-reframe" data-testid="social-ref-reframe">
      <h2 id="social-ref-reframe" className={headingClass}>
        Fit or fill other shapes into {target.width} × {target.height}
      </h2>
      <div className={tableWrapClass} tabIndex={0} role="region" aria-labelledby="social-ref-reframe">
        <table className="v3-table">
          <thead>
            <tr>
              <th scope="col" className="whitespace-nowrap">Source</th>
              <th scope="col" className="whitespace-nowrap">Source ratio</th>
              <th scope="col" className="whitespace-nowrap">Fit whole clip</th>
              <th scope="col" className="whitespace-nowrap">Fill and crop</th>
              <th scope="col" className="whitespace-nowrap">Source area kept</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.source}>
                <th scope="row" className={numRowHeaderClass}>
                  {row.source}
                </th>
                <td className={numClass}>{row.sourceRatio}</td>
                <td className={numClass}>{row.fit}</td>
                <td className={numClass}>{row.fill}</td>
                <td className={numStrongClass}>{row.kept}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={noteClass}>
        Centered geometry in exact pixels. Fit values are in frame pixels; fill values are in source pixels.
      </p>
    </section>
  );
}

const FRAME_W = 1080;
const FRAME_H = 1920;
const BAND = { fill: "#DC2626", fillOpacity: 0.28 };

function SafeAreaFigure({ page }: { page: SocialRatioPage }) {
  const spec = SAFE_ZONE_SPECS[page.safeZone!];
  const safeW = FRAME_W - spec.leftPx - spec.rightPx;
  const safeH = FRAME_H - spec.topPx - spec.bottomPx;
  const grid = page.gridWindow === true;
  const description =
    `Shaded bands mark the top ${spec.topPx} px, bottom ${spec.bottomPx} px, left ${spec.leftPx} px and right ${spec.rightPx} px of a 1080 × 1920 frame. ` +
    `The dashed box is the ${safeW} × ${safeH} px safe area.` +
    (grid ? " Blue dashed lines at y 240 and y 1680 mark a centered 3:4 window of 1080 × 1440 px." : "");

  return (
    <section className="space-y-4" aria-labelledby="social-ref-safe" data-testid="social-ref-safe">
      <h2 id="social-ref-safe" className={headingClass}>
        Approximate {page.name} interface safe area
      </h2>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <svg
          viewBox={`0 0 ${FRAME_W} ${FRAME_H}`}
          role="img"
          aria-labelledby="social-ref-safe-title social-ref-safe-desc"
          style={{ width: "100%", maxWidth: 200, height: "auto" }}
        >
          <title id="social-ref-safe-title">{`${page.name} interface safe area on a 1080 × 1920 frame`}</title>
          <desc id="social-ref-safe-desc">{description}</desc>
          <rect x={0} y={0} width={FRAME_W} height={spec.topPx} {...BAND} />
          <rect x={0} y={FRAME_H - spec.bottomPx} width={FRAME_W} height={spec.bottomPx} {...BAND} />
          <rect x={0} y={spec.topPx} width={spec.leftPx} height={safeH} {...BAND} />
          <rect x={FRAME_W - spec.rightPx} y={spec.topPx} width={spec.rightPx} height={safeH} {...BAND} />
          {grid && (
            <g stroke="#0EA5E9" strokeWidth={8} strokeDasharray="24 16">
              <line x1={0} y1={240} x2={FRAME_W} y2={240} />
              <line x1={0} y1={1680} x2={FRAME_W} y2={1680} />
            </g>
          )}
          <rect
            x={spec.leftPx}
            y={spec.topPx}
            width={safeW}
            height={safeH}
            fill="none"
            stroke="#10B981"
            strokeWidth={8}
            strokeDasharray="24 16"
          />
          <rect x={4} y={4} width={FRAME_W - 8} height={FRAME_H - 8} fill="none" stroke="currentColor" strokeWidth={8} />
          <g fill="currentColor" fontSize={56} fontWeight={600} textAnchor="middle">
            <text x={FRAME_W / 2} y={spec.topPx / 2 + 20}>{`Top ${spec.topPx} px`}</text>
            <text x={FRAME_W / 2} y={FRAME_H - spec.bottomPx / 2 + 20}>{`Bottom ${spec.bottomPx} px`}</text>
            <text x={spec.leftPx + safeW / 2} y={spec.topPx + safeH / 2 - 20}>Safe area</text>
            <text x={spec.leftPx + safeW / 2} y={spec.topPx + safeH / 2 + 60}>{`${safeW} × ${safeH} px`}</text>
          </g>
        </svg>
        <div className="space-y-4" style={{ flex: "1 1 16rem", minWidth: 0 }}>
          <dl
            className={bodyClass}
            style={{ display: "grid", gridTemplateColumns: "auto 1fr", columnGap: "1rem", rowGap: "0.25rem" }}
          >
            <dt className="font-medium text-foreground">Top</dt>
            <dd className="num">{spec.topPx} px</dd>
            <dt className="font-medium text-foreground">Bottom</dt>
            <dd className="num">{spec.bottomPx} px</dd>
            <dt className="font-medium text-foreground">Left</dt>
            <dd className="num">{spec.leftPx} px</dd>
            <dt className="font-medium text-foreground">Right</dt>
            <dd className="num">{spec.rightPx} px</dd>
            <dt className="font-medium text-foreground">Safe area</dt>
            <dd className="num">
              {safeW} × {safeH} px
            </dd>
            {grid && (
              <>
                <dt className="font-medium text-foreground">Centered 3:4 window</dt>
                <dd className="num">1080 × 1440 px (y 240–1680)</dd>
              </>
            )}
          </dl>
          <p className={bodyClass}>
            Planning guide on a 1080 × 1920 frame. Interface margins change with device, caption length and app
            version; they are not published platform specifications.
          </p>
          <p className={bodyClass}>
            <Link to="/safe-zone-checker" className={proseLinkClass}>
              Test a real frame in the safe zone checker
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}

function ToolLinks({ tools }: { tools: NonNullable<SocialRatioPage["tools"]> }) {
  return (
    <section className="space-y-4" aria-labelledby="social-ref-tools" data-testid="social-ref-tools">
      <h2 id="social-ref-tools" className={headingClass}>
        Do it with a tool
      </h2>
      <ul className="space-y-1.5">
        {tools.map(tool => (
          <li key={tool.to} className={bodyClass}>
            <Link to={tool.to} className={proseLinkClass}>
              {tool.label}
            </Link>
            : {tool.text}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Static reference blocks for a platform page; blocks without data are omitted. */
export function SocialPlatformReference({ path }: { path: SocialRatioPage["path"] }) {
  const page = SOCIAL_PAGES.find(p => p.path === path);
  const derived = DERIVED.get(path);
  if (!page || !derived) return null;
  return (
    <div className="space-y-12" data-testid="social-ref">
      {derived.ladder.length > 0 && <SizeTable page={page} rows={derived.ladder} />}
      {page.reframe && derived.reframe.length > 0 && <ReframeTable target={page.reframe.target} rows={derived.reframe} />}
      {page.safeZone && <SafeAreaFigure page={page} />}
      {page.tools && page.tools.length > 0 && <ToolLinks tools={page.tools} />}
    </div>
  );
}

/** Static frame size table and questions for the social media hub. */
export function SocialHubReference() {
  return (
    <div className="mt-14 space-y-14" data-testid="social-hub-ref">
      <section className="space-y-4" aria-labelledby="social-hub-frames">
        <h2 id="social-hub-frames" className={headingClass}>
          Video frame sizes
        </h2>
        <div className={tableWrapClass} tabIndex={0} role="region" aria-labelledby="social-hub-frames">
          <table className="v3-table">
            <thead>
              <tr>
                <th scope="col" className="whitespace-nowrap">Platform</th>
                <th scope="col" className="whitespace-nowrap">Example canvas</th>
                <th scope="col" className="whitespace-nowrap">Ratio</th>
                <th scope="col" className="whitespace-nowrap">Megapixels</th>
              </tr>
            </thead>
            <tbody>
              {HUB_ROWS.map(item => (
                <tr key={item.path}>
                  <th scope="row" className={rowHeaderClass}>
                    <Link to={item.path} className={proseLinkClass}>
                      {item.name}
                    </Link>
                  </th>
                  <td className={numStrongClass}>{item.row.dimensions}</td>
                  <td className={numClass}>{item.row.ratio}</td>
                  <td className={numClass}>{item.row.megapixels} MP</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="social-hub-questions" className="max-w-3xl">
        <h2 id="social-hub-questions" className={headingClass}>
          Social media aspect ratio questions
        </h2>
        <div className="mt-3">
          {HUB_FAQS.map(q => (
            <details key={q.question} className="border-b py-4">
              <summary className="cursor-pointer text-sm font-semibold leading-6">
                {q.question}
              </summary>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{q.answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
