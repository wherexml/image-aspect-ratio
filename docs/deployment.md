# Cloudflare deployment

## Video aspect ratio internal linking release — 2026-12-09

- **Released version**: `1d895741-4fd6-4f23-883a-1b897f10f874` (100% traffic at `2026-12-09T08:18Z` / `16:18 BJT`).
- **Source commit**: `0734800` (`main`, clean working tree, pushed to `origin/main`).
- **Prior active & safe rollback version**: `a7eae069-2e86-48e3-bf9e-181db663a20a`.
- **Scope**: Added contextual `/video-aspect-ratio` links inside `SocialPlatformRelatedNav` (all 5 social platform pages: `/tiktok-aspect-ratio`, `/youtube-shorts-aspect-ratio`, `/instagram-reel-aspect-ratio`, `/youtube-aspect-ratio`, `/instagram-story-aspect-ratio`) and the `YouTube` group of `SocialMediaHubV2` (`/social-media`) in `src/components/v2/SocialRatioV2.tsx`. Zero changes to frozen `/` or `/calculator` URL, `<title>`, `<h1>`, above-the-fold, or the 28-page `sitemap.xml` (SEO freeze respected).
- **Live verification**: `npx tsc --noEmit` (0 errors) and `npm test` (24 files, 341/341) passed before deploy; `scripts/verify-http.py https://imageaspectratio.com https://imageaspectratio.com indexable` passed all checks; live `/tiktok-aspect-ratio` and `/social-media` confirmed `/video-aspect-ratio` links.

## Wallpaper ratio preset release — 2026-12-09

- **Released version**: `a7eae069-2e86-48e3-bf9e-181db663a20a` (100% traffic).
- **Source commit**: `87eb11a` (`main`, clean working tree, pushed to `origin/main`).
- **Prior active & safe rollback version**: `1a0ce84a-a36a-40e5-bdee-4c62d486f508`.
- **Scope**: `/change-image-aspect-ratio` adds a `Wallpaper` preset (1179 × 2556 px, exact ratio 131:284; width chips 786 / 1179 / 1441 / 1834 px) immediately before `Custom`. No change to `/`, `/calculator`, titles, H1s or the sitemap (SEO freeze respected).
- **Live verification**: `npx tsc --noEmit` and `npm test` (24 files, 341/341) passed before deploy; `scripts/verify-http.py` passed 36/36; Ego Lite on the live page (`?analytics_test=1`) selected Wallpaper and confirmed `Export canvas 1179 × 2556 px`.

## GEOInflow collector cutover release — 2026-12-08

- **Released version**: `1a0ce84a-a36a-40e5-bdee-4c62d486f508` (100% traffic at `2026-12-08T16:16:16Z` / `2026-12-09 00:16 BJT`).
- **Source commit**: `3aca214` (`main`, clean working tree, local commit pending push to `origin/main`).
- **Prior active & safe rollback version**: `d021bd75-60ef-4d3c-ae0d-0cc23340ca62`.
- **Scope**:
  - Switched browser GEOInflow script (`src/lib/analytics.ts`) from same-origin `/_geo/script.js` to the zero-Worker collector `https://geo.tothemars.top/script.js` (`data-host-url="https://geo.tothemars.top"`), with client-side `window.__arcGeoBeforeSend` preserving only allowlisted `utm_source` / `utm_medium` / `utm_campaign` query parameters and stripping referrer query strings.
  - Updated server-side `relay` (`src/lib/geo-collection.ts`) from `https://llm.tothemars.top/_geoinflow` to `https://geo.tothemars.top/_geoinflow` while retaining the `/_geo/*` fallback route for cached HTML during transition.
  - Preserved the 30-day SEO freeze (through `2026-12-24`): zero changes to `/`, `/calculator`, `<title>`, `<h1>`, visible UI, or the 28-page `sitemap.xml`.
- **Live verification**: `npx tsc --noEmit` (0 errors) and `npm test` (24 files, 341/341 tests) passed before deploy; `scripts/verify-http.py` (forced IPv4 to avoid local IPv6 TLS handshake timeout) passed `36/36`; live HTML on `/` confirmed `window.__arcGeoBeforeSend`, `data-host-url="https://geo.tothemars.top"`, and `https://geo.tothemars.top/script.js`; `GET /_geo/script.js` (`200`, 5,949 bytes), `GET /yub8zwt6y237ca1wybrfked1jnptbhv5.txt` (`200`, 33 bytes), `GET /llms.txt` (`200`, 7,436 bytes), and `GET /` `Cache-Control: public, max-age=0, must-revalidate` all passed.

## Unified Figma-style keyboard shortcuts release — 2026-12-06

- **Released version**: `d021bd75-60ef-4d3c-ae0d-0cc23340ca62` (100% traffic at `2026-12-06T10:29:56Z` / `18:29 BJT`).
- **Source commit**: `22603c7` (`main`, clean working tree, pushed to `origin/main`).
- **Prior active & safe rollback version**: `1740ff02-b3d6-49a3-83c4-05aa73a5d669`.
- **Scope**:
  - Unified shortcut core & shell (`src/lib/keyboard-shortcuts.ts`, `src/components/v3/ShortcutShell.tsx`, `src/styles.css`, `src/routes/__root.tsx`, `src/components/v3/V3PageShell.tsx`): SSR-safe macOS/Windows keycap formatting, IME/input/popup/roving-focus/text-selection guards, desktop-only (`hidden sm:contents`) header `Keyboard` icon trigger, `?` / `⌘/` 2-column Shortcut Help dialog, and reversible Undo Remove toast (`⌘Z` / `Ctrl+Z`).
  - Phase 1 & Phase 2 tool integration across all 12 image tool routes: `ImageInspectorV2` (`/`), `StudioFrameEditorV2` (`/change-image-aspect-ratio`, `/make-image-square`, `/fit-photo-to-instagram`), `ScreenshotStudio` (`/screenshot-beautifier`, `/annotate-screenshot`, `/blur-screenshot`, with Scheme A delete guard prioritizing active annotation/selection before image removal), shared `useLocalToolImage` (immediate `URL.revokeObjectURL` on clear with `File`-backed undo restoration) + `V3ToolFileBar` hover hints, and all 5 V3 tools (`ImagePaddingEditorV3`, `RoundCornersEditorV3`, `InstagramGridSplitterV3`, `OgSafeZonePreviewerV3`, `SafeZoneCheckerV3`), with synced below-the-fold `V3Editorial` shortcut strips and 12 unit/component tests (`src/test/keyboard-shortcuts.test.tsx`).
  - Preserved the 30-day SEO freeze (through `2026-12-24`): zero changes to frozen `/` or `/calculator` URL, `<title>`, `<h1>`, hero/above-the-fold primary intent, or the 28-page `sitemap.xml` (`src/routes/index.tsx` updated only the below-the-fold `V3Editorial` shortcuts strip).
- **Live verification**: `npx tsc --noEmit` (0 errors) and `npm test` (24 files, 341/341 tests) passed before deploy; `python3 scripts/verify-http.py https://imageaspectratio.com https://imageaspectratio.com indexable` passed 36/36; `GET /_geo/script.js` (`200`, 5,949 bytes), `GET /yub8zwt6y237ca1wybrfked1jnptbhv5.txt` (`200`, 33 bytes), `GET /llms.txt` (`200`, 7,436 bytes), and `GET /` `Cache-Control: public, max-age=0, must-revalidate` passed; live Ego Lite browser smoke verification on `/`, `/screenshot-beautifier`, and `/add-padding-to-image` (`?analytics_test=1`) confirmed header trigger, `?` help dialog (`clipped: false`), `⌘O` upload, `Backspace` + `⌘Z` undo restoration, 390×844 single-row `53 px` mobile header (trigger hidden, `0 px` overflow), and zero console/page/HTTP>=400 errors.

## P0 UX, mobile header, Track A ratio upgrades & GEO logging release — 2026-12-05

- **Released version**: `1740ff02-b3d6-49a3-83c4-05aa73a5d669` (100% traffic at `2026-12-05T04:40Z` / `12:40 BJT`).
- **Source commits**: `fd45786` on top of `e0a5aa3` (`main`, clean working tree, pushed to `origin/main`).
- **Prior active & safe rollback version**: `31a655cb-47eb-444d-b4a7-01b6f7e34c48`.
- **Scope**:
  - P0 UX, mobile & telemetry (`e0a5aa3`): Direct `Width`/`Height (px)` inputs with live BigInt ratio math & telemetry in `ImageInspectorV2`; sticky bottom `.v2-export-dock` + per-load `identity` multi-image export telemetry fix in `StudioFrameEditorV2`; single-row 53 px mobile header (icon-only brand mark + single cycling theme button defaulting to `system`) in `V3PageShell`; compact 3×3 mobile presets + `sessionStorage` state persistence in `AspectRatioCalculatorV2`.
  - Track A SEO content upgrades (`e0a5aa3`): Added `#1920x1080-aspect-ratio` Full HD metrics, copyable BigInt scaled equivalents table, and 2 new 1080p FAQs on `/16-9-aspect-ratio-calculator`; focused Title/H1 on `21:9 Aspect Ratio`, added 8-row copyable 21:9 pixel quick reference table and 2 new 21:9 FAQs on `/ultrawide-aspect-ratio-calculator`; embedded interactive `GuideRatioCalculator` (`Find ratio` + `Solve size`), 3 SSR worked GCD examples, 6th FAQ parity (`aspect-ratio-guide.json` + `guide-faqs.ts`), and core internal links on `/what-is-aspect-ratio`.
  - GEO & release hygiene (`fd45786`): Allowlisted `/llms.txt` in `recordGeoRequest`, refreshed `public/llms.txt` descriptions, added `(2026)` to `/video-aspect-ratio` page title, and bumped `ANALYTICS_UI_VER` to `"20261205a"`.
  - Preserved the 30-day SEO freeze (through `2026-12-24`): zero changes to frozen `src/routes/index.tsx`, `src/routes/calculator.tsx`, or the 28-page `sitemap.xml` (`src/lib/site.ts`).
- **Live verification**: `npx tsc --noEmit` (0 errors) and `npm test` (23 files, 329/329 tests) passed before deploy; `python3 scripts/verify-http.py https://imageaspectratio.com https://imageaspectratio.com indexable` passed 36/36; `GET /_geo/script.js` (`200`, 5,949 bytes), `GET /yub8zwt6y237ca1wybrfked1jnptbhv5.txt` (`200`, 33 bytes), and `GET /llms.txt` (`200`, 7,436 bytes) passed; live Ego Lite browser smoke verification on `/16-9-aspect-ratio-calculator`, `/ultrawide-aspect-ratio-calculator`, `/what-is-aspect-ratio`, and `/video-aspect-ratio` (`?analytics_test=1`) confirmed new components, titles, and zero horizontal overflow.

## Core scenario comparison diagrams & cross-platform cheat sheets release — 2026-12-03

- **Released version**: `31a655cb-47eb-444d-b4a7-01b6f7e34c48` (100% traffic at `2026-12-03T03:01Z` / `11:01 BJT`).
- **Source commit**: `f2e3e15` (`main`, built from a clean `git archive f2e3e15` snapshot and pushed to `origin/main`).
- **Prior active & safe rollback version**: `e263fe74-eeab-440d-be86-9c152ac75942`.
- **Scope**:
  - Added `src/components/v3/VideoComparisonDiagram.tsx` (`VideoAspectComparisonFigure`, `VerticalCrossPlatformComparison`, `LandscapeReframeDiagram`) with theme-aware accessible SVGs and responsive `.v3-table-wrap` cheat sheets.
  - Mounted the new visual comparison diagrams, practical dimension cheat sheets, and cross-route internal links on `/video-aspect-ratio`, `/tiktok-aspect-ratio`, `/instagram-reel-aspect-ratio`, `/youtube-shorts-aspect-ratio`, `/instagram-story-aspect-ratio`, `/youtube-aspect-ratio`, and `/social-media` (outside `SocialPlatformReference` to preserve unit-test table contracts).
  - Preserved the 30-day SEO freeze (through `2026-12-24`): zero changes to `/`, `/calculator`, or the 28-page `sitemap.xml`.
- **Live verification**: `npx tsc --noEmit` (0 errors) and `npm test` (21 files, 321/321 tests) passed before deploy; `python3 scripts/verify-http.py https://imageaspectratio.com https://imageaspectratio.com indexable` passed 36/36; `GET /_geo/script.js` returned `200` (`5,949` bytes); live Ego Lite browser verification passed on `/video-aspect-ratio` and `/tiktok-aspect-ratio` with zero horizontal overflow.

## Chrome Web Store entry links & published ID record — 2026-12-01

- **Released version**: `e263fe74-eeab-440d-be86-9c152ac75942` (100% traffic at `2026-12-01T13:28Z` / `21:28 SGT`).
- **Source commit**: `ce34acb` (`main`, built from a clean `git archive HEAD` snapshot and pushed to `origin/main`).
- **Prior active & safe rollback version**: `1eb85128-6c67-457d-bc65-9dc302f4a8a5`.
- **Scope**:
  - Added `CHROME_EXTENSION_URL` (`https://chromewebstore.google.com/detail/image-aspect-ratio-checke/bhffnmnkchbopffjofilillghlpfjbad`) in `src/lib/seo.ts`.
  - Added desktop-only (`hidden sm:contents`) `Chrome Extension` header pill link in `src/components/v3/V3PageShell.tsx` beside the theme control (preserving single-row 56 px mobile header and frozen `/` & `/calculator` `<title>`, `<h1>`, hero, and 28-page `sitemap.xml`).
  - Added `Chrome Extension` link in the global footer (`src/routes/__root.tsx`), a `Browser extension` section in `src/routes/about.tsx`, a store link in `src/routes/privacy.tsx`, header/footer assertions in `src/test/p0-telemetry-nav.test.tsx`, and recorded the published Chrome Web Store ID & URL in `extension/docs/submission-checklist.md`.
- **Live verification**: `npx tsc --noEmit` (0 errors) and `npm test` (21 files, 321/321 tests) passed before deploy; `python3 scripts/verify-http.py https://imageaspectratio.com https://imageaspectratio.com indexable` passed 36/36; `GET /_geo/script.js` returned `200` (`5,949` bytes); live `/`, `/about`, and `/privacy` verified the published Chrome Web Store URL; live Ego Lite browser checks confirmed crisp desktop header (`1440×900`) and single-row `56 px` mobile header (`360×780`, zero overflow).

## Physical screen size calculator, guide FAQ parity & extension privacy release — 2026-12-01

- **Released version**: `1eb85128-6c67-457d-bc65-9dc302f4a8a5` (100% traffic at `2026-11-30T17:28Z` / `2026-12-01 01:28 SGT`).
- **Source commits**: `bca68fd` (merging `feat/physical-screen-size` `3c555ce` → `3edeae0` and `feat/chrome-extension` `9efd1ea` → `35b107a` on `main`, pushed to `origin/main`).
- **Prior active & safe rollback version**: `4e688cd5-bbae-4b90-9d30-9033cecfd499`.
- **Scope**:
  - Iteration 8 (`8d68c53`, `2159fa4`, `3c555ce` → `3edeae0`, `bca68fd`): Added `src/lib/screen-size.ts`, `src/components/v3/ScreenSizeCalculator.tsx`, `src/content/guide-faqs.ts`, `src/test/screen-size.test.ts` (34 tests), and `src/test/screen-size-pages.test.tsx` (25 tests); upgraded `/16-9-aspect-ratio-calculator` and `/ultrawide-aspect-ratio-calculator` with interactive physical screen size calculators, nominal-diagonal tables, and FAQs, and added `FAQPage` JSON-LD parity on `/what-is-aspect-ratio`. Frozen `/` and `/calculator` remained untouched with zero `ScreenSizeCalculator` preload.
  - Chrome/Edge MV3 Extension v1.1.0 & web readiness (`2cd1795`, `3b3b9fc`, `e6e6406`, `5acc0fb`, `9efd1ea` → `35b107a`): Added isolated `extension/` workspace (`Image Aspect Ratio Checker & Calculator` v1.1.0, 8-language i18n, structured in-page card & popup calculator, single-site `https://imageaspectratio.com/*` local image/dimension handoff, 24 test files / 255 tests), guarded `SafeZoneCheckerV3` + `useLocalToolImage` against late auto-sample overwrite races during local handoff, and published the browser extension privacy disclosure section on `/privacy`.
- **Live verification**: `npx tsc --noEmit` (0 errors), `npm test` (21 files, 320/320 tests), `npm --prefix extension run typecheck`, `npm --prefix extension run pack`, `npm --prefix extension test` (24 files, 255/255 tests), and `npx eslint extension/` (0 errors) passed before deploy; `python3 scripts/verify-http.py https://imageaspectratio.com https://imageaspectratio.com indexable` passed 36/36; `GET /_geo/script.js` returned `200` (`5,949` bytes); live `/privacy` verified extension single-site local handoff, session/private-window separation, and language storage disclosure; live `/16-9-aspect-ratio-calculator`, `/ultrawide-aspect-ratio-calculator`, and `/what-is-aspect-ratio` verified screen size sections and `FAQPage` JSON-LD; live `/` verified zero `ScreenSizeCalculator` preload.

## Near-ratio handoff, core internal links & HTML Cache-Control release — 2026-11-30

- **Released version**: `4e688cd5-bbae-4b90-9d30-9033cecfd499` (100% traffic at `2026-11-30T13:31Z` / `21:31 BJT`, superseding initial deploy `6f3926c3-fe46-40f0-92e3-5a8d02da7c60` after first-frame handoff UI fix).
- **Source commits**: `d788133` on top of `49689f3` (local `main`, unpushed).
- **Prior active & safe rollback version**: `6761ca98-89ed-432c-a893-a390604ef0a6`.
- **Scope**:
  - P0 conversion (`49689f3`, `d788133`): Extended `src/lib/image-ratio-match.ts` near-match returns with exact integer `action` (`crop` / `pad`), `ratioW`, `ratioH`, `targetWidth`, `targetHeight`, and `adjustment`; added `setV2PendingImageWithPreset`, `consumeV2PendingRatioPreset`, and `peekV2PendingRatioPreset` in `src/lib/v2-image-handoff.ts`; upgraded `ImageInspectorV2` (`Crop & export` / `Pad & export` handoff link) and `StudioFrameEditorV2` (first-frame preset initialization via `initialHandoff`, in-editor `[data-testid="v2-editor-near-match"]` quick-fix banner with `Apply exact size` / `Exact size applied` states, and `ANALYTICS_UI_VER = "20261130a"`). Added `src/test/image-ratio-match.test.ts` and `src/test/near-ratio-handoff.test.tsx`.
  - P1 Google ranking & zero-new-page internal linking (`49689f3`): Consolidated contextual and `relatedTools` links toward `/`, `/calculator`, `/what-is-aspect-ratio`, `/ultrawide-aspect-ratio-calculator`, and `/video-aspect-ratio` with zero new routes, zero `SITE_PAGES` / `sitemap.xml` changes (still 28 pages), and byte-identical frozen `<title>`, `<h1>`, and hero on `/` and `/calculator`.
  - P1 AI zero-click acquisition (`49689f3`): Differentiated local zero-upload decoding, EXIF-aware reads, <=3% off-by-one fixes, measured file size, Fit/Fill & safe-zone inspection across non-frozen page copy and `public/llms.txt` (`## Why use the browser tool (beyond static math)`).
  - P2 engineering hygiene (`49689f3`): Updated `src/server.ts` to emit `Cache-Control: public, max-age=0, must-revalidate` on `200 text/html` (`no-cache` on `>=400 text/html`, `private, no-store` on `500` SSR fallback HTML).
- **Live verification**: `npx tsc --noEmit` (0 errors) and `npm test` (19 files, 261/261 tests) passed before deploy; `python3 scripts/verify-http.py https://imageaspectratio.com https://imageaspectratio.com indexable` passed 36/36; `GET /` returned `200` with `Cache-Control: public, max-age=0, must-revalidate`; `GET /_geo/script.js` returned `200` (`5,949` bytes); `/llms.txt` served the updated section; Ego Lite live browser E2E (`https://imageaspectratio.com/?analytics_test=1` with 1200×801 PNG → `Crop & export` → `/change-image-aspect-ratio` → `/video-aspect-ratio?analytics_test=1`) passed with zero runtime/HTTP>=400 errors and confirmed orange `3:2` selection, right-aligned `Crop to fill`, `1200 × 800 px`, and `Exact size applied`.

## Batch matting ZIP, social keyword reference & V3 hygiene release — 2026-11-29

- **Released version**: `6761ca98-89ed-432c-a893-a390604ef0a6` (100% traffic at `2026-11-29T12:20Z` / `20:20 SGT`).
- **Source commits**: `131dc27` (building on merge commits `f17b55d` from `feat/padding-batch-zip` `5f6117e`, `75430b0` from `feat/social-keyword-reference` `156a13f`, and hygiene commits `ead944b`, `2a7188c`, `0e0c2e7`).
- **Prior active & safe rollback version**: `9cab3281-3e13-460a-9875-d5f7d4eaa05e`.
- **Scope**:
  - Iteration 6 Spec 1 (`ead944b`, `2a7188c`, `0e0c2e7`): Aligned `/blur-screenshot` copy with flat-layer export limits and recommended Filled Solid Block for secrets/plates/addresses; dropped unsupported `per-corner` claim and bounded repaint/Copy timers on `/round-corners-image`; added true inline `aspectRatio` tile thumbnails, stale-slice `sliceGenRef` cancellation, and fail-whole-ZIP encode guards on `/instagram-grid-splitter`.
  - Iteration 6 Spec 2 (`5f6117e` → `f17b55d`): Added `src/lib/padding-batch.ts` and `src/test/padding-batch.test.ts` (34 tests); upgraded `/add-padding-to-image` (`ImagePaddingEditorV3`) with 20-photo mixed-ratio batch matting, filmstrip preview/remove controls, locked-ratio (`4:5`, `3:4`, `1:1`, `16:9`) sequential decode-and-release ZIP export (`padded-<ratio>-<n>-photos.zip`), explicit Auto-mode guard, serialized drop/export locking, and bounded `add_padding` batch `preset_select` keys.
  - Iteration 7 (`156a13f` → `75430b0`): Added `src/lib/safe-zone-specs.ts`, `src/lib/social-specs.ts`, `src/components/v3/SocialReference.tsx`, `src/test/social-specs.test.ts` (13 tests), and `src/test/social-reference.test.tsx` (16 tests); upgraded all 5 social platform pages (`/tiktok-aspect-ratio`, `/youtube-aspect-ratio`, `/instagram-reel-aspect-ratio`, `/instagram-story-aspect-ratio`, `/youtube-shorts-aspect-ratio`) and `/social-media` with BigInt-derived SSR pixel ladders, Fit/Fill reframe tables, planning-guide SVG safe-area figures (TikTok, Reels with centered 3:4 window, Shorts), calculator divisibility chips & nearest-even suggestions, 13 new Q&As, contextual tool links, and optional `FAQPage` JSON-LD in `seoScripts` (while keeping `HUB_FAQS` in `social-ratios.ts` so `/` and `/calculator` add zero `SocialReference` preloads, and keeping `/v2/*` isolated to 3 FAQs and zero tables).
  - Release metadata (`131dc27`): Bumped `ANALYTICS_UI_VER` to `"20261129e"`. Zero edits to `src/styles.css`, frozen `/` and `/calculator`, `sitemap.xml`, or `llms.txt`.
- **Live verification**: `python3 scripts/verify-http.py https://imageaspectratio.com https://imageaspectratio.com indexable` passed 36/36; `/_geo/script.js` (`200`, 5,949 bytes), frozen `/` and `/calculator` inline CSS (`347,738 bytes`, `sha256=ec5e03e9...`, zero `SocialReference` preload), live `/add-padding-to-image` batch matting copy, live `FAQPage` JSON-LD on all 6 social routes, and live client bundle `ui_ver=20261129e` (`/assets/segmented-control-iMQlIHfs.js`) all passed.

## OG budgeted export, Fill focal pan & padding hygiene release — 2026-11-29

- **Released version**: `9cab3281-3e13-460a-9875-d5f7d4eaa05e` (100% traffic at `2026-11-29T08:17Z` / `16:17 SGT`).
- **Source commits**: `8eecf91` (building on merge commit `619b479` from `feat/og-budgeted-export` `1958749` and direct hygiene commit `166b766`).
- **Prior active & safe rollback version**: `2a592e2a-d075-431a-ac70-87cea1f05256`.
- **Scope**:
  - Iteration 5 Spec 1 (`166b766`): Extracted `src/lib/padding-scene.ts` with proportional opposing-margin clamping for locked-ratio canvases, valid 3/4/6/8-digit hex color parsing (preserving last valid color on invalid text input), finite/non-negative geometry sanitization, Copy repaint isolation & timer cleanup in `ImagePaddingEditorV3`, aligned `/safe-zone-checker` slider copy to `"10% to 80%"`, and added two contextual links (`/16-9-aspect-ratio-calculator`, `/change-image-aspect-ratio`) inside `/exact-fractions-vs-rounded-pixels` without bumping its `2026-10-27` review date.
  - Iteration 5 Spec 2 (`1958749` → `619b479`): Added `src/lib/og-export.ts` and `src/test/og-export.test.ts` (25 tests); upgraded `/og-image-safe-zone` (`OgSafeZonePreviewerV3`) with Q90→Q30 budgeted JPG encoding (`<= 286,720 bytes` → `og-image-1200x630-whatsapp-safe.jpg`, over-budget floor → amber warning + plain `og-image-1200x630.jpg`), serialized debounced real export-size readout (`Source file:` + `Exported JPG:` matching downloaded byte length exactly, cancelling stale exports on mid-encode framing/pan changes), Fill-mode focal-point drag/arrow-key panning (`placement.ts`, rAF-throttled, focus-guarded, edge-clamped with zero bars, Reset focal point button), unified `drawOgCleanCanvas` path across preview/cards/exports, honest copy on lines 31/49/85 of `src/routes/og-image-safe-zone.tsx`, and bounded `og_safe_zone` `preset_select` keys (`focal_pan`, `focal_reset`).
  - Release metadata (`8eecf91`): Bumped `ANALYTICS_UI_VER` to `"20261129d"` and updated `docs/tool-analytics.md` and `src/routes/README.md`. Zero edits to `src/styles.css`, frozen `/` and `/calculator`, `sitemap.xml`, or `llms.txt`.
- **Live verification**: `python3 scripts/verify-http.py https://imageaspectratio.com https://imageaspectratio.com indexable` passed across all 28 canonical routes, `sitemap.xml`, `robots.txt`, `308` redirects, and `404`; `/_geo/script.js` (`200`, 5,949 bytes), frozen `/` and `/calculator` inline CSS (`347,776 bytes`), live SSR for `/og-image-safe-zone`, `/safe-zone-checker`, and `/exact-fractions-vs-rounded-pixels`, and live client bundle `ui_ver=20261129d` (`/assets/segmented-control-ZsbWgPM5.js`) all passed.

## Video exact Fit/Fill math, divisibility badges & cinema presets release — 2026-11-29

- **Released version**: `2a592e2a-d075-431a-ac70-87cea1f05256` (100% traffic at `2026-11-29T05:57Z` / `13:57 SGT`).
- **Source commits**: `a2d41db` (building on merge commit `439fc26` from `feat/video-exact-fit-math` `5d206d6`).
- **Prior active & safe rollback version**: `e5219817-c9ca-4cae-86b4-8fb3a5578c65`.
- **Scope**:
  - Iteration 4 (`5d206d6` → `439fc26`): Added `src/lib/video-fit.ts` (pure `Frac`/BigInt Fit/Fill pixel math reusing `divisibilityLabel` from `src/lib/sixteen-nine-specs.ts`) and `src/test/video-fit.test.ts` (21 tests); upgraded `VideoAspectRatioV2` with exact pixel content/bar/crop readouts and exact BigInt `visiblePercent` retention percentages (`31.64%`, `37.5%`) on both simulator cards, `W`/`H` power-of-two divisibility chips and display-only nearest-even frame suggestions on the scaled export box (suppressed for decimal source or target inputs; `break-all` guarded for extreme values), fixed the `2.39:1` preset (`160:67`, `1920 × 804`) so it stays selected, added `DCI 4K` (`4096 × 2160`), `1.85:1` (`1998 × 1080`), and `3:2` (`6000 × 4000`) presets, fixed DCI 4K bar math (`67.5 px` UHD / `33.75 px` HD) and unsupported UI coverage copy in `src/routes/video-aspect-ratio.tsx`, and documented bounded video `preset_select` keys (`dci-4k`, `1.85:1`, `3:2`).
  - Release metadata (`a2d41db`): Bumped `ANALYTICS_UI_VER` to `"20261129c"` and updated `src/routes/README.md` and `docs/tool-analytics.md`. Zero edits to `src/styles.css`, frozen `/` and `/calculator`, `sitemap.xml`, or `llms.txt`.
- **Live verification**: `python3 scripts/verify-http.py https://imageaspectratio.com https://imageaspectratio.com indexable` passed across all 28 canonical routes, `sitemap.xml`, `robots.txt`, `308` redirects, and `404`; `/_geo/script.js` (`200`, 5,949 bytes), live SSR for `/video-aspect-ratio` and `/v2/video-aspect-ratio`, live client bundle `ui_ver=20261129c`, and Ego Lite live browser smoke check (zero console/page errors) all passed.

## Visual guide pixel reference & 16:9 divisibility reference release — 2026-11-29

- **Released version**: `e5219817-c9ca-4cae-86b4-8fb3a5578c65` (100% traffic at `2026-11-29T04:33Z` / `12:33 SGT`).
- **Source commits**: `51b81de` (building on `aed1fc5` and `b7ce983`).
- **Prior active & safe rollback version**: `9d75046d-d716-4cc3-a924-1f64dc10f4b0`.
- **Scope**:
  - Iteration 3A (`aed1fc5`): Added the exact 10×3 pixel-dimension reference table (`src/lib/ratio-pixel-reference.ts`, BigInt-verified, 30 unique sizes including `1086 × 1448` for `3:4` and strict `7:3` sizes for `21:9`) inside `/what-is-aspect-ratio`, updated `choosing-a-ratio` guidance to point to `/change-image-aspect-ratio`, expanded `guide-internal-links` from 7 to 10 cards, and unified structured-data/visible review date via `UPDATED = "2026-11-29"` (`formatIsoDateLong`).
  - Iteration 3B (`b7ce983`): Added `src/lib/sixteen-nine-specs.ts` (100% BigInt ratios, megapixels, and power-of-two divisibility labels; shared `SIXTEEN_NINE_EXAMPLES` re-exported by `SixteenNineCalculator.tsx` for `/v2/16-9-aspect-ratio-calculator`), rendering a 13-row exact 16:9 table (`560 × 315` to `7680 × 4320`), a 2-row near-16:9 table (`1366 × 768` = `683:384`, `854 × 480` = `427:240`), two explanatory H2 sections (why `1080` divides by `8` not `16`; encoder/pixel-format-dependent even dimensions and block padding), 6 related tool cards, and route-scoped head styles (`[data-scope="sixteen-nine-calc"]`) eliminating pre-hydration 360px horizontal overflow without altering shared CSS or frozen routes.
  - Release metadata (`51b81de`): Bumped `ANALYTICS_UI_VER` to `"20261129b"` and updated `src/routes/README.md`. Frozen `/` and `/calculator`, `sitemap.xml`, and `llms.txt` remained untouched.
- **Live verification**: `python3 scripts/verify-http.py https://imageaspectratio.com https://imageaspectratio.com indexable` passed across all 28 canonical routes, `sitemap.xml`, `robots.txt`, `308` query-preserving redirects, and `404`; `/_geo/script.js` (`200`, 5,949 bytes), live SSR for `/16-9-aspect-ratio-calculator`, `/what-is-aspect-ratio`, and `/v2/16-9-aspect-ratio-calculator`, live client bundle `ui_ver=20261129b` (`/assets/segmented-control-pj3-0Stt.js`), and Ego Lite live browser verification on `https://imageaspectratio.com` (zero console/page errors, zero overflow) all passed.

## Ultrawide reference & Frame Editor Social Pack release — 2026-11-29

- **Released version**: `9d75046d-d716-4cc3-a924-1f64dc10f4b0` (100% traffic at `2026-11-29T03:25Z` / `11:25 SGT`).
- **Source commits**: `896df88` (merging `feat/frame-editor-social-pack` `98110b4` on top of `390dea3`).
- **Prior active & safe rollback version**: `70e4b0b7-bedf-47d6-84ec-781717da9f00`.
- **Scope**:
  - Iteration 1 (`390dea3`): Enriched `/ultrawide-aspect-ratio-calculator` with static SSR BigInt-derived reference table (exact ratio, decimal ratio, half-size, MP, strict 21:9 width, 16:9 content/bars), 6-bar equal-height CSS proportion strip (`16:9` to `32:9`), nominal-diagonal PPI table (29–49 in), two explanatory H2 sections, and keyboard-focusable `.v3-table-wrap` scroll regions while preserving `TITLE`, `DESCRIPTION`, H1, hero, calculator, and related links byte-for-byte.
  - Iteration 2 (`98110b4`): Upgraded `StudioFrameEditorV2` with named scenario presets, 32 exact-integer width chips (`≤ 4096 px`), clamped preview/export parity fix, client-probed WebP support, 10–100% Quality slider (default 92%), serialized real debounced encoded file-size readout, 6-size store-only Social Pack ZIP exporter (`mode="ratio"` only, independent of width input validity, with Remove/Replace immediate abort & clipboard cancellation), gentle `Aspect Ratio Changer` Title/Description/steps/FAQ update on `/change-image-aspect-ratio` (preserving URL, H1, canonical), and `ANALYTICS_UI_VER = "20261129a"` with zero new GA4 event names or custom dimensions. Frozen `/` and `/calculator` remained byte-identical in `<head>` SEO and `<body>` rendered HTML.
- **Live verification**: `python3 scripts/verify-http.py https://imageaspectratio.com https://imageaspectratio.com indexable` passed across all 28 canonical routes, `sitemap.xml`, `robots.txt`, `308` query-preserving redirects, and `404`; `/_geo/script.js` (`200`, 5,949 bytes), live SSR HTML for `/ultrawide-aspect-ratio-calculator` and `/change-image-aspect-ratio`, and live client bundle `ui_ver=20261129a` were verified on `https://imageaspectratio.com`.

## P0 telemetry, SSR navigation dedup & SEO hygiene release — 2026-11-25

- **Released version**: `70e4b0b7-bedf-47d6-84ec-781717da9f00` (100% traffic at `2026-11-25T02:06:28Z` / `10:06:28 SGT`).
- **Source commits**: `9ad4f54` (building on `f1ab8e4`).
- **Prior active & safe rollback version**: `23506678-350d-4570-82f6-fd918175e21e`.
- **Scope**: Wired `useToolTracking` across all 10 active V2/V3 tool components (`ui_ver=20261125a`), added 20-event FIFO `window.umami` readiness queue, enabled `utm_source` / `utm_medium` / `utm_campaign` attribution allowlist on `/_geo/api/send` with matching `/privacy` disclosure, removed duplicate SSR `.v2-nav-menu--mobile` DOM links (homepage SSR internal `<a>` links reduced from ~76 to 55), fixed `/what-is-aspect-ratio` H1 spacing (`What is aspect ratio?`), added contextual `/calculator` links on `/`, `/ultrawide-aspect-ratio-calculator`, and `/what-is-aspect-ratio`, updated `/video-aspect-ratio` title to `Video Aspect Ratio Simulator — 16:9, 9:16 & 4K Crop Guide`, and established the 30-day SEO freeze through `2026-12-24`.
- **Live verification**: `python3 scripts/verify-http.py https://imageaspectratio.com https://imageaspectratio.com indexable` passed across all 28 canonical routes, `sitemap.xml`, `robots.txt`, `308` query-preserving redirects, and `404`; live SSR HTML, `/_geo/script.js` (`200`, 5,949 bytes), IndexNow key file (`200`), and client bundle `ui_ver=20261125a` were verified on `https://imageaspectratio.com`.

## Unrecorded production releases reconciliation — 2026-11-06 to 2026-11-23 UTC

Verified against `wrangler deployments list --name aspect-ratio-canvas` and `wrangler versions list --name aspect-ratio-canvas`:

- **2026-11-06T16:38Z / 2026-11-07 CST (`afda3de`)**: Worker `68cc34e2-210a-496b-a7ed-1b57a0d9c876` (rollback `d6730cb2-d4f7-40ed-977f-302ac90970f2`). Swapped `/` to the image inspector, added `/calculator`, and set `/image-aspect-ratio` 308 redirect to `/`.
- **2026-11-07T02:31Z / 2026-11-07 CST (`0697515`)**: Worker `6e37dbda-ed35-4083-aba1-a28a30b70b7a` (rollback `68cc34e2-210a-496b-a7ed-1b57a0d9c876`). Refined image upload, paste, and persistent preview states.
- **2026-11-11T11:10Z (`9ab0cf51-2e2a-4222-932e-579d77ba3694`)**: TASK-9 and TASK-29 combined release (see section below).
- **2026-11-23T16:00Z / 2026-11-24 CST (`e50c93e`, bundling `a00e5cd`)**: Worker `23506678-350d-4570-82f6-fd918175e21e` (direct prior Cloudflare deployment `9ab0cf51-2e2a-4222-932e-579d77ba3694`, which predates the 8 new V3 routes). Shipped the 2026-11-22 V3 canonical root promotion (`a00e5cd`, 28 sitemap URLs — never separately uploaded or deployed to Cloudflare) together with the GEOInflow tool/engagement event bridge and `/_geo/api/send` allowlist (`e50c93e`; the first-party `/_geo/` relay predated `e50c93e`). Safe rollback target for the next release is `23506678-350d-4570-82f6-fd918175e21e`.

## TASK-9 and TASK-29 combined release — 2026-11-11

Released version: `9ab0cf51-2e2a-4222-932e-579d77ba3694` (100% traffic). Prior active and rollback version: `6e37dbda-ed35-4083-aba1-a28a30b70b7a`. The user explicitly authorized publishing both accepted candidates together and independently validating production. Live pages: [Make image square](https://imageaspectratio.com/make-image-square) and [Social image sizes](https://imageaspectratio.com/social-media#image-sizes).

This release includes the accepted compact Image/Social Media disclosures, exact current-page selection, Crop / Pad order and hand cursor, sharp image-preview corners, pointer-anchored Command/Control zoom, existing drag/export controls, four sourced image placements and the rotating source-disclosure chevron. The current source was verified against the latest accepted candidate; the older prepared November 11 release artifact was not used.

TypeScript, production build, Wrangler dry run, 11 local browser checks, 25 local HTTP checks and two independently decoded local downloads passed before upload. After deployment, 30 production browser checks, 25 HTTP checks, six alias/query redirects and 56 byte-matched public assets passed. Three real production downloads (Pad PNG, Crop PNG and Crop JPEG) decoded as 1080×1080 and matched independent source-geometry calculations with mean RGB errors below 3/255. Desktop/mobile and light/dark screenshots were inspected.

The existing Worker and Custom Domains, compatibility configuration, ASSETS binding and both GEO secret bindings were preserved. GA4 script configuration remains present; the GEO script returns the same bytes as before release. Production index/follow, canonical, sitemap and robots contracts passed; this is not proof of search index inclusion. No Git commit/push, branch/worktree or indexing submission was performed.

Evidence and repeatable checks: `../../reports/2026-11-11/task9-task29-release/README.md` from this document. The frozen deployed source/artifact, hashes, deployment record and exact rollback command are retained there. Earlier local/unreleased labels below describe their dated candidate stages; this record establishes the current combined production release.

## Image uploader release candidate — 2026-11-07

The user authorized committing and deploying the accepted Image uploader changes: native image paste, simplified uploader, always-visible pale placeholder previews, restored dimension layout and foreground frame borders. Existing production origin, indexability, routes and Worker bindings remain unchanged. Local build and browser evidence are retained in the parent workspace reports. Production acceptance is recorded separately after deployment.


## Source synchronization boundary — 2026-11-07

The current source includes the separate Image homepage and `/calculator` route described in [the product specification](product-spec.md). These latest changes are local and are not deployed by this synchronization. Earlier release/version entries below are dated historical observations, not a statement of today's active production version.

Before this push, the coordinating agent verified that fetched main matched local HEAD (0 ahead/0 behind), the GitHub Actions workflow count was zero, repository webhooks and deployment records were empty, and the old HEAD had no check runs. The local `.github/workflows` directory was also empty. This observation applies to that check time; verify again for future pushes. No deployment is authorized in this synchronization.

## Production configuration

- Canonical origin: `https://imageaspectratio.com`.
- Worker: `aspect-ratio-canvas`, with apex and `www.imageaspectratio.com` Custom Domains.
- Public build settings: `.env.production` sets `VITE_SITE_URL` and `VITE_SITE_INDEXABLE=true`. Development remains noindex by default.
- Nine pages share the production origin in canonical, Open Graph, JSON-LD and sitemap. `public/llms.txt` uses the same origin.
- The server redirects explicitly listed production aliases (www, legacy workers.dev, and HTTP apex) to HTTPS apex with status 308, preserving path and query. Local and unknown hosts are not redirected. Existing trailing-slash normalization and 404 handling remain active. Workers Assets serves static files directly.
- `scripts/prepare-worker.mjs` declares the Worker account, name, compatibility date and Custom Domains. The local `dev.host` prevents Wrangler from inferring a public upstream and producing a redirect loop.
- Previous TASK-24 version: `4bd3a58f-f084-4a50-bb99-eb0bdea6666b`, released on 2026-10-25 (Asia/Singapore) for TASK-24 social metadata and descriptions. Production HTTP and desktop Chrome checks passed. Previous active version observed immediately before release: `b1ddf8bc-da2b-434b-8a75-ade61310f27a`. Evidence: `verification/task24-release-20261025/`.
- Deployment is manual. GitHub CI/CD remains removed; pushing a commit does not deploy it.

## Mobile performance release — 2026-10-27

Current version: `17aba283-1729-4bd4-b791-d896ba20855e`. Rollback target before this optimization: `34a81e98-15d2-4a1e-bfcf-952f5dc1fc7a`. The user requested continued mobile optimization above 90 without changing functionality or styling. Framework-managed inline CSS, embedded UI font subsets with original-font fallback, unused utility exclusion and removal of unused QueryClient initialization are live. GA4/GEO timing and calculator behavior are preserved.

Final independent mobile PSI samples at 10:53 and 10:54 Asia/Singapore scored 95 and 93, with LCP 2.1 and 2.6 seconds; Accessibility/Best Practices/SEO remain 100. Typecheck/build, 16 production HTTP checks, 17 rendered checks, 38 byte-matched public build assets and live Chrome regression checks passed. The 390px homepage matches the pre-optimization screenshot pixel-for-pixel. All intermediate scores, cached-repeat exclusion, measurement limits and rollback details are in `verification/mobile-performance-20261027/README.md`. Maintenance: `docs/performance.md`. No Git commit or push was performed.

## Search appearance release — 2026-10-27

Released version: `34a81e98-15d2-4a1e-bfcf-952f5dc1fc7a`. Previous active and rollback version: `52e04172-c790-4ed2-b41f-f6b0d8ce19ad`. The user explicitly authorized publishing the accepted search appearance candidate and measuring mobile performance. Four supporting destinations, white favicon assets, free-first descriptions, matching breadcrumbs/schema, same-origin licensed fonts and mobile/contrast fixes are live. Existing integrations were preserved. No Git commit/push or indexing submission was performed.

Typecheck, build, 16 local and 16 production HTTP checks, 17 production rendered checks and 35 byte-matched public build assets passed. Chrome verified all four destinations, matching SPA metadata, exact calculations and the 390px layout. Google mobile PageSpeed at 10:33 Asia/Singapore measured Performance 75 (previous 70), LCP 4.4 s (previous 4.9 s), Accessibility/Best Practices/SEO 100. These are single lab samples, with no CrUX field data. Remaining first-render CSS/JS work and full evidence: `verification/search-release-20261027/README.md`.

## Aspect ratio guide release — 2026-10-27

Released version: `52e04172-c790-4ed2-b41f-f6b0d8ce19ad`. Previous active and rollback version: `17231890-7094-498b-9991-7ccb0a545957`. The user authorized publishing the accepted guide. `/what-is-aspect-ratio`, its internal links and nine-page sitemap are live. Existing analytics and GEOInflow integration were preserved. No commit or push was performed.

Typecheck, build, 16 local and 16 production HTTP checks passed. All 23 public assets matched the local build; `_headers` is deployment configuration and is not a served asset. Live Chrome verified the guide diagrams, table of contents, guide-to-calculator navigation, 1200 × 675 calculation, and return link. Search Console live inspection passed and visibly confirmed the indexing request; this is not proof of indexed inclusion or ranking. Evidence and repeatable steps: `verification/task28-release-20261027/README.md`.

## GEOInflow collection release — 2026-10-26

Released version: `17231890-7094-498b-9991-7ccb0a545957`. Prior production version before this integration: `6787add2-c514-4654-b13e-56b9cf995265`. The user authorized retaining the existing Worker and sending analytics through an existing VPS, without adding Cloudflare services.

Browser pageviews use `/_geo/script.js` and `/_geo/api/send` on the official website. The existing Tokyo VPS HTTPS host `llm.tothemars.top` accepts only authenticated `/_geoinflow/` relay requests, forwarded through a restricted SSH reverse connection to Zoppo. No new Cloudflare Tunnel, DNS record, Worker, log service or cloud resource was created for this path. Private Worker secrets `GEO_RELAY_KEY` and `GEO_SOURCE_TOKEN` must remain configured; neither belongs in source or VITE variables.

The server records best-effort HTML, sitemap and robots requests using `waitUntil`, a ten-second delivery bound and a source-specific token. Static assets served directly by Workers Assets are outside log coverage. Interruptions can lose logs; coverage is deliberately reported as incomplete, with no claim of exhaustive request accounting. GEOInflow's admin UI remains private at `geo.skylance.cc`.

Browser tracking respects Do Not Track, omits URL queries/fragments, skips explicit `analytics_test=1` sessions, and never sends images or calculator inputs. Browser automation tests are not organic growth. Public requests cannot choose another website ID or supply privileged IP/timestamp overrides. Original inbound Origin, content type and body size are checked.

Typecheck, build and 15 local/production HTTP checks passed. Native Chrome on Zoppo produced a homepage and SPA image-page visit; GEOInflow displayed two pageviews and one visitor. Server logs were processed by an active source. Unknown routes, missing Origin, wrong website IDs and oversized bodies were rejected with 404/403/400/413 respectively. Evidence: `../reports/2026-10-26/geoinflow-integration/`.

Rollback: restore the prior Worker version to stop both site integrations, then remove only the Tokyo nginx GEOINFLOW block and `zz-geoinflow-auth.conf` after validating nginx configuration, and unload Zoppo `cc.skylance.geoinflow-relay`. Do not restore whole historical nginx files over unrelated changes. Revoke only this source and relay credentials if retiring the integration.

## Tool analytics and image guide release — 2026-10-26

Released version: `6787add2-c514-4654-b13e-56b9cf995265`. Rollback version for that release: `0d7f3230-5ca9-44d3-9444-3470d5081ee6`. User authorized this release. The image page retains **Image Aspect Ratio Calculator**; the proposed Checker rename was withdrawn. The release adds the image guide and outcome analytics while preserving earlier deployed workspace changes.

Typecheck, production build and local HTTP acceptance passed. Production verification passed 15 HTTP checks, social metadata on eight pages, and byte comparisons for all 18 public assets. Chrome verified calculation, copy and local image decoding on the live site. GA4 property 560549779 DebugView received two `qa_tool_complete` events and one `qa_result_copy`; the image completion parameter `task_type=image_read` was inspected. These are internal test events, not evidence of organic traffic or indexing. No Git commit or push was performed for this release. Evidence and repeatable steps: `verification/tool-analytics-release-20261026/README.md`.

## Repository-link release — 2026-10-25

Version `0d7f3230-5ca9-44d3-9444-3470d5081ee6` updates the live repository URL to `https://github.com/wherexml/image-aspect-ratio`. Previous active version: `4b7b5e45-8b67-4580-a321-2eb14449f3d7`. The release was rebuilt from the existing production workspace, preserving earlier deployed changes that remain uncommitted. All eight pages matched the previous production HTML after normalizing the repository URL, generated asset hashes and per-request router timestamps. Typecheck, build, local/production HTTP and social metadata checks passed. Chrome verified calculator interaction and the Source, About and Contact links. Evidence and repeatable checks: `verification/repository-rename-release-20261025/README.md`.

## Build and verify from a clean checkout

Use the committed `bun.lock`; do not depend on an existing node_modules directory or private environment files. Verified toolchain: Bun 1.3.14 and Node.js 22.23.1.

```sh
bun install --frozen-lockfile
bunx tsc --noEmit
npm run build
node scripts/prepare-worker.mjs
npm run preview
# In another terminal:
python3 scripts/verify-http.py http://127.0.0.1:18767 https://imageaspectratio.com indexable
```

The production build is a TanStack Start SSR Worker with Static Assets. Do not upload only the static directory. Build settings contain no credentials. Use existing authorized Cloudflare credentials; never commit or log secrets.

Only after deployment authorization:

```sh
npm exec --yes --package=wrangler@4.151.1 -- wrangler deploy --config .output/server/wrangler.json
python3 scripts/verify-http.py https://imageaspectratio.com https://imageaspectratio.com indexable
```

Verify alias redirects, deep links, query preservation, assets and relevant browser workflows after publishing. The HTTP checker uses an explicit deployment-check User-Agent and a timeout. Keep security protections enabled.

DNS, certificates, Custom Domain bindings and Search Console verification are external account state. A Git clone reproduces application configuration, not ownership of these resources. The preparation script declares the domain routes; a new deployment still needs account permissions.

## IndexNow ownership and change notification

Released version `4b7b5e45-8b67-4580-a321-2eb14449f3d7` on 2026-10-25 adds the verification file. Previous active version: `4bd3a58f-f084-4a50-bb99-eb0bdea6666b`. Typecheck, build, local and production HTTP checks, and eight-page social metadata checks passed. Evidence is in the parent SEO workspace at `reports/2026-10-25/indexnow-performance/`.

The root text file in `public/` whose name matches its contents is the IndexNow ownership verification file configured in Ahrefs project 10584883. Keep it in subsequent builds; do not rotate or remove it independently of the Ahrefs setting. Verify its public URL returns 200 and the expected UTF-8 text before submitting changed canonical URLs. Use Ahrefs manual submission for actual changes after a successful release; automatic submission requires a paid Ahrefs upgrade and is not enabled. Submission acceptance is not proof of indexing.

## Search Console and evidence

The Domain property was verified using DNS TXT. The sitemap was read successfully with eight discovered pages. The homepage and Image, Video and Ultrawide pages all received successful indexing requests on 2026-10-23. Requests are not proof of indexing. Keep the ownership TXT record and verify actual indexing separately.

Local evidence directories (not build inputs or files shipped in this repository):

- `verification/domain-release/`: initial domain migration, redirects and browser acceptance.
- `verification/gsc-launch/`: final repository links, publication, ownership verification and four indexing requests.
- `verification/release-reproduction/`: clean-checkout source verification.

## Rollback

Record the active version before any deployment. A Worker version rollback does not revert independent DNS or Custom Domain bindings. The pre-migration version uses workers.dev canonical URLs, so rolling back that far also reverts the SEO migration. Preserve later changes and unrelated resources. Git revert changes source only; it does not deploy. Never rewrite published Git history because the repository is connected to Lovable.

## Historical implementation notes

The notes below describe earlier stages and may contain superseded preview settings, page counts, repository names and GSC status. The current sections above take precedence. Older documents are being updated incrementally.

## 当前状态（2026-10-23）

按用户要求移除 `.github/workflows/deploy.yml`，不再通过 main push 或 workflow_dispatch 自动执行构建、验收与部署。对应的 CI/CD 结果跟进任务也已删除。提交代码不等于发布；后续部署需明确授权。

已部署的 Cloudflare Worker 保留。此前专用 Ubuntu runner 的注册、服务、安装目录及加密凭据未在本次删除范围内，不应视为已经卸载。历史运行记录可在 GitHub Actions 中查询。

## 保留的部署约束

- 仓库：https://github.com/wherexml/imageaspectratio.com ，分支 `main`。
- Worker：`aspect-ratio-canvas`；地址 https://aspect-ratio-canvas.geekmooc.workers.dev 。
- 构建目标：TanStack Start SSR + Cloudflare Workers Static Assets；部署入口为 `.output/server/wrangler.json`，不能仅上传静态目录。
- `scripts/prepare-worker.mjs` 固定独立 Worker 名称、账号和 compatibility date，避免覆盖其他服务。
- 构建前配置 `VITE_SITE_URL` 为目标 HTTPS origin；保留 `VITE_SITE_INDEXABLE=false`。自定义域名尚未配置。
- noindex 时保留 canonical，sitemap 合法且为空，robots 允许抓取以读取 noindex，不宣告 sitemap。
- 凭据不得写入源码、日志或本地明文文件。

## 后续人工发布验收

获得发布授权后，执行类型检查、生产构建及 Worker 配置准备，在五位 loopback 端口运行产物，再用 `scripts/verify-http.py` 检查四路由、canonical、noindex、sitemap、robots、308 与 404。发布后另行执行公网验收，并保存可复核证据。上述步骤是发布契约，本次移除 CI/CD 未执行新部署。

HTTP 检查器使用明确的 `AspectRatioCanvas-DeploymentCheck/1.0` User-Agent 和 15 秒请求超时。保留既有安全防护。

回滚可采用 Cloudflare Worker 既有版本；Git revert 只回退源码，不会再自动触发部署。不要改写已推送历史。

## 索引就绪验收（2026-10-23）

Steve 已确认本轮范围：先完善索引配置与验收，保留预览 noindex。当前 workers.dev 地址不因本轮优化变为正式可索引站点；不部署、不提交 GSC。现有索引生成逻辑无需修改，本轮扩展的是双模式 HTTP 验收。

`verify-http.py BASE ORIGIN [preview|indexable]` 支持两种发布配置，省略模式仍按 preview 验收。indexable 模式要求四个 canonical URL 完整进入 sitemap、robots 宣告该 sitemap、四页及带查询参数首页返回 index/follow 且 HTTP 头不含 noindex。两种模式都检查 308、404 和抓取端点 HEAD。

本地可用临时环境变量 `VITE_SITE_URL=<已确认的 HTTPS origin> VITE_SITE_INDEXABLE=true npm run build` 验证可索引产物；这不修改环境默认值，也不部署。正式启用前须确定最终域名及发布范围。预览环境继续 false。验收记录：`verification/seo-copy-index/README.md`。


## Updated sitemap and entity contract (2026-10-23)

This supersedes the earlier preview sitemap declaration rule: when a public origin is configured, robots.txt declares its sitemap even in noindex mode. Preview sitemap remains empty. Indexable mode includes seven routes (four tools and About, Privacy, Terms). No origin means no fabricated sitemap URL.

Contact remains unset at the user request; no empty contact link is rendered. Site identity is Aspect Ratio Calculator. Tool pages have WebSite + WebApplication JSON-LD; information pages have WebSite + WebPage. No invented author, date, sameAs or ratings. Evidence: verification/seo-entities/README.md.

## 当前公开索引发布（2026-10-23，覆盖上文预览发布约束）

Steve 已明确授权当前 workers.dev 地址开放索引并部署。`.env.production` 固定公开 origin 和 `VITE_SITE_INDEXABLE=true`，生产构建默认采用该配置；开发模式及未配置环境仍默认 noindex。后续发布不能再照旧覆盖为 false，除非明确回退到预览。公开验收使用 `verify-http.py BASE ORIGIN indexable`，覆盖 7 个页面、HTML/HTTP 索引指令与完整 sitemap。开放索引不等于搜索引擎已经收录；未提交 GSC。

首页采用 MDN 原文定义及常见比例参考，AITDK 检测规则与发布证据见 `verification/indexable-citations/README.md`。

## 开源及身份完善（2026-10-23）

用户授权仓库按当前域名命名并公开：`wherexml/aspect-ratio-canvas.geekmooc.workers.dev`，MIT 许可证，Contact 使用公开 GitHub Issues。维护者为公开账户 wherexml。页脚标明实际内容更新时间，JSON-LD 使用相同 dateModified，不自动取构建时间。新增 Contact 后 sitemap 与 HTTP 验收覆盖 8 个页面。llms.txt 是用途及入口说明，不代表 AI 搜索准入或引用承诺。上述内容覆盖早期 Contact 留空和缺少作者/日期的记录。

## Social navigation release — 2026-11-05

Released version `d6730cb2-d4f7-40ed-977f-302ac90970f2`; previous active/rollback version `17aba283-1729-4bd4-b791-d896ba20855e`. The user authorized publishing the accepted compact Social Media navigation, grouped hub and five platform destinations. Production build, TypeScript, 23 local and 23 production HTTP checks passed; Chrome confirmed compact menu styling and the detail-to-hub journey. Evidence: `verification/social-navigation-release/`. No Git commit/push or indexing submission was performed.
