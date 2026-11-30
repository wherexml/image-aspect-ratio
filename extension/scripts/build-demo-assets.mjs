// Generates the flat-colour, crisp-geometric PNG fixtures used by demo/fixture.html.
// Zero dependencies: RGBA PNGs are encoded with node:zlib, the same approach as build-icons.mjs.
// The images are plain geometry (no photographs, no text rendering, no external art), so they are
// safe to serve from a strict `img-src 'self'` page and make each fixture item visually distinct.
//
// Usage: node scripts/build-demo-assets.mjs   (or: npm run demo:assets)

import { Buffer } from "node:buffer";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";

const EXTENSION_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ASSETS_DIR = join(EXTENSION_DIR, "demo", "assets");
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const BORDER = 8;
const GRID = 100;

/**
 * Each output pairs a size with a three-colour palette so the fixture items are easy to tell
 * apart. Sizes match the fixture: 1600x900 heroes, an 800x450 1x source, a 1082x1350 portrait,
 * image-set pairs, and a 1200x630 link-preview image.
 */
const OUTPUTS = [
  { file: "hero-1600x900.png", w: 1600, h: 900, bg: "#0E3A53", grid: "#15536F", accent: "#D96A1B" },
  { file: "img-800x450.png", w: 800, h: 450, bg: "#3A2A5A", grid: "#52407D", accent: "#E6B54A" },
  { file: "img-1600x900.png", w: 1600, h: 900, bg: "#2A1F47", grid: "#3E2F68", accent: "#E6B54A" },
  {
    file: "portrait-1082x1350.png",
    w: 1082,
    h: 1350,
    bg: "#123A2B",
    grid: "#1C5641",
    accent: "#D96A1B",
  },
  { file: "set-800x450.png", w: 800, h: 450, bg: "#12303A", grid: "#1C4654", accent: "#4AA3C7" },
  { file: "set-1600x900.png", w: 1600, h: 900, bg: "#0C2630", grid: "#153A49", accent: "#4AA3C7" },
  { file: "link-1200x630.png", w: 1200, h: 630, bg: "#3A1220", grid: "#561C30", accent: "#E6B54A" },
];

function hexToRgb(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** Picks the colour for one pixel: border, centred block, grid line, or background. */
function colorAt(x, y, w, h, palette) {
  if (x < BORDER || y < BORDER || x >= w - BORDER || y >= h - BORDER) {
    return palette.accent;
  }
  const insideBlock = x >= w * 0.3 && x < w * 0.7 && y >= h * 0.3 && y < h * 0.7;
  if (insideBlock) {
    return palette.accent;
  }
  if (x % GRID < 2 || y % GRID < 2) {
    return palette.grid;
  }
  return palette.bg;
}

/** Returns straight RGBA bytes, row-major, w x h pixels, fully opaque. */
function rasterize(w, h, palette) {
  const pixels = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const [r, g, b] = colorAt(x, y, w, h, palette);
      const index = (y * w + x) * 4;
      pixels[index] = r;
      pixels[index + 1] = g;
      pixels[index + 2] = b;
      pixels[index + 3] = 255;
    }
  }
  return pixels;
}

function pngChunk(type, data) {
  const typeBytes = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])) >>> 0, 0);
  return Buffer.concat([length, typeBytes, data, checksum]);
}

/** Encodes RGBA pixels as an 8-bit colour type 6 PNG with filter type 0 rows. */
function encodePng(w, h, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(w, 0);
  header.writeUInt32BE(h, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // colour type: RGBA
  header[10] = 0; // compression
  header[11] = 0; // filter method
  header[12] = 0; // no interlace

  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let row = 0; row < h; row += 1) {
    raw[row * (stride + 1)] = 0;
    pixels.copy(raw, row * (stride + 1) + 1, row * stride, (row + 1) * stride);
  }

  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function main() {
  mkdirSync(ASSETS_DIR, { recursive: true });
  for (const output of OUTPUTS) {
    const palette = {
      bg: hexToRgb(output.bg),
      grid: hexToRgb(output.grid),
      accent: hexToRgb(output.accent),
    };
    const png = encodePng(output.w, output.h, rasterize(output.w, output.h, palette));
    writeFileSync(join(ASSETS_DIR, output.file), png);
    console.log(`demo: wrote demo/assets/${output.file} (${output.w}x${output.h})`);
  }
}

main();
