// Zips dist/<target> into releases/image-aspect-ratio-<target>-v<version>.zip.
// zip runs with cwd = dist/<target>, so manifest.json sits at the archive root.
// The version is read from src/manifest.json. Requires the system `zip` binary.
//
// Usage: node scripts/pack.mjs   (npm run pack builds first)

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const EXTENSION_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TARGETS = ["chrome", "edge"];
const RELEASES_DIR = join(EXTENSION_DIR, "releases");

function fail(message) {
  console.error(`pack: ${message}`);
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(join(EXTENSION_DIR, "src", "manifest.json"), "utf8"));
const version = manifest.version;
if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version)) {
  fail(`src/manifest.json has an invalid version: ${JSON.stringify(version)}`);
}

mkdirSync(RELEASES_DIR, { recursive: true });

for (const target of TARGETS) {
  const sourceDir = join(EXTENSION_DIR, "dist", target);
  if (!existsSync(join(sourceDir, "manifest.json"))) {
    fail(`dist/${target}/manifest.json not found. Run \`npm run build\` first.`);
  }

  const builtVersion = JSON.parse(readFileSync(join(sourceDir, "manifest.json"), "utf8")).version;
  if (builtVersion !== version) {
    fail(`dist/${target} is version ${builtVersion}, expected ${version}. Rebuild first.`);
  }

  const archive = join(RELEASES_DIR, `image-aspect-ratio-${target}-v${version}.zip`);
  // zip -r updates an existing archive in place, which could keep stale entries.
  rmSync(archive, { force: true });

  const result = spawnSync("zip", ["-X", "-r", archive, "."], {
    cwd: sourceDir,
    stdio: "inherit",
  });
  if (result.error?.code === "ENOENT") {
    fail("the `zip` command was not found. Install zip and try again.");
  }
  if (result.error !== undefined || result.status !== 0) {
    fail(`zip failed for dist/${target} (exit status ${result.status ?? "unknown"}).`);
  }
  console.log(`pack: wrote ${relative(EXTENSION_DIR, archive)}`);
}
