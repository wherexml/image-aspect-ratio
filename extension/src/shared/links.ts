// Contextual website links with honest, destination-describing labels (spec §4.4). Every link is
// https://imageaspectratio.com with exactly three UTM parameters whose values match
// ^[a-zA-Z0-9._-]{1,64}$. target="_blank" rel="noopener noreferrer" keeps the inspected page's
// address out of the referrer. The web tools cannot receive the image, so labels never promise a
// prefill.

import type { MediaKind, RatioMatch } from "./types";

const ORIGIN = "https://imageaspectratio.com";

/** The store identifier injected at build time; falls back to chrome for tests/direct use. */
function storeId(): string {
  return typeof __ARC_STORE__ === "undefined" ? "chrome_ext" : __ARC_STORE__;
}

export type LinkSurface = "card" | "popup";

/** The only website paths the extension links to. */
export const WEB_PATHS = [
  "/calculator",
  "/privacy",
  "/change-image-aspect-ratio",
  "/add-padding-to-image",
  "/safe-zone-checker",
  "/video-aspect-ratio",
  "/make-image-square",
] as const;

export type WebPath = (typeof WEB_PATHS)[number];

/** The only campaign intents; `utm_campaign` is `<surface>_<intent>`. */
export const LINK_INTENTS = [
  "calculator",
  "privacy",
  "change_ratio",
  "add_padding",
  "safe_zone",
  "video",
  "make_square",
] as const;

export type LinkIntent = (typeof LINK_INTENTS)[number];

/** Every UTM value must match this at the builder boundary. */
export const UTM_VALUE = /^[a-zA-Z0-9._-]{1,64}$/;

const SURFACES: readonly LinkSurface[] = ["card", "popup"];

export interface LinkSpec {
  label: string;
  href: string;
  rel: "noopener noreferrer";
  target: "_blank";
}

/**
 * Builds a link URL with URL/URLSearchParams. Throws on a destination, surface or intent
 * outside the known sets, or on a UTM value that fails UTM_VALUE, so a caller can never smuggle
 * a page-derived string into the query.
 */
function buildUrl(path: WebPath, surface: LinkSurface, intent: LinkIntent): string {
  if (!(WEB_PATHS as readonly string[]).includes(path)) throw new Error("Unknown link path");
  if (!SURFACES.includes(surface)) throw new Error("Unknown link surface");
  if (!(LINK_INTENTS as readonly string[]).includes(intent)) throw new Error("Unknown intent");
  const params: [string, string][] = [
    ["utm_source", storeId()],
    ["utm_medium", "extension"],
    ["utm_campaign", `${surface}_${intent}`],
  ];
  const url = new URL(path, ORIGIN);
  for (const [name, value] of params) {
    if (!UTM_VALUE.test(value)) throw new Error(`Invalid ${name} value`);
    url.searchParams.set(name, value);
  }
  return url.href;
}

function link(label: string, path: WebPath, surface: LinkSurface, intent: LinkIntent): LinkSpec {
  return {
    label,
    href: buildUrl(path, surface, intent),
    rel: "noopener noreferrer",
    target: "_blank",
  };
}

/** Builds a single labelled website link (used for footer and standalone links). */
export function webLink(
  label: string,
  path: WebPath,
  surface: LinkSurface,
  intent: LinkIntent,
): LinkSpec {
  return link(label, path, surface, intent);
}

/**
 * Up to three contextual links in priority order (spec §4.4). `ratio` is the exact simplified
 * label (e.g. "9:16", "1:1") or null when there is no natural size.
 */
export function buildLinks(input: {
  kind: MediaKind;
  match: RatioMatch | null;
  ratio: string | null;
  surface: LinkSurface;
}): LinkSpec[] {
  const { kind, match, ratio, surface } = input;
  const links: LinkSpec[] = [];

  if (match && match.kind === "near" && match.action === "crop") {
    links.push(
      link(
        `Crop to ${match.label} on the web`,
        "/change-image-aspect-ratio",
        surface,
        "change_ratio",
      ),
    );
  }
  if (match && match.kind === "near" && match.action === "pad") {
    links.push(
      link(`Pad to ${match.label} on the web`, "/add-padding-to-image", surface, "add_padding"),
    );
  }
  if (ratio === "9:16") {
    links.push(link("Check social safe zones", "/safe-zone-checker", surface, "safe_zone"));
  }
  if (kind === "video") {
    links.push(link("Video aspect ratio guide", "/video-aspect-ratio", surface, "video"));
  }
  if (kind === "image" && ratio !== "1:1") {
    links.push(link("Make it square", "/make-image-square", surface, "make_square"));
  }
  links.push(link("Open full calculator", "/calculator", surface, "calculator"));

  return links.slice(0, 3);
}
