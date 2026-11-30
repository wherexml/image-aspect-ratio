// Rasterises the public/favicon.svg mark into the extension icon PNGs.
// Zero dependencies: 8x8 supersampling per output pixel, RGBA PNGs encoded with node:zlib.
// Outputs are committed; scripts/build.mjs only copies them.
//
// Usage: node scripts/build-icons.mjs   (or: npm run icons)

import { Buffer } from "node:buffer";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";

/**
 * Favicon geometry on its 48-unit grid, listed in paint order. tests/manifest.test.ts asserts
 * that these values still match public/favicon.svg, so a favicon change forces regeneration.
 */
export const GEOMETRY = {
  grid: 48,
  // <rect width="48" height="48" rx="24" fill="#FFFFFF"/> is a circle.
  circle: { cx: 24, cy: 24, r: 24, fill: "#FFFFFF" },
  // Even-odd path: rounded outer rect minus a square-cornered inner rect.
  frame: {
    outer: { x: 3, y: 12, w: 42, h: 24, r: 3 },
    inner: { x: 6, y: 15, w: 36, h: 18 },
    fill: "#101B2A",
  },
  // <rect x="15" y="6" width="18" height="36" rx="3" fill="#D96A1B"/>
  brand: { x: 15, y: 6, w: 18, h: 36, r: 3, fill: "#D96A1B" },
};

/** Samples per axis for each output pixel. */
export const SUPERSAMPLE = 8;

/**
 * size: canvas edge in px. art: edge of the drawn mark in px, centred on the canvas.
 * 128 px draws the art at 96 px with 16 px transparent padding (Chrome Web Store guidance).
 */
export const OUTPUTS = [
  { file: "assets/icons/icon-16.png", size: 16, art: 16 },
  { file: "assets/icons/icon-32.png", size: 32, art: 32 },
  { file: "assets/icons/icon-48.png", size: 48, art: 48 },
  { file: "assets/icons/icon-128.png", size: 128, art: 96 },
  { file: "assets/store/icon-300.png", size: 300, art: 300 },
];

const EXTENSION_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function hexToRgb(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function inRect(x, y, rect) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function inRoundedRect(x, y, rect) {
  if (!inRect(x, y, rect)) {
    return false;
  }
  const dx = Math.max(rect.x + rect.r - x, 0, x - (rect.x + rect.w - rect.r));
  const dy = Math.max(rect.y + rect.r - y, 0, y - (rect.y + rect.h - rect.r));
  return dx * dx + dy * dy <= rect.r * rect.r;
}

function inCircle(x, y, circle) {
  const dx = x - circle.cx;
  const dy = y - circle.cy;
  return dx * dx + dy * dy <= circle.r * circle.r;
}

// Paint order: circle, frame, brand. Every shape is opaque, so the topmost hit wins.
const LAYERS = [
  { rgb: hexToRgb(GEOMETRY.circle.fill), hit: (x, y) => inCircle(x, y, GEOMETRY.circle) },
  {
    rgb: hexToRgb(GEOMETRY.frame.fill),
    hit: (x, y) => inRoundedRect(x, y, GEOMETRY.frame.outer) && !inRect(x, y, GEOMETRY.frame.inner),
  },
  { rgb: hexToRgb(GEOMETRY.brand.fill), hit: (x, y) => inRoundedRect(x, y, GEOMETRY.brand) },
];

function sampleColor(x, y) {
  for (let index = LAYERS.length - 1; index >= 0; index -= 1) {
    const layer = LAYERS[index];
    if (layer.hit(x, y)) {
      return layer.rgb;
    }
  }
  return null;
}

/** Returns straight (non-premultiplied) RGBA bytes, row-major, size x size pixels. */
export function rasterize(size, art) {
  const offset = (size - art) / 2;
  const scale = art / GEOMETRY.grid;
  const samples = SUPERSAMPLE * SUPERSAMPLE;
  const pixels = Buffer.alloc(size * size * 4);

  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let red = 0;
      let green = 0;
      let blue = 0;
      let covered = 0;
      for (let sy = 0; sy < SUPERSAMPLE; sy += 1) {
        const y = (py - offset + (sy + 0.5) / SUPERSAMPLE) / scale;
        for (let sx = 0; sx < SUPERSAMPLE; sx += 1) {
          const x = (px - offset + (sx + 0.5) / SUPERSAMPLE) / scale;
          const rgb = sampleColor(x, y);
          if (rgb !== null) {
            red += rgb[0];
            green += rgb[1];
            blue += rgb[2];
            covered += 1;
          }
        }
      }
      if (covered > 0) {
        const index = (py * size + px) * 4;
        pixels[index] = Math.round(red / covered);
        pixels[index + 1] = Math.round(green / covered);
        pixels[index + 2] = Math.round(blue / covered);
        pixels[index + 3] = Math.round((covered / samples) * 255);
      }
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

/** Encodes square RGBA pixels as an 8-bit colour type 6 PNG with filter type 0 rows. */
export function encodePng(size, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // colour type: RGBA
  header[10] = 0; // compression
  header[11] = 0; // filter method
  header[12] = 0; // no interlace

  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let row = 0; row < size; row += 1) {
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
  for (const output of OUTPUTS) {
    const target = join(EXTENSION_DIR, output.file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, encodePng(output.size, rasterize(output.size, output.art)));
    console.log(`icons: wrote ${output.file} (${output.size}x${output.size})`);
  }
}

// Run only when executed directly, so tests can import GEOMETRY without writing files.
const invokedDirectly =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  main();
}
