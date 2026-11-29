export type SafeZonePlatformId = "universal" | "tiktok" | "reels" | "shorts";

export type PlatformSpec = {
  id: SafeZonePlatformId;
  label: string;
  shortLabel: string;
  headerText: string;
  topPx: number;
  bottomPx: number;
  leftPx: number;
  rightPx: number;
  note: string;
};

export const SAFE_ZONE_SPECS: Record<SafeZonePlatformId, PlatformSpec> = {
  universal: {
    id: "universal",
    label: "Universal (TikTok + Reels + Shorts)",
    shortLabel: "All 3 Safe",
    headerText: "Following  |  For You",
    topPx: 250,
    bottomPx: 650,
    leftPx: 120,
    rightPx: 168,
    note: "Combined safe box (792 × 1020 px) — text placed inside the green box stays unblocked on TikTok, Reels, and Shorts.",
  },
  tiktok: {
    id: "tiktok",
    label: "TikTok (9:16)",
    shortLabel: "TikTok",
    headerText: "LIVE   Following  |  For You",
    topPx: 180,
    bottomPx: 560,
    leftPx: 64,
    rightPx: 168,
    note: "Avoids TikTok’s top For You tabs, right-side Avatar / Like / Bookmark buttons, and bottom caption + music ticker.",
  },
  reels: {
    id: "reels",
    label: "Instagram Reels (9:16)",
    shortLabel: "Reels",
    headerText: "Reels",
    topPx: 220,
    bottomPx: 640,
    leftPx: 60,
    rightPx: 132,
    note: "Avoids Instagram’s top Reels header, right Like / Comment / Share column, and bottom creator handle + audio pill.",
  },
  shorts: {
    id: "shorts",
    label: "YouTube Shorts (9:16)",
    shortLabel: "Shorts",
    headerText: "Shorts",
    topPx: 192,
    bottomPx: 540,
    leftPx: 60,
    rightPx: 156,
    note: "Avoids YouTube’s top Search bar, right Thumbs / Comment / Remix column, and bottom Subscribe + title bar.",
  },
};
