# Routes

Production release (2026-11-11): `/make-image-square`, the four-row image-size table on `/social-media` and the accepted compact tool navigation are live in Worker version `9ab0cf51-2e2a-4222-932e-579d77ba3694`. Production HTTP/browser acceptance and screenshots: `../../../reports/2026-11-11/task9-task29-release/README.md`. This release record supersedes older local/not-deployed labels for this scope.

Current source contract: [product specification](../../docs/product-spec.md). `/` is Image; `/calculator` is the manual calculator; `/image-aspect-ratio` is a compatibility redirect. This current contract supersedes earlier dated route inventories below; historical release records do not imply this revision is deployed.

TanStack Start uses **file-based routing**. Every `.tsx` file in this directory
defines a route. Do **not** create `src/pages/`, `src/routes/_app/index.tsx`, or
`app/layout.tsx` — those are Next.js / Remix conventions. The only root layout
is `src/routes/__root.tsx`.

## Conventions

| File | URL |
| --- | --- |
| `index.tsx` | `/` |
| `about.tsx` | `/about` |
| `users/index.tsx` | `/users` |
| `users/$id.tsx` | `/users/:id` (dynamic — bare `$`, no curly braces) |
| `posts/{-$category}.tsx` | `/posts/:category?` (optional segment) |
| `files/$.tsx` | `/files/*` (splat — read via `_splat` param, never `*`) |
| `_layout.tsx` | layout route (renders children via `<Outlet />`) |
| `__root.tsx` | app shell — wraps every page; preserve `<Outlet />` |

`routeTree.gen.ts` is auto-generated. Don't edit it by hand.

## Aspect ratio tools

- `/calculator`: general numeric calculator, simplify ratio and compute missing dimension (was `/` until 2026-11-07).
- `/ultrawide-aspect-ratio-calculator`: locked source ratios: strict 21:9; 3440x1440 = 43:18; 2560x1080 and 5120x2160 = 64:27; 3840x1600 = 12:5.
- Both routes share the `Calculator` component (`src/components/Calculator.tsx`) and BigInt rational math. Switching ultrawide presets preserves the known dimension. Reset restores width 3440 and 43:18 on the ultrawide route.
- If either resulting dimension is below 1px, show a warning and disable copy. Exact values remain visible. Preview clamping is disclosed; it never changes the calculation.
- General canvas pointer/keyboard controls change ratios without preset snapping. Ultrawide canvas is read-only to preserve source proportions.
- Keep noindex during local preview. Production domain/canonical and index settings are a separate release step.
- E2E replay: `ego-browser nodejs < verification/ultrawide-check.mjs`. Results are written incrementally to `verification/ultrawide-results.json`; a browser-control stop is not a product failure.

## Navigation and full result refinement
- Brand link always returns home. All four tools use a shared navigation bar and client-side links.
- Ultrawide source buttons show exact ratios; strict 21:9 occupies its own row and has no source-size action.
- Use original size restores the selected source width or height according to the current known-side selection; it keeps the ratio and side unchanged.
- Solve results show full width x height plus px, using exactly the same dimension string as clipboard output. Ratio mode stays a simplified ratio.
- Chrome verification: `verification/refinement-results.json` (21 checks passed), desktop and 390px screenshots in `verification/refinement-*.png`. Types and build passed; no deployment.
- Repeat: change known size, restore each of four source sizes in Width and Height modes; compare visible result with copied text; verify strict mode hides source-size button; return home via logo; check both pages at 390px.

## Compact precision display (2026-10-17)
- Canvas preserves short exact target ratios (including 21:9 and 2.39:1). Other custom ratios use at most two decimal places with an approximation sign when rounded; tiny positive ratios display <0.01, never zero. Exact simplified ratios remain available in Find ratio.
- Solve results default to complete rounded pixel dimensions. Precision detail starts closed in both modes and exposes the exact fraction/ratio and decimal expansion. Presentation formatting never feeds back into calculation.
- Ultrawide examples cover all four source resolutions at half size and strict21:9 at3440px.
- Repeatable Chrome acceptance: `../../verification/precision-report.html`. 24 passing checks; one pointer location miss corrected and retested.

## Familiar ratio hints
- Common matches use exact rational equality. Otherwise, within 3% relative difference, show `Near 3:4` (or the nearest common ratio), never an exact label. Portrait 3:4 and 2:3 are included.
- Actual ultrawide ratios 43:18, 64:27 and 12:5 keep their exact labels.
- Find ratio shows the familiar approximation with an explicit not-exact note; precision details and clipboard retain the exact reduced ratio. Calculations and canvas proportions are unchanged.
- Chrome evidence: `verification/familiar-results.json` and `verification/familiar-ratio.png` at project root.
- Replay: enter 0.7597:1 at width1920 (Near3:4,1920x2527), expand details; enter3:4 (exact),1.2:1 (6:5,no forced match); Find ratio1920x2527 (Near3:4,copy1920:2527); check ultrawide43:18 remains exact.

## Image, video and workflow expansion (2026-10-17)
- `/` (formerly `/image-aspect-ratio`): local image dimension detection and 1:1, 4:5, 9:16, 16:9 fit/center-crop preview.
- `/video-aspect-ratio`: numeric dimensions and 16:9 / 9:16 screen simulator.
- Shared state and rendering contract: [components/README.md](../components/README.md).
- Current acceptance: [workflows-report.html](../../verification/workflows-report.html).

Latest local stability update: Image/Video now have task-specific first screens; generic numeric tools are collapsed below. Stable canvas/results and isolated Resize targets verified on desktop and 390px mobile. See [acceptance](../../verification/stability-fix/report.html).

## Local SEO metadata (2026-10-17)
All four routes use `src/lib/seo.ts` previewSeoMeta: unique title/description plus matching OG/Twitter text. Noindex/nofollow is mandatory for this local version. No production canonical/domain or sitemap is guessed. Image highlights local-photo previews; Video highlights dimension-based screen simulation; Ultrawide has the full H1. Evidence: `../../verification/seo-local/report.html`.

## Site configuration and crawl endpoints (2026-10-17)
- `src/lib/site.ts` is the public build-time source of truth. `.env.example` documents `VITE_SITE_URL` (blank until confirmed HTTPS origin) and `VITE_SITE_INDEXABLE=false` (default). Vite rejects malformed origins, invalid booleans and indexability without an origin. Rebuild after changing values.
- With no origin, omit canonical/og:url instead of emitting a fake or loopback URL. With an origin, each known route gets its own canonical and og:url, without query parameters.
- Preview always sends noindex/nofollow in page metadata and HTML X-Robots-Tag. A configured domain alone never enables indexability.
- `src/server.ts` serves GET/HEAD `/sitemap.xml` and `/robots.txt` dynamically. Sitemap is a valid empty urlset while non-indexable; only an explicitly indexable configuration includes the four known canonical URLs and a robots Sitemap directive. No invented lastmod values.
- GET/HEAD known routes with trailing slashes redirect 308 to slashless paths, preserving query strings. Unknown routes retain 404. No Host-based canonical or cross-host redirect.
- Default build targets Cloudflare. `bun run preview` uses pinned Wrangler in local mode at 127.0.0.1:18767; it does not deploy. The previous vite preview command looked for a different output layout and returned 500.
- Evidence and repeatable HTTP checks: `verification/seo-infrastructure/`. Formal domain, indexability approval, production deployment and GSC remain separate release work.

## SEO 文案与索引验收（2026-10-23）

首页 Title 为 `Aspect Ratio Calculator for Images & Videos`；首句及示例突出图片和视频用途。导航采用 Image ratio / Video ratio，各工具说明和示例标题明确对应 aspect ratio 主题；计算与文件处理能力不变。

当前仍为预览 noindex，开放索引未获本轮授权。现有 canonical、robots、sitemap 生成逻辑已在本地 Worker 的两种构建模式下验收；`scripts/verify-http.py` 新增 indexable 模式，默认仍为 preview。详情见 [发布说明](../../docs/deployment.md)；本机截图和 22 条 HTTP 结果保存在 `verification/seo-copy-index/`（本地验收目录，不随源码提交）。


## Information pages and schema (2026-10-23)

Added /about, /privacy and /terms, linked from the shared footer. Contact remains unset at user request. seoScripts emits one SSR JSON-LD graph per route (WebSite and WebApplication or WebPage). Identity URLs require configured origin. Site name is Aspect Ratio Calculator. No invented author, date or social profiles.

Calculate size / Aspect ratio replace Find size / Find ratio labels. Homepage explains the ratio and GCD example; calculation logic is unchanged. Privacy covers local image handling, theme storage, external fonts and preview error hooks. Terms describes tool usage and output limits.

This supersedes earlier crawl-endpoint documentation: robots announces a configured origin sitemap independently of noindex. Preview sitemap stays empty; indexable sitemap contains all seven routes. Local verification: verification/seo-entities/README.md. No deployment.

Homepage copy refinement: title is `Aspect Ratio Calculator — Image & Video Dimensions`; the lead begins with Calculate image and video dimensions. Instructions name the Calculate size, Aspect ratio and Resize modes while describing image/video tasks; related links include the full calculator name. Local evidence: `verification/seo-keyword-copy/`. Counts use rendered body text, not plugin scores; no indexing or calculation logic changes.

## Production domain migration (2026-10-23)

Production origin is `https://imageaspectratio.com`; the eight-page sitemap includes Contact. SEO URLs and llms.txt use this origin. The server redirects only explicitly listed production aliases (www, legacy workers.dev and HTTP apex) to HTTPS apex with 308, preserving path and query. Local and unknown hosts stay local. Workers Assets serves static files directly. This supersedes earlier notes prohibiting cross-domain redirects. See `../../docs/deployment.md` for deployment and acceptance details.

## Image checker experiment (2026-10-26)

The existing `/image-aspect-ratio` URL keeps its canonical and indexability behavior. Its title, description and H1 now identify an image aspect ratio checker. A supporting guide renders inside the shared main region and explains unfamiliar exact ratios without claiming file editing or export. Local acceptance: `../../verification/tool-analytics-20261026/README.md`; no deployment is implied by this source change.

## Visual aspect ratio guide (2026-10-26)

`/what-is-aspect-ratio` is an English educational guide with SSR content, three original theme-aware SVGs, section anchors, a ratio table and related calculator links. It uses WebPage schema with a page-specific review date, standard canonical/robots metadata and the shared SITE_PAGES sitemap/redirect contract (nine routes in indexable builds). Copy lives in `src/content/aspect-ratio-guide.json`; illustrations live in `public/illustrations/`. The reviewed draft was processed by humanizer-zh through agy with explicit English instructions. Fedora Claude created the SVGs. Local evidence: `verification/task28-guide-20261026/`. No deployment or indexing submission is implied.

## Search appearance candidate — 2026-10-27 (local, unreleased)

The shared SEO graph keeps the established WebSite name and adds the visible short brand as alternateName. Tool routes model WebApplication separately from WebPage and declare real free access without invented reviews. Visible breadcrumbs were removed site-wide on 2026-11-06; BreadcrumbList metadata remains. Shared footer navigation exposes the four tools and guide on all pages. Head metadata serves the white icon set and preloads same-origin licensed fonts; the original header mark is preserved. Evidence and publication boundary: `verification/search-appearance-20261027/README.md`. This implementation does not guarantee sitelinks, ratings or rankings.

## Exact fractions article (2026-10-27)

`/exact-fractions-vs-rounded-pixels` is an SSR English article that explains reduced ratios, whole-pixel scaling, rounding direction, exact crops and CSS `aspect-ratio`. Prose, code and tables live in the route file and follow `../../../reports/2026-10-27/exact-fraction-article/article.md` verbatim. Its three PNG illustrations live in `public/illustrations/exact-fractions/` (1536 × 1024); each has alt text, a caption and a full-size link, and only the first loads eagerly. Styles are scoped to `.exact-fractions`/`.xf-*` in the route CSS; code blocks and tables scroll independently and are keyboard focusable. The route uses WebPage schema with its own review date and the shared SITE_PAGES sitemap/redirect contract (ten routes in indexable builds). It is linked from the shared footer and the guide's calculation section. Failure cases: `verification/exact-fractions-20261027/failure-cases.md`. Browser acceptance belongs to the Mac host; no deployment is implied.

## Social media pages (2026-11-04)

Five English routes cover TikTok, YouTube landscape video, Instagram Reels, Instagram Stories and YouTube Shorts. Each has an independent title, description, H1, self-canonical path, WebApplication graph, worked framing examples and dated primary sources. Content lives in src/content/social-ratios.ts; the shared SocialRatioPage renders the calculator and guidance. All five paths participate in SITE_PAGES, sitemap generation, trailing-slash normalization and the shared footer. Local preview remains noindex/nofollow.

The YouTube page defaults to 1920 × 1080 at 16:9; the others default to 1080 × 1920 at 9:16. Shorts also offers a square comparison. These are calculation examples, not upload validation or media export. Requirements sourced from advertising documentation are explicitly labeled as ad specifications. Source review and local acceptance do not establish a production release or search performance.

## Social navigation hub (2026-11-05)

`/social-media` groups the five existing platform routes under Instagram, YouTube and TikTok. Shared navigation exposes this group from the homepage and calculators. Social detail hierarchy remains in JSON-LD; visible breadcrumbs were removed site-wide on 2026-11-06. The hub participates in SITE_PAGES and indexable sitemap generation. Local acceptance: `../../verification/social-navigation/README.md`. This change has not been deployed.

Image sizes (TASK-29, released 2026-11-11): the hub renders the four sourced records from `src/content/image-placements.ts` below `SocialPlatformLinks`. The table uses fixed widths so it wraps rather than scrolls at 390 px. Sources are plain external links inside one native details element. The hub WebPage dateModified is now 2026-11-07. The route inventory is unchanged. The official sources were rechecked on 2026-11-11; the historical registry checked date remains 2026-11-07.

Site-wide visible breadcrumb removal acceptance: `../../verification/breadcrumb-removal/README.md`.

## Make image square route (2026-11-07)

Navigation redesign (2026-11-11, local): this route and `/` select the Image disclosure. Its Image ratio / Make square links remain available from every tool page, with the exact route marked current. One desktop text row replaces the permanent child row; narrow screens use one current-tool disclosure containing all destinations. Route identity, SEO and export behavior are unchanged. Local evidence: reports/2026-11-11/tool-navigation-redesign/ in the parent workspace. This supersedes the earlier two-row navigation candidate. Released in the combined TASK-9/TASK-29 production version recorded above.

`/make-image-square` renders `SquareImageMaker` with the shared header, `CalculatorNavigation` (Image is selected, with the exact image-tool child selected) and the H1 "Make image square". It is a WebApplication with review date 2026-11-07. It is listed in SITE_PAGES/SITE_LABELS ("Make image square"), so it joins trailing-slash 308s, canonical-with-origin and the indexable sitemap. The preview stays noindex/nofollow with an empty sitemap. `scripts/verify-http.py` and `public/llms.txt` list it. The `routeTree.gen.ts` entry was added in generator format; confirm that a build produces no further diff. Released on 2026-11-11; production is indexable while local preview remains noindex.

## Home image route migration (2026-11-07)

`/` renders the upload-only image checker (`Calculator media="image"` + `ImageRatioGuide`) with the former image title, description and guide; it never redirects. `/calculator` renders the manual calculator (H1 and title `Aspect Ratio Calculator`, unchanged defaults, Reset and preset order). `/image-aspect-ratio` (with or without trailing slash) answers 308 to `/` in `src/server.ts`, keeping the query string; its route also throws a client `redirect` to `/`. It is not in SITE_PAGES, so it is excluded from the sitemap and canonicals. SITE_PAGES lists `/` and `/calculator`; SITE_LABELS names `/` "Image ratio" (breadcrumb home) and `/calculator` "Calculator". Logos stay on `/`; photo-inspection links go to `/`, manual-ratio links go to `/calculator`. Noindex/nofollow and the build-time-origin rule are unchanged. Not deployed.

## 16:9 calculator and image ratio changer (2026-11-14, local, not released)

`/16-9-aspect-ratio-calculator` and `/change-image-aspect-ratio` follow the header/navigation shell of `/make-image-square`, have unique titles/descriptions, WebApplication JSON-LD dated 2026-11-14, and join SITE_PAGES/SITE_LABELS ("16:9 calculator", "Change image aspect ratio"), `scripts/verify-http.py` and `public/llms.txt`. Preview stays noindex/nofollow with an empty sitemap; indexable builds list 19 routes. The Mac build regenerated `routeTree.gen.ts`, including the digit-leading 16:9 route. Behavior contract: [product specification](../../docs/product-spec.md#169-calculator-and-image-ratio-changer-implemented-locally-2026-11-14-not-released).

Mac acceptance (2026-11-14): 69 browser assertions, 13 independently verified image downloads, 10 HTTP checks, build and no-emit TypeScript check passed against the frozen noindex candidate. Evidence: `../../../reports/2026-11-14/imageaspectratio-new-pages/README.md`. This is local acceptance, not a release.

Calculator menu (2026-11-14, local): the Calculator primary section is a disclosure with All ratios and 16:9; both routes select it. See [product specification](../../docs/product-spec.md#calculator-menu-and-continuous-image-placement-local-2026-11-14-supersedes-conflicting-notes-above).


## Screenshot Studio route (2026-11-14, local, not released)

`/screenshot-beautifier` joins `SITE_PAGES`/`SITE_LABELS` ("Screenshot Studio"), `CalculatorNavigation` (`Image` disclosure), shared footer, `scripts/verify-http.py` and `public/llms.txt`, with `WebApplication` JSON-LD dated `2026-11-14`. Preview stays `noindex, nofollow` with an empty sitemap; indexable builds list 20 routes. Acceptance evidence: `../../../reports/2026-11-14/screenshot-studio/README.md`.

## Ultrawide reference enrichment (2026-11-29, local, not released)

`/ultrawide-aspect-ratio-calculator` adds static, server-rendered reference content below the calculator. Data comes from `src/lib/ultrawide-specs.ts`, which derives every ratio and pixel value with the BigInt helpers in `src/lib/ratio.ts`; floats are used only for megapixels, PPI and CSS bar widths. Coverage: `src/test/ultrawide-specs.test.ts`.

- The exact-ratio table now lists Resolution, Exact ratio, Half-size, Megapixels, Strict 21:9 width and 16:9 content (bars/side) for 3440×1440, 2560×1080, 3840×1600, 5120×2160 and 5120×1440. Rounded values are marked ≈.
- A CSS proportion strip compares 16:9, strict 21:9 (7:3), 64:27, 43:18, 12:5 and 32:9 at equal height, relative to 32:9.
- A nominal diagonal PPI table (34, 29, 38, 40 and 49 in) states that actual panel dimensions vary by manufacturer.
- Two H2 sections explain 43:18 versus strict 21:9 and 64:27, and 16:9 pillarbox bars and fill percentages.
- Wide tables scroll inside keyboard-focusable `v3-table-wrap` regions (`tabIndex={0}`, `role="region"`). No client state was added.
- TITLE, DESCRIPTION, H1, hero, `AspectRatioCalculatorV2 variant="ultrawide"`, the intro paragraph and the `ultrawide-internal-links` section are unchanged. Only the route’s structured-data review date (`dateModified` on `WebApplication` and `WebPage`) changed, to 2026-11-29. The sitemap and route inventory are unchanged.

## Visual guide pixel reference and internal links (2026-11-29)

`/what-is-aspect-ratio` adds an exact pixel reference inside the existing `common-ratios` section. Data comes from `src/lib/ratio-pixel-reference.ts`, which derives each row's `exactSimplified` with the BigInt helpers in `src/lib/ratio.ts` and throws `RangeError` if any size does not reduce to it. Coverage: `src/test/ratio-pixel-reference.test.ts`.

- The `#pixel-dimensions-by-ratio` H3 and table list 10 ratios (1:1, 4:5, 3:4, 2:3, 4:3, 5:4, 3:2, 16:9, 9:16, 21:9) with Small, Standard and High-res sizes: 30 globally unique dimensions, including 960 × 1200 (4:5), 1086 × 1448 (3:4) and 1280 × 1024 (5:4). The 21:9 row uses strict 7:3 sizes; 3440 × 1440 (43:18) is excluded. The table scrolls inside a keyboard-focusable `ratio-guide-table-wrap overflow-x-auto` region and renders after the section's JSON blocks, before its source and related links.
- The third `choosing-a-ratio` paragraph in `src/content/aspect-ratio-guide.json` now points to `/change-image-aspect-ratio` for local crop, pad and export, and the section adds a matching related link.
- `guide-internal-links` lists 10 cards: the original 7 plus `/change-image-aspect-ratio`, `/16-9-aspect-ratio-calculator` and `/safe-zone-checker`.
- One `UPDATED = "2026-11-29"` constant drives the structured-data review date and the visible date, formatted by `formatIsoDateLong` without `Date` or locale APIs so SSR and client output match.
- TITLE, DESCRIPTION, H1, hero, canonical, the three SVGs, the 7-entry TOC and `shortTitles`, section order and IDs, the sitemap and route inventory are unchanged.

## 16:9 resolution and divisibility reference (2026-11-29)

`/16-9-aspect-ratio-calculator` adds static, server-rendered reference content below the calculator. Data comes from `src/lib/sixteen-nine-specs.ts`, which derives every ratio, pixel value and megapixel figure with the BigInt helpers in `src/lib/ratio.ts`. Coverage: `src/test/sixteen-nine-specs.test.ts`.

- `SIXTEEN_NINE_EXAMPLES` (the five calculator presets, 640 × 360 through 3840 × 2160) now lives in `src/lib/sixteen-nine-specs.ts`. `src/components/SixteenNineCalculator.tsx` re-exports it, so `/v2/16-9-aspect-ratio-calculator` keeps its import unchanged.
- The `#sixteen-nine-table` chart lists 13 exact 16:9 sizes from 560 × 315 to 7680 × 4320 with Standard, Dimensions (px), Megapixels, Width and Height. Width and Height show the highest power-of-two factor up to 16 (`÷16`, `÷8`, `÷4`, `÷2`, `odd`). `deriveSixteenNineSpec` throws `RangeError` for any size that does not reduce to 16:9.
- The `#sixteen-nine-near-ratios` table lists 1366 × 768 (683:384) and 854 × 480 (427:240) with their decimal ratio and the strict 16:9 width at native height (≈ 1365.33 px and ≈ 853.33 px). It links to `/exact-fractions-vs-rounded-pixels`.
- Two H2 sections: `#sixteen-nine-why-1080` (1080 = 8 × 135; both sides divide by 16 only when the width is a multiple of 256) and `#sixteen-nine-divisibility` (encoder- and pixel-format-dependent even-dimension requirements and block padding, without blanket encode or downscaling guarantees).
- Both tables scroll inside keyboard-focusable `v3-table-wrap` regions (`tabIndex={0}`, `role="region"`). Route-scoped head styles (`data-scope="sixteen-nine-calc"`) bound the mobile calculator grid track and 16:9 preview box dimensions (`max-width` and `max-height`) before hydration without altering shared CSS or frozen routes. No client state was added.
- `sixteen-nine-internal-links` replaces the inline link row with 6 cards: the original `/calculator`, `/video-aspect-ratio`, `/youtube-aspect-ratio` and `/change-image-aspect-ratio`, plus `/ultrawide-aspect-ratio-calculator` and `/what-is-aspect-ratio`. All are in `SITE_PAGES`.
- TITLE, DESCRIPTION, H1, hero, canonical (`seoLinks(PATH)`) and `AspectRatioCalculatorV2 variant="16:9"` are unchanged. Only the structured-data review date changed, to 2026-11-29. The sitemap and route inventory are unchanged.
- Pre-change baseline (live GSC URL inspection, 2026-11-29): `Discovered - currently not indexed`, `lastCrawl=None`.

## Video exact Fit/Fill math and presets (2026-11-29)

`/video-aspect-ratio` (`VideoAspectRatioV2`) now shows exact pixel readouts. Math lives in `src/lib/video-fit.ts` and uses the BigInt fractions in `src/lib/ratio.ts`; divisibility reuses `divisibilityLabel` from `src/lib/sixteen-nine-specs.ts`. Coverage: `src/test/video-fit.test.ts` and the VideoAspectRatioV2 case in `src/test/v2-studio.test.tsx`.

- Each simulator card (`v2-sim-display` on a 1920 × 1080 canvas, `v2-sim-phone` on 1080 × 1920) adds a readout in `.v2-mp-foot` and displays the exact BigInt retention percentage (`visiblePercent`, for example `31.64%` on 16:9 → 9:16 Fill). Fit reports the scaled content size and bar thickness per side, for example `1920 × 804 px · 138 px bars top & bottom`. Fill reports the kept source region and pixels cropped per side, in source pixels, for example `2250 × 4000 px kept · 1875 px cropped each side`. Non-whole values show up to two exact decimals or `≈` with half-up rounding, are marked `rounded`, and name the nearest even size (for example `608 px even`). Cards have no `aria-live`; only `v2-video-solved-summary` does.
- The scaled export box keeps its formatted size (`break-all` guarded for extreme values) and Copy output. For whole-pixel source and target inputs it adds `W`/`H` divisibility chips (`÷16`, `÷8`, `÷4`, `÷2`, `odd`; `v2-video-divisibility`) for each whole exact side. When a rounded export side is odd it shows a display-only `Nearest even frame` line (`v2-video-even-suggestion`); inputs are never changed. Decimal sources or targets such as 1920.5 hide both.
- Presets: `2.39:1` now loads 1920 × 804 (160:67) so it stays selected after a click. New presets: DCI 4K 4096 × 2160 (256:135), 1.85:1 1998 × 1080 (37:20) and 3:2 6000 × 4000. The ten presets use a 3-column grid (4 columns from `sm`). Analytics keys: [tool analytics](../../docs/tool-analytics.md#video-preset-keys-video).
- Route copy: the DCI 4K feature now states 67.5 px bars on a 3840 × 2160 timeline (33.75 px on 1920 × 1080); the codec feature describes the divisibility badges and nearest-even suggestion; the vertical social table row no longer claims a UI coverage percentage. TITLE, DESCRIPTION, H1, hero, STEPS, FAQS and route head are unchanged. No shared CSS, sitemap or route inventory changes.

## OG image budgeted JPG export and Fill focal point (2026-11-29)

`/og-image-safe-zone` (`OgSafeZonePreviewerV3`) now measures and exports the real JPG. Geometry, the quality search and the single draw function live in `src/lib/og-export.ts`, built on `src/lib/placement.ts`. Coverage: `src/test/og-export.test.ts`.

- One draw path: the master preview, the preview-card data URL, the background size probe and both downloads call `drawOgCleanCanvas`, so the preview matches the exported pixels. The preview-card JPEG data URL is re-encoded only when the image, Fit/Fill mode or focal point changes, not when guides are toggled or text is typed.
- Budgeted JPG: `encodeBudgetedOgJpg` steps quality through Q90, Q82, Q74, Q66, Q58, Q50, Q42, Q36 and Q30 and stops at the first blob of at most 286,720 bytes (280 KB), saved as `og-image-1200x630-whatsapp-safe.jpg`. If Q30 is still over budget, the Q30 blob is saved as `og-image-1200x630.jpg` and the readout and button show the warning.
- Real size readout: the status box shows `Source file:` (the input size) and `Exported JPG:` with the measured size and quality step. A 250 ms debounced probe keyed by image, mode and focal point shows `Measuring…` instead of a stale value; clearing the image clears it. The JPG button downloads the measured blob when its key still matches. Probes and downloads share a serialized encode lock with download priority, so encodes never overlap.
- Fill focal point: in Fill, drag the master canvas or focus it and use the arrow keys (24 px, Shift 80 px in output pixels). Zoom stays at the cover scale and the centre is clamped, so no bars appear. Moves render at most once per animation frame. Fit disables panning. `Reset focal point` recenters; replacing or clearing the image resets it. Analytics keys `focal_pan` and `focal_reset` are documented in `docs/tool-analytics.md`.
- Copy: the third how-to step, the file-size feature and the WhatsApp FAQ answer no longer claim a guaranteed size and describe the Q90 to Q30 search and over-budget warning. TITLE, DESCRIPTION, H1, hero, step and feature titles, FAQ questions, the sitemap and route inventory are unchanged. The master canvas uses only existing utility classes plus `sq-canvas` and inline styles, so the shared CSS bundle is unchanged.

## Iteration 6 Spec 1 hygiene fixes (2026-11-29)

- `/blur-screenshot`, `/round-corners-image` and `/instagram-grid-splitter` hygiene fixes. `/blur-screenshot` copy aligns blur and mosaic descriptions with flat-layer export limits and recommends Filled Solid Block (F) for secrets, street numbers and license plates. `/round-corners-image` DESCRIPTION describes only the uniform radius and 1:1 circle modes actually implemented; its preview repaints only on scene changes and the Copy timer is guarded against repeat clicks and unmount. The grid splitter cancels stale slice runs (revoking their object URLs), fails the whole run with an encode error instead of emitting a partial ZIP, skips stale or failed ZIP assemblies cleanly, and sizes thumbnails with an inline `aspectRatio`. TITLE, H1, hero, FAQ questions and shared CSS are unchanged. Coverage: `src/test/v3-tools.test.tsx`.

## Iteration 6 Spec 2 batch matting ZIP (2026-11-29)

- `/add-padding-to-image` (`ImagePaddingEditorV3` + `src/lib/padding-batch.ts`) accepts up to 20 photos from the picker (replaces the set) or drag and drop (appends). One file on an empty set keeps the single-photo flow, including Auto expand. Adding 2 or more photos switches Auto to 4:5 and shows a thumbnail strip; `Download All N Photos (.zip)` exports every photo at the locked 4:5, 3:4, 1:1 or 16:9 size as `padded-<ratio>-<n>-photos.zip` with entries `NN-<name>-WxH.<ext>`. On Auto the ZIP button is disabled with a reason; single Download still works.
- Body copy only: one `FEATURES` item (Batch White Borders & ZIP Export) and one `FAQS` item (multiple Instagram carousel photos). PAGE_TITLE, DESCRIPTION, H1, hero, STEPS, `PADDING_USE_CASES`, the sitemap and route inventory are unchanged. No new utility classes; thumbnail sizes use inline styles, so the shared CSS bundle is unchanged.
- Analytics keys: [tool analytics](../../docs/tool-analytics.md#add-padding-batch-keys-add_padding). Coverage: `src/test/padding-batch.test.ts`.

## Social keyword reference (2026-11-29)

The five platform pages (`/tiktok-aspect-ratio`, `/youtube-aspect-ratio`, `/instagram-reel-aspect-ratio`, `/instagram-story-aspect-ratio`, `/youtube-shorts-aspect-ratio`) and `/social-media` add server-rendered reference content. Data lives in optional `ladder`, `reframe`, `safeZone`, `gridWindow` and `tools` fields in `src/content/social-ratios.ts`; rows are derived at module load by `src/lib/social-specs.ts` (BigInt only, reusing `video-fit.ts`, `divisibilityLabel` and `simplifyRatio`, `RangeError` on invalid sizes). Rendering: `src/components/v3/SocialReference.tsx`, root routes only. Coverage: `src/test/social-specs.test.ts` and `src/test/social-reference.test.tsx`.

- Platform pages pass `reference={<SocialPlatformReference path=… />}` to `SocialPlatformStudioV2`, rendered between the calculator and the prose grid: a size table (Size, Dimensions, Ratio, Megapixels, Width, Height, Status), a Fit/Fill reframe table into 1080 × 1920 (YouTube: 1920 × 1080), an SVG safe area figure with a matching description list on TikTok, Reels and Shorts only, and three tool links. `/v2/*` routes pass no reference and render no tables.
- Status links: `Listed by source`, `Ad minimum` and `Ad recommendation` link to a URL in the page's `sources`. All six YouTube rows (640 × 360 to 7680 × 4320) are `listed` from the YouTube Help resolution page, checked 2026-11-29. The Shorts `Shorts thumbnail` row (`image-asset`) cites the `youtube-shorts-thumbnail` record in `src/content/image-placements.ts` without a new page source.
- Safe area values come from `src/lib/safe-zone-specs.ts`, moved verbatim from `SafeZoneCheckerV3.tsx`, which re-exports `SAFE_ZONE_SPECS` and `SafeZonePlatformId`. They are labelled as a planning guide, not platform specifications. Stories and YouTube have no figure.
- Each platform page appends two questions (five total). `seoScripts` takes an optional sixth `faqs` argument and appends one `FAQPage` node last in the existing graph; platform routes pass `page.questions` and `/social-media` passes `HUB_FAQS`, so JSON-LD text equals the visible text. Without `faqs` (or with `[]`) the output is unchanged for every other caller. `/social-media` adds a `Video frame sizes` table and three questions below `SocialMediaHubV2`.
- The studio result box adds `W`/`H` divisibility chips (`v2-social-divisibility`) and a display-only `Nearest even frame` line (`v2-social-even-suggestion`) using `computeExportDivisibility`; decimal input hides both. The `Sources and scope` date is derived from `SOCIAL_UPDATED` (still `2026-11-04`, because the TikTok ads page could not be fetched for re-checking).
- TITLE, DESCRIPTION, H1, hero copy, analytics events and preset keys, the sitemap and route inventory are unchanged. New markup reuses existing class strings plus inline styles, so the shared CSS bundle is unchanged.

## Physical screen size and FAQPage parity (2026-11-29)

`/16-9-aspect-ratio-calculator` and `/ultrawide-aspect-ratio-calculator` add a server-rendered screen size section, a diagonal widget and visible questions; `/what-is-aspect-ratio` adds `FAQPage` JSON-LD only. Math lives in `src/lib/screen-size.ts` (BigInt only: exact round-half-up square roots, centimetres rooted from the unrounded fraction, `RangeError` on non-positive ratio parts). Coverage: `src/test/screen-size.test.ts` and `src/test/screen-size-pages.test.tsx`.

- 16:9 page: `16:9 screen size in inches and centimetres` (after the resolutions table) with `ScreenSizeCalculator` (default 27 in) and a 10-row table from 24 to 120 in, plus `16:9 screen size questions` before the related links.
- Ultrawide page: `Ultrawide screen size in inches and centimetres` (after the PPI table) with the widget (default 34 in; 43:18, 64:27, 12:5, 32:9, 7:3) and an 8-column table at each panel's nominal diagonal from `ULTRAWIDE_MONITOR_INPUTS`, plus `Ultrawide screen size questions` before the related links. It links to the 16:9 page with `16:9 screen sizes by diagonal`.
- The widget accepts 1 to 1000 in (2.54 to 2540 cm). Switching unit reinterprets the typed text instead of converting it. The default result is in the SSR HTML. Analytics: one `preset_select` key, `screen_size` ([tool analytics](../../docs/tool-analytics.md#screen-size-key-16_9-ultrawide)).
- JSON-LD: each calculator route keeps its `SIXTEEN_NINE_FAQS` / `ULTRAWIDE_FAQS` array scoped to `head()` (and renders matching literals in the lazy component, verified character-for-character equal by `screen-size-pages.test.tsx`), avoiding any extra shared `modulepreload` chunk on frozen routes. The guide passes `GUIDE_FAQS` (`src/content/guide-faqs.ts`), a literal copy of the JSON `faq` section with no imports kept equal by a test, so its head does not load the full guide JSON. Route heads import only `@/lib/seo` and `@/content/*`.
- TITLE, DESCRIPTION, H1, hero, the guide's visible body and `UPDATED`, `seo.ts`, the sitemap and route inventory are unchanged. Calculator `dateModified` stays 2026-11-29. New markup reuses existing class strings plus inline styles, so the shared CSS bundle is unchanged.
