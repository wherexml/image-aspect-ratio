// Contextual website links and handoff action specs. Every link targets
// https://imageaspectratio.com with exactly three UTM parameters whose values match
// ^[a-zA-Z0-9._-]{1,64}$. target="_blank" rel="noopener noreferrer" keeps the inspected page's
// address out of the referrer. When `canCarryImage` is true, image-editing actions indicate that
// clicking will transfer the inspected image locally into the destination tool.

import { getMessages } from "./i18n";
import type { HandoffDimensions, HandoffToolPreset, Locale, MediaKind, RatioMatch } from "./types";

export const WEB_ORIGIN = "https://imageaspectratio.com";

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
  path: WebPath;
  intent: LinkIntent;
  surface: LinkSurface;
  rel: "noopener noreferrer";
  target: "_blank";
  /** True when clicking this action should transfer the inspected image locally. */
  carriesImage: boolean;
  /** True when clicking this action should prefill natural dimensions on /calculator. */
  carriesDims: boolean;
  /** Highlight as the primary recommended next action. */
  primary?: boolean;
  preset?: HandoffToolPreset;
  dimensions?: HandoffDimensions;
}

/**
 * Builds a link URL with URL/URLSearchParams. Throws on a destination, surface or intent
 * outside the known sets, or on a UTM value that fails UTM_VALUE, so a caller can never smuggle
 * a page-derived string into the query.
 */
export function buildWebUrl(path: WebPath, surface: LinkSurface, intent: LinkIntent): string {
  if (!(WEB_PATHS as readonly string[]).includes(path)) throw new Error("Unknown link path");
  if (!SURFACES.includes(surface)) throw new Error("Unknown link surface");
  if (!(LINK_INTENTS as readonly string[]).includes(intent)) throw new Error("Unknown intent");
  const params: [string, string][] = [
    ["utm_source", storeId()],
    ["utm_medium", "extension"],
    ["utm_campaign", `${surface}_${intent}`],
  ];
  const url = new URL(path, WEB_ORIGIN);
  for (const [name, value] of params) {
    if (!UTM_VALUE.test(value)) throw new Error(`Invalid ${name} value`);
    url.searchParams.set(name, value);
  }
  return url.href;
}

function link(
  label: string,
  path: WebPath,
  surface: LinkSurface,
  intent: LinkIntent,
  extras: Partial<
    Pick<LinkSpec, "carriesImage" | "carriesDims" | "primary" | "preset" | "dimensions">
  > = {},
): LinkSpec {
  return {
    label,
    href: buildWebUrl(path, surface, intent),
    path,
    intent,
    surface,
    rel: "noopener noreferrer",
    target: "_blank",
    carriesImage: extras.carriesImage ?? false,
    carriesDims: extras.carriesDims ?? false,
    ...(extras.primary ? { primary: true } : {}),
    ...(extras.preset ? { preset: extras.preset } : {}),
    ...(extras.dimensions ? { dimensions: extras.dimensions } : {}),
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

/** Ratio labels supported as preset chips on /change-image-aspect-ratio. */
const EDITOR_PRESET_RATIOS = new Set(["1:1", "4:5", "3:4", "9:16", "16:9", "4:3", "3:2", "21:9"]);

/**
 * Up to three contextual actions in priority order.
 * - Image-like media prioritizes "Change ratio / Crop & Pad" (or near-match crop/pad) with image handoff.
 * - Non-1:1 images also offer "Make square (1:1)" as a secondary option instead of showing it alone.
 * - 9:16 media offers Safe Zone Checker (carrying image or current video frame).
 * - Calculator link offers dimension prefill whenever natural W × H are available.
 */
export function buildLinks(input: {
  kind: MediaKind;
  match: RatioMatch | null;
  ratio: string | null;
  surface: LinkSurface;
  locale?: Locale;
  canCarryImage?: boolean;
  dimensions?: HandoffDimensions | null;
}): LinkSpec[] {
  const { kind, match, ratio, surface } = input;
  const locale = input.locale ?? "en";
  const m = getMessages(locale);
  const canCarry = input.canCarryImage ?? false;
  const dims = input.dimensions ?? null;
  const isImageLike = kind !== "video";
  const links: LinkSpec[] = [];
  let hasChangeRatio = false;

  if (isImageLike && match && match.kind === "near" && match.action === "crop") {
    hasChangeRatio = true;
    const preset: HandoffToolPreset = {
      ...(EDITOR_PRESET_RATIOS.has(match.label) ? { targetRatio: match.label } : {}),
      framing: "fill",
    };
    links.push(
      link(
        canCarry ? m.actionCropNearWithImage(match.label) : m.actionCropNear(match.label),
        "/change-image-aspect-ratio",
        surface,
        "change_ratio",
        { carriesImage: canCarry, primary: true, preset },
      ),
    );
  }

  if (isImageLike && match && match.kind === "near" && match.action === "pad") {
    links.push(
      link(
        canCarry ? m.actionPadNearWithImage(match.label) : m.actionPadNear(match.label),
        "/add-padding-to-image",
        surface,
        "add_padding",
        { carriesImage: canCarry, primary: links.length === 0 },
      ),
    );
  }

  if (ratio === "9:16") {
    const label = canCarry
      ? kind === "video"
        ? m.actionSafeZoneFrame
        : m.actionSafeZoneWithImage
      : m.actionSafeZone;
    links.push(
      link(label, "/safe-zone-checker", surface, "safe_zone", {
        carriesImage: canCarry,
        primary: links.length === 0,
      }),
    );
  }

  if (isImageLike && !hasChangeRatio) {
    links.push(
      link(
        canCarry ? m.actionChangeRatioWithImage : m.actionChangeRatio,
        "/change-image-aspect-ratio",
        surface,
        "change_ratio",
        { carriesImage: canCarry, primary: links.length === 0 },
      ),
    );
    hasChangeRatio = true;
  }

  if (kind === "video") {
    links.push(
      link(m.actionVideoGuide, "/video-aspect-ratio", surface, "video", {
        primary: links.length === 0,
      }),
    );
  }

  if (isImageLike && ratio !== "1:1" && links.length < 2) {
    links.push(
      link(
        canCarry ? m.actionMakeSquareWithImage : m.actionMakeSquare,
        "/make-image-square",
        surface,
        "make_square",
        { carriesImage: canCarry },
      ),
    );
  }

  if (links.length < 3) {
    links.push(
      link(dims ? m.actionCalcWithSize : m.actionCalc, "/calculator", surface, "calculator", {
        carriesDims: dims !== null,
        ...(dims ? { dimensions: dims } : {}),
      }),
    );
  }

  return links.slice(0, 3);
}
