import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CONTENT_CSS } from "../src/content/ui/styles";

const EXTENSION_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const REPO_DIR = resolve(EXTENSION_DIR, "..");

interface Manifest {
  manifest_version: number;
  name: string;
  short_name: string;
  version: string;
  description: string;
  minimum_chrome_version: string;
  icons: Record<string, string>;
  action: { default_popup: string; default_icon: Record<string, string> };
  background: { service_worker: string };
  permissions: string[];
  host_permissions: string[];
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface RoundedRect extends Rect {
  r: number;
}

interface IconGeometry {
  grid: number;
  circle: { cx: number; cy: number; r: number; fill: string };
  frame: { outer: RoundedRect; inner: Rect; fill: string };
  brand: RoundedRect & { fill: string };
}

const manifestText = readFileSync(join(EXTENSION_DIR, "src", "manifest.json"), "utf8");
const manifest = JSON.parse(manifestText) as Manifest;
const manifestKeys = Object.keys(JSON.parse(manifestText) as object);

const FORBIDDEN_KEYS = [
  "content_scripts",
  "optional_host_permissions",
  "optional_permissions",
  "web_accessible_resources",
  "content_security_policy",
  "externally_connectable",
  "update_url",
];

const FORBIDDEN_STRINGS = [
  "import(",
  "import.meta",
  "eval(",
  "new Function",
  "<all_urls>",
  "sourceMappingURL",
];

const ALLOWED_EXTENSIONS = new Set([".js", ".json", ".html", ".css", ".png"]);

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Token values from spec §4.1, copied from src/styles.css. */
const EXPECTED_TOKENS: Record<"light" | "dark", Record<string, string>> = {
  light: {
    "--arc-brand": "#D96A1B",
    "--arc-on-brand": "#182332",
    "--arc-bg": "oklch(0.972 0.006 240)",
    "--arc-fg": "oklch(0.22 0.035 258)",
    "--arc-card": "oklch(0.995 0.002 240)",
    "--arc-muted": "oklch(0.94 0.008 245)",
    "--arc-muted-fg": "oklch(0.46 0.03 255)",
    "--arc-border": "oklch(0.88 0.012 248)",
    "--arc-input": "oklch(0.84 0.015 248)",
    "--arc-destructive": "oklch(0.52 0.2 25)",
  },
  dark: {
    "--arc-brand": "#D96A1B",
    "--arc-on-brand": "#182332",
    "--arc-bg": "oklch(0.16 0.018 255)",
    "--arc-fg": "oklch(0.94 0.01 240)",
    "--arc-card": "oklch(0.205 0.022 255)",
    "--arc-muted": "oklch(0.24 0.02 255)",
    "--arc-muted-fg": "oklch(0.72 0.02 245)",
    "--arc-border": "oklch(0.3 0.02 255)",
    "--arc-input": "oklch(0.38 0.022 255)",
    "--arc-destructive": "oklch(0.72 0.17 25)",
  },
};

function listFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listFiles(fullPath));
    } else {
      files.push(fullPath);
    }
  }
  return files.sort();
}

function readPngSize(file: string): { width: number; height: number; colorType: number } {
  const bytes = readFileSync(file);
  expect([...bytes.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
  expect(bytes.subarray(12, 16).toString("ascii")).toBe("IHDR");
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    colorType: bytes[25] ?? -1,
  };
}

/** Lists every manifest icon path with the pixel size its key claims. */
function manifestIcons(): { size: number; path: string }[] {
  const icons = Object.entries(manifest.icons);
  const actionIcons = Object.entries(manifest.action.default_icon);
  return [...icons, ...actionIcons].map(([size, path]) => ({ size: Number(size), path }));
}

/** Hex colours compare case-insensitively: `#d96a1b` and `#D96A1B` render identically. */
function normaliseValue(value: string): string {
  return value.replace(/#[0-9a-fA-F]{3,8}\b/g, (hex) => hex.toLowerCase());
}

function declarations(text: string): [string, string][] {
  const pairs: [string, string][] = [];
  for (const match of text.matchAll(/(--arc-[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    pairs.push([match[1] ?? "", normaliseValue((match[2] ?? "").trim())]);
  }
  return pairs;
}

/**
 * Splits a stylesheet into custom property declarations outside and inside
 * `@media (prefers-color-scheme: dark)` blocks.
 */
function tokenDeclarations(css: string): Record<"light" | "dark", [string, string][]> {
  const marker = "@media (prefers-color-scheme: dark)";
  let light = "";
  let dark = "";
  let cursor = 0;
  while (cursor < css.length) {
    const start = css.indexOf(marker, cursor);
    if (start === -1) {
      light += css.slice(cursor);
      break;
    }
    light += css.slice(cursor, start);
    const open = css.indexOf("{", start);
    let depth = 0;
    let end = open;
    for (; end < css.length; end += 1) {
      if (css[end] === "{") depth += 1;
      if (css[end] === "}") depth -= 1;
      if (depth === 0) break;
    }
    dark += css.slice(open, end + 1);
    cursor = end + 1;
  }
  return { light: declarations(light), dark: declarations(dark) };
}

/** Builds the favicon path `d` string for the frame from the geometry constants. */
function framePath(outer: RoundedRect, inner: Rect): string {
  const { x, y, w, h, r } = outer;
  return (
    `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}` +
    `a${r} ${r} 0 0 1-${r} ${r}H${x + r}a${r} ${r} 0 0 1-${r}-${r}V${y + r}` +
    `a${r} ${r} 0 0 1 ${r}-${r}z` +
    `M${inner.x} ${inner.y}v${inner.h}h${inner.w}V${inner.y}z`
  );
}

function numberAttribute(element: Element, name: string, fallback?: number): number {
  const value = element.getAttribute(name);
  if (value === null && fallback !== undefined) return fallback;
  return Number(value);
}

describe("manifest", () => {
  it("is Manifest V3 with the minimum Chrome version", () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.minimum_chrome_version).toBe("116");
  });

  it("requests exactly the four permissions and first-party host permission only", () => {
    expect([...manifest.permissions].sort()).toEqual([
      "activeTab",
      "contextMenus",
      "scripting",
      "storage",
    ]);
    expect(manifest.host_permissions).toEqual(["https://imageaspectratio.com/*"]);
  });

  it("has no forbidden keys", () => {
    for (const key of FORBIDDEN_KEYS) {
      expect(manifestKeys).not.toContain(key);
    }
  });

  it("keeps store text within length limits", () => {
    expect(manifest.name.length).toBeLessThanOrEqual(75);
    expect(manifest.short_name.length).toBeLessThanOrEqual(12);
    expect(manifest.description.length).toBeLessThanOrEqual(132);
  });

  it("uses an x.y.z version", () => {
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("points the background and popup at the bundled files", () => {
    expect(manifest.background.service_worker).toBe("background.js");
    expect(manifest.action.default_popup).toBe("popup.html");
  });
});

describe("icons", () => {
  it("has a PNG for every manifest icon with the size its key claims", () => {
    for (const { size, path } of manifestIcons()) {
      expect(path).toBe(`icons/icon-${size}.png`);
      const file = join(EXTENSION_DIR, "assets", path);
      expect(existsSync(file), `${file} exists`).toBe(true);
      expect(readPngSize(file)).toEqual({ width: size, height: size, colorType: 6 });
    }
  });

  it("has the 300 px Edge store logo", () => {
    const file = join(EXTENSION_DIR, "assets", "store", "icon-300.png");
    expect(existsSync(file), `${file} exists`).toBe(true);
    expect(readPngSize(file)).toEqual({ width: 300, height: 300, colorType: 6 });
  });

  it("rasterises the same geometry as public/favicon.svg", async () => {
    // A non-literal specifier keeps the untyped .mjs script out of type checking.
    const scriptPath = join(EXTENSION_DIR, "scripts", "build-icons.mjs");
    const { GEOMETRY } = (await import(/* @vite-ignore */ scriptPath)) as {
      GEOMETRY: IconGeometry;
    };

    const svgText = readFileSync(join(REPO_DIR, "public", "favicon.svg"), "utf8");
    const svg = new DOMParser().parseFromString(svgText, "image/svg+xml").documentElement;
    expect(svg.getAttribute("viewBox")).toBe(`0 0 ${GEOMETRY.grid} ${GEOMETRY.grid}`);

    const rects = [...svg.getElementsByTagName("rect")];
    const paths = [...svg.getElementsByTagName("path")];
    expect(rects).toHaveLength(2);
    expect(paths).toHaveLength(1);
    const [circleRect, brandRect] = rects;
    const [framePathElement] = paths;
    if (!circleRect || !brandRect || !framePathElement) throw new Error("favicon shapes missing");

    // Paint order: circle rect, frame path, brand rect.
    const shapes = [...svg.children].map((element) => element.tagName);
    expect(shapes).toEqual(["rect", "path", "rect"]);

    const { circle } = GEOMETRY;
    const circleX = numberAttribute(circleRect, "x", 0);
    const circleY = numberAttribute(circleRect, "y", 0);
    const circleW = numberAttribute(circleRect, "width");
    const circleH = numberAttribute(circleRect, "height");
    expect(circleW).toBe(circleH);
    expect(numberAttribute(circleRect, "rx")).toBe(circleW / 2);
    expect(circleX + circleW / 2).toBe(circle.cx);
    expect(circleY + circleH / 2).toBe(circle.cy);
    expect(circleW / 2).toBe(circle.r);
    expect(circleRect.getAttribute("fill")?.toUpperCase()).toBe(circle.fill.toUpperCase());

    const { frame } = GEOMETRY;
    expect(framePathElement.getAttribute("fill-rule")).toBe("evenodd");
    expect(framePathElement.getAttribute("d")).toBe(framePath(frame.outer, frame.inner));
    expect(framePathElement.getAttribute("fill")?.toUpperCase()).toBe(frame.fill.toUpperCase());

    const { brand } = GEOMETRY;
    expect({
      x: numberAttribute(brandRect, "x"),
      y: numberAttribute(brandRect, "y"),
      w: numberAttribute(brandRect, "width"),
      h: numberAttribute(brandRect, "height"),
      r: numberAttribute(brandRect, "rx"),
    }).toEqual({ x: brand.x, y: brand.y, w: brand.w, h: brand.h, r: brand.r });
    expect(brandRect.getAttribute("fill")?.toUpperCase()).toBe(brand.fill.toUpperCase());
  });
});

describe("design tokens", () => {
  const popupTokens = tokenDeclarations(
    readFileSync(join(EXTENSION_DIR, "src", "popup", "popup.css"), "utf8"),
  );
  const contentTokens = tokenDeclarations(CONTENT_CSS);

  it("declares identical tokens in popup.css and content styles", () => {
    expect(contentTokens).toEqual(popupTokens);
  });

  it("matches the spec values for light and dark schemes", () => {
    for (const scheme of ["light", "dark"] as const) {
      const declared = Object.fromEntries(popupTokens[scheme]);
      const expected = Object.fromEntries(
        Object.entries(EXPECTED_TOKENS[scheme]).map(([name, value]) => [
          name,
          normaliseValue(value),
        ]),
      );
      expect(declared).toMatchObject(expected);
    }
  });
});

const chromeDist = join(EXTENSION_DIR, "dist", "chrome");
const edgeDist = join(EXTENSION_DIR, "dist", "edge");
const hasDist =
  existsSync(join(chromeDist, "manifest.json")) && existsSync(join(edgeDist, "manifest.json"));

describe.skipIf(!hasDist)("built packages", () => {
  for (const outDir of [chromeDist, edgeDist]) {
    const label = relative(EXTENSION_DIR, outDir);

    it(`${label} passes the post-build checks`, () => {
      const built = JSON.parse(readFileSync(join(outDir, "manifest.json"), "utf8")) as Manifest;
      expect(built).toEqual(manifest);

      const referenced = [
        ...Object.values(built.icons),
        ...Object.values(built.action.default_icon),
        built.action.default_popup,
        built.background.service_worker,
        "content.js",
        "popup.js",
        "popup.css",
      ];
      for (const name of referenced) {
        expect(existsSync(join(outDir, name)), `${label}/${name} exists`).toBe(true);
      }

      for (const file of listFiles(outDir)) {
        const name = relative(outDir, file);
        expect(ALLOWED_EXTENSIONS.has(extname(file)), `${label}/${name} file type`).toBe(true);
        if (extname(file) === ".png") continue;
        const text = readFileSync(file, "utf8");
        for (const needle of FORBIDDEN_STRINGS) {
          expect(text.includes(needle), `${label}/${name} contains "${needle}"`).toBe(false);
        }
      }
    });
  }

  it("Chrome and Edge outputs differ only by the store identifier", () => {
    const chromeFiles = listFiles(chromeDist).map((file) => relative(chromeDist, file));
    const edgeFiles = listFiles(edgeDist).map((file) => relative(edgeDist, file));
    expect(edgeFiles).toEqual(chromeFiles);

    for (const name of chromeFiles) {
      const chromeBytes = readFileSync(join(chromeDist, name));
      const edgeBytes = readFileSync(join(edgeDist, name));
      if (extname(name) === ".png") {
        expect(edgeBytes.equals(chromeBytes), `${name} is identical`).toBe(true);
        continue;
      }
      const chromeText = chromeBytes.toString("utf8");
      const edgeText = edgeBytes.toString("utf8");
      expect(chromeText.includes("edge_ext"), `chrome ${name} mentions edge_ext`).toBe(false);
      expect(edgeText.includes("chrome_ext"), `edge ${name} mentions chrome_ext`).toBe(false);
      expect(edgeText.replaceAll("edge_ext", "chrome_ext"), `${name} differs`).toBe(chromeText);
    }
  });
});
