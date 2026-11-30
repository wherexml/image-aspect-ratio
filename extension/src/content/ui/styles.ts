// Styles for the in-page inspector UI, adopted into its closed shadow root.
// Sizes use px only: rem would follow the inspected page's root font size.
// The --arc-* token block must stay identical to src/popup/popup.css (tests/manifest.test.ts).
// No new --arc-* custom properties are declared below; the rules only read the tokens via var().

export const CONTENT_CSS = `
:host {
  all: initial;
  color-scheme: light dark;
  --arc-brand: #D96A1B;
  --arc-on-brand: #182332;
  --arc-bg: oklch(0.972 0.006 240);
  --arc-fg: oklch(0.22 0.035 258);
  --arc-card: oklch(0.995 0.002 240);
  --arc-muted: oklch(0.94 0.008 245);
  --arc-muted-fg: oklch(0.46 0.03 255);
  --arc-border: oklch(0.88 0.012 248);
  --arc-input: oklch(0.84 0.015 248);
  --arc-destructive: oklch(0.52 0.2 25);
}

@media (prefers-color-scheme: dark) {
  :host {
    --arc-brand: #D96A1B;
    --arc-on-brand: #182332;
    --arc-bg: oklch(0.16 0.018 255);
    --arc-fg: oklch(0.94 0.01 240);
    --arc-card: oklch(0.205 0.022 255);
    --arc-muted: oklch(0.24 0.02 255);
    --arc-muted-fg: oklch(0.72 0.02 245);
    --arc-border: oklch(0.3 0.02 255);
    --arc-input: oklch(0.38 0.022 255);
    --arc-destructive: oklch(0.72 0.17 25);
  }
}

.arc-root {
  font:
    13px/1.45 system-ui,
    -apple-system,
    "Segoe UI",
    sans-serif;
  color: var(--arc-fg);
}

.arc-mono {
  font-family: ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace;
  font-variant-numeric: tabular-nums;
}

/* Full-viewport crosshair layer used while picking. */
.arc-overlay {
  position: fixed;
  inset: 0;
  cursor: crosshair;
  pointer-events: auto;
  background: transparent;
}

/* 2 px brand outline around the locked element. */
.arc-highlight {
  position: fixed;
  pointer-events: none;
  outline: 2px solid var(--arc-brand);
  outline-offset: 0;
  border-radius: 2px;
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--arc-brand) 30%, transparent);
}

/* Cursor-following HUD. */
.arc-hud {
  position: fixed;
  pointer-events: none;
  max-width: 360px;
  padding: 6px 10px;
  border-radius: 10px;
  background: var(--arc-fg);
  color: var(--arc-bg);
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.3);
}

/* Dialog card. */
.arc-card {
  position: fixed;
  width: 336px;
  max-width: calc(100vw - 16px);
  max-height: min(540px, 100vh - 16px);
  overflow-y: auto;
  pointer-events: auto;
  box-sizing: border-box;
  padding: 14px;
  border-radius: 14px;
  background: var(--arc-card);
  color: var(--arc-fg);
  border: 1px solid var(--arc-border);
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.28);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.arc-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.arc-card-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.arc-chip {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 10px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--arc-brand) 14%, var(--arc-card));
  color: var(--arc-fg);
  font-size: 11px;
  font-weight: 600;
}

.arc-hero {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 10px;
}

.arc-ratio {
  margin: 0;
  font-size: 28px;
  font-weight: 700;
  line-height: 1.1;
  overflow-wrap: anywhere;
}

.arc-sub {
  margin: 0;
  font-size: 12px;
  color: var(--arc-muted-fg);
}

.arc-facts {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 10px;
  border-radius: 10px;
  background: var(--arc-muted);
}

.arc-fact-row {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr);
  align-items: baseline;
  gap: 8px;
  font-size: 12px;
}

.arc-fact-label {
  color: var(--arc-muted-fg);
  font-weight: 500;
  white-space: nowrap;
}

.arc-fact-val-wrap {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.arc-fact-val {
  color: var(--arc-fg);
  font-weight: 500;
  overflow-wrap: anywhere;
}

.arc-fact-note {
  font-size: 11px;
  color: var(--arc-muted-fg);
  overflow-wrap: anywhere;
}

.arc-line {
  margin: 0;
  font-size: 12px;
  color: var(--arc-fg);
}

.arc-muted {
  color: var(--arc-muted-fg);
}

.arc-fit {
  margin: 0;
  padding: 7px 10px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 500;
  border: 1px solid var(--arc-border);
  background: var(--arc-card);
  color: var(--arc-fg);
}

.arc-fit[data-state="cropped"],
.arc-fit[data-state="letterboxed"] {
  border-color: color-mix(in srgb, var(--arc-brand) 40%, var(--arc-border));
  background: color-mix(in srgb, var(--arc-brand) 10%, var(--arc-card));
}

.arc-fit[data-destructive="true"] {
  border-color: color-mix(in srgb, var(--arc-destructive) 45%, var(--arc-border));
  background: color-mix(in srgb, var(--arc-destructive) 12%, var(--arc-card));
  color: var(--arc-destructive);
  font-weight: 600;
}

.arc-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.arc-section-title {
  margin: 0;
  font-size: 11px;
  font-weight: 600;
  color: var(--arc-muted-fg);
}

.arc-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

button {
  font: inherit;
  cursor: pointer;
}

.arc-copy {
  height: 30px;
  padding: 0 10px;
  border-radius: 9px;
  border: 1px solid var(--arc-border);
  background: var(--arc-muted);
  color: var(--arc-fg);
  font-size: 12px;
  font-weight: 600;
}

.arc-copy:hover {
  border-color: var(--arc-brand);
}

.arc-outline {
  height: 32px;
  padding: 0 12px;
  border-radius: 10px;
  border: 1px solid var(--arc-input);
  background: transparent;
  color: var(--arc-fg);
  font-size: 12px;
  font-weight: 600;
}

.arc-close {
  height: 24px;
  width: 24px;
  padding: 0;
  border-radius: 8px;
  border: 1px solid var(--arc-border);
  background: transparent;
  color: var(--arc-fg);
  font-size: 14px;
  line-height: 1;
}

.arc-links {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.arc-action {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  min-height: 32px;
  padding: 6px 11px;
  box-sizing: border-box;
  border-radius: 10px;
  border: 1px solid var(--arc-input);
  background: transparent;
  color: var(--arc-fg);
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
  text-align: left;
}

.arc-action:hover {
  border-color: var(--arc-brand);
}

.arc-action:disabled {
  opacity: 0.7;
  cursor: wait;
}

.arc-action-primary {
  border-color: transparent;
  background: var(--arc-brand);
  color: var(--arc-on-brand);
}

.arc-action-primary:hover {
  opacity: 0.94;
}

.arc-arrow {
  flex: 0 0 auto;
  font-size: 12px;
  opacity: 0.85;
}

:host *:focus-visible,
.arc-overlay:focus-visible {
  outline: 2px solid var(--arc-brand);
  outline-offset: 2px;
}

.arc-live {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}

.arc-copy-buffer {
  position: fixed;
  top: 0;
  left: 0;
  width: 1px;
  height: 1px;
  padding: 0;
  border: 0;
  opacity: 0;
  pointer-events: none;
}
`;
