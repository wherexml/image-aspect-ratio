# Store listing — Image Aspect Ratio Checker & Calculator

Copy for the Chrome Web Store and Microsoft Edge Add-ons dashboards. Two store-specific ZIPs are
submitted: `image-aspect-ratio-chrome-v<version>.zip` to Chrome and
`image-aspect-ratio-edge-v<version>.zip` to Edge. They are built from the same source and differ only
in the `utm_source` value on website links. Nothing in this file is a secret.

## Identity

| Field          | Value                                                     |
| -------------- | --------------------------------------------------------- |
| Name           | Image Aspect Ratio Checker & Calculator                   |
| Short name     | Aspect Ratio                                              |
| Category       | Chrome: Developer Tools · Edge: Developer tools           |
| Language       | English (United States)                                   |
| Homepage URL   | https://imageaspectratio.com/                             |
| Support email  | admin@imageaspectratio.com                                |
| Privacy policy | https://imageaspectratio.com/privacy (see the gate below) |

**Privacy policy gate.** The live page at that URL currently covers the website only. Before either
submission, its extension section must be published through the separately authorized website
workflow (its own commit to `src/routes/privacy.tsx`, outside `extension/`). That section must say
everything in "Privacy disclosure" below. Do not submit until it is live.

## Summary (store "summary" / short description, ≤ 132 characters)

Check the aspect ratio and pixel size of any image or video on a page, spot stretched media, and
calculate new sizes.

## Single purpose statement (store form, verbatim)

Measure and calculate the aspect ratio of images and videos on web pages.

## Long description

Image Aspect Ratio Checker & Calculator measures the exact aspect ratio and pixel size of the
image or video you choose, and tells you how it is being displayed. It runs only when you start
it, so it never watches pages in the background.

What it does:

- **Check any image or video.** Right-click an image or video and choose "Check aspect ratio", or
  start the picker from the toolbar button or the keyboard shortcut and click what you want to
  measure. Works on `<img>`, `<video>`, `<canvas>`, inline `<svg>`, and CSS `background-image`
  (including `image-set()`), including media inside open shadow roots.
- **See the real numbers.** Exact ratio (for example 16:9), the decimal form (1.778:1),
  megapixels, orientation, and the nearest common ratio with the crop or pad that would reach it.
- **Spot stretched media.** It reads `object-fit` and `background-size`, so it can tell a genuine
  stretch from an intentional crop or letterbox, and flags only media that is actually distorted.
- **Calculate new sizes.** The popup has a calculator: enter a width and height, pick a target
  ratio, and read the solved dimension. You can carry the last inspected size straight into it.
- **Copy in one click.** Copy the size, the ratio, a CSS `aspect-ratio` declaration, or a one-line
  summary with clear labels.
- **Open directly in web tools with the image loaded.** Click a web tool button from any inspected
  image to transfer it locally into `imageaspectratio.com` (Crop / Change Aspect Ratio, Add
  Padding, Make Square, Safe Zone Checker) or carry measured dimensions into the full calculator.
- **Built-in multi-language UI.** Automatically follows your browser language or switches anytime
  between English, 简体中文, 繁體中文, 日本語, 한국어, Español, Français, and Deutsch.

Privacy:

The extension sends nothing to Skylance LLC or any analytics service, and it runs only when you
start it. When measuring file pixels for a responsive image, a CSS background (including an
estimated `image-set()` candidate) or an image button, the browser loads that image URL from its
original host — usually from browser cache, or from the original host on a cache miss, just as the
page itself would. Your latest measurement (numbers and fixed labels such as media kind and fit
state, never a page URL or title) is kept in browser session memory; private-window measurements,
notices, calculator entries and tab choice use separate session keys and are cleared when the last
private window closes. In normal windows, validated calculator numbers, ratio choices and the last
popup tab stay in local extension storage on your device. Links to our website carry three labels
(`utm_source`, `utm_medium`, `utm_campaign`) so site analytics can count visits that started in the
extension.

Limits:

- Browser pages such as `chrome://`, `edge://`, the extension stores and some `file:` pages cannot
  be inspected; the extension shows a short notice instead of failing silently.
- Embedded frames from another site are reported with a notice rather than measured.
- On sites that replace the right-click menu (for example some video players), use the toolbar
  button or the keyboard shortcut instead.

## Privacy disclosure (must match the published policy and the dashboard answers)

The extension section of the privacy policy, both listings and both dashboards must describe
exactly this shipped behavior:

- **On-demand page access.** The extension reads a page only after the user clicks the toolbar
  button, the "Check aspect ratio" or "Pick media" menu item, or the keyboard shortcut
  (`activeTab`). It reads the size, layout and image addresses of the element the user picks, in
  that tab only, and keeps no page address, hostname, title or page content.
- **Original-host image probes.** To report file pixels for a responsive image (`srcset` or
  `<picture>`), a CSS background (including the best-guess candidate chosen from `image-set()`) or
  an `<input type="image">`, the inspector loads the image address with a standard image request
  (`new Image()`, no `fetch` or XHR, no cookies or headers beyond what the browser normally sends
  for that image). Usually the browser cache answers; on a cache miss (or when an estimated
  `image-set()` candidate was not already cached) the request goes to the image's original host.
  Nothing is sent to the developer.
- **Session measurements.** The latest measurement (numbers and fixed labels only) is stored in
  `chrome.storage.session` and cleared when the browser closes. Private-window (Incognito /
  InPrivate) measurements, notices, calculator entries and tab choice use separate session keys,
  never appear in normal windows, and are removed when the last private window closes.
- **Calculator persistence and removal.** In normal windows the calculator keeps validated
  numeric width, height and new-size fields, the chosen target ratio and side, and the last popup
  tab in `chrome.storage.local` on the device until the user clears the fields or removes the
  extension. Invalid text (for example a pasted address) is never stored, and any invalid saved
  value encountered on load is scrubbed from storage immediately. In private windows the calculator
  and tab choice use session storage under private keys instead.
- **Website handoff.** When you explicitly click an "Edit on web" or "Open calculator" button,
  the extension transfers the inspected image (or pixel dimensions) locally in browser memory into
  the newly opened `https://imageaspectratio.com` tab using its single-site permission for
  `https://imageaspectratio.com/*`. Nothing is uploaded to any server; the temporary transfer data
  is cleared immediately after delivery or when the tab closes. For cross-origin images blocked
  from direct canvas/CORS reads, a local visible-tab crop via `activeTab` is attempted before
  falling back cleanly to opening the tool page. Links open with `rel="noopener noreferrer"` and
  carry three attribution labels (`utm_source`, `utm_medium`, `utm_campaign`). The website's own
  policy applies after the click.
- **Language preference.** Your selected UI language (`auto` or one of the 8 supported locales) is
  saved locally in `chrome.storage.local` under `arc.lang`.
- **Publisher.** Skylance LLC, public contact admin@imageaspectratio.com.

## Permissions (justifications, verbatim for the store form)

| Permission     | Justification                                                                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `activeTab`    | Grants temporary access to the current tab only after the user clicks the toolbar button, the menu item or the shortcut, and supports local visible-area fallback capture on explicit handoff. |
| `scripting`    | Injects the bundled inspector script into the active tab on demand, and delivers a user-triggered local image or pixel size into a newly opened `imageaspectratio.com` tool tab.            |
| `contextMenus` | Adds "Check aspect ratio" to the right-click menu for images and videos.                                                                                                                    |
| `storage`      | Keeps the last measurement in session memory (private windows separately), and keeps validated calculator numbers and UI language choice on the device. Nothing is synced or transmitted.   |

Host permissions: `https://imageaspectratio.com/*` only (used solely to load the user-selected
image or pixel dimensions locally into `imageaspectratio.com` tools after an explicit click).
`<all_urls>`: not requested.

## Remote code

**No.** All code is bundled in the package. The extension loads no remote scripts, uses no `eval`,
and has no remotely hosted code. The `scripting.executeScript({ func })` call runs a function that
is part of the shipped bundle, not fetched code.

## Data usage (Chrome Web Store form and Edge equivalent)

- **Personally identifiable information:** not collected.
- **Health information:** not collected.
- **Financial and payment information:** not collected.
- **Authentication information:** not collected.
- **Personal communications:** not collected.
- **Location:** not collected.
- **Web history:** not collected.
- **User activity:** not collected.
- **Website content:** not collected. The extension reads the dimensions and image address of a
  chosen element only while it runs, uses the address only to load that image for measurement
  (see "Original-host image probes"), and stores only numbers and fixed labels on the device; it
  stores no URL, hostname or page title and transmits nothing to the developer.

Certifications (all three ticked):

- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

Rationale (kept here for the reviewer and the publisher): the only network requests the extension
starts are (1) the on-demand measurement probe described above (`new Image()`), and (2) an
on-click `fetch(..., { credentials: "same-origin" })` for the selected image's original host URL
when the user explicitly clicks an "Edit on web (sends this image)" action so the image can be
transferred locally in browser memory into `imageaspectratio.com`. Nothing is uploaded to the
developer or any remote image-processing server. Stored data stays on the device, holds only
numbers and fixed labels, and includes no URL. Confirm this reading of "collected" against current
store policy, and match the published privacy policy, before each submission.

## Store assets

Generate screenshots from the fixture (`npm run demo` then open
`http://127.0.0.1:48761/demo/fixture.html?harness=1`) and the popup
(`dist/chrome/popup.html`). Required and recommended assets:

| Asset                     | Size (px)  | Notes                                                                     |
| ------------------------- | ---------- | ------------------------------------------------------------------------- |
| Store icon                | 128 × 128  | `assets/icons/icon-128.png` (inside both ZIPs).                           |
| Edge store logo           | 300 × 300  | `assets/store/icon-300.png` (uploaded separately in Edge Partner Center). |
| Screenshot 1              | 1280 × 800 | Card on the stretched fixture item (f04).                                 |
| Screenshot 2              | 1280 × 800 | Card on a cover fixture item (f02).                                       |
| Screenshot 3              | 1280 × 800 | Picker HUD over the video overlay (f08).                                  |
| Screenshot 4              | 1280 × 800 | Popup, Inspect tab.                                                       |
| Screenshot 5              | 1280 × 800 | Popup, Calculator tab.                                                    |
| Small promo tile (Chrome) | 440 × 280  | Optional but recommended.                                                 |

## Edge differences

The Edge ZIP is built with the `edge` target (`__ARC_STORE__ = "edge_ext"`, used only as the
`utm_source` value on website links); everything else matches the Chrome ZIP. The Partner Center
listing reuses this text, the same privacy disclosure and the same privacy policy URL. The category
on Edge is "Developer tools".
