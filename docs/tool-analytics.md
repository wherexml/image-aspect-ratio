# Tool outcome measurement

## Events

`tool_complete` is the GA4 key event, counted once per event with no default monetary value. It records either a valid calculation after an explicit edit settles for one second, or a local image that passes validation and decodes successfully. Initial/default results, resets, mode-only navigation, invalid/subpixel results and failed image reads do not count.

`result_copy` records successful clipboard writes only. It is a diagnostic event, not another key event for the same task. Clipboard fallback/manual selection is not counted as a successful programmatic copy.

Real-time funnel events forwarded to both GA4 and first-party GEOInflow (`window.umami.track`, tagged with `ui_ver` for 4-hour iteration comparisons; suppressed in QA mode, Do-Not-Track, and `/v2` / `/v3` previews):

- `page_engaged_15s` (`page_type`): fires once per pathname after real user interaction plus 15 seconds of foreground visible dwell.
- `scroll_depth` (`page_type`, `depth`: `50 | 90`): fires once per milestone per pathname.
- `tool_first_interact` (`tool`, `calculation_mode`, `action_type`: `input | preset | image`): fires once per mounted tool session on the first active interaction.
- `preset_select` (`tool`, `calculation_mode`, `preset`): fires when a bounded ratio preset button is clicked.
- `nav_tool_switch` (`from_path`, `to_path`, `nav_surface`: `desktop | mobile`): fires when switching tools via the top tool navigation.

Event-scoped custom dimensions registered on property `560549779`:

| Parameter | Allowed values |
| --- | --- |
| `tool` | `calculator`, `image`, `video`, `ultrawide`, `16_9`, `make_square`, `change_ratio`, `screenshot_studio` |
| `task_type` | `calculation`, `image_read`, `image_export` |
| `calculation_mode` | `solve`, `ratio`, `resize`, `frame`, `annotate` |

Only these categorical parameters are sent. Input dimensions, ratios, image bytes, filenames, blob URLs and clipboard contents are not sent. Local signatures deduplicate the most recent 100 outcomes per mounted tool; they are held in memory and reset when the component is remounted. This is not a cross-session unique-user metric.

### Frame editor keys (`change_ratio`, `ui_ver` `20261129a`)

`ANALYTICS_UI_VER` is `20261129a` for the StudioFrameEditorV2 social pack and WebP/quality iteration, so its events can be compared with the `20261125a` baseline.

`preset_select` `preset` values sent by `/change-image-aspect-ratio` form a bounded set:

| Key | When |
| --- | --- |
| Ratio id (`1:1`, `4:5`, `3:4`, `9:16`, `16:9`, `4:3`, `3:2`, `21:9`, `custom`) | A ratio preset is selected (unchanged). |
| `px_<width>` | A width chip is clicked. Widths come only from the fixed chip lists (for example `px_1080`, `px_3840`); typed widths are never sent. |
| `pack_open` | The Social pack (ZIP) panel is opened. Closing sends nothing. |
| `pack_zip_<n>`, `n` = 1..6 | A social pack ZIP with `n` sizes was downloaded successfully. Aborted or failed packs send nothing. |

`/make-image-square` keeps its existing `sq_<px>` keys.

### Video preset keys (`video`)

`preset_select` `preset` values sent by `/video-aspect-ratio` (`calculation_mode: solve`) form a bounded set. No event names, parameters or GA4 dimensions were added, and the `tool_complete` signature is unchanged.

| Key | When |
| --- | --- |
| Ratio id (`16:9`, `9:16`, `21:9`, `4:3`, `4:5`, `1:1`, `2.39:1`) | An existing source format preset is selected. `2.39:1` now loads 1920 × 804 (160:67); the key is unchanged. |
| `dci-4k`, `1.85:1`, `3:2` | New source format presets: DCI 4K 4096 × 2160 (256:135), flat 1998 × 1080 (37:20) and open gate 6000 × 4000 (3:2). |
| `res_<long edge>` (`res_1280`, `res_1920`, `res_2560`, `res_3840`) | A resolution shortcut is clicked (unchanged). |

The new keys ship with `ANALYTICS_UI_VER = "20261129c"`.

`imageExport` local signatures (in-memory deduplication only, never transmitted) are `format:WxH` for a single download, unchanged and without quality, and `zip:<n>:<format>` (for example `zip:6:webp`) for a social pack. Each distinct signature produces at most one `tool_complete` with `task_type: image_export` per mounted tool. Quality values, encoded byte sizes, filenames and dimensions are not sent.

### OG safe zone keys (`og_safe_zone`)

`preset_select` `preset` values sent by `/og-image-safe-zone` (`calculation_mode: frame`) form a bounded set. No event names, parameters or GA4 dimensions were added; the keys ship with `ANALYTICS_UI_VER = "20261129d"`.

| Key | When |
| --- | --- |
| `focal_pan` | The first Fill focal-point move (drag end or arrow key) for each loaded image. Later moves on the same image send nothing; loading or replacing an image re-arms it. |
| `focal_reset` | The Reset focal point button is clicked. |

The debounced background size probe sends no events. Explicit JPG and PNG downloads keep `imageExport("jpg")` and `imageExport("png")`. The auto-loaded demo sample sends no `tool_complete`. Encoded sizes, JPEG quality steps, focal positions and filenames are never sent.

### Add padding batch keys (`add_padding`)

`preset_select` `preset` values sent by `/add-padding-to-image` (`calculation_mode: frame`) for batch matting form a bounded set. No event names, parameters, GA4 dimensions or `ANALYTICS_UI_VER` changes were made; `src/lib/tool-analytics.ts` is unchanged.

| Key | When |
| --- | --- |
| `batch_add` | The first time a set of 2 or more photos becomes the batch queue (picker or drop). At most once per mounted editor. |
| `batch_zip_2_5`, `batch_zip_6_10`, `batch_zip_11_20` | A batch ZIP with 2–5, 6–10 or 11–20 photos was downloaded. Aborted (Clear, Remove, new files, unmount) or failed exports send nothing. |

- `imageExport` local signature `zip:batch:{format}` (`zip:batch:png` or `zip:batch:jpeg`) follows a successful batch ZIP. Like single-photo `imageExport("png")` / `imageExport("jpeg")`, `useToolTracking` deduplicates identical local signatures per mounted editor (at most one `image_export` per format per mount), while `preset_select` fires for every completed batch ZIP.
- `imageRead` fires once per newly added set (for the first new photo shown) and for single-photo reads as before. Thumbnail switches and neighbor selection after Remove never call `imageRead`, so they never produce `tool_complete`.
- Photo counts beyond the bucket, filenames, dimensions and skip reasons are never sent.

### Screen size key (`16_9`, `ultrawide`)

The physical screen size widget (`ScreenSizeCalculator`) on `/16-9-aspect-ratio-calculator` and `/ultrawide-aspect-ratio-calculator` sends one bounded `preset_select` key. No event names, parameters or GA4 dimensions were added, and `src/lib/tool-analytics.ts` is unchanged.

| Key | When |
| --- | --- |
| `screen_size` | The first edit (diagonal, unit or screen ratio) that gives a valid result, sent with `calculation_mode: solve` and the page's `tool`. At most once per mounted widget. The default result and invalid edits send nothing. |

The widget does not call `useToolTracking`, so it never sends `tool_first_interact` or `tool_complete`; the page's pixel calculator keeps those. Diagonals, units, ratios and results are never sent. `ANALYTICS_UI_VER` is set by the release commit.

## Developer checks

Add `?analytics_test=1` to a tool URL. QA mode uses `qa_tool_complete` and `qa_result_copy`, with `debug_mode: true` and `test_traffic: internal`. QA events are not key events. A session-storage flag preserves this mode across navigation within the same tab. Use `?analytics_test=0` to explicitly turn it off. No permanent GA4 data filter was enabled.

The explicit QA mode maintains a hidden DOM output, `#analytics-test-events`, containing only the sanitized event payloads. Read its text in browser developer tools for local acceptance. Development/preview origins never load or transmit to the production analytics tag. On the production origin, QA mode suppresses the initial automatic page view and emits `qa_page_view`; automatic enhanced-measurement events and session activity may still exist, so do not equate this with complete exclusion of all test traffic. Use a dedicated test campaign URL when checking production, for example `?analytics_test=1&utm_source=internal_test&utm_medium=qa&utm_campaign=tool_measurement_20261026`.

## Reading the result

Use `tool_complete` key-event users/sessions and its event count as separate metrics. Break down by Tool and Task type, and compare against acquisition source/campaign. A settled valid result is an observed tool outcome, not proof that the user was satisfied or that a business goal was achieved. `result_copy` supplies stronger evidence of result use. Do not add copies to tool completions as if they were additional users.

New definitions are not retroactive. New events require the updated site code to be deployed; registering definitions alone does not prove collection. Confirm production QA events in Realtime/DebugView after release, then let standard reports process data before evaluating acquisition.

References: [GA4 event setup](https://developers.google.com/analytics/devguides/collection/ga4/events), [local acceptance evidence](../verification/tool-analytics-20261026/README.md).
