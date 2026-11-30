// Builds the Chrome and Edge packages into dist/<target>.
//
// Each entry (background, content, popup) is a separate Vite library build in IIFE format:
// scripting.executeScript({ files }) cannot load module chunks, and a classic service worker
// avoids "type": "module". configFile: false keeps the root vite.config.ts and its plugins out.
// CSS never passes through Vite: popup.css is copied as-is and content styles are a TS string.
//
// Usage: node scripts/build.mjs   (or: npm run build)

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const EXTENSION_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const TARGETS = ["chrome", "edge"];

const ENTRIES = [
  { name: "background", file: "src/background/index.ts" },
  { name: "content", file: "src/content/index.ts" },
  { name: "popup", file: "src/popup/index.ts" },
];

/** [source relative to extension/, destination relative to dist/<target>/] */
const STATIC_FILES = [
  ["src/manifest.json", "manifest.json"],
  ["src/popup/popup.html", "popup.html"],
  ["src/popup/popup.css", "popup.css"],
];

const ICON_SOURCE_DIR = join(EXTENSION_DIR, "assets", "icons");

const EXPECTED_PERMISSIONS = ["activeTab", "contextMenus", "scripting", "storage"];
const EXPECTED_HOST_PERMISSIONS = ["https://imageaspectratio.com/*"];

const FORBIDDEN_MANIFEST_KEYS = [
  "content_scripts",
  "optional_host_permissions",
  "optional_permissions",
  "web_accessible_resources",
  "content_security_policy",
  "externally_connectable",
  "update_url",
];

const ALLOWED_EXTENSIONS = new Set([".js", ".json", ".html", ".css", ".png"]);

const FORBIDDEN_STRINGS = [
  "import(",
  "import.meta",
  "eval(",
  "new Function",
  "<all_urls>",
  "sourceMappingURL",
];

function listFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listFiles(fullPath));
    } else {
      files.push(fullPath);
    }
  }
  return files;
}

async function bundleEntries(target, outDir) {
  for (const entry of ENTRIES) {
    await build({
      configFile: false,
      root: EXTENSION_DIR,
      publicDir: false,
      envDir: false,
      logLevel: "warn",
      define: { __ARC_STORE__: JSON.stringify(`${target}_ext`) },
      build: {
        outDir,
        emptyOutDir: false,
        copyPublicDir: false,
        minify: false,
        sourcemap: false,
        target: "chrome116",
        modulePreload: false,
        reportCompressedSize: false,
        lib: {
          entry: join(EXTENSION_DIR, entry.file),
          formats: ["iife"],
          name: `arc_${entry.name}`,
          fileName: () => `${entry.name}.js`,
        },
        rolldownOptions: { output: { codeSplitting: false } },
      },
    });
  }
}

function copyStatics(outDir) {
  for (const [source, destination] of STATIC_FILES) {
    copyFileSync(join(EXTENSION_DIR, source), join(outDir, destination));
  }

  const icons = existsSync(ICON_SOURCE_DIR)
    ? readdirSync(ICON_SOURCE_DIR).filter((name) => /^icon-\d+\.png$/.test(name))
    : [];
  if (icons.length === 0) {
    throw new Error("No icons in assets/icons. Run `npm run icons` first.");
  }
  mkdirSync(join(outDir, "icons"), { recursive: true });
  for (const name of icons) {
    copyFileSync(join(ICON_SOURCE_DIR, name), join(outDir, "icons", name));
  }
}

function manifestReferences(manifest) {
  const references = [
    ...Object.values(manifest.icons ?? {}),
    ...Object.values(manifest.action?.default_icon ?? {}),
    manifest.action?.default_popup,
    manifest.background?.service_worker,
  ];
  return references.filter((value) => typeof value === "string");
}

function htmlReferences(html) {
  return [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)]
    .map((match) => match[1])
    .filter((value) => !/^[a-z][a-z0-9+.-]*:/i.test(value));
}

/** Returns a list of human-readable violations; an empty list means the package is valid. */
function verifyOutput(outDir) {
  const violations = [];
  const manifest = JSON.parse(readFileSync(join(outDir, "manifest.json"), "utf8"));

  const permissions = [...(manifest.permissions ?? [])].sort();
  if (JSON.stringify(permissions) !== JSON.stringify(EXPECTED_PERMISSIONS)) {
    violations.push(`manifest permissions are ${JSON.stringify(manifest.permissions)}`);
  }
  const hostPermissions = [...(manifest.host_permissions ?? [])].sort();
  if (JSON.stringify(hostPermissions) !== JSON.stringify(EXPECTED_HOST_PERMISSIONS)) {
    violations.push(`manifest host_permissions are ${JSON.stringify(manifest.host_permissions)}`);
  }
  for (const key of FORBIDDEN_MANIFEST_KEYS) {
    if (key in manifest) {
      violations.push(`manifest contains forbidden key "${key}"`);
    }
  }

  const referenced = new Set(manifestReferences(manifest));
  for (const name of referenced) {
    if (name.endsWith(".html") && existsSync(join(outDir, name))) {
      for (const asset of htmlReferences(readFileSync(join(outDir, name), "utf8"))) {
        referenced.add(asset);
      }
    }
  }
  for (const name of referenced) {
    if (!existsSync(join(outDir, name))) {
      violations.push(`referenced file is missing: ${name}`);
    }
  }

  for (const file of listFiles(outDir)) {
    const name = relative(outDir, file);
    const extension = extname(file);
    if (!ALLOWED_EXTENSIONS.has(extension)) {
      violations.push(`unexpected file type: ${name}`);
      continue;
    }
    if (extension === ".png") {
      continue;
    }
    const text = readFileSync(file, "utf8");
    for (const needle of FORBIDDEN_STRINGS) {
      if (text.includes(needle)) {
        violations.push(`${name} contains forbidden string "${needle}"`);
      }
    }
  }

  return violations;
}

async function main() {
  const failures = [];
  for (const target of TARGETS) {
    const outDir = join(EXTENSION_DIR, "dist", target);
    rmSync(outDir, { recursive: true, force: true });
    mkdirSync(outDir, { recursive: true });

    await bundleEntries(target, outDir);
    copyStatics(outDir);

    const violations = verifyOutput(outDir);
    if (violations.length === 0) {
      console.log(`build: dist/${target} passed post-build checks`);
    }
    for (const violation of violations) {
      failures.push(`dist/${target}: ${violation}`);
    }
  }

  if (failures.length > 0) {
    console.error("build: post-build checks failed:");
    for (const failure of failures) {
      console.error(`  - ${failure}`);
    }
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
