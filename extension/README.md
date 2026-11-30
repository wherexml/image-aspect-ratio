# Image Aspect Ratio Checker & Calculator (browser extension)

Manifest V3 extension for Chrome and Edge. It measures the aspect ratio of images and videos on
the current page and calculates new sizes. It runs only when the user starts it from the toolbar
button, the keyboard shortcut or the right-click menu.

This directory is an isolated workspace. It has no dependencies of its own and reuses the root
install (`vite`, `vitest`, `typescript`). Nothing here is part of the website build, and the root
`npm test` does not run these tests.

> Status: scaffold. The build pipeline, manifest and icons are in place. The inspector, picker
> and popup calculator are added in a later commit.

## Requirements

- Run `bun install --frozen-lockfile` in the repository root first.
- Node.js 22 or later (the icon script uses `zlib.crc32`).
- The system `zip` command, for packing only.

## Commands

Run from `extension/`, or from the repository root with `npm --prefix extension run <script>`.

| Command             | What it does                                                          |
| ------------------- | --------------------------------------------------------------------- |
| `npm run build`     | Builds `dist/chrome/` and `dist/edge/` and runs the post-build checks |
| `npm run pack`      | Builds, then zips each target into `releases/`                        |
| `npm test`          | Runs the extension unit tests (Vitest, jsdom)                         |
| `npm run typecheck` | Type-checks `src/`, `tests/` and `vitest.config.ts`                   |
| `npm run icons`     | Regenerates the PNG icons from the favicon geometry                   |

From the repository root, the tests also run with
`npx vitest run --config extension/vitest.config.ts`. Lint runs from the root with
`npm run lint`; extension files follow the root ESLint and Prettier rules.

### Build

`scripts/build.mjs` runs three Vite library builds per target (`background`, `content`, `popup`),
each a single classic IIFE file with no code splitting. `configFile: false` keeps the root
`vite.config.ts` and its plugins out of the extension build. It then copies `manifest.json`,
`popup.html`, `popup.css` and `assets/icons/*`.

The Chrome and Edge packages are identical except for the `__ARC_STORE__` constant
(`chrome_ext` or `edge_ext`), which is used only as the `utm_source` value on website links.

The build fails if any of these checks fails:

- a file named in the manifest or in `popup.html` is missing;
- the permissions differ from `activeTab`, `scripting`, `contextMenus`, `storage`, or a
  forbidden manifest key is present (`content_scripts`, `host_permissions`,
  `web_accessible_resources`, `content_security_policy`, `externally_connectable`,
  `update_url`, optional permissions);
- an output file contains `import(`, `import.meta`, `eval(`, `new Function`, `<all_urls>` or
  `sourceMappingURL`;
- an output file is not `.js`, `.json`, `.html`, `.css` or `.png`.

### Icons

`scripts/build-icons.mjs` draws the three shapes of `public/favicon.svg` on its 48-unit grid with
8×8 supersampling and writes RGBA PNGs using only `node:zlib`:

- `assets/icons/icon-16.png`, `icon-32.png`, `icon-48.png`: full-bleed.
- `assets/icons/icon-128.png`: the mark at 96 px, centred, with 16 px transparent padding.
- `assets/store/icon-300.png`: full-bleed Edge store logo.

The PNGs are committed; the build only copies them. `tests/manifest.test.ts` checks that the
geometry constants in the script still match `public/favicon.svg`. If the favicon changes, update
the constants, run `npm run icons` and commit the new PNGs.

### Pack

`scripts/pack.mjs` reads the version from `src/manifest.json` and writes
`releases/image-aspect-ratio-chrome-v<version>.zip` and
`releases/image-aspect-ratio-edge-v<version>.zip`. Each archive has `manifest.json` at its root.
`releases/` and `dist/` are git-ignored.

## Load unpacked

Build first, then:

- **Chrome:** open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**
  and select `extension/dist/chrome`.
- **Edge:** open `edge://extensions`, turn on **Developer mode**, choose **Load unpacked** and
  select `extension/dist/edge`.

After a rebuild, click the reload button on the extension card. To use it in private windows,
enable **Allow in Incognito** (Chrome) or **Allow in InPrivate** (Edge) on the details page.

## Release workflow

1. Bump `version` in `src/manifest.json` (`x.y.z`).
2. If the favicon changed, run `npm run icons` and commit the PNGs.
3. Run `npm run typecheck`, `npm test`, and `npm run lint` from the repository root.
4. Run `npm run pack`. Check that both zips exist in `releases/` and that `npm test` passes
   again, now including the `dist/` checks.
5. Commit the source changes. Never commit `dist/`, `releases/`, `.crx` or `.pem` files.
6. Upload the Chrome zip to the Chrome Web Store dashboard and the Edge zip to Partner Center.
   Submission requires separate authorization, and the privacy page must be live first.

## Open questions

These are not yet confirmed in a real browser (engineering spec §6.5). The design tolerates
either answer. Record the result, browser version and date here once checked.

1. Whether `info.srcUrl` for a responsive image is `src` or `currentSrc`. Result: unconfirmed.
2. Whether `activeTab` allows injection into a cross-origin subframe by `frameId`. Result:
   unconfirmed.
3. Whether `showPopover()` on the host places it above a fullscreen video on current Chrome and
   Edge. Result: unconfirmed.
4. Whether the `new Image()` probe always resolves from cache for images the page already shows.
   Result: unconfirmed.
5. Vite 8 library-mode IIFE output for three sequential builds into one `outDir`. Result:
   unconfirmed.
