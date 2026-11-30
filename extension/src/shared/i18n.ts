// Multi-language dictionary and locale resolution for the extension UI (popup, in-page card,
// picker HUD, context menus and failure notices). Pure data + helpers; no DOM manipulation.

import { browserUiLanguage, localStore } from "./platform";
import {
  STORAGE_KEYS,
  type FitDirection,
  type FitMode,
  type FitState,
  type LaunchFailReason,
  type Locale,
  type LocalePref,
  type MediaKind,
  type Orientation,
} from "./types";

export const SUPPORTED_LOCALES: readonly Locale[] = [
  "en",
  "zh-CN",
  "zh-TW",
  "ja",
  "ko",
  "es",
  "fr",
  "de",
] as const;

export const LOCALE_ENDONYMS: Readonly<Record<Locale, string>> = {
  en: "English",
  "zh-CN": "简体中文",
  "zh-TW": "繁體中文",
  ja: "日本語",
  ko: "한국어",
  es: "Español",
  fr: "Français",
  de: "Deutsch",
};

export interface Messages {
  appTitle: string;
  languageLabel: string;
  autoLanguage: string;
  tabInspect: string;
  tabCalculator: string;
  viewsLabel: string;
  cardAriaLabel: string;
  closeLabel: string;
  menuCheck: string;
  menuPick: string;
  actionTitleDefault: string;
  actionTitleRestricted: string;
  actionTitleFailed: string;
  noticeRestricted: string;
  noticeNoTab: string;
  noticeError: string;
  noticeFrameBlocked: string;
  kinds: Record<MediaKind, string>;
  orientations: Record<Orientation, string>;
  labelOriginal: string;
  labelRendered: string;
  labelStandard: string;
  labelCopy: string;
  labelWebWithImage: string;
  labelWebTools: string;
  pickButton: string;
  pickAnother: string;
  useInCalculator: string;
  useLastInspected: string;
  howToTitle: string;
  howToStep1: string;
  howToStep2: string;
  howToStep3: string;
  hudHover: string;
  hudIframe: string;
  hudRenderedShort: string;
  hudViewBoxShort: string;
  measuringFileSize: string;
  imageNotLoaded: string;
  videoSizeUnavailable: string;
  backgroundCssBoxOnly: string;
  naturalSizeUnavailable: string;
  viewBoxUnits: string;
  noteCurrentStream: string;
  noteViewBoxNotPixels: string;
  noteDensityCorrected: string;
  noteServedAt: (dpr: string) => string;
  noteImageSetEstimate: string;
  renderedCssOnly: (dims: string) => string;
  renderedWithDpr: (cssDims: string, devDims: string, dpr: string) => string;
  matchExact: (label: string) => string;
  matchNearCrop: (label: string, dims: string) => string;
  matchNearPad: (label: string, dims: string) => string;
  linkPreviewHint: string;
  platformHints: Readonly<Record<string, string>>;
  fitCustomBg: string;
  fitUnknown: string;
  fitExact: string;
  fitExactNear: string;
  fitStretchedTaller: (pct: string) => string;
  fitStretchedWider: (pct: string) => string;
  fitCroppedBox: string;
  fitCroppedCover: (prop: string, visiblePct: string, trim: string) => string;
  fitTrimSides: string;
  fitTrimTopBottom: string;
  fitLetterboxed: (prop: string, bars: string) => string;
  fitBarsLeftRight: string;
  fitBarsTopBottom: string;
  fitUnscaled: string;
  duplicatesNote: (count: number) => string;
  copySizeLabel: (dims: string) => string;
  copyRatioLabel: (ratio: string) => string;
  copyCssLabel: string;
  copySummaryLabel: string;
  copied: string;
  copyFailed: string;
  actionChangeRatioWithImage: string;
  actionChangeRatio: string;
  actionCropNearWithImage: (label: string) => string;
  actionCropNear: (label: string) => string;
  actionPadNearWithImage: (label: string) => string;
  actionPadNear: (label: string) => string;
  actionSafeZoneWithImage: string;
  actionSafeZoneFrame: string;
  actionSafeZone: string;
  actionMakeSquareWithImage: string;
  actionMakeSquare: string;
  actionVideoGuide: string;
  actionCalcWithSize: string;
  actionCalc: string;
  actionOpening: string;
  actionOpenedFallback: string;
  footerCalculator: string;
  footerPrivacy: string;
  calcOriginalSize: string;
  calcWidth: string;
  calcHeight: string;
  calcSwapAria: string;
  calcTargetRatio: string;
  calcSameRatio: string;
  calcNewSize: string;
  calcSetWidth: string;
  calcSetHeight: string;
  calcResultInteger: (side: string, value: string) => string;
  calcResultRounded: (side: string, rounded: string, exact: string) => string;
  errRequired: string;
  errNumber: string;
  errPositive: string;
  errMaxDecimals: string;
  errGreaterThanZero: string;
  errMaxValue: string;
}

const EN: Messages = {
  appTitle: "Aspect Ratio",
  languageLabel: "Language",
  autoLanguage: "Auto (Browser)",
  tabInspect: "Inspect",
  tabCalculator: "Calculator",
  viewsLabel: "Views",
  cardAriaLabel: "Aspect ratio details",
  closeLabel: "Close",
  menuCheck: "Check aspect ratio",
  menuPick: "Pick media to check aspect ratio",
  actionTitleDefault: "Check aspect ratio",
  actionTitleRestricted: "This page can't be inspected",
  actionTitleFailed: "The inspector couldn't start on this page",
  noticeRestricted: "This page can't be inspected. Open a regular web page and try again.",
  noticeNoTab: "There is no active tab to inspect.",
  noticeError: "The inspector couldn't start on this page. Reload the page and try again.",
  noticeFrameBlocked: "That embedded frame can't be inspected. Pick media on this page instead.",
  kinds: {
    image: "Image",
    video: "Video",
    canvas: "Canvas",
    svg: "SVG",
    background: "Background",
  },
  orientations: {
    Landscape: "Landscape",
    Portrait: "Portrait",
    Square: "Square",
  },
  labelOriginal: "Original",
  labelRendered: "On page",
  labelStandard: "Standard",
  labelCopy: "Click to copy",
  labelWebWithImage: "Edit on web (sends this image)",
  labelWebTools: "Web tools",
  pickButton: "Pick media on this page",
  pickAnother: "Pick another",
  useInCalculator: "Use in calculator",
  useLastInspected: "Use last inspected",
  howToTitle: "How to use",
  howToStep1:
    "Click the button above (or press the shortcut), then click any image or video on the page.",
  howToStep2: "Or right-click any image or video and choose Check aspect ratio.",
  howToStep3:
    "Copy pixels/CSS in one click, or open web tools with the image loaded automatically.",
  hudHover: "Hover an image or video · Click to inspect · Esc to exit",
  hudIframe: "Embedded frame — right-click inside it instead",
  hudRenderedShort: "on page",
  hudViewBoxShort: "viewBox",
  measuringFileSize: "Measuring file size…",
  imageNotLoaded: "Image not loaded",
  videoSizeUnavailable: "Video size not available yet",
  backgroundCssBoxOnly: "CSS box only",
  naturalSizeUnavailable: "Natural size unavailable",
  viewBoxUnits: "viewBox units",
  noteCurrentStream: "Current stream",
  noteViewBoxNotPixels: "viewBox units, not pixels",
  noteDensityCorrected: "density-corrected",
  noteServedAt: (dpr) => `served at ${dpr}x`,
  noteImageSetEstimate: "image-set() estimate",
  renderedCssOnly: (dims) => `${dims} CSS px`,
  renderedWithDpr: (cssDims, devDims, dpr) => `${cssDims} px (${devDims} @${dpr}x)`,
  matchExact: (label) => `Exact ${label}`,
  matchNearCrop: (label, dims) => `Near ${label} · Crop to ${dims} px`,
  matchNearPad: (label, dims) => `Near ${label} · Pad to ${dims} px`,
  linkPreviewHint: "About 1.91:1 · link preview size",
  platformHints: {
    "16:9": "YouTube, HD video",
    "9:16": "Reels, TikTok, Shorts, Stories",
    "4:5": "Instagram portrait",
    "1:1": "Square post",
    "3:4": "Portrait photo",
    "4:3": "Classic photo, tablet",
    "3:2": "Camera photo",
    "2:3": "Portrait print",
    "21:9": "Ultrawide",
    "32:9": "Ultrawide",
    "16:10": "Laptop display",
    "2:1": "Wide banner",
  },
  fitCustomBg: "Custom background size",
  fitUnknown: "Display fit can't be measured",
  fitExact: "Normal display · not distorted",
  fitExactNear: "Normal display (within 2%)",
  fitStretchedTaller: (pct) => `Distorted: stretched ${pct}% taller`,
  fitStretchedWider: (pct) => `Distorted: stretched ${pct}% wider`,
  fitCroppedBox: "Shown at natural size · clipped by box",
  fitCroppedCover: (prop, visiblePct, trim) =>
    `Cropped (${prop}: cover) · ${visiblePct}% visible · ${trim}`,
  fitTrimSides: "sides trimmed",
  fitTrimTopBottom: "top & bottom trimmed",
  fitLetterboxed: (prop, bars) => `Letterboxed (${prop}: contain) · ${bars}`,
  fitBarsLeftRight: "bars left & right",
  fitBarsTopBottom: "bars top & bottom",
  fitUnscaled: "Shown at natural size · not scaled",
  duplicatesNote: (count) => `Same image appears ${count} times on this page`,
  copySizeLabel: (dims) => `Size ${dims}`,
  copyRatioLabel: (ratio) => `Ratio ${ratio}`,
  copyCssLabel: "CSS rule",
  copySummaryLabel: "Summary",
  copied: "Copied",
  copyFailed: "Copy failed",
  actionChangeRatioWithImage: "Change ratio / Crop & Pad (with image)",
  actionChangeRatio: "Change aspect ratio on web",
  actionCropNearWithImage: (label) => `Crop to ${label} (with image)`,
  actionCropNear: (label) => `Crop to ${label} on web`,
  actionPadNearWithImage: (label) => `Pad to ${label} (with image)`,
  actionPadNear: (label) => `Pad to ${label} on web`,
  actionSafeZoneWithImage: "Check 9:16 safe zones (with image)",
  actionSafeZoneFrame: "Check 9:16 safe zones (current frame)",
  actionSafeZone: "Check 9:16 safe zones on web",
  actionMakeSquareWithImage: "Make square 1:1 (with image)",
  actionMakeSquare: "Make image square (1:1)",
  actionVideoGuide: "Video aspect ratio guide",
  actionCalcWithSize: "Open calculator (with this size)",
  actionCalc: "Open full calculator",
  actionOpening: "Opening with image…",
  actionOpenedFallback: "Opened tool (site blocked image read)",
  footerCalculator: "Full calculator",
  footerPrivacy: "Privacy",
  calcOriginalSize: "Original size",
  calcWidth: "Width",
  calcHeight: "Height",
  calcSwapAria: "Swap width and height",
  calcTargetRatio: "Target ratio",
  calcSameRatio: "Same",
  calcNewSize: "New size",
  calcSetWidth: "Set width",
  calcSetHeight: "Set height",
  calcResultInteger: (side, value) => `${side}: ${value} px`,
  calcResultRounded: (side, rounded, exact) => `${side}: ${rounded} px (exact ${exact})`,
  errRequired: "Required",
  errNumber: "Enter a number",
  errPositive: "Must be positive",
  errMaxDecimals: "Max 6 decimals",
  errGreaterThanZero: "Must be greater than 0",
  errMaxValue: "Max 1,000,000",
};

const ZH_CN: Messages = {
  appTitle: "宽高比检测",
  languageLabel: "界面语言",
  autoLanguage: "自动（跟随浏览器）",
  tabInspect: "检查页面",
  tabCalculator: "比例计算器",
  viewsLabel: "功能切换",
  cardAriaLabel: "宽高比检测详情",
  closeLabel: "关闭",
  menuCheck: "检查图片/视频宽高比",
  menuPick: "选择页面图片/视频检查宽高比",
  actionTitleDefault: "检查宽高比",
  actionTitleRestricted: "当前页面不支持检测",
  actionTitleFailed: "无法在当前页面启动检测器",
  noticeRestricted: "当前页面受浏览器限制，无法检测。请切换到普通网页后再试。",
  noticeNoTab: "当前没有可检测的活动标签页。",
  noticeError: "无法在当前页面启动检测器，请刷新网页后再试。",
  noticeFrameBlocked: "该内嵌框架受跨域限制，请直接在页面上选取媒体。",
  kinds: {
    image: "图片",
    video: "视频",
    canvas: "画布",
    svg: "SVG 矢量",
    background: "背景图",
  },
  orientations: {
    Landscape: "横图",
    Portrait: "竖图",
    Square: "正方形",
  },
  labelOriginal: "原图尺寸",
  labelRendered: "页面显示",
  labelStandard: "比例参考",
  labelCopy: "点击复制",
  labelWebWithImage: "网页工具（自动带入此图）",
  labelWebTools: "网页工具",
  pickButton: "选取页面图片或视频",
  pickAnother: "重新选取",
  useInCalculator: "填入计算器换算",
  useLastInspected: "填入上次检测的尺寸",
  howToTitle: "使用方式",
  howToStep1: "点上方按钮（或按快捷键），鼠标移到网页任意图片/视频上点击即可查看真实尺寸与比例。",
  howToStep2: "也可以直接在图片或视频上「右键 → 检查图片/视频宽高比」。",
  howToStep3: "支持一键复制像素与 CSS，或直接把图片带到网页端裁剪、补边、改比例。",
  hudHover: "移动鼠标到图片或视频上 · 单击查看 · Esc 退出",
  hudIframe: "内嵌框架：请直接在其内部右键检测",
  hudRenderedShort: "页面显示",
  hudViewBoxShort: "viewBox",
  measuringFileSize: "正在读取原图尺寸…",
  imageNotLoaded: "图片尚未加载完成",
  videoSizeUnavailable: "暂未获取到视频尺寸",
  backgroundCssBoxOnly: "仅检测到 CSS 盒子尺寸",
  naturalSizeUnavailable: "无法获取原图尺寸",
  viewBoxUnits: "viewBox 坐标单位",
  noteCurrentStream: "当前视频流分辨率",
  noteViewBoxNotPixels: "矢量坐标系单位，非像素",
  noteDensityCorrected: "已按像素密度换算",
  noteServedAt: (dpr) => `按 ${dpr}x 倍图加载`,
  noteImageSetEstimate: "image-set() 推测值",
  renderedCssOnly: (dims) => `${dims} CSS px`,
  renderedWithDpr: (cssDims, devDims, dpr) => `${cssDims} px（${dpr}x 屏：${devDims}）`,
  matchExact: (label) => `标准 ${label}`,
  matchNearCrop: (label, dims) => `接近 ${label}（可裁剪为 ${dims} px）`,
  matchNearPad: (label, dims) => `接近 ${label}（可补边为 ${dims} px）`,
  linkPreviewHint: "约 1.91:1 · 链接分享封面比例",
  platformHints: {
    "16:9": "YouTube、高清横屏视频",
    "9:16": "抖音、Reels、Shorts 竖屏视频",
    "4:5": "Instagram 竖版信息流",
    "1:1": "正方形贴文 / 头像",
    "3:4": "小红书 / 竖版照片",
    "4:3": "经典照片、平板屏幕",
    "3:2": "相机标准照片",
    "2:3": "竖版印刷 / 海报",
    "21:9": "超宽带鱼屏 / 电影宽银幕",
    "32:9": "超宽双屏",
    "16:10": "笔记本电脑屏幕",
    "2:1": "超宽横幅 Banner",
  },
  fitCustomBg: "自定义 CSS 背景尺寸",
  fitUnknown: "无法判断是否变形",
  fitExact: "显示正常，比例未变形",
  fitExactNear: "显示正常（误差在 2% 以内）",
  fitStretchedTaller: (pct) => `画面已变形：纵向被拉长 ${pct}%`,
  fitStretchedWider: (pct) => `画面已变形：横向被拉宽 ${pct}%`,
  fitCroppedBox: "按原尺寸显示，超出容器部分被裁切",
  fitCroppedCover: (prop, visiblePct, trim) =>
    `画面被裁切（${prop}: cover）：仅显示 ${visiblePct}%，${trim}`,
  fitTrimSides: "左右两侧被裁",
  fitTrimTopBottom: "上下边缘被裁",
  fitLetterboxed: (prop, bars) => `画面留白（${prop}: contain）：${bars}`,
  fitBarsLeftRight: "左右留边",
  fitBarsTopBottom: "上下留边",
  fitUnscaled: "按原图大小显示，未缩放",
  duplicatesNote: (count) => `此页面共出现 ${count} 次相同图片`,
  copySizeLabel: (dims) => `尺寸 ${dims}`,
  copyRatioLabel: (ratio) => `比例 ${ratio}`,
  copyCssLabel: "CSS 代码",
  copySummaryLabel: "完整摘要",
  copied: "已复制",
  copyFailed: "复制失败",
  actionChangeRatioWithImage: "带图修改比例 / 裁剪补边",
  actionChangeRatio: "前往修改图片比例 / 裁剪补边",
  actionCropNearWithImage: (label) => `带图裁剪为 ${label}`,
  actionCropNear: (label) => `前往裁剪为 ${label}`,
  actionPadNearWithImage: (label) => `带图补边为 ${label}`,
  actionPadNear: (label) => `前往补边为 ${label}`,
  actionSafeZoneWithImage: "带图检查 9:16 社交安全区",
  actionSafeZoneFrame: "截当前帧检查 9:16 安全区",
  actionSafeZone: "前往检查 9:16 社交安全区",
  actionMakeSquareWithImage: "带图做成正方形 (1:1)",
  actionMakeSquare: "前往做成正方形 (1:1)",
  actionVideoGuide: "查看视频宽高比指南",
  actionCalcWithSize: "带此尺寸打开网页计算器",
  actionCalc: "打开网页完整计算器",
  actionOpening: "正在带图打开…",
  actionOpenedFallback: "已打开工具（原站限制读取图片）",
  footerCalculator: "网页完整计算器",
  footerPrivacy: "隐私说明",
  calcOriginalSize: "原始尺寸",
  calcWidth: "宽度",
  calcHeight: "高度",
  calcSwapAria: "互换宽高",
  calcTargetRatio: "目标比例",
  calcSameRatio: "保持原比例",
  calcNewSize: "按比例换算新尺寸",
  calcSetWidth: "指定新宽度",
  calcSetHeight: "指定新高度",
  calcResultInteger: (side, value) => `${side}：${value} px`,
  calcResultRounded: (side, rounded, exact) => `${side}：${rounded} px（精确值 ${exact}）`,
  errRequired: "请输入数值",
  errNumber: "请输入有效数字",
  errPositive: "必须为正数",
  errMaxDecimals: "最多保留 6 位小数",
  errGreaterThanZero: "必须大于 0",
  errMaxValue: "最大不超过 1,000,000",
};

const ZH_TW: Messages = {
  appTitle: "長寬比檢測",
  languageLabel: "介面語言",
  autoLanguage: "自動（跟隨瀏覽器）",
  tabInspect: "檢查頁面",
  tabCalculator: "比例計算機",
  viewsLabel: "功能切換",
  cardAriaLabel: "長寬比檢測詳情",
  closeLabel: "關閉",
  menuCheck: "檢查圖片／影片長寬比",
  menuPick: "選取頁面圖片／影片檢查長寬比",
  actionTitleDefault: "檢查長寬比",
  actionTitleRestricted: "此頁面不支援檢測",
  actionTitleFailed: "無法在此頁面啟動檢測器",
  noticeRestricted: "此頁面受瀏覽器限制無法檢測，請切換至一般網頁再試。",
  noticeNoTab: "目前沒有可檢測的活動分頁。",
  noticeError: "無法在此頁面啟動檢測器，請重新整理網頁後再試。",
  noticeFrameBlocked: "此內嵌框架受跨網域限制，請直接選取頁面上的媒體。",
  kinds: {
    image: "圖片",
    video: "影片",
    canvas: "畫布",
    svg: "SVG 向量",
    background: "背景圖",
  },
  orientations: {
    Landscape: "橫圖",
    Portrait: "直圖",
    Square: "正方形",
  },
  labelOriginal: "原圖尺寸",
  labelRendered: "頁面顯示",
  labelStandard: "比例參考",
  labelCopy: "點擊複製",
  labelWebWithImage: "網頁工具（自動帶入此圖）",
  labelWebTools: "網頁工具",
  pickButton: "選取頁面圖片或影片",
  pickAnother: "重新選取",
  useInCalculator: "填入計算機換算",
  useLastInspected: "填入上次檢測尺寸",
  howToTitle: "使用方式",
  howToStep1: "點擊上方按鈕（或按快速鍵），將滑鼠移到網頁任一圖片或影片上點擊即可查看。",
  howToStep2: "也可直接在圖片或影片上「右鍵 → 檢查圖片／影片長寬比」。",
  howToStep3: "支援一鍵複製像素與 CSS，或直接把圖片帶至網頁工具裁切、補邊、改比例。",
  hudHover: "移動滑鼠至圖片或影片 · 點擊檢視 · Esc 結束",
  hudIframe: "內嵌框架：請直接在其內部按右鍵檢測",
  hudRenderedShort: "頁面顯示",
  hudViewBoxShort: "viewBox",
  measuringFileSize: "正在讀取原圖尺寸…",
  imageNotLoaded: "圖片尚未載入完成",
  videoSizeUnavailable: "尚未取得影片尺寸",
  backgroundCssBoxOnly: "僅偵測到 CSS 區塊尺寸",
  naturalSizeUnavailable: "無法取得原圖尺寸",
  viewBoxUnits: "viewBox 座標單位",
  noteCurrentStream: "目前串流解析度",
  noteViewBoxNotPixels: "向量座標單位，非像素",
  noteDensityCorrected: "已依像素密度換算",
  noteServedAt: (dpr) => `以 ${dpr}x 倍圖載入`,
  noteImageSetEstimate: "image-set() 推測值",
  renderedCssOnly: (dims) => `${dims} CSS px`,
  renderedWithDpr: (cssDims, devDims, dpr) => `${cssDims} px（${dpr}x 螢幕：${devDims}）`,
  matchExact: (label) => `標準 ${label}`,
  matchNearCrop: (label, dims) => `接近 ${label}（可裁切為 ${dims} px）`,
  matchNearPad: (label, dims) => `接近 ${label}（可補邊為 ${dims} px）`,
  linkPreviewHint: "約 1.91:1 · 連結預覽封面比例",
  platformHints: {
    "16:9": "YouTube、高畫質橫式影片",
    "9:16": "Reels、TikTok、Shorts 直式影片",
    "4:5": "Instagram 直式貼文",
    "1:1": "正方形貼文／頭像",
    "3:4": "直式照片",
    "4:3": "經典照片、平板螢幕",
    "3:2": "相機標準照片",
    "2:3": "直式海報／印刷",
    "21:9": "超寬螢幕／電影寬銀幕",
    "32:9": "超寬雙螢幕",
    "16:10": "筆電螢幕",
    "2:1": "寬幅橫幅 Banner",
  },
  fitCustomBg: "自訂 CSS 背景尺寸",
  fitUnknown: "無法判斷是否變形",
  fitExact: "顯示正常，比例未變形",
  fitExactNear: "顯示正常（誤差 2% 內）",
  fitStretchedTaller: (pct) => `畫面已變形：縱向被拉長 ${pct}%`,
  fitStretchedWider: (pct) => `畫面已變形：橫向被拉寬 ${pct}%`,
  fitCroppedBox: "以原尺寸顯示，超出範圍已裁切",
  fitCroppedCover: (prop, visiblePct, trim) =>
    `畫面被裁切（${prop}: cover）：僅顯示 ${visiblePct}%，${trim}`,
  fitTrimSides: "左右兩側被裁",
  fitTrimTopBottom: "上下邊緣被裁",
  fitLetterboxed: (prop, bars) => `畫面留白（${prop}: contain）：${bars}`,
  fitBarsLeftRight: "左右留邊",
  fitBarsTopBottom: "上下留邊",
  fitUnscaled: "以原尺寸顯示，未縮放",
  duplicatesNote: (count) => `此頁面共出現 ${count} 次相同圖片`,
  copySizeLabel: (dims) => `尺寸 ${dims}`,
  copyRatioLabel: (ratio) => `比例 ${ratio}`,
  copyCssLabel: "CSS 語法",
  copySummaryLabel: "完整摘要",
  copied: "已複製",
  copyFailed: "複製失敗",
  actionChangeRatioWithImage: "帶圖修改比例／裁切補邊",
  actionChangeRatio: "前往修改圖片比例",
  actionCropNearWithImage: (label) => `帶圖裁切為 ${label}`,
  actionCropNear: (label) => `前往裁切為 ${label}`,
  actionPadNearWithImage: (label) => `帶圖補邊為 ${label}`,
  actionPadNear: (label) => `前往補邊為 ${label}`,
  actionSafeZoneWithImage: "帶圖檢查 9:16 安全區",
  actionSafeZoneFrame: "擷取目前畫面檢查 9:16 安全區",
  actionSafeZone: "前往檢查 9:16 安全區",
  actionMakeSquareWithImage: "帶圖做成正方形 (1:1)",
  actionMakeSquare: "前往做成正方形 (1:1)",
  actionVideoGuide: "影片長寬比參考指南",
  actionCalcWithSize: "帶此尺寸開啟網頁計算機",
  actionCalc: "開啟網頁完整計算機",
  actionOpening: "正在帶圖開啟…",
  actionOpenedFallback: "已開啟工具（原站限制讀取圖片）",
  footerCalculator: "完整計算機",
  footerPrivacy: "隱私權說明",
  calcOriginalSize: "原始尺寸",
  calcWidth: "寬度",
  calcHeight: "高度",
  calcSwapAria: "互換寬高",
  calcTargetRatio: "目標比例",
  calcSameRatio: "保持原比例",
  calcNewSize: "依比例換算新尺寸",
  calcSetWidth: "指定寬度",
  calcSetHeight: "指定高度",
  calcResultInteger: (side, value) => `${side}：${value} px`,
  calcResultRounded: (side, rounded, exact) => `${side}：${rounded} px（精確值 ${exact}）`,
  errRequired: "請輸入數值",
  errNumber: "請輸入有效數字",
  errPositive: "必須為正數",
  errMaxDecimals: "最多 6 位小數",
  errGreaterThanZero: "必須大於 0",
  errMaxValue: "最大值為 1,000,000",
};

const JA: Messages = {
  appTitle: "アスペクト比",
  languageLabel: "言語",
  autoLanguage: "自動（ブラウザ設定）",
  tabInspect: "ページ検査",
  tabCalculator: "比率計算",
  viewsLabel: "ビュー切替",
  cardAriaLabel: "アスペクト比の詳細",
  closeLabel: "閉じる",
  menuCheck: "アスペクト比を確認",
  menuPick: "ページ上の画像・動画を選択",
  actionTitleDefault: "アスペクト比を確認",
  actionTitleRestricted: "このページは検査できません",
  actionTitleFailed: "このページで検査を開始できませんでした",
  noticeRestricted:
    "このページはブラウザの制限により検査できません。通常のWebページでお試しください。",
  noticeNoTab: "検査できるアクティブなタブがありません。",
  noticeError: "検査を開始できませんでした。ページを再読み込みしてお試しください。",
  noticeFrameBlocked:
    "この埋め込みフレームは検査できません。ページ上のメディアを選択してください。",
  kinds: {
    image: "画像",
    video: "動画",
    canvas: "キャンバス",
    svg: "SVG",
    background: "背景画像",
  },
  orientations: {
    Landscape: "横長",
    Portrait: "縦長",
    Square: "正方形",
  },
  labelOriginal: "元のサイズ",
  labelRendered: "表示サイズ",
  labelStandard: "標準比率",
  labelCopy: "クリックでコピー",
  labelWebWithImage: "Webツールで編集（画像を自動引き継ぎ）",
  labelWebTools: "Webツール",
  pickButton: "ページ上の画像・動画を選択",
  pickAnother: "別のメディアを選択",
  useInCalculator: "計算機に読み込む",
  useLastInspected: "直前の検査結果を入力",
  howToTitle: "使い方",
  howToStep1: "上のボタン（またはショートカット）を押して、ページ内の画像や動画をクリックします。",
  howToStep2: "画像・動画を右クリック →「アスペクト比を確認」でもすぐに測れます。",
  howToStep3: "サイズやCSSを1クリックでコピー、または画像をそのままWebツールへ送って編集できます。",
  hudHover: "画像・動画にカーソルを合わせてクリック · Escで終了",
  hudIframe: "埋め込みフレーム内は右クリックで検査してください",
  hudRenderedShort: "表示",
  hudViewBoxShort: "viewBox",
  measuringFileSize: "元画像のサイズを取得中…",
  imageNotLoaded: "画像が読み込まれていません",
  videoSizeUnavailable: "動画サイズをまだ取得できません",
  backgroundCssBoxOnly: "CSSボックスサイズのみ",
  naturalSizeUnavailable: "元のサイズを取得できません",
  viewBoxUnits: "viewBox 単位",
  noteCurrentStream: "現在のストリーム",
  noteViewBoxNotPixels: "ピクセルではなく viewBox 単位",
  noteDensityCorrected: "解像度密度補正済み",
  noteServedAt: (dpr) => `${dpr}x 配信画像`,
  noteImageSetEstimate: "image-set() 推定値",
  renderedCssOnly: (dims) => `${dims} CSS px`,
  renderedWithDpr: (cssDims, devDims, dpr) => `${cssDims} px (${devDims} @${dpr}x)`,
  matchExact: (label) => `標準 ${label}`,
  matchNearCrop: (label, dims) => `${label} に近い（${dims} px に切り抜き可）`,
  matchNearPad: (label, dims) => `${label} に近い（${dims} px に余白追加可）`,
  linkPreviewHint: "約 1.91:1 · OGP・リンクプレビュー比率",
  platformHints: {
    "16:9": "YouTube、HD横動画",
    "9:16": "Reels、TikTok、Shorts 縦動画",
    "4:5": "Instagram 縦長投稿",
    "1:1": "正方形投稿・アイコン",
    "3:4": "縦長写真",
    "4:3": "標準写真・タブレット",
    "3:2": "一眼カメラ標準",
    "2:3": "縦長印刷・ポスター",
    "21:9": "ウルトラワイド",
    "32:9": "スーパーウルトラワイド",
    "16:10": "ノートPC画面",
    "2:1": "ワイドバナー",
  },
  fitCustomBg: "カスタム背景サイズ",
  fitUnknown: "歪みを判定できません",
  fitExact: "正常表示（歪みなし）",
  fitExactNear: "正常表示（誤差2%以内）",
  fitStretchedTaller: (pct) => `歪み検出：縦に ${pct}% 引き伸ばされています`,
  fitStretchedWider: (pct) => `歪み検出：横に ${pct}% 引き伸ばされています`,
  fitCroppedBox: "等倍表示・枠外が切り抜かれています",
  fitCroppedCover: (prop, visiblePct, trim) =>
    `トリミング表示（${prop}: cover）· 表示 ${visiblePct}% · ${trim}`,
  fitTrimSides: "左右カット",
  fitTrimTopBottom: "上下カット",
  fitLetterboxed: (prop, bars) => `余白付き表示（${prop}: contain）· ${bars}`,
  fitBarsLeftRight: "左右に余白",
  fitBarsTopBottom: "上下に余白",
  fitUnscaled: "等倍表示（拡大縮小なし）",
  duplicatesNote: (count) => `同じ画像がこのページに ${count} 件あります`,
  copySizeLabel: (dims) => `サイズ ${dims}`,
  copyRatioLabel: (ratio) => `比率 ${ratio}`,
  copyCssLabel: "CSSコード",
  copySummaryLabel: "まとめ",
  copied: "コピーしました",
  copyFailed: "コピー失敗",
  actionChangeRatioWithImage: "画像付きで比率変更・トリミング",
  actionChangeRatio: "Webでアスペクト比を変更",
  actionCropNearWithImage: (label) => `画像付きで ${label} に切り抜く`,
  actionCropNear: (label) => `Webで ${label} に切り抜く`,
  actionPadNearWithImage: (label) => `画像付きで ${label} に余白追加`,
  actionPadNear: (label) => `Webで ${label} に余白追加`,
  actionSafeZoneWithImage: "画像付きで 9:16 セーフゾーン確認",
  actionSafeZoneFrame: "現在のフレームで 9:16 セーフゾーン確認",
  actionSafeZone: "9:16 セーフゾーン確認ツール",
  actionMakeSquareWithImage: "画像付きで正方形 (1:1) にする",
  actionMakeSquare: "正方形 (1:1) に変換",
  actionVideoGuide: "動画アスペクト比ガイド",
  actionCalcWithSize: "このサイズで計算機を開く",
  actionCalc: "Web計算機を開く",
  actionOpening: "画像を送っています…",
  actionOpenedFallback: "ツールを開きました（元サイトが画像取得を制限）",
  footerCalculator: "Web計算機",
  footerPrivacy: "プライバシー",
  calcOriginalSize: "元のサイズ",
  calcWidth: "幅",
  calcHeight: "高さ",
  calcSwapAria: "幅と高さを入れ替え",
  calcTargetRatio: "目標比率",
  calcSameRatio: "元の比率",
  calcNewSize: "新しいサイズを計算",
  calcSetWidth: "幅を指定",
  calcSetHeight: "高さを指定",
  calcResultInteger: (side, value) => `${side}: ${value} px`,
  calcResultRounded: (side, rounded, exact) => `${side}: ${rounded} px（正確値 ${exact}）`,
  errRequired: "入力してください",
  errNumber: "数値を入力してください",
  errPositive: "正の数を入力してください",
  errMaxDecimals: "小数点以下は6桁まで",
  errGreaterThanZero: "0より大きい値にしてください",
  errMaxValue: "最大 1,000,000 まで",
};

const KO: Messages = {
  appTitle: "화면 비율",
  languageLabel: "언어",
  autoLanguage: "자동 (브라우저)",
  tabInspect: "페이지 검사",
  tabCalculator: "비율 계산기",
  viewsLabel: "보기 전환",
  cardAriaLabel: "화면 비율 상세 정보",
  closeLabel: "닫기",
  menuCheck: "화면 비율 확인",
  menuPick: "페이지에서 이미지/동영상 선택",
  actionTitleDefault: "화면 비율 확인",
  actionTitleRestricted: "이 페이지는 검사할 수 없습니다",
  actionTitleFailed: "이 페이지에서 검사기를 시작할 수 없습니다",
  noticeRestricted: "브라우저 제한 페이지입니다. 일반 웹 페이지에서 다시 시도하세요.",
  noticeNoTab: "검사할 활성 탭이 없습니다.",
  noticeError: "검사기를 시작하지 못했습니다. 페이지를 새로고침 후 다시 시도하세요.",
  noticeFrameBlocked: "내장 프레임은 검사할 수 없습니다. 페이지의 미디어를 직접 선택하세요.",
  kinds: {
    image: "이미지",
    video: "동영상",
    canvas: "캔버스",
    svg: "SVG",
    background: "배경 이미지",
  },
  orientations: {
    Landscape: "가로형",
    Portrait: "세로형",
    Square: "정사각형",
  },
  labelOriginal: "원본 크기",
  labelRendered: "표시 크기",
  labelStandard: "표준 비율",
  labelCopy: "클릭하여 복사",
  labelWebWithImage: "웹 도구에서 편집 (이미지 자동 전달)",
  labelWebTools: "웹 도구",
  pickButton: "페이지 이미지/동영상 선택",
  pickAnother: "다른 미디어 선택",
  useInCalculator: "계산기에 입력",
  useLastInspected: "최근 검사값 불러오기",
  howToTitle: "사용 방법",
  howToStep1: "위 버튼을 누르거나 단축키를 눌러 페이지의 이미지·동영상을 클릭하세요.",
  howToStep2: "또는 이미지·동영상에서 우클릭 → 화면 비율 확인을 선택하세요.",
  howToStep3: "픽셀/CSS를 원클릭 복사하거나 이미지를 그대로 웹 편집 도구로 보낼 수 있습니다.",
  hudHover: "이미지나 동영상 위에 올린 뒤 클릭 · Esc로 종료",
  hudIframe: "임베드 프레임 — 프레임 안에서 우클릭하세요",
  hudRenderedShort: "표시",
  hudViewBoxShort: "viewBox",
  measuringFileSize: "원본 크기 측정 중…",
  imageNotLoaded: "이미지가 아직 로드되지 않았습니다",
  videoSizeUnavailable: "동영상 크기를 아직 읽을 수 없습니다",
  backgroundCssBoxOnly: "CSS 박스 크기만 확인됨",
  naturalSizeUnavailable: "원본 크기를 알 수 없습니다",
  viewBoxUnits: "viewBox 단위",
  noteCurrentStream: "현재 스트림",
  noteViewBoxNotPixels: "픽셀이 아닌 viewBox 단위",
  noteDensityCorrected: "밀도 보정됨",
  noteServedAt: (dpr) => `${dpr}x 배율로 제공`,
  noteImageSetEstimate: "image-set() 추정값",
  renderedCssOnly: (dims) => `${dims} CSS px`,
  renderedWithDpr: (cssDims, devDims, dpr) => `${cssDims} px (${devDims} @${dpr}x)`,
  matchExact: (label) => `표준 ${label}`,
  matchNearCrop: (label, dims) => `${label} 근접 (${dims} px로 자르기)`,
  matchNearPad: (label, dims) => `${label} 근접 (${dims} px로 여백 추가)`,
  linkPreviewHint: "약 1.91:1 · 링크 미리보기 비율",
  platformHints: {
    "16:9": "YouTube, HD 가로 영상",
    "9:16": "릴스, 틱톡, 쇼츠 세로 영상",
    "4:5": "Instagram 세로 피드",
    "1:1": "정사각형 게시물",
    "3:4": "세로 사진",
    "4:3": "기본 사진, 태블릿",
    "3:2": "카메라 표준 사진",
    "2:3": "세로 포스터/인쇄",
    "21:9": "울트라와이드",
    "32:9": "슈퍼 울트라와이드",
    "16:10": "노트북 화면",
    "2:1": "와이드 배너",
  },
  fitCustomBg: "사용자 지정 배경 크기",
  fitUnknown: "왜곡 여부를 측정할 수 없음",
  fitExact: "정상 표시 (왜곡 없음)",
  fitExactNear: "정상 표시 (오차 2% 이내)",
  fitStretchedTaller: (pct) => `왜곡됨: 세로로 ${pct}% 늘어남`,
  fitStretchedWider: (pct) => `왜곡됨: 가로로 ${pct}% 늘어남`,
  fitCroppedBox: "원본 크기로 표시, 박스에 의해 잘림",
  fitCroppedCover: (prop, visiblePct, trim) =>
    `잘림 (${prop}: cover) · ${visiblePct}% 표시 · ${trim}`,
  fitTrimSides: "좌우 잘림",
  fitTrimTopBottom: "상하 잘림",
  fitLetterboxed: (prop, bars) => `여백 표시 (${prop}: contain) · ${bars}`,
  fitBarsLeftRight: "좌우 여백",
  fitBarsTopBottom: "상하 여백",
  fitUnscaled: "원본 크기 그대로 표시",
  duplicatesNote: (count) => `이 페이지에 같은 이미지가 ${count}번 나타남`,
  copySizeLabel: (dims) => `크기 ${dims}`,
  copyRatioLabel: (ratio) => `비율 ${ratio}`,
  copyCssLabel: "CSS 코드",
  copySummaryLabel: "요약",
  copied: "복사됨",
  copyFailed: "복사 실패",
  actionChangeRatioWithImage: "이미지와 함께 비율 변경 / 자르기",
  actionChangeRatio: "웹에서 비율 변경",
  actionCropNearWithImage: (label) => `이미지와 함께 ${label}로 자르기`,
  actionCropNear: (label) => `웹에서 ${label}로 자르기`,
  actionPadNearWithImage: (label) => `이미지와 함께 ${label} 여백 추가`,
  actionPadNear: (label) => `웹에서 ${label} 여백 추가`,
  actionSafeZoneWithImage: "이미지와 함께 9:16 안전 영역 확인",
  actionSafeZoneFrame: "현재 프레임으로 9:16 안전 영역 확인",
  actionSafeZone: "9:16 안전 영역 확인",
  actionMakeSquareWithImage: "이미지와 함께 정사각형 (1:1) 만들기",
  actionMakeSquare: "정사각형 (1:1) 만들기",
  actionVideoGuide: "동영상 화면 비율 가이드",
  actionCalcWithSize: "이 크기로 웹 계산기 열기",
  actionCalc: "전체 웹 계산기 열기",
  actionOpening: "이미지 전달 중…",
  actionOpenedFallback: "도구 열림 (원본 사이트가 이미지 읽기 차단)",
  footerCalculator: "전체 계산기",
  footerPrivacy: "개인정보",
  calcOriginalSize: "원본 크기",
  calcWidth: "너비",
  calcHeight: "높이",
  calcSwapAria: "너비와 높이 바꾸기",
  calcTargetRatio: "목표 비율",
  calcSameRatio: "원본 비율",
  calcNewSize: "새 크기 계산",
  calcSetWidth: "너비 지정",
  calcSetHeight: "높이 지정",
  calcResultInteger: (side, value) => `${side}: ${value} px`,
  calcResultRounded: (side, rounded, exact) => `${side}: ${rounded} px (정확값 ${exact})`,
  errRequired: "필수 입력",
  errNumber: "숫자를 입력하세요",
  errPositive: "양수여야 합니다",
  errMaxDecimals: "소수점 최대 6자리",
  errGreaterThanZero: "0보다 커야 합니다",
  errMaxValue: "최대 1,000,000",
};

const ES: Messages = {
  appTitle: "Relación",
  languageLabel: "Idioma",
  autoLanguage: "Auto (Navegador)",
  tabInspect: "Inspeccionar",
  tabCalculator: "Calculadora",
  viewsLabel: "Vistas",
  cardAriaLabel: "Detalles de relación de aspecto",
  closeLabel: "Cerrar",
  menuCheck: "Comprobar relación de aspecto",
  menuPick: "Elegir imagen o video en la página",
  actionTitleDefault: "Comprobar relación de aspecto",
  actionTitleRestricted: "No se puede inspeccionar esta página",
  actionTitleFailed: "No se pudo iniciar el inspector",
  noticeRestricted:
    "Esta página no se puede inspeccionar. Abre una página web normal e inténtalo de nuevo.",
  noticeNoTab: "No hay una pestaña activa para inspeccionar.",
  noticeError: "No se pudo iniciar el inspector. Recarga la página e inténtalo de nuevo.",
  noticeFrameBlocked: "Ese marco incrustado no se puede inspeccionar. Elige un medio en la página.",
  kinds: {
    image: "Imagen",
    video: "Video",
    canvas: "Lienzo",
    svg: "SVG",
    background: "Fondo",
  },
  orientations: {
    Landscape: "Horizontal",
    Portrait: "Vertical",
    Square: "Cuadrada",
  },
  labelOriginal: "Original",
  labelRendered: "En página",
  labelStandard: "Estándar",
  labelCopy: "Clic para copiar",
  labelWebWithImage: "Editar en la web (envía esta imagen)",
  labelWebTools: "Herramientas web",
  pickButton: "Elegir imagen o video",
  pickAnother: "Elegir otro",
  useInCalculator: "Usar en calculadora",
  useLastInspected: "Usar última inspección",
  howToTitle: "Cómo usarlo",
  howToStep1: "Pulsa el botón de arriba (o el atajo) y haz clic en cualquier imagen o video.",
  howToStep2:
    "También puedes hacer clic derecho en una imagen/video → Comprobar relación de aspecto.",
  howToStep3: "Copia medidas o CSS en un clic, o abre las herramientas web con la imagen cargada.",
  hudHover: "Pasa sobre una imagen o video · Clic para ver · Esc para salir",
  hudIframe: "Marco incrustado — haz clic derecho dentro de él",
  hudRenderedShort: "en página",
  hudViewBoxShort: "viewBox",
  measuringFileSize: "Midiendo archivo original…",
  imageNotLoaded: "Imagen no cargada",
  videoSizeUnavailable: "Tamaño del video aún no disponible",
  backgroundCssBoxOnly: "Solo caja CSS",
  naturalSizeUnavailable: "Tamaño original no disponible",
  viewBoxUnits: "unidades viewBox",
  noteCurrentStream: "Transmisión actual",
  noteViewBoxNotPixels: "unidades viewBox, no píxeles",
  noteDensityCorrected: "corregido por densidad",
  noteServedAt: (dpr) => `servido a ${dpr}x`,
  noteImageSetEstimate: "estimación de image-set()",
  renderedCssOnly: (dims) => `${dims} CSS px`,
  renderedWithDpr: (cssDims, devDims, dpr) => `${cssDims} px (${devDims} @${dpr}x)`,
  matchExact: (label) => `${label} exacto`,
  matchNearCrop: (label, dims) => `Cerca de ${label} · Recortar a ${dims} px`,
  matchNearPad: (label, dims) => `Cerca de ${label} · Añadir margen a ${dims} px`,
  linkPreviewHint: "Aprox. 1.91:1 · vista previa de enlace",
  platformHints: {
    "16:9": "YouTube, video HD",
    "9:16": "Reels, TikTok, Shorts, Stories",
    "4:5": "Vertical Instagram",
    "1:1": "Publicación cuadrada",
    "3:4": "Foto vertical",
    "4:3": "Foto clásica, tablet",
    "3:2": "Foto de cámara",
    "2:3": "Impresión vertical",
    "21:9": "Ultraancho",
    "32:9": "Superultraancho",
    "16:10": "Pantalla portátil",
    "2:1": "Banner ancho",
  },
  fitCustomBg: "Fondo CSS personalizado",
  fitUnknown: "No se puede medir el ajuste",
  fitExact: "Visualización normal · sin deformación",
  fitExactNear: "Visualización normal (margen 2%)",
  fitStretchedTaller: (pct) => `Deformada: estirada ${pct}% en alto`,
  fitStretchedWider: (pct) => `Deformada: estirada ${pct}% en ancho`,
  fitCroppedBox: "Tamaño original · recortada por el contenedor",
  fitCroppedCover: (prop, visiblePct, trim) =>
    `Recortada (${prop}: cover) · ${visiblePct}% visible · ${trim}`,
  fitTrimSides: "lados recortados",
  fitTrimTopBottom: "arriba y abajo recortados",
  fitLetterboxed: (prop, bars) => `Con bandas (${prop}: contain) · ${bars}`,
  fitBarsLeftRight: "bandas a los lados",
  fitBarsTopBottom: "bandas arriba y abajo",
  fitUnscaled: "Tamaño original · sin escalar",
  duplicatesNote: (count) => `Esta imagen aparece ${count} veces en la página`,
  copySizeLabel: (dims) => `Tamaño ${dims}`,
  copyRatioLabel: (ratio) => `Relación ${ratio}`,
  copyCssLabel: "CSS",
  copySummaryLabel: "Resumen",
  copied: "Copiado",
  copyFailed: "Error al copiar",
  actionChangeRatioWithImage: "Cambiar proporción / Recortar (con imagen)",
  actionChangeRatio: "Cambiar relación en la web",
  actionCropNearWithImage: (label) => `Recortar a ${label} (con imagen)`,
  actionCropNear: (label) => `Recortar a ${label} en la web`,
  actionPadNearWithImage: (label) => `Añadir bordes a ${label} (con imagen)`,
  actionPadNear: (label) => `Añadir bordes a ${label} en la web`,
  actionSafeZoneWithImage: "Comprobar zona segura 9:16 (con imagen)",
  actionSafeZoneFrame: "Zona segura 9:16 (fotograma actual)",
  actionSafeZone: "Comprobar zona segura 9:16",
  actionMakeSquareWithImage: "Hacer cuadrada 1:1 (con imagen)",
  actionMakeSquare: "Hacer imagen cuadrada (1:1)",
  actionVideoGuide: "Guía de relación para video",
  actionCalcWithSize: "Abrir calculadora (con este tamaño)",
  actionCalc: "Abrir calculadora completa",
  actionOpening: "Abriendo con imagen…",
  actionOpenedFallback: "Herramienta abierta (sitio bloqueó imagen)",
  footerCalculator: "Calculadora web",
  footerPrivacy: "Privacidad",
  calcOriginalSize: "Tamaño original",
  calcWidth: "Ancho",
  calcHeight: "Alto",
  calcSwapAria: "Intercambiar ancho y alto",
  calcTargetRatio: "Relación objetivo",
  calcSameRatio: "Igual",
  calcNewSize: "Nuevo tamaño",
  calcSetWidth: "Fijar ancho",
  calcSetHeight: "Fijar alto",
  calcResultInteger: (side, value) => `${side}: ${value} px`,
  calcResultRounded: (side, rounded, exact) => `${side}: ${rounded} px (exacto ${exact})`,
  errRequired: "Obligatorio",
  errNumber: "Introduce un número",
  errPositive: "Debe ser positivo",
  errMaxDecimals: "Máx. 6 decimales",
  errGreaterThanZero: "Debe ser mayor que 0",
  errMaxValue: "Máx. 1,000,000",
};

const FR: Messages = {
  appTitle: "Ratio d’image",
  languageLabel: "Langue",
  autoLanguage: "Auto (Navigateur)",
  tabInspect: "Inspecter",
  tabCalculator: "Calculateur",
  viewsLabel: "Vues",
  cardAriaLabel: "Détails du ratio d'aspect",
  closeLabel: "Fermer",
  menuCheck: "Vérifier le ratio d'aspect",
  menuPick: "Choisir un média sur la page",
  actionTitleDefault: "Vérifier le ratio d'aspect",
  actionTitleRestricted: "Cette page ne peut pas être inspectée",
  actionTitleFailed: "Impossible de démarrer l'inspecteur",
  noticeRestricted:
    "Cette page ne peut pas être inspectée. Ouvrez une page web classique et réessayez.",
  noticeNoTab: "Aucun onglet actif à inspecter.",
  noticeError: "Impossible de démarrer l'inspecteur. Rechargez la page et réessayez.",
  noticeFrameBlocked:
    "Ce cadre intégré ne peut pas être inspecté. Choisissez un média sur la page.",
  kinds: {
    image: "Image",
    video: "Vidéo",
    canvas: "Canvas",
    svg: "SVG",
    background: "Arrière-plan",
  },
  orientations: {
    Landscape: "Paysage",
    Portrait: "Portrait",
    Square: "Carré",
  },
  labelOriginal: "Original",
  labelRendered: "Affiché",
  labelStandard: "Standard",
  labelCopy: "Cliquer pour copier",
  labelWebWithImage: "Éditer sur le web (envoie l’image)",
  labelWebTools: "Outils web",
  pickButton: "Choisir une image ou vidéo",
  pickAnother: "Choisir un autre",
  useInCalculator: "Utiliser dans le calculateur",
  useLastInspected: "Utiliser la dernière mesure",
  howToTitle: "Mode d’emploi",
  howToStep1: "Cliquez sur le bouton ci-dessus (ou le raccourci), puis sur une image ou vidéo.",
  howToStep2: "Ou faites clic droit sur une image/vidéo → Vérifier le ratio d'aspect.",
  howToStep3: "Copiez pixels/CSS en un clic, ou ouvrez les outils web avec l’image chargée.",
  hudHover: "Survolez une image ou vidéo · Clic pour analyser · Échap pour quitter",
  hudIframe: "Cadre intégré — faites un clic droit à l'intérieur",
  hudRenderedShort: "affiché",
  hudViewBoxShort: "viewBox",
  measuringFileSize: "Mesure du fichier…",
  imageNotLoaded: "Image non chargée",
  videoSizeUnavailable: "Taille vidéo indisponible",
  backgroundCssBoxOnly: "Boîte CSS uniquement",
  naturalSizeUnavailable: "Taille originale indisponible",
  viewBoxUnits: "unités viewBox",
  noteCurrentStream: "Flux actuel",
  noteViewBoxNotPixels: "unités viewBox, pas des pixels",
  noteDensityCorrected: "corrigé par densité",
  noteServedAt: (dpr) => `servi à ${dpr}x`,
  noteImageSetEstimate: "estimation image-set()",
  renderedCssOnly: (dims) => `${dims} CSS px`,
  renderedWithDpr: (cssDims, devDims, dpr) => `${cssDims} px (${devDims} @${dpr}x)`,
  matchExact: (label) => `${label} exact`,
  matchNearCrop: (label, dims) => `Proche de ${label} · Recadrer en ${dims} px`,
  matchNearPad: (label, dims) => `Proche de ${label} · Marges vers ${dims} px`,
  linkPreviewHint: "Environ 1.91:1 · aperçu de lien",
  platformHints: {
    "16:9": "YouTube, vidéo HD",
    "9:16": "Reels, TikTok, Shorts, Stories",
    "4:5": "Portrait Instagram",
    "1:1": "Publication carrée",
    "3:4": "Photo portrait",
    "4:3": "Photo classique, tablette",
    "3:2": "Photo appareil",
    "2:3": "Tirage portrait",
    "21:9": "Ultralarge",
    "32:9": "Super ultralarge",
    "16:10": "Écran portable",
    "2:1": "Bannière large",
  },
  fitCustomBg: "Taille d’arrière-plan personnalisée",
  fitUnknown: "Ajustement non mesurable",
  fitExact: "Affichage normal · non déformé",
  fitExactNear: "Affichage normal (à 2 % près)",
  fitStretchedTaller: (pct) => `Déformé : étiré de ${pct} % en hauteur`,
  fitStretchedWider: (pct) => `Déformé : étiré de ${pct} % en largeur`,
  fitCroppedBox: "Taille réelle · coupé par son cadre",
  fitCroppedCover: (prop, visiblePct, trim) =>
    `Recadré (${prop}: cover) · ${visiblePct} % visible · ${trim}`,
  fitTrimSides: "côtés coupés",
  fitTrimTopBottom: "haut et bas coupés",
  fitLetterboxed: (prop, bars) => `Bandes (${prop}: contain) · ${bars}`,
  fitBarsLeftRight: "bandes à gauche/droite",
  fitBarsTopBottom: "bandes en haut/bas",
  fitUnscaled: "Taille réelle · non redimensionné",
  duplicatesNote: (count) => `Même image présente ${count} fois sur la page`,
  copySizeLabel: (dims) => `Taille ${dims}`,
  copyRatioLabel: (ratio) => `Ratio ${ratio}`,
  copyCssLabel: "CSS",
  copySummaryLabel: "Résumé",
  copied: "Copié",
  copyFailed: "Échec",
  actionChangeRatioWithImage: "Changer le ratio / Recadrer (avec l’image)",
  actionChangeRatio: "Changer le ratio sur le web",
  actionCropNearWithImage: (label) => `Recadrer en ${label} (avec l’image)`,
  actionCropNear: (label) => `Recadrer en ${label} sur le web`,
  actionPadNearWithImage: (label) => `Ajouter des marges en ${label} (avec l’image)`,
  actionPadNear: (label) => `Ajouter des marges en ${label} sur le web`,
  actionSafeZoneWithImage: "Zones sûres 9:16 (avec l’image)",
  actionSafeZoneFrame: "Zones sûres 9:16 (image actuelle)",
  actionSafeZone: "Vérifier les zones sûres 9:16",
  actionMakeSquareWithImage: "Rendre carré 1:1 (avec l’image)",
  actionMakeSquare: "Rendre l’image carrée (1:1)",
  actionVideoGuide: "Guide des ratios vidéo",
  actionCalcWithSize: "Ouvrir le calculateur (avec cette taille)",
  actionCalc: "Ouvrir le calculateur complet",
  actionOpening: "Ouverture avec l’image…",
  actionOpenedFallback: "Outil ouvert (site a bloqué la lecture)",
  footerCalculator: "Calculateur web",
  footerPrivacy: "Confidentialité",
  calcOriginalSize: "Taille d’origine",
  calcWidth: "Largeur",
  calcHeight: "Hauteur",
  calcSwapAria: "Inverser largeur et hauteur",
  calcTargetRatio: "Ratio cible",
  calcSameRatio: "Même",
  calcNewSize: "Nouvelle taille",
  calcSetWidth: "Fixer largeur",
  calcSetHeight: "Fixer hauteur",
  calcResultInteger: (side, value) => `${side} : ${value} px`,
  calcResultRounded: (side, rounded, exact) => `${side} : ${rounded} px (exact ${exact})`,
  errRequired: "Requis",
  errNumber: "Saisissez un nombre",
  errPositive: "Doit être positif",
  errMaxDecimals: "6 décimales max",
  errGreaterThanZero: "Doit être supérieur à 0",
  errMaxValue: "Max 1 000 000",
};

const DE: Messages = {
  appTitle: "Seitenverhältnis",
  languageLabel: "Sprache",
  autoLanguage: "Auto (Browser)",
  tabInspect: "Prüfen",
  tabCalculator: "Rechner",
  viewsLabel: "Ansichten",
  cardAriaLabel: "Details zum Seitenverhältnis",
  closeLabel: "Schließen",
  menuCheck: "Seitenverhältnis prüfen",
  menuPick: "Bild oder Video auf der Seite wählen",
  actionTitleDefault: "Seitenverhältnis prüfen",
  actionTitleRestricted: "Diese Seite kann nicht geprüft werden",
  actionTitleFailed: "Inspektor konnte nicht gestartet werden",
  noticeRestricted:
    "Diese Seite kann nicht geprüft werden. Öffne eine normale Webseite und versuche es erneut.",
  noticeNoTab: "Kein aktiver Tab zum Prüfen vorhanden.",
  noticeError:
    "Inspektor konnte nicht gestartet werden. Lade die Seite neu und versuche es erneut.",
  noticeFrameBlocked: "Eingebetteter Frame nicht prüfbar. Wähle stattdessen Medien auf der Seite.",
  kinds: {
    image: "Bild",
    video: "Video",
    canvas: "Canvas",
    svg: "SVG",
    background: "Hintergrund",
  },
  orientations: {
    Landscape: "Querformat",
    Portrait: "Hochformat",
    Square: "Quadratisch",
  },
  labelOriginal: "Original",
  labelRendered: "Auf Seite",
  labelStandard: "Standard",
  labelCopy: "Zum Kopieren klicken",
  labelWebWithImage: "Im Web bearbeiten (übernimmt Bild)",
  labelWebTools: "Web-Tools",
  pickButton: "Bild oder Video wählen",
  pickAnother: "Anderes wählen",
  useInCalculator: "Im Rechner verwenden",
  useLastInspected: "Letzte Messung nutzen",
  howToTitle: "So funktioniert’s",
  howToStep1: "Klicke oben auf den Button (oder das Kürzel) und dann auf ein Bild oder Video.",
  howToStep2: "Oder Rechtsklick auf ein Bild/Video → Seitenverhältnis prüfen.",
  howToStep3: "Kopiere Pixel/CSS mit einem Klick oder öffne Web-Tools direkt mit dem Bild.",
  hudHover: "Über Bild oder Video fahren · Klick zum Prüfen · Esc zum Beenden",
  hudIframe: "Eingebetteter Frame — bitte darin rechtsklicken",
  hudRenderedShort: "auf Seite",
  hudViewBoxShort: "viewBox",
  measuringFileSize: "Dateigröße wird ermittelt…",
  imageNotLoaded: "Bild nicht geladen",
  videoSizeUnavailable: "Videogröße noch nicht verfügbar",
  backgroundCssBoxOnly: "Nur CSS-Box",
  naturalSizeUnavailable: "Originalgröße nicht verfügbar",
  viewBoxUnits: "viewBox-Einheiten",
  noteCurrentStream: "Aktueller Stream",
  noteViewBoxNotPixels: "viewBox-Einheiten, keine Pixel",
  noteDensityCorrected: "dichtekorrigiert",
  noteServedAt: (dpr) => `ausgeliefert mit ${dpr}x`,
  noteImageSetEstimate: "image-set()-Schätzung",
  renderedCssOnly: (dims) => `${dims} CSS px`,
  renderedWithDpr: (cssDims, devDims, dpr) => `${cssDims} px (${devDims} @${dpr}x)`,
  matchExact: (label) => `Exakt ${label}`,
  matchNearCrop: (label, dims) => `Nahe ${label} · Zuschneiden auf ${dims} px`,
  matchNearPad: (label, dims) => `Nahe ${label} · Rand auf ${dims} px`,
  linkPreviewHint: "Ca. 1.91:1 · Link-Vorschaubild",
  platformHints: {
    "16:9": "YouTube, HD-Video",
    "9:16": "Reels, TikTok, Shorts, Stories",
    "4:5": "Instagram Hochformat",
    "1:1": "Quadratischer Beitrag",
    "3:4": "Hochformat-Foto",
    "4:3": "Klassisches Foto, Tablet",
    "3:2": "Kamerafoto",
    "2:3": "Hochformat-Druck",
    "21:9": "Ultrawide",
    "32:9": "Super-Ultrawide",
    "16:10": "Laptop-Display",
    "2:1": "Breites Banner",
  },
  fitCustomBg: "Benutzerdefinierte Hintergrundgröße",
  fitUnknown: "Anpassung nicht messbar",
  fitExact: "Normale Anzeige · unverzerrt",
  fitExactNear: "Normale Anzeige (innerhalb 2 %)",
  fitStretchedTaller: (pct) => `Verzerrt: ${pct} % zu hoch gestreckt`,
  fitStretchedWider: (pct) => `Verzerrt: ${pct} % zu breit gestreckt`,
  fitCroppedBox: "Originalgröße · durch Rahmen beschnitten",
  fitCroppedCover: (prop, visiblePct, trim) =>
    `Beschnitten (${prop}: cover) · ${visiblePct} % sichtbar · ${trim}`,
  fitTrimSides: "Seiten beschnitten",
  fitTrimTopBottom: "oben & unten beschnitten",
  fitLetterboxed: (prop, bars) => `Balken (${prop}: contain) · ${bars}`,
  fitBarsLeftRight: "Balken links & rechts",
  fitBarsTopBottom: "Balken oben & unten",
  fitUnscaled: "Originalgröße · unskaliert",
  duplicatesNote: (count) => `Gleiches Bild erscheint ${count}× auf dieser Seite`,
  copySizeLabel: (dims) => `Größe ${dims}`,
  copyRatioLabel: (ratio) => `Ratio ${ratio}`,
  copyCssLabel: "CSS-Regel",
  copySummaryLabel: "Übersicht",
  copied: "Kopiert",
  copyFailed: "Fehler",
  actionChangeRatioWithImage: "Format ändern / Zuschneiden (mit Bild)",
  actionChangeRatio: "Seitenverhältnis im Web ändern",
  actionCropNearWithImage: (label) => `Auf ${label} zuschneiden (mit Bild)`,
  actionCropNear: (label) => `Im Web auf ${label} zuschneiden`,
  actionPadNearWithImage: (label) => `Rand auf ${label} ergänzen (mit Bild)`,
  actionPadNear: (label) => `Im Web Rand auf ${label} ergänzen`,
  actionSafeZoneWithImage: "9:16 Safe Zones prüfen (mit Bild)",
  actionSafeZoneFrame: "9:16 Safe Zones (aktuelles Bild)",
  actionSafeZone: "9:16 Safe Zones im Web prüfen",
  actionMakeSquareWithImage: "Quadratisch 1:1 machen (mit Bild)",
  actionMakeSquare: "Bild quadratisch machen (1:1)",
  actionVideoGuide: "Video-Seitenverhältnis-Guide",
  actionCalcWithSize: "Rechner öffnen (mit diesen Maßen)",
  actionCalc: "Vollständigen Rechner öffnen",
  actionOpening: "Wird mit Bild geöffnet…",
  actionOpenedFallback: "Tool geöffnet (Website blockiert Bild)",
  footerCalculator: "Web-Rechner",
  footerPrivacy: "Datenschutz",
  calcOriginalSize: "Originalgröße",
  calcWidth: "Breite",
  calcHeight: "Höhe",
  calcSwapAria: "Breite und Höhe tauschen",
  calcTargetRatio: "Zielverhältnis",
  calcSameRatio: "Gleich",
  calcNewSize: "Neue Größe",
  calcSetWidth: "Breite vorgeben",
  calcSetHeight: "Höhe vorgeben",
  calcResultInteger: (side, value) => `${side}: ${value} px`,
  calcResultRounded: (side, rounded, exact) => `${side}: ${rounded} px (exakt ${exact})`,
  errRequired: "Erforderlich",
  errNumber: "Zahl eingeben",
  errPositive: "Muss positiv sein",
  errMaxDecimals: "Max. 6 Nachkommastellen",
  errGreaterThanZero: "Muss größer als 0 sein",
  errMaxValue: "Max. 1.000.000",
};

const CATALOG: Readonly<Record<Locale, Messages>> = {
  en: EN,
  "zh-CN": ZH_CN,
  "zh-TW": ZH_TW,
  ja: JA,
  ko: KO,
  es: ES,
  fr: FR,
  de: DE,
};

/** Type guard for stored language preference values. */
export function isLocalePref(value: unknown): value is LocalePref {
  return (
    value === "auto" ||
    (typeof value === "string" && (SUPPORTED_LOCALES as readonly string[]).includes(value))
  );
}

/** Resolves `"auto"` or a chosen locale against a browser language tag (e.g. `"zh-CN"`). */
export function resolveLocale(pref: LocalePref, browserLang: string = browserUiLanguage()): Locale {
  if (pref !== "auto") return pref;
  const tag = browserLang.trim().replaceAll("_", "-").toLowerCase();
  if (tag === "zh-tw" || tag === "zh-hk" || tag === "zh-mo" || tag.startsWith("zh-hant")) {
    return "zh-TW";
  }
  if (tag.startsWith("zh")) return "zh-CN";
  if (tag.startsWith("ja")) return "ja";
  if (tag.startsWith("ko")) return "ko";
  if (tag.startsWith("es")) return "es";
  if (tag.startsWith("fr")) return "fr";
  if (tag.startsWith("de")) return "de";
  return "en";
}

/** Returns the complete localized message catalog for a resolved locale. */
export function getMessages(locale: Locale = "en"): Messages {
  return CATALOG[locale] ?? EN;
}

/** Translates a `parsePositive` error string from `src/lib/ratio.ts`. */
export function translateParseError(raw: string, messages: Messages): string {
  switch (raw) {
    case "Required":
      return messages.errRequired;
    case "Enter a number":
      return messages.errNumber;
    case "Must be positive":
      return messages.errPositive;
    case "Max 6 decimals":
      return messages.errMaxDecimals;
    case "Must be greater than 0":
      return messages.errGreaterThanZero;
    case "Max 1,000,000":
      return messages.errMaxValue;
    default:
      return raw;
  }
}

/** Translates a LaunchFailReason into user-facing copy. */
export function failureNoticeText(reason: LaunchFailReason, locale: Locale = "en"): string {
  const m = getMessages(locale);
  switch (reason) {
    case "restricted":
      return m.noticeRestricted;
    case "no-tab":
      return m.noticeNoTab;
    default:
      return m.noticeError;
  }
}

/** Formats a localized fit diagnosis string. */
export function formatFitDiagnosis(
  input: {
    state: FitState;
    kind: MediaKind;
    fit: FitMode | "custom";
    stretchPct: number | null;
    visiblePct: number | null;
    direction: FitDirection | null;
  },
  locale: Locale = "en",
): string {
  const m = getMessages(locale);
  const prop = input.kind === "background" ? "background-size" : "object-fit";
  switch (input.state) {
    case "unknown":
      return input.fit === "custom" ? m.fitCustomBg : m.fitUnknown;
    case "exact":
      return input.fit === "fill" && input.stretchPct !== null ? m.fitExactNear : m.fitExact;
    case "stretched": {
      const pct = input.stretchPct === null ? "0.0" : input.stretchPct.toFixed(1);
      return input.direction === "taller" ? m.fitStretchedTaller(pct) : m.fitStretchedWider(pct);
    }
    case "cropped": {
      if (input.visiblePct === null) return m.fitCroppedBox;
      const trim = input.direction === "top-bottom" ? m.fitTrimTopBottom : m.fitTrimSides;
      return m.fitCroppedCover(prop, input.visiblePct.toFixed(1), trim);
    }
    case "letterboxed": {
      const bars = input.direction === "left-right" ? m.fitBarsLeftRight : m.fitBarsTopBottom;
      return m.fitLetterboxed(prop, bars);
    }
    case "unscaled":
      return m.fitUnscaled;
    default:
      return m.fitUnknown;
  }
}

/** Reads the persisted language preference from chrome.storage.local (defaults to `"auto"`). */
export async function loadLocalePref(): Promise<LocalePref> {
  try {
    const raw = await localStore.get<unknown>(STORAGE_KEYS.lang);
    return isLocalePref(raw) ? raw : "auto";
  } catch {
    return "auto";
  }
}

/** Persists a validated language preference to chrome.storage.local. */
export async function saveLocalePref(pref: LocalePref): Promise<void> {
  if (!isLocalePref(pref)) return;
  try {
    await localStore.set(STORAGE_KEYS.lang, pref);
  } catch {
    // Ignore storage errors outside extension contexts.
  }
}

/** Convenience helper that resolves the currently active locale from storage + browser UI. */
export async function loadResolvedLocale(): Promise<{ pref: LocalePref; locale: Locale }> {
  const pref = await loadLocalePref();
  return { pref, locale: resolveLocale(pref) };
}
