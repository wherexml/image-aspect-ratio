"use client";

import { Button } from "@ui-sdk/react/button";
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaThumb,
  ColorPickerInput,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatches,
  ColorPickerSwatchItem,
} from "@ui-sdk/react/color-picker";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  FileInput,
  FileInputDropzone,
  FileInputTrigger,
  createFileInputController,
  type FileRejection,
} from "@ui-sdk/react/file-input";
import { Input } from "@ui-sdk/react/input";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@ui-sdk/react/popover";
import { Radio, RadioGroup } from "@ui-sdk/react/radio";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from "@ui-sdk/react/slider";
import { Check, ChevronDown, Copy, Download, ImagePlus, Minus, Plus, RefreshCw, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useShortcutToast, useToolShortcuts } from "@/components/v3/ShortcutShell";
import {
  formatComboInline,
  hasNonEmptyTextSelection,
  useIsMac,
  type ShortcutDisplayItem,
  type ToolShortcutDef,
} from "@/lib/keyboard-shortcuts";
import { ERR_BYTES, ERR_DOWNLOAD, ERR_PIXELS, ERR_READ, isCandidateType } from "@/lib/image-input";
import { matchImageRatio } from "@/lib/image-ratio-match";
import {
  FIT,
  ZOOM_STEP,
  clampPlacement,
  fillPlacement,
  movePlacement,
  placementLayout,
  zoomBounds,
  zoomPlacementAt,
  type Placement,
} from "@/lib/placement";
import { frac, parsePositive, roundFrac, simplifyRatio } from "@/lib/ratio";
import { loadSamplePhotoFile } from "@/lib/sample-photo";
import {
  SOCIAL_PACK_DEFAULT_IDS,
  SOCIAL_PACK_PRESETS,
  exportSocialPackZip,
  formatByteSize,
  socialPackLayout,
  type SocialPackPresetId,
} from "@/lib/social-pack";
import {
  EDGE_DEFAULT,
  EDGE_MAX,
  EDGE_MIN,
  FRAME_FORMAT_MIME,
  INPUT_MAX_BYTES,
  INPUT_MAX_PIXELS,
  frameFilename,
  parseEdge,
  type FrameFormat,
  type FrameLayout,
} from "@/lib/square";
import { useToolTracking } from "@/lib/tool-analytics";
import { copyPngBlobSafe, useImageCopySupported } from "@/lib/v2-clipboard";
import {
  consumeV2PendingImage,
  consumeV2PendingRatioPreset,
  peekV2PendingRatioPreset,
  type V2RatioHandoffPreset,
} from "@/lib/v2-image-handoff";

type LoadedImage = {
  img: HTMLImageElement;
  url: string;
  name: string;
  width: number;
  height: number;
  /** Per-load identity so exporting different photos at the same target size is not deduplicated. */
  identity: string;
};

type RatioOption = {
  id: string;
  label: string;
  /** Compact use case shown under the ratio. */
  scenario: string;
  w: number;
  h: number;
  defaultWidth: number;
  /** Widths whose height is an exact whole pixel at this ratio (verified in social-pack.test.ts). */
  widthChips: readonly number[];
  suffix: string;
};

export const V2_RATIO_PRESETS: readonly RatioOption[] = [
  { id: "1:1", label: "1:1", scenario: "IG Square", w: 1, h: 1, defaultWidth: 1080, widthChips: [512, 1080, 1440, 2048], suffix: "1x1" },
  { id: "4:5", label: "4:5", scenario: "IG Portrait", w: 4, h: 5, defaultWidth: 1080, widthChips: [800, 1080, 1440, 2160], suffix: "4x5" },
  { id: "3:4", label: "3:4", scenario: "IG Grid", w: 3, h: 4, defaultWidth: 1080, widthChips: [900, 1080, 1500, 2160], suffix: "3x4" },
  { id: "9:16", label: "9:16", scenario: "Reels / Story", w: 9, h: 16, defaultWidth: 1080, widthChips: [720, 1080, 1440, 2160], suffix: "9x16" },
  { id: "16:9", label: "16:9", scenario: "YouTube / HD", w: 16, h: 9, defaultWidth: 1920, widthChips: [1280, 1920, 2560, 3840], suffix: "16x9" },
  { id: "4:3", label: "4:3", scenario: "Slides / iPad", w: 4, h: 3, defaultWidth: 1600, widthChips: [1024, 1600, 2048, 2800], suffix: "4x3" },
  { id: "3:2", label: "3:2", scenario: "Photo / 3:2", w: 3, h: 2, defaultWidth: 1800, widthChips: [1200, 1800, 2400, 3000], suffix: "3x2" },
  { id: "21:9", label: "21:9", scenario: "Cinema / Wide", w: 21, h: 9, defaultWidth: 2520, widthChips: [1680, 2520, 3360, 3780], suffix: "21x9" },
  // iPhone wallpaper: 1179 × 2556 px reduces to 131:284; chips are multiples of 131 px wide.
  { id: "wallpaper", label: "Wallpaper", scenario: "1179 × 2556", w: 131, h: 284, defaultWidth: 1179, widthChips: [786, 1179, 1441, 1834], suffix: "1179x2556" },
  { id: "custom", label: "Custom", scenario: "Any W : H", w: 16, h: 10, defaultWidth: 1920, widthChips: [], suffix: "custom" },
];

const SQUARE_SIZE_PRESETS = ["512", "1080", "1440", "2048"] as const;

const QUALITY_DEFAULT = 92;
const SIZE_PROBE_DEBOUNCE_MS = 280;

type SizeReadout = { status: "idle" | "measuring" | "ready"; bytes: number | null; key: string };

type BackdropMode =
  | "solid-white"
  | "solid-zinc"
  | "solid-cream"
  | "solid-slate"
  | "solid-charcoal"
  | "solid-black"
  | "blur"
  | "transparent"
  | "custom";

const BACKDROP_SWATCHES: readonly { id: BackdropMode; label: string; color: string }[] = [
  { id: "solid-white", label: "Pure White", color: "#FFFFFF" },
  { id: "solid-zinc", label: "Clean Zinc", color: "#F4F4F5" },
  { id: "solid-cream", label: "Warm Stone", color: "#F5F5F4" },
  { id: "solid-slate", label: "Slate Mist", color: "#CBD5E1" },
  { id: "solid-charcoal", label: "Charcoal", color: "#18181B" },
  { id: "solid-black", label: "Pure Black", color: "#09090B" },
];

const ERR_WIDTH = "Enter a whole number from 1 to 4096 pixels.";

function drawFramedScene(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  layout: FrameLayout,
  outW: number,
  outH: number,
  backdropMode: BackdropMode,
  solidColor: string,
  scale: number,
  options: { previewCheckerboard: boolean; exportFormat?: FrameFormat },
) {
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, outW, outH);

  if (backdropMode === "transparent") {
    // Only JPG lacks alpha; PNG and WebP exports keep transparent margins.
    if (options.exportFormat === "jpeg") {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, outW, outH);
    } else if (options.previewCheckerboard) {
      const tile = Math.max(8, Math.round(14 / Math.max(0.25, scale)));
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, outW, outH);
      ctx.fillStyle = "#E4E4E7";
      for (let y = 0; y < outH; y += tile) {
        for (let x = 0; x < outW; x += tile) {
          if ((Math.floor(x / tile) + Math.floor(y / tile)) % 2 === 1) {
            ctx.fillRect(x, y, Math.min(tile, outW - x), Math.min(tile, outH - y));
          }
        }
      }
    }
  } else if (backdropMode === "blur") {
    ctx.save();
    ctx.fillStyle = "#18181B";
    ctx.fillRect(0, 0, outW, outH);
    const coverScale =
      Math.max(outW / Math.max(1, img.naturalWidth), outH / Math.max(1, img.naturalHeight)) * 1.16;
    const bw = img.naturalWidth * coverScale;
    const bh = img.naturalHeight * coverScale;
    ctx.filter = `blur(${Math.max(18, Math.round(Math.min(outW, outH) * 0.045))}px) saturate(1.25) brightness(0.92)`;
    ctx.drawImage(img, (outW - bw) / 2, (outH - bh) / 2, bw, bh);
    ctx.restore();
  } else {
    ctx.fillStyle = solidColor;
    ctx.fillRect(0, 0, outW, outH);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, layout.sx, layout.sy, layout.sw, layout.sh, layout.dx, layout.dy, layout.dw, layout.dh);
  ctx.restore();
}

function encodeFramedBlob(
  img: HTMLImageElement,
  layout: FrameLayout,
  outW: number,
  outH: number,
  backdropMode: BackdropMode,
  solidColor: string,
  format: FrameFormat,
  quality: number = QUALITY_DEFAULT,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("context");
      drawFramedScene(ctx, img, layout, outW, outH, backdropMode, solidColor, 1, {
        previewCheckerboard: false,
        exportFormat: format,
      });
      const mime = FRAME_FORMAT_MIME[format];
      const q = Math.min(100, Math.max(10, Math.round(Number.isFinite(quality) ? quality : QUALITY_DEFAULT)));
      // Browsers fall back to PNG for unsupported types; a mismatched blob is treated as failure.
      canvas.toBlob(
        blob => {
          canvas.width = 0;
          canvas.height = 0;
          if (blob && blob.size > 0 && blob.type === mime) resolve(blob);
          else reject(new Error("encode"));
        },
        mime,
        format === "png" ? undefined : q / 100,
      );
    } catch (err) {
      reject(err);
    }
  });
}

export function StudioFrameEditorV2({
  mode,
  initialRatioId,
  initialWidth,
  initialBackdropMode = "solid-white",
}: {
  mode: "ratio" | "square";
  initialRatioId?: string;
  initialWidth?: number;
  initialBackdropMode?: BackdropMode;
}) {
  const [fileController] = useState(createFileInputController);
  const isMac = useIsMac();
  const { showToast, dismissToast } = useShortcutToast();
  const [shellEl, setShellEl] = useState<HTMLElement | null>(null);

  const [initialHandoff] = useState<V2RatioHandoffPreset | null>(() =>
    mode === "ratio" ? peekV2PendingRatioPreset() : null,
  );
  const matchedHandoffPreset = initialHandoff
    ? V2_RATIO_PRESETS.find(r => r.id === initialHandoff.ratioLabel && r.id !== "custom")
    : undefined;
  const handoffTargetValid = Boolean(
    initialHandoff &&
      initialHandoff.targetWidth >= EDGE_MIN &&
      initialHandoff.targetWidth <= EDGE_MAX &&
      initialHandoff.targetHeight >= EDGE_MIN &&
      initialHandoff.targetHeight <= EDGE_MAX,
  );

  const defaultRatioId = mode === "square" ? "1:1" : (initialRatioId ?? "16:9");
  const defaultPreset = V2_RATIO_PRESETS.find(r => r.id === defaultRatioId);
  const startWidth = mode === "square" ? EDGE_DEFAULT : (initialWidth ?? defaultPreset?.defaultWidth ?? 1920);
  const startHeight =
    mode === "square"
      ? EDGE_DEFAULT
      : defaultPreset
        ? Math.round((startWidth * defaultPreset.h) / defaultPreset.w)
        : 1080;

  const [ratioId, setRatioId] = useState<string>(
    initialHandoff ? (matchedHandoffPreset ? matchedHandoffPreset.id : "custom") : defaultRatioId,
  );
  const [customRatioW, setCustomRatioW] = useState(
    initialHandoff && !matchedHandoffPreset ? String(initialHandoff.ratioW) : "16",
  );
  const [customRatioH, setCustomRatioH] = useState(
    initialHandoff && !matchedHandoffPreset ? String(initialHandoff.ratioH) : "10",
  );
  const [widthText, setWidthText] = useState(
    initialHandoff && handoffTargetValid ? String(initialHandoff.targetWidth) : String(startWidth),
  );
  const [lastValidSize, setLastValidSize] = useState<{ width: number; height: number }>(
    initialHandoff && handoffTargetValid
      ? { width: initialHandoff.targetWidth, height: initialHandoff.targetHeight }
      : { width: startWidth, height: startHeight },
  );

  const [loaded, setLoaded] = useState<LoadedImage | null>(null);
  const [reading, setReading] = useState(false);
  const [inputError, setInputError] = useState("");
  const [placement, setPlacement] = useState<Placement>(FIT);
  const [lastPreset, setLastPreset] = useState<"fit" | "fill">(
    initialHandoff ? initialHandoff.framing : "fit",
  );

  const [backdropMode, setBackdropMode] = useState<BackdropMode>(initialBackdropMode);
  const [customColor, setCustomColor] = useState("#DBEAFE");
  const [format, setFormat] = useState<FrameFormat>("png");
  const [quality, setQuality] = useState(QUALITY_DEFAULT);
  // SSR and first client render agree on false; the effect below enables WebP only after a real encode.
  const [webpSupported, setWebpSupported] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [packOpen, setPackOpen] = useState(false);
  const [selectedPackIds, setSelectedPackIds] = useState<SocialPackPresetId[]>(() => [...SOCIAL_PACK_DEFAULT_IDS]);
  const [packExporting, setPackExporting] = useState(false);
  const [packProgress, setPackProgress] = useState<{ done: number; total: number } | null>(null);
  const [sizeReadout, setSizeReadout] = useState<SizeReadout>({ status: "idle", bytes: null, key: "" });
  const busy = exporting || packExporting;
  const [copied, setCopied] = useState(false);
  const imageCopySupported = useImageCopySupported();
  const [exportError, setExportError] = useState("");
  const tracking = useToolTracking(mode === "square" ? "make_square" : "change_ratio", "frame", null);
  const trackingRef = useRef(tracking);
  trackingRef.current = tracking;

  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [workspaceWidth, setWorkspaceWidth] = useState(640);
  const [viewportHeight, setViewportHeight] = useState(860);
  const generationRef = useRef(0);
  const sizeProbeSeqRef = useRef(0);
  const encodeLockRef = useRef<Promise<unknown> | null>(null);
  const exportPriorityRef = useRef(0);
  const exportJobRef = useRef(0);
  const copyTimerRef = useRef<number | null>(null);
  const abortListenersRef = useRef(new Set<() => void>());
  const urlsRef = useRef(new Set<string>());
  const loadedRef = useRef<LoadedImage | null>(null);
  loadedRef.current = loaded;
  const undoClearRef = useRef<{
    loaded: LoadedImage;
    placement: Placement;
    lastPreset: "fit" | "fill";
    timer: ReturnType<typeof setTimeout> | null;
  } | null>(null);
  const dragRef = useRef<{
    id: number;
    x: number;
    y: number;
    placement: Placement;
    cssW: number;
  } | null>(null);

  const activeRatio = useMemo(() => {
    if (mode === "square") {
      return { id: "1:1", w: 1n, h: 1n, display: "1:1", suffix: "square" };
    }
    if (ratioId === "custom") {
      const pw = parsePositive(customRatioW);
      const ph = parsePositive(customRatioH);
      if (!pw.ok || !ph.ok) return null;
      const [rw, rh] = simplifyRatio(pw.value, ph.value);
      if (rw <= 0n || rh <= 0n || rw > 999999n || rh > 999999n) return null;
      return {
        id: "custom",
        w: rw,
        h: rh,
        display: `${customRatioW.trim()}:${customRatioH.trim()}`,
        suffix: `${rw}x${rh}`,
      };
    }
    const found =
      V2_RATIO_PRESETS.find(r => r.id === ratioId) ?? V2_RATIO_PRESETS.find(r => r.id === "9:16")!;
    return {
      id: found.id,
      w: BigInt(found.w),
      h: BigInt(found.h),
      display: `${found.w}:${found.h}`,
      suffix: found.suffix,
    };
  }, [mode, ratioId, customRatioW, customRatioH]);

  const sizeCalc = useMemo(() => {
    const w = parseEdge(widthText);
    if (w === null) return { ok: false as const, error: ERR_WIDTH };
    if (mode === "square") {
      return { ok: true as const, width: w, height: w, exact: true };
    }
    if (!activeRatio) {
      return { ok: false as const, error: "Enter positive ratio numbers (e.g. 16:9 or 1.91:1)." };
    }
    const exactH = frac(BigInt(w) * activeRatio.h, activeRatio.w);
    const h = Number(roundFrac(exactH));
    if (h < EDGE_MIN || h > EDGE_MAX) {
      return {
        ok: false as const,
        error: `Height would be ${h} px. Enter a smaller width so both sides stay within 4096 px.`,
      };
    }
    return { ok: true as const, width: w, height: h, exact: exactH.d === 1n };
  }, [widthText, mode, activeRatio]);

  useEffect(() => {
    if (sizeCalc.ok) {
      setLastValidSize({ width: sizeCalc.width, height: sizeCalc.height });
    }
  }, [sizeCalc]);

  const previewSize = sizeCalc.ok ? { width: sizeCalc.width, height: sizeCalc.height } : lastValidSize;
  const outputSize = sizeCalc.ok ? { width: sizeCalc.width, height: sizeCalc.height } : null;

  const activeSolidColor = useMemo(() => {
    if (backdropMode === "custom") return customColor;
    const found = BACKDROP_SWATCHES.find(s => s.id === backdropMode);
    return found ? found.color : "#FFFFFF";
  }, [backdropMode, customColor]);

  const placed = useMemo(
    () =>
      loaded
        ? clampPlacement(loaded.width, loaded.height, previewSize.width, previewSize.height, placement)
        : FIT,
    [loaded, previewSize.width, previewSize.height, placement],
  );
  const bounds = useMemo(
    () =>
      loaded
        ? zoomBounds(loaded.width, loaded.height, previewSize.width, previewSize.height)
        : { min: 1, max: 3 },
    [loaded, previewSize.width, previewSize.height],
  );
  const layout = useMemo(
    () =>
      loaded
        ? placementLayout(loaded.width, loaded.height, previewSize.width, previewSize.height, placed)
        : null,
    [loaded, previewSize.width, previewSize.height, placed],
  );

  useEffect(() => {
    let cancelled = false;
    const detect = () => {
      try {
        const probe = document.createElement("canvas");
        probe.width = 2;
        probe.height = 2;
        const ctx = probe.getContext("2d");
        if (!ctx) return;
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, 1, 1);
        probe.toBlob(
          blob => {
            if (!cancelled) setWebpSupported(Boolean(blob && blob.size > 0 && blob.type === "image/webp"));
          },
          "image/webp",
          0.92,
        );
      } catch {
        // No canvas encoder (e.g. a DOM shim): WebP simply stays hidden.
      }
    };
    detect();
    return () => {
      cancelled = true;
    };
  }, []);

  const notifyAbortListeners = useCallback(() => {
    abortListenersRef.current.forEach(fn => {
      try {
        fn();
      } catch {
        // Ignore individual listener failures during cancellation.
      }
    });
    abortListenersRef.current.clear();
  }, []);

  // Serialize canvas encodes across size probes and explicit exports so two encodes never run concurrently.
  // Explicit user exports always take priority over queued size probes.
  const runLockedEncode = useCallback(
    async <T,>(fn: () => Promise<T>, priority: "probe" | "export", isCancelled: () => boolean): Promise<T | null> => {
      if (priority === "export") exportPriorityRef.current++;
      try {
        while (encodeLockRef.current) {
          try {
            await encodeLockRef.current;
          } catch {
            // The previous encode's caller handles its own error.
          }
          if (isCancelled() || (priority === "probe" && exportPriorityRef.current > 0)) return null;
        }
        if (isCancelled() || (priority === "probe" && exportPriorityRef.current > 0)) return null;
        const job = fn();
        encodeLockRef.current = job;
        try {
          return await job;
        } finally {
          if (encodeLockRef.current === job) encodeLockRef.current = null;
        }
      } finally {
        if (priority === "export") exportPriorityRef.current = Math.max(0, exportPriorityRef.current - 1);
      }
    },
    [],
  );

  // Real encoded size of the current single-download settings, measured after a short debounce.
  // The key ties a result to the exact inputs it measured, so a stale size is never displayed.
  const outW = outputSize?.width;
  const outH = outputSize?.height;
  const sizeProbeKey =
    loaded && outW !== undefined && outH !== undefined
      ? [loaded.url, outW, outH, placed.zoom, placed.cx, placed.cy, backdropMode, activeSolidColor, format, quality].join("|")
      : "";
  useEffect(() => {
    const seq = ++sizeProbeSeqRef.current;
    if (!loaded || outW === undefined || outH === undefined || busy || reading) {
      setSizeReadout({ status: "idle", bytes: null, key: "" });
      return undefined;
    }
    const key = sizeProbeKey;
    const gen = generationRef.current;
    const stale = () => seq !== sizeProbeSeqRef.current || gen !== generationRef.current;
    setSizeReadout({ status: "measuring", bytes: null, key });
    const probePlacement = { zoom: placed.zoom, cx: placed.cx, cy: placed.cy };
    const timer = window.setTimeout(() => {
      const run = async () => {
        if (stale()) return;
        const probeLayout = placementLayout(
          loaded.width,
          loaded.height,
          outW,
          outH,
          clampPlacement(loaded.width, loaded.height, outW, outH, probePlacement),
        );
        try {
          const blob = await runLockedEncode(
            () => encodeFramedBlob(loaded.img, probeLayout, outW, outH, backdropMode, activeSolidColor, format, quality),
            "probe",
            stale,
          );
          if (blob && !stale()) setSizeReadout({ status: "ready", bytes: blob.size, key });
        } catch {
          // Measurement is optional: fail silently without touching exportError.
          if (!stale()) setSizeReadout({ status: "idle", bytes: null, key });
        }
      };
      void run();
    }, SIZE_PROBE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [
    sizeProbeKey,
    busy,
    reading,
    loaded,
    outW,
    outH,
    placed.zoom,
    placed.cx,
    placed.cy,
    backdropMode,
    activeSolidColor,
    format,
    quality,
    runLockedEncode,
  ]);

  const sizeReadoutFresh = sizeReadout.key === sizeProbeKey;
  const showEncodedSize = !busy && !reading && sizeReadoutFresh && sizeReadout.status === "ready" && sizeReadout.bytes !== null;
  const showEncodedMeasuring =
    !busy &&
    !reading &&
    !showEncodedSize &&
    sizeProbeKey !== "" &&
    (sizeReadout.status === "measuring" || !sizeReadoutFresh);

  useEffect(() => {
    const node = workspaceRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(entries => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) setWorkspaceWidth(w);
    });
    ro.observe(node);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncVh = () => {
      if (window.innerHeight > 0) setViewportHeight(window.innerHeight);
    };
    syncVh();
    window.addEventListener("resize", syncVh);
    return () => window.removeEventListener("resize", syncVh);
  }, []);

  const discardUndoClear = useCallback(() => {
    const snap = undoClearRef.current;
    if (!snap) return;
    if (snap.timer !== null) clearTimeout(snap.timer);
    if (loadedRef.current?.url !== snap.loaded.url) {
      URL.revokeObjectURL(snap.loaded.url);
      urlsRef.current.delete(snap.loaded.url);
    }
    undoClearRef.current = null;
  }, []);

  useEffect(
    () => () => {
      generationRef.current++;
      notifyAbortListeners();
      if (undoClearRef.current?.timer !== null && undoClearRef.current?.timer !== undefined) {
        clearTimeout(undoClearRef.current.timer);
        undoClearRef.current = null;
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      urlsRef.current.forEach(url => URL.revokeObjectURL(url));
      urlsRef.current.clear();
    },
    [notifyAbortListeners],
  );

  const loadedNearMatch = useMemo(() => {
    if (mode !== "ratio" || !loaded) return null;
    const matched = matchImageRatio(loaded.width, loaded.height);
    if (!matched || matched.kind !== "near") return null;
    if (matched.targetWidth > EDGE_MAX || matched.targetHeight > EDGE_MAX) return null;
    return matched;
  }, [mode, loaded]);

  const applyRatioTarget = useCallback(
    (
      preset: V2RatioHandoffPreset,
      sourceImage?: { width: number; height: number } | null,
    ) => {
      const matchedPreset = V2_RATIO_PRESETS.find(
        r => r.id === preset.ratioLabel && r.id !== "custom",
      );
      if (matchedPreset) {
        setRatioId(matchedPreset.id);
      } else {
        setRatioId("custom");
        setCustomRatioW(String(preset.ratioW));
        setCustomRatioH(String(preset.ratioH));
      }
      const validTarget =
        preset.targetWidth >= EDGE_MIN &&
        preset.targetWidth <= EDGE_MAX &&
        preset.targetHeight >= EDGE_MIN &&
        preset.targetHeight <= EDGE_MAX;
      if (validTarget) {
        setWidthText(String(preset.targetWidth));
        setLastValidSize({ width: preset.targetWidth, height: preset.targetHeight });
      }
      setLastPreset(preset.framing);
      if (sourceImage && validTarget) {
        setPlacement(
          preset.framing === "fill"
            ? fillPlacement(
                sourceImage.width,
                sourceImage.height,
                preset.targetWidth,
                preset.targetHeight,
              )
            : FIT,
        );
      } else {
        setPlacement(FIT);
      }
    },
    [],
  );

  const readFile = useCallback(
    async (file?: File | null, handoffPreset?: V2RatioHandoffPreset | null) => {
      if (!file) return;
      const id = ++generationRef.current;
      notifyAbortListeners();
      dragRef.current = null;
      setInputError("");
      setExportError("");
      if (!isCandidateType(file.type)) {
        setReading(false);
        setInputError(ERR_READ);
        fileController.clear();
        return;
      }
      if (file.size > INPUT_MAX_BYTES) {
        setReading(false);
        setInputError(ERR_BYTES);
        fileController.clear();
        return;
      }
      const url = URL.createObjectURL(file);
      urlsRef.current.add(url);
      setReading(true);
      try {
        // Decoding through <img> applies EXIF orientation without executing embedded SVG scripts.
        const img = new Image();
        img.src = url;
        await img.decode();
        if (id !== generationRef.current) {
          URL.revokeObjectURL(url);
          urlsRef.current.delete(url);
          return;
        }
        if (!img.naturalWidth || !img.naturalHeight) throw new Error("decode");
        if (img.naturalWidth * img.naturalHeight > INPUT_MAX_PIXELS) throw new Error("pixels");
        const nextLoaded: LoadedImage = {
          img,
          url,
          name: file.name || "Pasted image",
          width: img.naturalWidth,
          height: img.naturalHeight,
          identity: `${img.naturalWidth}x${img.naturalHeight}:${file.size}:${id}`,
        };
        discardUndoClear();
        dismissToast();
        setLoaded(prev => {
          if (prev) {
            URL.revokeObjectURL(prev.url);
            urlsRef.current.delete(prev.url);
          }
          return nextLoaded;
        });
        if (handoffPreset && mode === "ratio") {
          applyRatioTarget(handoffPreset, nextLoaded);
        } else {
          setPlacement(FIT);
          setLastPreset("fit");
        }
        trackingRef.current.imageRead(`${img.naturalWidth}x${img.naturalHeight}:${file.size}`);
      } catch (err) {
        URL.revokeObjectURL(url);
        urlsRef.current.delete(url);
        if (id === generationRef.current) {
          fileController.clear();
          setInputError(err instanceof Error && err.message === "pixels" ? ERR_PIXELS : ERR_READ);
        }
      } finally {
        if (id === generationRef.current) setReading(false);
      }
    },
    [applyRatioTarget, discardUndoClear, dismissToast, fileController, mode, notifyAbortListeners],
  );

  useEffect(() => {
    const pending = consumeV2PendingImage();
    const pendingPreset = mode === "ratio" ? consumeV2PendingRatioPreset() : null;
    if (pending) void readFile(pending, pendingPreset);
  }, [mode, readFile]);

  const restoreCleared = useCallback(() => {
    const snap = undoClearRef.current;
    if (!snap) return;
    if (snap.timer !== null) clearTimeout(snap.timer);
    undoClearRef.current = null;
    dragRef.current = null;
    setInputError("");
    setExportError("");
    setLoaded(snap.loaded);
    setPlacement(snap.placement);
    setLastPreset(snap.lastPreset);
    dismissToast();
  }, [dismissToast]);

  const restoreClearedRef = useRef(restoreCleared);
  restoreClearedRef.current = restoreCleared;

  const clearImage = useCallback(() => {
    generationRef.current++;
    notifyAbortListeners();
    dragRef.current = null;
    fileController.clear();
    setReading(false);
    const current = loadedRef.current;
    if (current) {
      discardUndoClear();
      const snapshotPlacement = clampPlacement(
        current.width,
        current.height,
        previewSize.width,
        previewSize.height,
        placement,
      );
      const timer = setTimeout(() => {
        discardUndoClear();
      }, 10_000);
      undoClearRef.current = {
        loaded: current,
        placement: snapshotPlacement,
        lastPreset,
        timer,
      };
      setLoaded(null);
      showToast({
        message: "Image removed",
        actionLabel: "Undo",
        shortcutHint: formatComboInline({ key: "z", mod: true }, isMac),
        onAction: () => restoreClearedRef.current(),
        durationMs: 8000,
      });
    } else {
      setLoaded(null);
    }
    setInputError("");
    setExportError("");
    setPlacement(FIT);
    setLastPreset("fit");
  }, [
    discardUndoClear,
    fileController,
    isMac,
    lastPreset,
    notifyAbortListeners,
    placement,
    previewSize.height,
    previewSize.width,
    showToast,
  ]);

  const handleReject = useCallback((rejected: FileRejection[]) => {
    const first = rejected[0];
    if (!first) return;
    setInputError(first.reasons.includes("file-too-large") ? ERR_BYTES : ERR_READ);
  }, []);

  const stageCssBox = useMemo(() => {
    const ar = previewSize.width / Math.max(1, previewSize.height);
    const maxW = Math.max(200, Math.min(560, workspaceWidth - 40));
    const maxH = Math.max(220, Math.min(460, Math.round(viewportHeight * 0.56)));
    const width = ar >= maxW / maxH ? maxW : Math.round(maxH * ar);
    const height = Math.max(80, Math.round(width / ar));
    return { width, height };
  }, [previewSize.width, previewSize.height, workspaceWidth, viewportHeight]);

  useEffect(() => {
    const node = canvasRef.current;
    if (!node || !loaded || !layout) return;
    const frame = requestAnimationFrame(() => {
      const dpr = window.devicePixelRatio || 1;
      const pxW = Math.max(1, Math.round(stageCssBox.width * dpr));
      const pxH = Math.max(1, Math.round(stageCssBox.height * dpr));
      if (node.width !== pxW || node.height !== pxH) {
        node.width = pxW;
        node.height = pxH;
      }
      const ctx = node.getContext("2d");
      if (ctx) {
        drawFramedScene(
          ctx,
          loaded.img,
          layout,
          previewSize.width,
          previewSize.height,
          backdropMode,
          activeSolidColor,
          pxW / previewSize.width,
          { previewCheckerboard: true },
        );
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [
    loaded,
    layout,
    stageCssBox.width,
    stageCssBox.height,
    previewSize.width,
    previewSize.height,
    backdropMode,
    activeSolidColor,
  ]);

  const editable = Boolean(loaded) && !busy;

  const updatePlacement = useCallback(
    (updater: (curr: Placement, w: number, h: number) => Placement) => {
      if (!loaded || busy) return;
      const { width: w, height: h } = loaded;
      setPlacement(curr =>
        updater(clampPlacement(w, h, previewSize.width, previewSize.height, curr), w, h),
      );
    },
    [loaded, busy, previewSize.width, previewSize.height],
  );

  const applyFit = useCallback(() => {
    dragRef.current = null;
    setLastPreset("fit");
    updatePlacement(() => FIT);
  }, [updatePlacement]);

  const applyFill = useCallback(() => {
    dragRef.current = null;
    setLastPreset("fill");
    updatePlacement((_, w, h) => fillPlacement(w, h, previewSize.width, previewSize.height));
  }, [updatePlacement, previewSize.width, previewSize.height]);

  const activeFramingValue = useMemo(() => {
    if (!loaded) return lastPreset;
    const near = (a: number, b: number) => Math.abs(a - b) <= 1e-5 * Math.max(1, Math.abs(b));
    const matches = (t: Placement) =>
      near(placed.zoom, t.zoom) && near(placed.cx, t.cx) && near(placed.cy, t.cy);
    const fitTarget = clampPlacement(
      loaded.width,
      loaded.height,
      previewSize.width,
      previewSize.height,
      FIT,
    );
    const fillTarget = fillPlacement(
      loaded.width,
      loaded.height,
      previewSize.width,
      previewSize.height,
    );
    const isFit = matches(fitTarget);
    const isFill = matches(fillTarget);
    if (isFit && isFill) return lastPreset;
    if (isFit) return "fit";
    if (isFill) return "fill";
    return null;
  }, [loaded, placed, previewSize.width, previewSize.height, lastPreset]);

  const isNearTargetApplied = Boolean(
    loadedNearMatch &&
      sizeCalc.ok &&
      sizeCalc.width === loadedNearMatch.targetWidth &&
      sizeCalc.height === loadedNearMatch.targetHeight &&
      activeFramingValue === (loadedNearMatch.action === "crop" ? "fill" : "fit"),
  );

  const zoomTo = useCallback(
    (zoom: number, anchor = { x: 0.5, y: 0.5 }) => {
      if (dragRef.current) return;
      updatePlacement((curr, w, h) =>
        zoomPlacementAt(w, h, previewSize.width, previewSize.height, curr, zoom, anchor),
      );
    },
    [updatePlacement, previewSize.width, previewSize.height],
  );

  const zoomBy = useCallback(
    (factor: number, anchor?: { x: number; y: number }) => zoomTo(placed.zoom * factor, anchor),
    [zoomTo, placed.zoom],
  );

  useEffect(() => {
    const node = workspaceRef.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      // Non-passive listener intercepts Ctrl/Cmd+wheel zoom without zooming the browser page.
      if (event.defaultPrevented || (!event.metaKey && !event.ctrlKey) || !loaded) return;
      event.preventDefault();
      if (busy || dragRef.current || !Number.isFinite(event.deltaY)) return;
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
      const delta = Math.max(-500, Math.min(500, event.deltaY * unit));
      zoomBy(Math.exp(-delta * 0.002), {
        x: (event.clientX - rect.left) / rect.width,
        y: (event.clientY - rect.top) / rect.height,
      });
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [loaded, busy, zoomBy]);

  const panByArrow = useCallback(
    (dxSign: number, dySign: number, shiftKey: boolean) => {
      if (!editable || dragRef.current) return;
      const step =
        Math.max(1, Math.min(previewSize.width, previewSize.height) * 0.01) * (shiftKey ? 10 : 1);
      updatePlacement((curr, w, h) =>
        movePlacement(w, h, previewSize.width, previewSize.height, curr, dxSign * step, dySign * step),
      );
    },
    [editable, previewSize.height, previewSize.width, updatePlacement],
  );

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!editable || event.button !== 0) return;
    event.currentTarget.focus({ preventScroll: true });
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Synthetic pointer events in tests may not have an active hardware pointer.
    }
    dragRef.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      placement: placed,
      cssW: Math.max(1, stageCssBox.width),
    };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const start = dragRef.current;
    if (!start || start.id !== event.pointerId || !loaded || busy) return;
    const perCss = previewSize.width / start.cssW;
    setPlacement(
      movePlacement(
        loaded.width,
        loaded.height,
        previewSize.width,
        previewSize.height,
        start.placement,
        (event.clientX - start.x) * perCss,
        (event.clientY - start.y) * perCss,
      ),
    );
  };

  const onPointerEnd = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current?.id === event.pointerId) dragRef.current = null;
  };

  const handleSelectRatio = (nextId: string | null) => {
    if (!nextId) return;
    setRatioId(nextId);
    const preset = V2_RATIO_PRESETS.find(r => r.id === nextId);
    trackingRef.current.preset(nextId);
    if (preset && nextId !== "custom") {
      setWidthText(String(preset.defaultWidth));
    }
    setExportError("");
  };

  const handleDownload = async () => {
    if (!loaded || !outputSize || busy || reading) return;
    const id = generationRef.current;
    const jobId = ++exportJobRef.current;
    const { width, height } = outputSize;
    const suffix = activeRatio?.suffix ?? "frame";
    const activeFormat = format;
    const activeQuality = quality;
    const activeBackdrop = backdropMode;
    const solid = activeSolidColor;
    const snapLoaded = loaded;
    dragRef.current = null;
    setExporting(true);
    setExportError("");
    try {
      // Clamp against the export frame exactly as the preview does, so the file matches what is shown.
      const exportPlacement = clampPlacement(snapLoaded.width, snapLoaded.height, width, height, placement);
      const exportLayout = placementLayout(snapLoaded.width, snapLoaded.height, width, height, exportPlacement);
      const blob = await runLockedEncode(
        () =>
          encodeFramedBlob(
            snapLoaded.img,
            exportLayout,
            width,
            height,
            activeBackdrop,
            solid,
            activeFormat,
            activeQuality,
          ),
        "export",
        () => id !== generationRef.current,
      );
      if (!blob || id !== generationRef.current) return;
      const dlUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = dlUrl;
      link.download = frameFilename(snapLoaded.name, activeFormat, suffix);
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(dlUrl), 10_000);
      trackingRef.current.imageExport(`${snapLoaded.identity}:${activeFormat}:${width}x${height}`);
    } catch {
      if (id === generationRef.current) setExportError(ERR_DOWNLOAD);
    } finally {
      if (exportJobRef.current === jobId) setExporting(false);
    }
  };

  const handleCopy = async (notifyToast = false) => {
    if (!loaded || !outputSize || busy || reading || !imageCopySupported) return;
    const id = generationRef.current;
    const jobId = ++exportJobRef.current;
    const { width, height } = outputSize;
    const activeBackdrop = backdropMode;
    const solid = activeSolidColor;
    const snapLoaded = loaded;
    dragRef.current = null;
    setExporting(true);
    setExportError("");
    try {
      const exportPlacement = clampPlacement(snapLoaded.width, snapLoaded.height, width, height, placement);
      const exportLayout = placementLayout(snapLoaded.width, snapLoaded.height, width, height, exportPlacement);
      const res = await copyPngBlobSafe(() => {
        let cleanupAbort: (() => void) | undefined;
        const abortPromise = new Promise<never>((_, reject) => {
          if (id !== generationRef.current) {
            reject(new Error("cancelled"));
            return;
          }
          const onAbort = () => reject(new Error("cancelled"));
          abortListenersRef.current.add(onAbort);
          cleanupAbort = () => abortListenersRef.current.delete(onAbort);
        });
        const encodePromise = runLockedEncode(
          () => encodeFramedBlob(snapLoaded.img, exportLayout, width, height, activeBackdrop, solid, "png"),
          "export",
          () => id !== generationRef.current,
        ).then(blob => {
          if (!blob || id !== generationRef.current) throw new Error("cancelled");
          return blob;
        });
        // Prevent unhandled rejections if abortPromise wins the race before encodePromise settles.
        encodePromise.catch(() => {});
        return Promise.race([encodePromise, abortPromise]).finally(() => {
          cleanupAbort?.();
        });
      });
      if (id !== generationRef.current) return;
      if (res.ok) {
        trackingRef.current.copy(`${snapLoaded.identity}:png:${width}x${height}`);
        setCopied(true);
        if (notifyToast) {
          showToast({ message: "Copied PNG to clipboard" });
        }
        if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = window.setTimeout(() => {
          copyTimerRef.current = null;
          setCopied(false);
        }, 1800);
      } else {
        setExportError(res.message);
      }
    } catch {
      if (id === generationRef.current) {
        setExportError("Could not copy image to clipboard. Use Download image instead.");
      }
    } finally {
      if (exportJobRef.current === jobId) setExporting(false);
    }
  };

  const togglePackId = (id: SocialPackPresetId, checked: boolean) => {
    setSelectedPackIds(prev => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      // Keep canonical preset order regardless of click order.
      return SOCIAL_PACK_PRESETS.filter(p => next.has(p.id)).map(p => p.id);
    });
    setExportError("");
  };

  const handlePackDownload = async () => {
    if (!loaded || selectedPackIds.length === 0 || busy || reading) return;
    const id = generationRef.current;
    const jobId = ++exportJobRef.current;
    // Current framing preset (or the last explicit one after a custom pan/zoom), applied centered to every size.
    const framingMode: "fit" | "fill" =
      activeFramingValue === "fill" ? "fill" : activeFramingValue === "fit" ? "fit" : lastPreset;
    const activeFormat = format;
    const activeQuality = quality;
    const activeBackdrop = backdropMode;
    const solid = activeSolidColor;
    const snapLoaded = loaded;
    const selectedIds = [...selectedPackIds];
    dragRef.current = null;
    setPackExporting(true);
    setPackProgress({ done: 0, total: selectedIds.length });
    setExportError("");
    try {
      const res = await exportSocialPackZip({
        selectedIds,
        sourceName: snapLoaded.name,
        format: activeFormat,
        isAborted: () => id !== generationRef.current,
        encodePreset: async preset => {
          const presetLayout = socialPackLayout(snapLoaded.width, snapLoaded.height, preset, framingMode);
          const blob = await runLockedEncode(
            () =>
              encodeFramedBlob(
                snapLoaded.img,
                presetLayout,
                preset.width,
                preset.height,
                activeBackdrop,
                solid,
                activeFormat,
                activeQuality,
              ),
            "export",
            () => id !== generationRef.current,
          );
          if (!blob) throw new Error("cancelled");
          if (id === generationRef.current && exportJobRef.current === jobId) {
            setPackProgress(prev => (prev ? { ...prev, done: prev.done + 1 } : null));
          }
          return blob;
        },
      });
      // Replaced or removed mid-export: discard silently, no download and no error.
      if (!res || id !== generationRef.current) return;
      const dlUrl = URL.createObjectURL(res.blob);
      const link = document.createElement("a");
      link.href = dlUrl;
      link.download = res.filename;
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(dlUrl), 10_000);
      trackingRef.current.preset(`pack_zip_${res.count}`);
      trackingRef.current.imageExport(`${snapLoaded.identity}:zip:${res.count}:${activeFormat}`);
    } catch {
      if (id === generationRef.current) setExportError(ERR_DOWNLOAD);
    } finally {
      if (exportJobRef.current === jobId) {
        setPackExporting(false);
        setPackProgress(null);
      }
    }
  };

  const activeWidthChips: readonly number[] =
    mode === "ratio" ? (V2_RATIO_PRESETS.find(r => r.id === ratioId)?.widthChips ?? []) : [];

  const zoomSliderSpan = Math.max(0.001, Math.log(Math.max(bounds.max, bounds.min + 0.001)) - Math.log(bounds.min));
  const zoomNormalized = loaded
    ? Math.max(0, Math.min(100, Math.round(((Math.log(placed.zoom) - Math.log(bounds.min)) / zoomSliderSpan) * 100)))
    : 0;
  const zoomPercentText = `${Math.round(placed.zoom * 100)}%`;

  const editorShortcuts: ToolShortcutDef[] = [
    {
      id: "open-image",
      group: "file",
      label: "Choose or replace image",
      combo: { key: "o", mod: true },
      aliases: [{ key: "k", mod: true, shift: true }],
      extraCombos: [{ key: "k", mod: true, shift: true }],
      allowInInput: true,
      when: () => !reading,
      handler: () => {
        fileController.open();
      },
    },
    {
      id: "remove-image",
      group: "file",
      label: "Remove image",
      combo: { key: "backspace" },
      aliases: [{ key: "backspace", mod: true }],
      extraCombos: [
        { key: "delete" },
        { key: "backspace", mod: true },
        { key: "delete", mod: true },
      ],
      when: () => Boolean(loaded),
      handler: () => {
        clearImage();
      },
    },
    {
      id: "undo-remove",
      group: "file",
      label: "Undo remove",
      combo: { key: "z", mod: true },
      when: () => Boolean(!loaded && undoClearRef.current),
      handler: () => {
        restoreCleared();
      },
    },
    {
      id: "zoom-in",
      group: "canvas",
      label: "Zoom in",
      combo: { key: "+", mod: true },
      aliases: [{ key: "+" }],
      extraCombos: [{ key: "=", mod: true }, { key: "+" }, { key: "=" }],
      when: () => editable,
      handler: () => {
        zoomBy(ZOOM_STEP);
      },
    },
    {
      id: "zoom-out",
      group: "canvas",
      label: "Zoom out",
      combo: { key: "-", mod: true },
      aliases: [{ key: "-" }],
      extraCombos: [{ key: "-" }],
      when: () => editable,
      handler: () => {
        zoomBy(1 / ZOOM_STEP);
      },
    },
    {
      id: "zoom-reset",
      group: "canvas",
      label: "Reset to Fit (100%)",
      combo: { key: "0", mod: true },
      aliases: [{ key: "0" }],
      extraCombos: [{ key: "0" }],
      when: () => editable,
      handler: () => {
        applyFit();
        showToast({ message: "Reset to Fit (100%)" });
      },
    },
    {
      id: "fit-whole",
      group: "canvas",
      label: "Fit whole image",
      combo: { key: "1", shift: true },
      when: () => editable,
      handler: () => {
        applyFit();
      },
    },
    {
      id: "crop-fill",
      group: "canvas",
      label: "Crop to fill",
      combo: { key: "2", shift: true },
      when: () => editable,
      handler: () => {
        applyFill();
      },
    },
    {
      id: "toggle-framing",
      group: "canvas",
      label: "Toggle Fit / Fill",
      combo: { key: "f" },
      when: () => editable,
      handler: () => {
        if (activeFramingValue === "fill") applyFit();
        else applyFill();
      },
    },
    {
      id: "pan-left",
      group: "canvas",
      label: "Pan left",
      combo: { key: "arrowleft" },
      extraCombos: [{ key: "arrowleft", shift: true }],
      hiddenInHelp: true,
      when: () => editable && !dragRef.current,
      handler: event => {
        panByArrow(-1, 0, event.shiftKey);
      },
    },
    {
      id: "pan-right",
      group: "canvas",
      label: "Pan right",
      combo: { key: "arrowright" },
      extraCombos: [{ key: "arrowright", shift: true }],
      hiddenInHelp: true,
      when: () => editable && !dragRef.current,
      handler: event => {
        panByArrow(1, 0, event.shiftKey);
      },
    },
    {
      id: "pan-up",
      group: "canvas",
      label: "Pan up",
      combo: { key: "arrowup" },
      extraCombos: [{ key: "arrowup", shift: true }],
      hiddenInHelp: true,
      when: () => editable && !dragRef.current,
      handler: event => {
        panByArrow(0, -1, event.shiftKey);
      },
    },
    {
      id: "pan-down",
      group: "canvas",
      label: "Pan down",
      combo: { key: "arrowdown" },
      extraCombos: [{ key: "arrowdown", shift: true }],
      hiddenInHelp: true,
      when: () => editable && !dragRef.current,
      handler: event => {
        panByArrow(0, 1, event.shiftKey);
      },
    },
    {
      id: "download-image",
      group: "export",
      label: "Download image",
      combo: { key: "s", mod: true },
      aliases: [{ key: "e", mod: true, shift: true }],
      extraCombos: [{ key: "e", mod: true, shift: true }],
      allowInInput: true,
      when: () => Boolean(loaded && outputSize && !busy && !reading),
      handler: () => {
        void handleDownload();
        showToast({ message: `Downloading ${format === "jpeg" ? "JPG" : format.toUpperCase()}…` });
      },
    },
    ...(mode === "ratio"
      ? [
          {
            id: "download-pack-zip",
            group: "export" as const,
            label: "Download Social Pack ZIP",
            combo: { key: "s", mod: true, shift: true },
            allowInInput: true,
            when: () => Boolean(loaded && selectedPackIds.length > 0 && !busy && !reading),
            handler: () => {
              void handlePackDownload();
              showToast({ message: `Packing ${selectedPackIds.length} sizes into ZIP…` });
            },
          },
        ]
      : []),
    {
      id: "copy-png",
      group: "export",
      label: "Copy as PNG",
      combo: { key: "c", mod: true, shift: true },
      aliases: [{ key: "c", mod: true }],
      extraCombos: [{ key: "c", mod: true }],
      when: () => Boolean(loaded && outputSize && !busy && !reading && imageCopySupported),
      handler: event => {
        if (!event.shiftKey && hasNonEmptyTextSelection()) return false;
        void handleCopy(true);
        return true;
      },
    },
  ];

  const editorDisplayExtras = useMemo<ShortcutDisplayItem[]>(
    () => [
      {
        id: "paste-image",
        group: "file",
        label: "Paste image from clipboard",
        combo: { key: "v", mod: true },
      },
      {
        id: "pan-arrows",
        group: "canvas",
        label: "Pan image",
        customTokens: ["←", "↑", "↓", "→"],
        note: "10× with Shift",
      },
      {
        id: "wheel-zoom",
        group: "canvas",
        label: "Zoom at cursor",
        customTokens: [isMac ? "⌘" : "Ctrl", "Scroll"],
      },
    ],
    [isMac],
  );

  useToolShortcuts({
    scopeTitle: mode === "square" ? "Make Image Square" : "Change Image Aspect Ratio",
    shortcuts: editorShortcuts,
    displayExtras: editorDisplayExtras,
  });

  return (
    <section
      ref={setShellEl}
      aria-label={mode === "square" ? "Make image square" : "Change image aspect ratio"}
      className="mt-4 space-y-3.5 sm:mt-8 sm:space-y-4"
    >
      <FileInput
        controller={fileController}
        accept={["image/*", "application/octet-stream"]}
        maxSize={INPUT_MAX_BYTES}
        onValueChange={files => {
          const f = files[0];
          if (f) void readFile(f);
        }}
        onReject={handleReject}
      >
        {loaded && (
          <FileInputDropzone
            pasteTarget="document"
            className="v2-dropzone v2-dropzone--loaded"
            data-testid="v2-editor-file-bar"
          >
            <div className="v2-file-bar">
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src={loaded.url}
                  alt=""
                  className="h-9 w-9 shrink-0 rounded-md border border-border bg-muted object-cover"
                />
                <span className="truncate text-sm font-semibold text-foreground">{loaded.name}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {/* Replace and Remove stay enabled during export: they bump the generation and abort it. */}
                <FileInputTrigger
                  className="v2-btn v2-btn--outline v2-btn--sm"
                  title={`Replace image (${formatComboInline({ key: "o", mod: true }, isMac)})`}
                  data-testid="v2-replace-image"
                >
                  <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Replace</span>
                </FileInputTrigger>
                <Button
                  onClick={clearImage}
                  className="v2-btn v2-btn--ghost v2-btn--sm"
                  title={`Remove image (${formatComboInline({ key: "backspace" }, isMac)})`}
                  data-testid="v2-remove-image"
                >
                  <X aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </Button>
              </div>
            </div>
          </FileInputDropzone>
        )}

        <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_22.5rem]">
          <div ref={workspaceRef} className="v2-stage-card min-h-[15rem] sm:min-h-[26rem] lg:sticky lg:top-4">
            {!loaded ? (
              <FileInputDropzone
                pasteTarget="document"
                className="v2-dropzone flex flex-col items-center justify-center p-6 text-center"
                style={{
                  width: `${stageCssBox.width}px`,
                  height: `${stageCssBox.height}px`,
                  maxWidth: "100%",
                }}
              >
                <span className="v2-dropzone-icon mb-2" aria-hidden="true">
                  <ImagePlus className="h-4 w-4" />
                </span>
                <p className="text-sm font-semibold text-foreground">
                  Drop or paste an image here
                </p>
                <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                  <FileInputTrigger
                    className="v2-btn v2-btn--primary v2-btn--sm"
                    disabled={reading}
                    title={`Choose image (${formatComboInline({ key: "o", mod: true }, isMac)})`}
                    data-testid="v2-empty-open"
                  >
                    <ImagePlus aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Choose image</span>
                  </FileInputTrigger>
                  <Button
                    onClick={() => {
                      void loadSamplePhotoFile("landscape").then(f => readFile(f));
                    }}
                    disabled={reading}
                    className="v2-btn v2-btn--outline v2-btn--sm"
                    data-testid="v2-try-sample"
                  >
                    <span>Try sample</span>
                  </Button>
                </div>
                {inputError && (
                  <p role="alert" className="mt-2.5 text-xs font-medium text-destructive">
                    {inputError}
                  </p>
                )}
              </FileInputDropzone>
            ) : (
              <canvas
                ref={canvasRef}
                role="img"
                aria-label={`Preview of ${loaded.name} at ${previewSize.width} × ${previewSize.height} px, zoom ${zoomPercentText}`}
                data-testid={mode === "square" ? "square-preview" : "ratio-preview"}
                tabIndex={0}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerEnd}
                onPointerCancel={onPointerEnd}
                style={{
                  width: `${stageCssBox.width}px`,
                  height: `${stageCssBox.height}px`,
                }}
                className="sq-canvas sq-canvas--crop shadow-[0_0_0_1px_var(--color-muted-foreground),0_16px_36px_-18px_rgba(0,0,0,0.3)]"
              />
            )}
          </div>

          <div className="v2-panel space-y-4">
            {mode === "ratio" && loaded && loadedNearMatch && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-muted-foreground"
                data-testid="v2-editor-near-match"
              >
                <span>
                  Near <strong className="font-semibold text-foreground">{loadedNearMatch.label}</strong>
                  {" · "}
                  <span className="num">{loadedNearMatch.adjustment}</span>
                </span>
                {isNearTargetApplied ? (
                  <span
                    className="inline-flex items-center gap-1 font-medium text-foreground"
                    data-testid="v2-editor-near-applied"
                  >
                    <Check aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
                    Exact size applied
                  </span>
                ) : (
                  <Button
                    disabled={busy}
                    onClick={() => {
                      applyRatioTarget(
                        {
                          ratioLabel: loadedNearMatch.label,
                          ratioW: loadedNearMatch.ratioW,
                          ratioH: loadedNearMatch.ratioH,
                          targetWidth: loadedNearMatch.targetWidth,
                          targetHeight: loadedNearMatch.targetHeight,
                          framing: loadedNearMatch.action === "crop" ? "fill" : "fit",
                        },
                        loaded,
                      );
                      setExportError("");
                      trackingRef.current.preset("near_fix");
                    }}
                    className="v2-btn v2-btn--outline v2-btn--sm"
                    data-testid="v2-editor-apply-near"
                  >
                    <span>Apply exact size</span>
                  </Button>
                )}
              </div>
            )}

            {mode === "ratio" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground" id="v2-ratio-lbl">
                    Aspect ratio
                  </span>
                  {activeRatio && (
                    <span className="num text-xs font-semibold text-foreground">
                      {activeRatio.display}
                    </span>
                  )}
                </div>
                <RadioGroup
                  aria-labelledby="v2-ratio-lbl"
                  value={ratioId}
                  disabled={busy}
                  onValueChange={handleSelectRatio}
                  className="grid grid-cols-3 gap-1.5"
                >
                  {V2_RATIO_PRESETS.map(r => (
                    <Radio
                      key={r.id}
                      value={r.id}
                      className="v2-preset-card"
                      data-testid={`v2-ratio-${r.id}`}
                    >
                      <span className="num text-xs font-bold text-foreground">{r.label}</span>
                      <span className="w-full truncate text-[11px] leading-tight">{r.scenario}</span>
                    </Radio>
                  ))}
                </RadioGroup>

                {ratioId === "custom" && (
                  <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2 pt-1">
                    <Field className="v2-field">
                      <FieldLabel className="v2-field-label">Ratio W</FieldLabel>
                      <div className="v2-input-box">
                        <Input
                          inputMode="decimal"
                          value={customRatioW}
                          disabled={busy}
                          onValueChange={setCustomRatioW}
                          className="v2-input num"
                          data-testid="v2-custom-ratio-w"
                        />
                      </div>
                    </Field>
                    <span className="pb-2 font-display text-base font-bold text-muted-foreground" aria-hidden="true">
                      :
                    </span>
                    <Field className="v2-field">
                      <FieldLabel className="v2-field-label">Ratio H</FieldLabel>
                      <div className="v2-input-box">
                        <Input
                          inputMode="decimal"
                          value={customRatioH}
                          disabled={busy}
                          onValueChange={setCustomRatioH}
                          className="v2-input num"
                          data-testid="v2-custom-ratio-h"
                        />
                      </div>
                    </Field>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">Framing</span>
                <output className="num text-xs font-medium text-muted-foreground" aria-label="Zoom">
                  {zoomPercentText}
                </output>
              </div>

              <SegmentedControl
                aria-label="Framing"
                value={activeFramingValue}
                disabled={!editable}
                onValueChange={val => {
                  if (val === "fit") applyFit();
                  else if (val === "fill") applyFill();
                }}
                className="v2-seg v2-seg--block"
                data-testid="v2-framing-control"
              >
                <SegmentedControlIndicator className="v2-seg-indicator" />
                <SegmentedControlItem
                  value="fit"
                  className="v2-seg-item"
                  data-testid="v2-framing-fit"
                >
                  Fit whole image
                </SegmentedControlItem>
                <SegmentedControlItem
                  value="fill"
                  className="v2-seg-item"
                  data-testid="v2-framing-fill"
                >
                  Crop to fill
                </SegmentedControlItem>
              </SegmentedControl>

              <div className="flex items-center gap-2 pt-0.5">
                <Button
                  aria-label="Zoom out"
                  disabled={!editable || placed.zoom <= bounds.min + 1e-5}
                  onClick={() => zoomBy(1 / ZOOM_STEP)}
                  className="v2-icon-btn"
                >
                  <Minus aria-hidden="true" className="h-3.5 w-3.5" />
                </Button>

                <Slider
                  aria-label="Zoom level"
                  min={0}
                  max={100}
                  step={1}
                  disabled={!editable}
                  value={zoomNormalized}
                  onValueChange={pct => {
                    if (!loaded) return;
                    const targetLog = Math.log(bounds.min) + (pct / 100) * zoomSliderSpan;
                    zoomTo(Math.exp(targetLog));
                  }}
                  className="v2-slider"
                >
                  <SliderControl>
                    <SliderTrack>
                      <SliderIndicator />
                      <SliderThumb aria-label="Zoom level" />
                    </SliderTrack>
                  </SliderControl>
                </Slider>

                <Button
                  aria-label="Zoom in"
                  disabled={!editable || placed.zoom >= bounds.max - 1e-5}
                  onClick={() => zoomBy(ZOOM_STEP)}
                  className="v2-icon-btn"
                >
                  <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Field className="v2-field" invalid={!sizeCalc.ok}>
                <FieldLabel className="v2-field-label">
                  {mode === "square" ? "Output size (px)" : "Width (px)"}
                </FieldLabel>
                <div className="v2-input-box">
                  <Input
                    inputMode="numeric"
                    autoComplete="off"
                    spellCheck={false}
                    disabled={busy}
                    value={widthText}
                    aria-invalid={!sizeCalc.ok}
                    onValueChange={val => {
                      setWidthText(val);
                      setExportError("");
                    }}
                    className="v2-input num"
                    data-testid="v2-width-input"
                  />
                  <span className="v2-readout-unit num" aria-hidden="true">
                    px
                  </span>
                </div>
              </Field>

              {mode === "ratio" && activeWidthChips.length > 0 && (
                <div className="grid grid-cols-4 gap-1.5">
                  {activeWidthChips.map(px => (
                    <Button
                      key={px}
                      aria-label={`${px} px wide`}
                      disabled={busy}
                      data-active={widthText.trim() === String(px) ? "" : undefined}
                      onClick={() => {
                        setWidthText(String(px));
                        setExportError("");
                        trackingRef.current.preset(`px_${px}`);
                      }}
                      className="v2-chip-btn num"
                      data-testid={`v2-width-chip-${px}`}
                    >
                      {px}
                    </Button>
                  ))}
                </div>
              )}

              {mode === "square" && (
                <div className="grid grid-cols-4 gap-1.5">
                  {SQUARE_SIZE_PRESETS.map(px => (
                    <button
                      key={px}
                      type="button"
                      disabled={exporting}
                      data-active={widthText.trim() === px ? "" : undefined}
                      onClick={() => {
                        trackingRef.current.preset(`sq_${px}`);
                        setWidthText(px);
                        setExportError("");
                      }}
                      className="v2-chip-btn num"
                      data-testid={`v2-sq-preset-${px}`}
                    >
                      {px}
                    </button>
                  ))}
                </div>
              )}

              {sizeCalc.ok ? (
                <div
                  className="flex items-center justify-between rounded-lg border border-border bg-secondary/45 px-3 py-2 text-xs"
                  aria-live="polite"
                  data-testid="v2-size-summary"
                >
                  <span className="text-muted-foreground">Export canvas</span>
                  <span className="num font-semibold text-foreground">
                    {sizeCalc.width} × {sizeCalc.height} px
                    {!sizeCalc.exact ? " · rounded" : ""}
                    {loaded && showEncodedSize && sizeReadout.bytes !== null && (
                      <span className="num text-muted-foreground" data-testid="v2-encoded-size">
                        {" · "}
                        {formatByteSize(sizeReadout.bytes)}
                      </span>
                    )}
                    {loaded && showEncodedMeasuring && (
                      <span className="text-muted-foreground" data-testid="v2-encoded-size-measuring">
                        {" · …"}
                      </span>
                    )}
                  </span>
                </div>
              ) : (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {sizeCalc.error}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground" id="v2-bg-lbl">
                  Background
                </span>
                <Popover
                  container={shellEl}
                  onOpenChange={open => {
                    if (open) setBackdropMode("custom");
                  }}
                >
                  <PopoverTrigger
                    className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                    data-testid="v2-backdrop-spectrum"
                  >
                    <span
                      aria-hidden="true"
                      className="inline-block size-3 rounded-full"
                      style={{
                        background:
                          "conic-gradient(from 90deg, #ef4444, #f59e0b, #10b981, #3b82f6, #8b5cf6, #ec4899, #ef4444)",
                      }}
                    />
                    <span>Custom color</span>
                  </PopoverTrigger>
                  <PopoverContent
                    align="end"
                    sideOffset={6}
                    collisionPadding={10}
                    className="v2-popover"
                  >
                    <PopoverTitle>Custom background</PopoverTitle>
                    <ColorPicker
                      aria-label="Background color"
                      space="hsv"
                      format="hex"
                      value={customColor}
                      onValueChange={hex => {
                        setBackdropMode("custom");
                        setCustomColor(hex);
                      }}
                    >
                      <ColorPickerArea>
                        <ColorPickerAreaThumb />
                      </ColorPickerArea>
                      <ColorPickerSlider channel="hue">
                        <ColorPickerSliderThumb />
                      </ColorPickerSlider>
                      <ColorPickerInput aria-label="Hex color" data-testid="v2-backdrop-hex" />
                    </ColorPicker>
                  </PopoverContent>
                </Popover>
              </div>

              <RadioGroup
                aria-labelledby="v2-bg-lbl"
                value={backdropMode}
                disabled={busy}
                onValueChange={val => {
                  if (val) setBackdropMode(val as BackdropMode);
                }}
                className="flex flex-wrap items-center gap-2"
              >
                {BACKDROP_SWATCHES.map(sw => (
                  <Radio
                    key={sw.id}
                    value={sw.id}
                    aria-label={sw.label}
                    className="v2-swatch"
                    style={{ backgroundColor: sw.color }}
                    data-testid={`v2-bg-${sw.id}`}
                  />
                ))}
                <Radio
                  value="blur"
                  aria-label="Blurred photo backdrop"
                  className="v2-swatch"
                  style={{
                    background: "linear-gradient(135deg, #6366f1 0%, #3b82f6 50%, #0f172a 100%)",
                  }}
                  data-testid="v2-bg-blur"
                />
                <Radio
                  value="transparent"
                  aria-label="Transparent background"
                  className="v2-swatch"
                  style={{
                    background: "repeating-conic-gradient(#a1a1aa 0% 25%, #ffffff 0% 50%) 50% / 7px 7px",
                  }}
                  data-testid="v2-bg-transparent"
                />
                <Radio
                  value="custom"
                  aria-label="Custom picked color"
                  className="v2-swatch"
                  style={{ backgroundColor: customColor }}
                  data-testid="v2-bg-custom"
                />
              </RadioGroup>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-muted-foreground">Format</span>
              <SegmentedControl
                aria-label="Format"
                value={format}
                disabled={busy}
                onValueChange={val => {
                  if (val === "png" || val === "jpeg" || (val === "webp" && webpSupported)) {
                    setFormat(val);
                    setExportError("");
                  }
                }}
                className="v2-seg v2-seg--block"
                data-testid="v2-format-control"
              >
                <SegmentedControlIndicator className="v2-seg-indicator" />
                <SegmentedControlItem
                  value="png"
                  className="v2-seg-item"
                  data-testid="v2-format-png"
                >
                  PNG
                </SegmentedControlItem>
                <SegmentedControlItem
                  value="jpeg"
                  className="v2-seg-item"
                  data-testid="v2-format-jpeg"
                >
                  JPG
                </SegmentedControlItem>
                {webpSupported && (
                  <SegmentedControlItem
                    value="webp"
                    className="v2-seg-item"
                    data-testid="v2-format-webp"
                  >
                    WebP
                  </SegmentedControlItem>
                )}
              </SegmentedControl>

              {format === "jpeg" && backdropMode === "transparent" && (
                <p
                  className="text-xs text-muted-foreground"
                  data-testid="v2-jpg-alpha-note"
                >
                  JPG has no transparency — empty margin exports as solid white.
                </p>
              )}

              {(format === "jpeg" || format === "webp") && (
                <div className="space-y-1 pt-0.5" data-testid="v2-quality-row">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted-foreground">Quality</span>
                    <output className="num text-xs font-medium text-muted-foreground" data-testid="v2-quality-value">
                      {quality}%
                    </output>
                  </div>
                  <Slider
                    aria-label="Export quality"
                    min={10}
                    max={100}
                    step={1}
                    disabled={busy}
                    value={quality}
                    onValueChange={setQuality}
                    className="v2-slider"
                  >
                    <SliderControl>
                      <SliderTrack>
                        <SliderIndicator />
                        <SliderThumb aria-label="Export quality" />
                      </SliderTrack>
                    </SliderControl>
                  </Slider>
                </div>
              )}
            </div>

            {mode === "ratio" && (
              <Collapsible
                open={packOpen}
                onOpenChange={open => {
                  setPackOpen(open);
                  if (open) trackingRef.current.preset("pack_open");
                }}
                className="rounded-lg border border-border"
              >
                <CollapsibleTrigger
                  aria-label="Social pack ZIP"
                  className="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-foreground hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  data-testid="v2-pack-toggle"
                >
                  <span>Social pack (ZIP)</span>
                  <span className="flex items-center gap-1.5">
                    <span
                      className="num rounded-full bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground"
                      data-testid="v2-pack-count"
                    >
                      {selectedPackIds.length}/{SOCIAL_PACK_PRESETS.length}
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className="h-3.5 w-3.5 text-muted-foreground transition-transform group-data-[open]:rotate-180"
                    />
                  </span>
                </CollapsibleTrigger>
                <CollapsiblePanel className="space-y-2 border-t border-border px-3 pb-3 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">Sizes</span>
                    <span className="flex items-center gap-1">
                      <Button
                        aria-label="Select all pack sizes"
                        disabled={busy || selectedPackIds.length === SOCIAL_PACK_PRESETS.length}
                        onClick={() => {
                          setSelectedPackIds([...SOCIAL_PACK_DEFAULT_IDS]);
                          setExportError("");
                        }}
                        className="v2-btn v2-btn--ghost v2-btn--sm"
                        data-testid="v2-pack-select-all"
                      >
                        Select all
                      </Button>
                      <Button
                        aria-label="Clear pack sizes"
                        disabled={busy || selectedPackIds.length === 0}
                        onClick={() => {
                          setSelectedPackIds([]);
                          setExportError("");
                        }}
                        className="v2-btn v2-btn--ghost v2-btn--sm"
                        data-testid="v2-pack-clear"
                      >
                        Clear
                      </Button>
                    </span>
                  </div>

                  <ul className="space-y-1">
                    {SOCIAL_PACK_PRESETS.map(p => (
                      <li key={p.id}>
                        <label className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-xs hover:bg-secondary/50">
                          <Checkbox
                            checked={selectedPackIds.includes(p.id)}
                            disabled={busy}
                            onCheckedChange={checked => togglePackId(p.id, checked === true)}
                            aria-label={`${p.label} ${p.width} by ${p.height} pixels`}
                            className="inline-flex size-4 shrink-0 items-center justify-center rounded border border-border bg-background text-primary-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 data-[checked]:border-primary data-[checked]:bg-primary data-[checked]:text-primary-foreground data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50"
                            data-testid={`v2-pack-check-${p.id}`}
                          >
                            <CheckboxIndicator>
                              <Check className="h-3 w-3" aria-hidden="true" />
                            </CheckboxIndicator>
                          </Checkbox>
                          <span className="min-w-0 flex-1 whitespace-nowrap font-medium text-foreground">
                            {p.label}
                          </span>
                          <span className="num shrink-0 text-[11px] text-muted-foreground">{p.ratio}</span>
                          <span className="num shrink-0 text-right text-[11px] text-muted-foreground">
                            {p.width}×{p.height}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>

                  <p className="text-xs text-muted-foreground" data-testid="v2-pack-note">
                    Uses centered Fit or Fill with current background, format, and quality. Custom pan and zoom
                    apply to single download only.
                  </p>

                  <Button
                    disabled={!loaded || selectedPackIds.length === 0 || busy || reading}
                    focusableWhenDisabled
                    onClick={() => handlePackDownload()}
                    className="v2-btn v2-btn--outline w-full"
                    data-testid="v2-pack-export-btn"
                  >
                    <Download aria-hidden="true" className="h-4 w-4" />
                    <span>
                      {packExporting && packProgress
                        ? `Packing ${packProgress.done}/${packProgress.total}…`
                        : `Download ZIP (${selectedPackIds.length} ${selectedPackIds.length === 1 ? "size" : "sizes"})`}
                    </span>
                  </Button>
                </CollapsiblePanel>
              </Collapsible>
            )}

            <div className="v2-export-dock" data-testid="v2-export-dock">
              {sizeCalc.ok && (
                <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span className="truncate font-medium">
                    {format === "jpeg" ? "JPG" : format.toUpperCase()}
                    {format !== "png" ? ` ${quality}%` : ""}
                  </span>
                  <span className="num shrink-0 font-semibold text-foreground">
                    {sizeCalc.width} × {sizeCalc.height} px
                    {loaded && showEncodedSize && sizeReadout.bytes !== null
                      ? ` · ${formatByteSize(sizeReadout.bytes)}`
                      : ""}
                  </span>
                </div>
              )}

              <div className="flex items-center gap-2">
                <Button
                  disabled={!loaded || !outputSize || busy || reading}
                  focusableWhenDisabled
                  pendingAnnouncement="Encoding image"
                  onClick={() => handleDownload()}
                  title={`Download image (${formatComboInline({ key: "s", mod: true }, isMac)})`}
                  className="v2-btn v2-btn--primary flex-1"
                  data-testid="v2-download-btn"
                >
                  <Download aria-hidden="true" className="h-4 w-4" />
                  <span>{exporting ? "Encoding…" : "Download image"}</span>
                </Button>

                <Button
                  disabled={!loaded || !outputSize || busy || reading || !imageCopySupported}
                  focusableWhenDisabled
                  onClick={() => handleCopy()}
                  title={`Copy as PNG (${formatComboInline({ key: "c", mod: true, shift: true }, isMac)})`}
                  className="v2-btn v2-btn--outline px-3"
                  data-testid="v2-copy-image-btn"
                >
                  {copied ? (
                    <Check aria-hidden="true" className="h-4 w-4" />
                  ) : (
                    <Copy aria-hidden="true" className="h-4 w-4" />
                  )}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </Button>
              </div>

              {exportError && (
                <p role="alert" className="mt-2 text-xs font-medium text-destructive">
                  {exportError}
                </p>
              )}
            </div>
          </div>
        </div>
      </FileInput>
    </section>
  );
}
