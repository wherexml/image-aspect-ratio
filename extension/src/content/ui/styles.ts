// Styles for the in-page inspector UI, adopted into its closed shadow root.
// Sizes use px only: rem would follow the inspected page's root font size.
// The --arc-* token block must stay identical to src/popup/popup.css (tests/manifest.test.ts).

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
`;
