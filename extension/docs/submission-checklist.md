# Submission checklist

Steps to build, verify, pack and submit the extension to the Chrome Web Store and Microsoft Edge
Add-ons. This file holds no secrets: no phone number, tax identifier, street address, personal name
or local path belongs here.

## 1. Build and verify

Run from the repository root:

```sh
npm --prefix extension run typecheck   # tsc -p extension/tsconfig.json
npm --prefix extension test            # vitest run (jsdom unit suites)
npm --prefix extension run icons       # only if public/favicon.svg changed; commit the PNGs
npm --prefix extension run build       # dist/chrome and dist/edge + post-build checks
npm --prefix extension test            # re-run: the dist/ checks are now active
npx eslint extension/                  # zero errors, including prettier/prettier
```

From the repository root, verify the web app is untouched apart from the planned privacy commit:

```sh
git diff --stat 7736da5 -- . ':!extension'
# expect .gitignore and eslint.config.js, plus src/routes/privacy.tsx only in its own,
# separately authorized privacy commit (see section 3)
npm run lint                                  # no new findings, inside or outside extension/
npm test                                      # same web test count as base; no extension/ files
```

## 2. Pack

```sh
npm --prefix extension run pack             # builds, then zips each target into releases/
```

Expected deliverables: two store-specific archives (version read from `src/manifest.json`):

- `releases/image-aspect-ratio-chrome-v<version>.zip` (Chrome Web Store, `utm_source=chrome_ext`)
- `releases/image-aspect-ratio-edge-v<version>.zip` (Edge Add-ons, `utm_source=edge_ext`)

Each archive has `manifest.json` at its root, and the two differ only in the store identifier. `dist/` and `releases/` are git-ignored; never commit
them, and never commit a `.crx` or a `.pem` signing key.

## 3. Pre-submission checks

- [ ] `manifest.json` permissions are exactly `activeTab`, `scripting`, `contextMenus`, `storage`,
      and `host_permissions` is strictly `["https://imageaspectratio.com/*"]` (no `<all_urls>` or
      third-party hosts).
- [ ] No forbidden manifest keys (`content_scripts`, `web_accessible_resources`,
      `content_security_policy`, `externally_connectable`, `update_url`, optional permissions).
- [ ] `version` bumped (`x.y.z`) and matches both zips.
- [ ] Zip contents are only `.js`, `.json`, `.html`, `.css`, `.png`; no source maps, no `<all_urls>`.
- [ ] Fixture check passes with zero extension exceptions and zero CSP violations
      (`http://127.0.0.1:48761/demo/fixture.html?harness=1`). f18 uses undecodable inline image
      data on purpose; a broken-image diagnostic for f18 alone is expected and allowlisted. Any
      other console error, any extension exception and any CSP violation fails the check.
- [ ] Installed-browser acceptance on Chrome 116 (minimum) and a current Chrome and Edge: both
      context-menu items appear after install and after an update; normal and private windows
      show only their own measurements, notices and calculator values (including after "Use in
      calculator", reopening the normal popup, and closing and reopening all private windows).
- [ ] Install warning shows only the expected permission line and no "read and change all your data".
- [ ] Release gate: the extension section of https://imageaspectratio.com/privacy is live, was
      published through the separately authorized website workflow (its own commit to
      `src/routes/privacy.tsx`), and covers every point of "Privacy disclosure" in
      `store-listing.md`: on-demand page access, session measurements and private-window
      separation, calculator persistence and removal, original-host image probes, and the website
      handoff with its three attribution labels.
- [ ] Store listing copy, single purpose statement and data-usage answers match `store-listing.md`
      in both dashboards.
- [ ] Screenshots and promo assets are prepared at the sizes in `store-listing.md`.

## 4. Trader / publisher details

- **Publisher display name:** Skylance LLC
- **Public contact email:** admin@imageaspectratio.com

Legal address, phone number and tax identifiers are entered in the store dashboards from the company
record. They are never written in this repository.

## 5. Submit

- [x] Chrome Web Store: upload the `chrome` zip, paste the listing copy, answer the data-usage form,
      set Remote code = No, submit for review. Submission requires separate authorization.
      (Published 2026-12-01, v1.1.0.)
- [ ] Edge Add-ons (Partner Center): upload the `edge` zip, reuse the listing copy and privacy URL,
      category "Developer tools", submit for review.

## 6. Post-publish (public identifiers only)

Record the public store identifiers here once each listing is live. These are public and safe to
commit; dashboard screenshots and any private account details are not.

- Chrome Web Store item ID: `bhffnmnkchbopffjofilillghlpfjbad`
- Chrome Web Store URL: https://chromewebstore.google.com/detail/image-aspect-ratio-checke/bhffnmnkchbopffjofilillghlpfjbad
- Edge Add-ons item ID: _tbd_
- Edge Add-ons URL: _tbd_
