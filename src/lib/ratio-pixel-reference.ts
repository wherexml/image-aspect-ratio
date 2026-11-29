// Exact pixel-dimension reference for /what-is-aspect-ratio. Every size is checked with BigInt ratio math.
import { frac, simplifyRatio } from "./ratio";

export type PixelDimension = { width: number; height: number; label: string };

export type RatioPixelRow = {
  id: string;
  ratio: string;
  rw: number;
  rh: number;
  exactSimplified: string;
  sizes: readonly [PixelDimension, PixelDimension, PixelDimension];
  note: string;
};

type RowInput = {
  ratio: string;
  rw: number;
  rh: number;
  sizes: readonly [[number, number], [number, number], [number, number]];
  note: string;
};

/** Exact simplified "a:b" string for positive integer width and height. */
export function simplifiedRatioLabel(width: number, height: number): string {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) {
    throw new RangeError(`Invalid dimensions: ${width} × ${height}`);
  }
  const [a, b] = simplifyRatio(frac(BigInt(width)), frac(BigInt(height)));
  return `${a}:${b}`;
}

/** Builds a row and throws RangeError if the display label, size ratios, or ascending order are invalid. */
export function buildRatioPixelRow(input: RowInput): RatioPixelRow {
  const exactSimplified = simplifiedRatioLabel(input.rw, input.rh);
  if (input.ratio !== `${input.rw}:${input.rh}`) {
    throw new RangeError(`Display ratio "${input.ratio}" must match "${input.rw}:${input.rh}"`);
  }
  const toDimension = ([width, height]: readonly [number, number]): PixelDimension => {
    const actual = simplifiedRatioLabel(width, height);
    if (actual !== exactSimplified) {
      throw new RangeError(`${width} × ${height} is ${actual}, not ${input.ratio} (${exactSimplified})`);
    }
    return { width, height, label: `${width} × ${height}` };
  };
  const [small, standard, high] = input.sizes;
  const dims: readonly [PixelDimension, PixelDimension, PixelDimension] = [
    toDimension(small),
    toDimension(standard),
    toDimension(high),
  ];
  if (!(dims[0].width < dims[1].width && dims[1].width < dims[2].width)) {
    throw new RangeError(`Sizes in ${input.ratio} must have strictly increasing widths`);
  }
  return {
    id: `ratio-${input.rw}-${input.rh}`,
    ratio: input.ratio,
    rw: input.rw,
    rh: input.rh,
    exactSimplified,
    sizes: dims,
    note: input.note,
  };
}

const ROWS: readonly RowInput[] = [
  { ratio: "1:1", rw: 1, rh: 1, sizes: [[512, 512], [1080, 1080], [2048, 2048]], note: "Avatars, icons & square posts" },
  { ratio: "4:5", rw: 4, rh: 5, sizes: [[960, 1200], [1080, 1350], [1440, 1800]], note: "Portrait social feeds & 8 × 10 prints" },
  { ratio: "3:4", rw: 3, rh: 4, sizes: [[1080, 1440], [1086, 1448], [1500, 2000]], note: "Profile grids & portrait tablets" },
  { ratio: "2:3", rw: 2, rh: 3, sizes: [[800, 1200], [1000, 1500], [2000, 3000]], note: "Vertical DSLR photos & 4 × 6 prints" },
  { ratio: "4:3", rw: 4, rh: 3, sizes: [[1024, 768], [1600, 1200], [2048, 1536]], note: "Slides, tablets & classic displays" },
  { ratio: "5:4", rw: 5, rh: 4, sizes: [[1280, 1024], [1500, 1200], [2500, 2000]], note: "SXGA monitors & 10 × 8 landscape prints" },
  { ratio: "3:2", rw: 3, rh: 2, sizes: [[1200, 800], [1500, 1000], [3000, 2000]], note: "35 mm / DSLR landscape & 6 × 4 prints" },
  { ratio: "16:9", rw: 16, rh: 9, sizes: [[1280, 720], [1920, 1080], [3840, 2160]], note: "HD, Full HD & 4K widescreen video" },
  { ratio: "9:16", rw: 9, rh: 16, sizes: [[720, 1280], [1080, 1920], [2160, 3840]], note: "Stories, Reels, TikTok & Shorts" },
  { ratio: "21:9", rw: 21, rh: 9, sizes: [[1680, 720], [2520, 1080], [3360, 1440]], note: "Strict 21:9 (7:3); 3440 × 1440 is 43:18" },
];

export const RATIO_PIXEL_REFERENCE: readonly RatioPixelRow[] = ROWS.map(buildRatioPixelRow);

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

/** Formats "YYYY-MM-DD" as "Month D, YYYY" without Date or locale APIs, so SSR and client output match. */
export function formatIsoDateLong(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) throw new RangeError(`Expected YYYY-MM-DD, got "${isoDate}"`);
  const [, yearText = "", monthText = "", dayText = ""] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const monthName = MONTHS[month - 1];
  if (monthName === undefined) throw new RangeError(`Invalid month in "${isoDate}"`);
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
  if (day < 1 || day > daysInMonth) throw new RangeError(`Invalid day in "${isoDate}"`);
  return `${monthName} ${day}, ${yearText}`;
}
