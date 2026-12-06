"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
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
import { Check, Copy, Download, FolderArchive, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useShortcutToast, useToolShortcuts } from "@/components/v3/ShortcutShell";
import {
  formatComboInline,
  hasNonEmptyTextSelection,
  useIsMac,
  type ShortcutDisplayItem,
  type ToolShortcutDef,
} from "@/lib/keyboard-shortcuts";
import {
  createPaddingSceneEncoder,
  createSequentialThumbnailer,
  decodePaddingBatchFile,
  encodePaddingScene,
  exportPaddingBatchZip,
  ingestPaddingBatchFiles,
  PADDING_BATCH_MAX_FILES,
  paddingBatchTelemetryKey,
  renderPaddingCanvas,
  type PaddingBatchQueueItem,
  type PaddingFillKind,
  type PaddingRenderSettings,
} from "@/lib/padding-batch";
import {
  computePaddingScene,
  parseValidHexColor,
  type PaddingCanvasTargetId,
} from "@/lib/padding-scene";
import { useToolTracking } from "@/lib/tool-analytics";
import { copyPngBlobSafe, useImageCopySupported } from "@/lib/v2-clipboard";
import { V3StageEmptyDropzone, V3ToolFileBar } from "./V3ToolFileBar";
import {
  createSyntheticSampleFile,
  triggerBlobDownload,
  useLocalToolImage,
} from "./useLocalToolImage";

type PaddingStyleId = "uniform" | "polaroid" | "custom";
type CanvasTargetId = PaddingCanvasTargetId;
type FillKind = PaddingFillKind;

const revokeThumbs = (items: readonly { thumbUrl: string | null }[]) => {
  for (const item of items) if (item.thumbUrl) URL.revokeObjectURL(item.thumbUrl);
};

const FILL_SWATCHES: readonly { id: FillKind; label: string; hex: string }[] = [
  { id: "white", label: "White", hex: "#FFFFFF" },
  { id: "cream", label: "Gallery Cream", hex: "#FAF8F5" },
  { id: "black", label: "Black", hex: "#09090B" },
  { id: "transparent", label: "Transparent", hex: "transparent" },
  { id: "custom", label: "Custom", hex: "#DBEAFE" },
];

export function ImagePaddingEditorV3() {
  const isMac = useIsMac();
  const { showToast, dismissToast } = useShortcutToast();
  const sampleLoadingRef = useRef(false);
  const autoDemoLoadingRef = useRef(false);
  const [isDemoSample, setIsDemoSample] = useState<boolean>(false);
  const undoClearRef = useRef<{
    files: File[];
    isDemoSample: boolean;
    timer: ReturnType<typeof setTimeout> | null;
  } | null>(null);
  const tracking = useToolTracking("add_padding", "frame", null);
  const trackingRef = useRef(tracking);
  trackingRef.current = tracking;

  // Batch queue (2+ photos). Single-photo use keeps `queue` empty.
  const [queue, setQueue] = useState<PaddingBatchQueueItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [batchNotice, setBatchNotice] = useState<string>("");
  const [batchError, setBatchError] = useState<string>("");
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [batchExporting, setBatchExporting] = useState<boolean>(false);
  const queueRef = useRef<PaddingBatchQueueItem[]>([]);
  // Bumped to abandon an in-flight intake or batch export (replace, add, remove, clear, unmount).
  const intakeGenRef = useRef(0);
  const batchGenRef = useRef(0);
  const batchAddedTrackedRef = useRef(false);
  // The file this editor last asked useLocalToolImage to read, and whether that read stays untracked.
  const ownReadFileRef = useRef<File | null>(null);
  const suppressReadTrackingRef = useRef(false);
  // The user file currently in the preview (null for the demo sample, paste or V2 handoff).
  const activeSingleFileRef = useRef<File | null>(null);
  const userActedRef = useRef(false);
  const itemSeqRef = useRef(0);
  const intakingRef = useRef(false);
  const pendingAppendRef = useRef<File[]>([]);
  const singleExportingRef = useRef(false);

  const { loaded, reading, inputError, readFile, clearImage } = useLocalToolImage(img => {
    const isAutoDemo = autoDemoLoadingRef.current;
    autoDemoLoadingRef.current = false;
    if (!isAutoDemo) {
      userActedRef.current = true;
    }
    setIsDemoSample(sampleLoadingRef.current);
    sampleLoadingRef.current = false;
    const own = ownReadFileRef.current;
    const isOwn =
      own !== null && img.name === (own.name || "pasted-image.png") && img.byteSize === own.size;
    const suppress = isOwn && suppressReadTrackingRef.current;
    ownReadFileRef.current = null;
    suppressReadTrackingRef.current = false;
    if (isOwn) {
      activeSingleFileRef.current = own;
    } else {
      // Paste, V2 handoff or sample: return to single-photo mode.
      activeSingleFileRef.current = null;
      resetBatch();
    }
    if (!isAutoDemo && !suppress) {
      trackingRef.current.imageRead(`${img.width}x${img.height}`);
    }
    if (undoClearRef.current) {
      if (undoClearRef.current.timer !== null) clearTimeout(undoClearRef.current.timer);
      undoClearRef.current = null;
    }
    dismissToast();
  });
  const loadedRef = useRef(loaded);
  loadedRef.current = loaded;
  const readingRef = useRef(reading);
  readingRef.current = reading;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const autoDemoRef = useRef(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmountedRef = useRef(false);
  const imageCopySupported = useImageCopySupported();

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (undoClearRef.current?.timer !== null && undoClearRef.current?.timer !== undefined) {
        clearTimeout(undoClearRef.current.timer);
        undoClearRef.current = null;
      }
      intakeGenRef.current++;
      intakingRef.current = false;
      pendingAppendRef.current = [];
      batchGenRef.current++;
      revokeThumbs(queueRef.current);
      queueRef.current = [];
    };
  }, []);

  function commitQueue(next: PaddingBatchQueueItem[]) {
    queueRef.current = next;
    setQueue(next);
  }

  function abortBatchExport() {
    batchGenRef.current++;
    setBatchExporting(false);
    setBatchProgress(null);
  }

  /** Cancels intake and export, revokes every thumbnail URL and empties the queue. */
  function resetBatch() {
    intakeGenRef.current++;
    intakingRef.current = false;
    pendingAppendRef.current = [];
    abortBatchExport();
    revokeThumbs(queueRef.current);
    commitQueue([]);
    setActiveId(null);
    setBatchNotice("");
    setBatchError("");
  }

  function readOwnFile(file: File, suppressTracking: boolean) {
    ownReadFileRef.current = file;
    suppressReadTrackingRef.current = suppressTracking;
    sampleLoadingRef.current = false;
    void readFile(file);
  }

  const loadSample = (fromAutoDemo = false) => {
    if (!fromAutoDemo) {
      resetBatch();
      activeSingleFileRef.current = null;
    }
    void createSyntheticSampleFile("photo-4x3").then(f => {
      // A late auto demo must never replace user files or a V2 handoff image.
      if (
        fromAutoDemo &&
        (unmountedRef.current ||
          userActedRef.current ||
          readingRef.current ||
          loadedRef.current !== null)
      ) {
        return;
      }
      sampleLoadingRef.current = true;
      autoDemoLoadingRef.current = fromAutoDemo;
      void readFile(f);
    });
  };

  useEffect(() => {
    if (autoDemoRef.current) return;
    autoDemoRef.current = true;
    if (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent)) return;
    loadSample(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [padStyle, setPadStyle] = useState<PaddingStyleId>("uniform");
  const [uniformPx, setUniformPx] = useState<number>(80);
  const [padTop, setPadTop] = useState<number>(60);
  const [padRight, setPadRight] = useState<number>(60);
  const [padBottom, setPadBottom] = useState<number>(180);
  const [padLeft, setPadLeft] = useState<number>(60);

  const [canvasTarget, setCanvasTarget] = useState<CanvasTargetId>("expand");
  const [fillKind, setFillKind] = useState<FillKind>("white");
  // customHexInput keeps the raw text; customHex is always the last valid #RRGGBB value.
  const [customHexInput, setCustomHexInput] = useState<string>("#DBEAFE");
  const [customHex, setCustomHex] = useState<string>("#DBEAFE");
  const [photoRadius, setPhotoRadius] = useState<number>(0);
  const [photoShadow, setPhotoShadow] = useState<number>(0);
  const [format, setFormat] = useState<"png" | "jpeg">("png");
  const [copied, setCopied] = useState<boolean>(false);

  const activeMargins = useMemo(() => {
    if (padStyle === "uniform") {
      return { top: uniformPx, right: uniformPx, bottom: uniformPx, left: uniformPx };
    }
    if (padStyle === "polaroid") {
      const side = Math.max(24, uniformPx);
      return { top: side, right: side, bottom: Math.round(side * 2.8), left: side };
    }
    return { top: padTop, right: padRight, bottom: padBottom, left: padLeft };
  }, [padStyle, uniformPx, padTop, padRight, padBottom, padLeft]);

  const scene = useMemo(
    () =>
      computePaddingScene(loaded?.width ?? 1200, loaded?.height ?? 900, activeMargins, canvasTarget),
    [loaded, activeMargins, canvasTarget],
  );

  const resolvedFillHex =
    fillKind === "white"
      ? "#FFFFFF"
      : fillKind === "cream"
        ? "#FAF8F5"
        : fillKind === "black"
          ? "#09090B"
          : customHex;

  const renderSettings = useMemo<PaddingRenderSettings>(
    () => ({ fillKind, resolvedFillHex, photoRadius, photoShadow }),
    [fillKind, resolvedFillHex, photoRadius, photoShadow],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = scene.outW;
    canvas.height = scene.outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    renderPaddingCanvas(ctx, scene, loaded?.img ?? null, renderSettings, true, format);
    // renderPaddingCanvas reads exactly these values; `copied` is deliberately excluded.
  }, [loaded, scene, renderSettings, format]);

  async function buildExportBlob(targetFormat: "png" | "jpeg"): Promise<Blob | null> {
    const off = document.createElement("canvas");
    try {
      return await encodePaddingScene(off, loaded?.img ?? null, scene, renderSettings, targetFormat);
    } finally {
      off.width = 0;
      off.height = 0;
    }
  }

  async function handleDownload() {
    if (!loaded || reading || batchExporting || singleExportingRef.current || ownReadFileRef.current) {
      return;
    }
    const snapLoaded = loaded;
    singleExportingRef.current = true;
    try {
      const blob = await buildExportBlob(format);
      if (!blob || unmountedRef.current || loadedRef.current !== snapLoaded) return;
      const ext = format === "jpeg" ? "jpg" : "png";
      triggerBlobDownload(blob, `padded-image-${scene.outW}x${scene.outH}.${ext}`);
      trackingRef.current.imageExport(format);
    } finally {
      singleExportingRef.current = false;
    }
  }

  async function handleCopy(notifyToast = false) {
    if (
      !loaded ||
      !imageCopySupported ||
      reading ||
      batchExporting ||
      singleExportingRef.current ||
      ownReadFileRef.current
    ) {
      return;
    }
    const snapLoaded = loaded;
    singleExportingRef.current = true;
    try {
      const res = await copyPngBlobSafe(async () => {
        if (loadedRef.current !== snapLoaded) throw new Error("stale");
        const b = await buildExportBlob("png");
        if (!b || loadedRef.current !== snapLoaded) throw new Error("encode");
        return b;
      });
      if (res.ok && !unmountedRef.current && loadedRef.current === snapLoaded) {
        trackingRef.current.copy("png");
        if (notifyToast) {
          showToast({ message: "Copied PNG to clipboard" });
        }
        if (copyTimerRef.current !== null) {
          clearTimeout(copyTimerRef.current);
        }
        setCopied(true);
        copyTimerRef.current = setTimeout(() => {
          copyTimerRef.current = null;
          if (!unmountedRef.current) {
            setCopied(false);
          }
        }, 1800);
      }
    } finally {
      singleExportingRef.current = false;
    }
  }

  /**
   * Picker (`replace`) swaps the whole set; drop (`append`) adds to it. Rapid consecutive drops queue
   * sequentially so none are lost. Replacing an existing queue validates first so invalid files keep
   * the current photos intact. 2+ photos build the batch queue and switch Auto to 4:5.
   */
  async function handleIncomingFiles(files: readonly File[], mode: "replace" | "append") {
    if (files.length === 0) return;
    userActedRef.current = true;

    if (mode === "append" && intakingRef.current) {
      pendingAppendRef.current.push(...files);
      return;
    }

    const gen = ++intakeGenRef.current;
    pendingAppendRef.current = [];
    abortBatchExport();
    setBatchError("");

    let currentMode: "replace" | "append" = mode;
    let batchFiles: File[] = [...files];
    intakingRef.current = true;
    const noticeParts: string[] = [];

    try {
      while (batchFiles.length > 0 && gen === intakeGenRef.current) {
        const current = currentMode === "append" ? queueRef.current : [];
        const seedFile =
          currentMode === "append" && current.length === 0 && loadedRef.current
            ? activeSingleFileRef.current
            : null;

        if (queueRef.current.length === 0 && !seedFile && batchFiles.length === 1) {
          setBatchNotice("");
          readOwnFile(batchFiles[0]!, false);
          if (pendingAppendRef.current.length === 0) return;
          batchFiles = pendingAppendRef.current.splice(0);
          currentMode = "append";
          continue;
        }

        const incoming = seedFile ? [seedFile, ...batchFiles] : [...batchFiles];
        setBatchNotice(`Reading ${incoming.length} ${incoming.length === 1 ? "photo" : "photos"}…`);
        const thumbnailer = createSequentialThumbnailer();
        let result: Awaited<ReturnType<typeof ingestPaddingBatchFiles>> = null;
        try {
          result = await ingestPaddingBatchFiles({
            incoming,
            existingCount: current.length,
            decodeAndThumb: f => thumbnailer.decodeAndThumb(f),
            isAborted: () => gen !== intakeGenRef.current,
          });
        } catch {
          result = null;
        } finally {
          thumbnailer.dispose();
        }
        if (gen !== intakeGenRef.current) {
          if (result) revokeThumbs(result.accepted);
          return;
        }
        if (!result) {
          setBatchNotice("");
          return;
        }

        const addedCount = result.accepted.filter(a => a.file !== seedFile).length;
        if (addedCount === 0) {
          // Nothing new was usable: keep the previous photos and settings intact.
          revokeThumbs(result.accepted);
          if (noticeParts.length > 0) {
            setBatchNotice(noticeParts.join(" "));
          } else {
            setBatchNotice("");
          }
          setBatchError(result.notice || "No photos were added.");
        } else {
          if (result.notice) noticeParts.push(result.notice);
          const newItems: PaddingBatchQueueItem[] = result.accepted.map(a => ({
            id: `pad-batch-${++itemSeqRef.current}`,
            file: a.file,
            thumbUrl: a.thumbUrl,
          }));
          if (currentMode === "replace") revokeThumbs(queueRef.current);
          const nextQueue = [...current, ...newItems];
          setBatchNotice(noticeParts.join(" "));

          if (nextQueue.length < 2) {
            // One usable photo: stay in single-photo mode (Auto is preserved).
            revokeThumbs(nextQueue);
            commitQueue([]);
            setActiveId(null);
            const only = nextQueue[0]!;
            if (only.file !== seedFile) readOwnFile(only.file, false);
          } else {
            commitQueue(nextQueue);
            setCanvasTarget(t => (t === "expand" ? "4:5" : t));
            if (!batchAddedTrackedRef.current) {
              batchAddedTrackedRef.current = true;
              trackingRef.current.preset("batch_add");
            }
            // Preview the first newly added photo; this is the one tracked read for the new set.
            const firstNew = newItems.find(i => i.file !== seedFile) ?? newItems[0]!;
            setActiveId(firstNew.id);
            readOwnFile(firstNew.file, false);
          }
        }

        if (pendingAppendRef.current.length > 0 && gen === intakeGenRef.current) {
          batchFiles = pendingAppendRef.current.splice(0);
          currentMode = "append";
        } else {
          batchFiles = [];
        }
      }
    } finally {
      if (gen === intakeGenRef.current) {
        intakingRef.current = false;
      }
    }
  }

  function selectQueueItem(item: PaddingBatchQueueItem) {
    if (item.id === activeId || batchExporting) return;
    setActiveId(item.id);
    readOwnFile(item.file, true);
  }

  function removeQueueItem(id: string) {
    const current = queueRef.current;
    const idx = current.findIndex(i => i.id === id);
    if (idx < 0) return;
    const removed = current[idx]!;
    intakeGenRef.current++;
    intakingRef.current = false;
    pendingAppendRef.current = [];
    abortBatchExport();
    setBatchNotice("");
    revokeThumbs([removed]);
    const nextQueue = current.filter(i => i.id !== id);
    const wasActive = removed.id === activeId;

    if (nextQueue.length < 2) {
      revokeThumbs(nextQueue);
      commitQueue([]);
      setActiveId(null);
      const remaining = nextQueue[0];
      if (remaining) {
        activeSingleFileRef.current = remaining.file;
        if (wasActive) readOwnFile(remaining.file, true);
      }
      return;
    }

    commitQueue(nextQueue);
    if (wasActive) {
      const next = nextQueue[Math.min(idx, nextQueue.length - 1)]!;
      setActiveId(next.id);
      readOwnFile(next.file, true);
    }
  }

  async function handleDownloadBatchZip() {
    if (
      !loaded ||
      reading ||
      batchExporting ||
      singleExportingRef.current ||
      canvasTarget === "expand" ||
      queue.length < 2
    ) {
      return;
    }
    // Snapshot every setting at click time; later edits never alter an active export.
    const target = canvasTarget;
    const margins = activeMargins;
    const settings = renderSettings;
    const exportFormat = format;
    const items = queue.map(i => ({ file: i.file }));
    const gen = ++batchGenRef.current;
    setBatchError("");
    setBatchNotice("");
    setBatchExporting(true);
    setBatchProgress(null);
    const encoder = createPaddingSceneEncoder();
    const decodeBatchItem = async (file: File) => {
      const activePreview = loadedRef.current;
      if (
        activePreview &&
        activeSingleFileRef.current === file &&
        activePreview.name === (file.name || "pasted-image.png") &&
        activePreview.byteSize === file.size
      ) {
        return {
          img: activePreview.img,
          width: activePreview.width,
          height: activePreview.height,
          release: () => {},
        };
      }
      return decodePaddingBatchFile(file);
    };
    try {
      const result = await exportPaddingBatchZip({
        items,
        canvasTarget: target,
        margins,
        settings,
        format: exportFormat,
        decodeFile: decodeBatchItem,
        encodeScene: encoder.encodeScene,
        isAborted: () => gen !== batchGenRef.current,
        onProgress: (current, total) => {
          if (gen === batchGenRef.current) setBatchProgress({ current, total });
        },
      });
      if (!result || gen !== batchGenRef.current) return;
      triggerBlobDownload(result.blob, result.filename);
      trackingRef.current.preset(paddingBatchTelemetryKey(result.count));
      trackingRef.current.imageExport(`zip:batch:${exportFormat}`);
    } catch (err) {
      if (gen === batchGenRef.current) {
        setBatchError(
          err instanceof Error && err.message.startsWith("Could not export photo")
            ? err.message
            : "Could not create the ZIP. Try again.",
        );
      }
    } finally {
      encoder.dispose();
      if (gen === batchGenRef.current) {
        setBatchExporting(false);
        setBatchProgress(null);
      }
    }
  }

  const showBatch = queue.length >= 2;
  const activeIndex = showBatch ? queue.findIndex(i => i.id === activeId) : -1;
  const batchStatus =
    batchExporting && batchProgress
      ? `Encoding ${batchProgress.current} / ${batchProgress.total}…`
      : batchNotice;

  function restoreCleared() {
    const snap = undoClearRef.current;
    if (!snap) return;
    if (snap.timer !== null) clearTimeout(snap.timer);
    undoClearRef.current = null;
    dismissToast();
    if (snap.files.length >= 2) {
      void handleIncomingFiles(snap.files, "replace");
    } else if (snap.files[0]) {
      sampleLoadingRef.current = snap.isDemoSample;
      if (snap.isDemoSample) {
        void readFile(snap.files[0]);
      } else {
        readOwnFile(snap.files[0], true);
      }
    }
  }

  const restoreClearedRef = useRef(restoreCleared);
  restoreClearedRef.current = restoreCleared;

  function handleClearAll() {
    const filesToStash =
      queueRef.current.length >= 2
        ? queueRef.current.map(i => i.file)
        : loadedRef.current
          ? [loadedRef.current.file]
          : [];
    const wasDemo = isDemoSample;
    setIsDemoSample(false);
    resetBatch();
    activeSingleFileRef.current = null;
    ownReadFileRef.current = null;
    clearImage();
    if (filesToStash.length > 0) {
      if (undoClearRef.current?.timer !== null && undoClearRef.current?.timer !== undefined) {
        clearTimeout(undoClearRef.current.timer);
      }
      const timer = setTimeout(() => {
        undoClearRef.current = null;
      }, 10_000);
      undoClearRef.current = { files: filesToStash, isDemoSample: wasDemo, timer };
      showToast({
        message:
          filesToStash.length >= 2
            ? `Cleared ${filesToStash.length} batch photos`
            : "Image removed",
        actionLabel: "Undo",
        shortcutHint: formatComboInline({ key: "z", mod: true }, isMac),
        onAction: () => restoreClearedRef.current(),
        durationMs: 8000,
      });
    }
  }

  function stepBatchQueue(delta: -1 | 1) {
    const current = queueRef.current;
    if (current.length < 2 || batchExporting) return;
    const idx = current.findIndex(i => i.id === activeId);
    const nextIdx = idx < 0 ? 0 : (idx + delta + current.length) % current.length;
    const nextItem = current[nextIdx];
    if (nextItem) selectQueueItem(nextItem);
  }

  const paddingShortcuts: ToolShortcutDef[] = [
    {
      id: "open-image",
      group: "file",
      label: "Choose or replace image(s)",
      combo: { key: "o", mod: true },
      aliases: [{ key: "k", mod: true, shift: true }],
      extraCombos: [{ key: "k", mod: true, shift: true }],
      allowInInput: true,
      when: () => !reading && !batchExporting,
      handler: () => {
        fileInputRef.current?.click();
      },
    },
    {
      id: "remove-current",
      group: "file",
      label: "Remove image / active batch item",
      combo: { key: "backspace" },
      extraCombos: [{ key: "delete" }],
      when: () => Boolean(loaded && !reading),
      handler: () => {
        if (queueRef.current.length >= 2 && activeId) {
          const item = queueRef.current.find(i => i.id === activeId);
          removeQueueItem(activeId);
          if (item) showToast({ message: `Removed ${item.file.name}` });
        } else {
          handleClearAll();
        }
      },
    },
    {
      id: "clear-all",
      group: "file",
      label: "Clear image or entire batch",
      note: "Undoable",
      combo: { key: "backspace", mod: true },
      extraCombos: [{ key: "delete", mod: true }],
      when: () => Boolean(loaded && !reading),
      handler: () => {
        handleClearAll();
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
      id: "batch-prev",
      group: "canvas",
      label: "Previous batch photo",
      combo: { key: "[" },
      extraCombos: [{ key: "arrowleft" }],
      hiddenInHelp: true,
      when: () => queueRef.current.length >= 2 && !batchExporting,
      handler: () => {
        stepBatchQueue(-1);
      },
    },
    {
      id: "batch-next",
      group: "canvas",
      label: "Next batch photo",
      combo: { key: "]" },
      extraCombos: [{ key: "arrowright" }],
      hiddenInHelp: true,
      when: () => queueRef.current.length >= 2 && !batchExporting,
      handler: () => {
        stepBatchQueue(1);
      },
    },
    {
      id: "download-image",
      group: "export",
      label: "Download padded image",
      combo: { key: "s", mod: true },
      aliases: [{ key: "e", mod: true, shift: true }],
      extraCombos: [{ key: "e", mod: true, shift: true }],
      allowInInput: true,
      when: () => Boolean(loaded && !reading && !batchExporting),
      handler: () => {
        void handleDownload();
        showToast({ message: `Downloading ${format === "jpeg" ? "JPG" : "PNG"}…` });
      },
    },
    {
      id: "download-batch-zip",
      group: "export",
      label: "Download batch ZIP",
      note: "2+ photos, locked ratio",
      combo: { key: "s", mod: true, shift: true },
      allowInInput: true,
      when: () => Boolean(loaded && !reading && !batchExporting && showBatch && canvasTarget !== "expand"),
      handler: () => {
        void handleDownloadBatchZip();
        showToast({ message: `Packing ${queue.length} photos into ZIP…` });
      },
    },
    {
      id: "copy-png",
      group: "export",
      label: "Copy as PNG",
      combo: { key: "c", mod: true, shift: true },
      aliases: [{ key: "c", mod: true }],
      extraCombos: [{ key: "c", mod: true }],
      when: () => Boolean(loaded && imageCopySupported && !reading && !batchExporting),
      handler: event => {
        if (!event.shiftKey && hasNonEmptyTextSelection()) return false;
        void handleCopy(true);
        return true;
      },
    },
  ];

  const paddingDisplayExtras = useMemo<ShortcutDisplayItem[]>(
    () => [
      {
        id: "paste-image",
        group: "file",
        label: "Paste image from clipboard",
        combo: { key: "v", mod: true },
      },
      {
        id: "batch-nav",
        group: "canvas",
        label: "Previous / next batch photo",
        customTokens: ["[", "]"],
        note: "or ← / →",
      },
    ],
    [],
  );

  useToolShortcuts({
    scopeTitle: "Add Padding & White Border",
    shortcuts: paddingShortcuts,
    displayExtras: paddingDisplayExtras,
  });

  return (
    <section
      aria-label="Add Padding and White Border to Image"
      className="mt-8 space-y-4"
      onDragOver={e => e.preventDefault()}
      onDrop={e => {
        e.preventDefault();
        const files = Array.from(e.dataTransfer.files ?? []);
        if (files.length > 0) void handleIncomingFiles(files, "append");
      }}
      data-testid="padding-editor"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        className="sr-only"
        aria-label="Upload image to add padding or white border"
        onChange={e => {
          const files = Array.from(e.target.files ?? []);
          e.currentTarget.value = "";
          if (files.length > 0) void handleIncomingFiles(files, "replace");
        }}
      />

      <V3ToolFileBar
        loaded={loaded}
        isDemoSample={isDemoSample}
        reading={reading}
        onChooseFile={() => fileInputRef.current?.click()}
        onTrySample={() => loadSample(false)}
        onClear={handleClearAll}
        uploadTestId="padding-upload-btn"
        sampleTestId="padding-try-sample"
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22.5rem]">
        {/* Left Live Stage */}
        <div className="v2-stage-card min-h-[24rem] sm:min-h-[29rem]">
          {!loaded ? (
            <V3StageEmptyDropzone
              reading={reading}
              inputError={inputError}
              hint="Add uniform gallery white borders, Polaroid mats, or transparent PNG margins"
              onChooseFile={() => fileInputRef.current?.click()}
              onTrySample={() => loadSample(false)}
              uploadTestId="padding-upload-btn"
              sampleTestId="padding-try-sample"
            />
          ) : (
            <>
              <canvas
                ref={canvasRef}
                className="max-h-[480px] max-w-full border border-border shadow-md"
                data-testid="padding-canvas"
              />
              <p className="mt-3 text-center text-xs text-muted-foreground">
                <span className="num font-medium text-foreground">
                  {loaded.width} × {loaded.height} px
                </span>{" "}
                → Padded{" "}
                <span className="num font-semibold text-foreground">
                  {scene.outW} × {scene.outH} px
                </span>
              </p>
              {inputError && (
                <p role="alert" className="mt-2 text-xs font-medium text-destructive">
                  {inputError}
                </p>
              )}
              {showBatch && (
                <div
                  className="mt-4 w-full space-y-2 border-t border-border pt-3"
                  data-testid="padding-batch-strip"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">
                      Batch queue ({queue.length} / {PADDING_BATCH_MAX_FILES} photos)
                    </span>
                    <span className="num text-muted-foreground">
                      {activeIndex >= 0 ? `Previewing ${activeIndex + 1} of ${queue.length}` : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {queue.map((item, idx) => {
                      const isActive = item.id === activeId;
                      return (
                        <div
                          key={item.id}
                          className={`flex shrink-0 items-center gap-1.5 rounded-lg border p-1 text-xs transition ${
                            isActive
                              ? "border-primary bg-primary/10 text-foreground"
                              : "border-border bg-background text-muted-foreground"
                          }`}
                        >
                          <button
                            type="button"
                            aria-pressed={isActive}
                            aria-label={`Preview photo ${idx + 1}: ${item.file.name}`}
                            onClick={() => selectQueueItem(item)}
                            className="flex min-w-0 items-center gap-1.5 text-left"
                            data-testid={`batch-thumb-${idx + 1}`}
                          >
                            {item.thumbUrl ? (
                              <img
                                src={item.thumbUrl}
                                alt=""
                                className="shrink-0 rounded-md border border-border bg-muted object-cover"
                                style={{ width: 40, height: 40, objectFit: "cover" }}
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                className="shrink-0 rounded-md border border-border bg-muted"
                                style={{ width: 40, height: 40 }}
                              />
                            )}
                            <span className="flex min-w-0 flex-col">
                              <span className="num text-[11px] font-semibold">
                                {String(idx + 1).padStart(2, "0")}
                              </span>
                              <span className="truncate" style={{ maxWidth: 96 }}>
                                {item.file.name}
                              </span>
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${item.file.name}`}
                            onClick={() => removeQueueItem(item.id)}
                            className="rounded-md p-1 text-muted-foreground hover:text-foreground"
                            data-testid={`batch-remove-${idx + 1}`}
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Right Controls Panel */}
        <div className="v2-panel space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground">Canvas aspect</span>
              <span className="num text-xs font-semibold text-foreground">
                {canvasTarget === "expand" ? "Auto expand" : canvasTarget}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Canvas aspect target">
              {(
                [
                  { id: "expand", label: "Auto" },
                  { id: "4:5", label: "4:5" },
                  { id: "3:4", label: "3:4" },
                  { id: "1:1", label: "1:1" },
                  { id: "16:9", label: "16:9" },
                ] as const
              ).map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={canvasTarget === opt.id}
                  onClick={() => setCanvasTarget(opt.id)}
                  className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                    canvasTarget === opt.id
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  }`}
                  data-testid={`pad-target-${opt.id}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <SegmentedControl
              aria-label="Padding style"
              value={padStyle}
              onValueChange={v => {
                if (v === "uniform" || v === "polaroid" || v === "custom") setPadStyle(v);
              }}
              className="v2-seg v2-seg--sm w-full"
            >
              <SegmentedControlIndicator className="v2-seg-indicator" />
              <SegmentedControlItem value="uniform" className="v2-seg-item flex-1">
                Uniform
              </SegmentedControlItem>
              <SegmentedControlItem value="polaroid" className="v2-seg-item flex-1">
                Polaroid
              </SegmentedControlItem>
              <SegmentedControlItem value="custom" className="v2-seg-item flex-1">
                4-Side
              </SegmentedControlItem>
            </SegmentedControl>

            {padStyle !== "custom" ? (
              <Field>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <FieldLabel className="font-medium text-foreground">
                    {padStyle === "polaroid" ? "Base border thickness" : "Padding thickness"}
                  </FieldLabel>
                  <span className="num text-muted-foreground">{uniformPx} px</span>
                </div>
                <Slider min={0} max={320} step={4} value={uniformPx} onValueChange={setUniformPx}>
                  <SliderControl>
                    <SliderTrack>
                      <SliderIndicator />
                      <SliderThumb aria-label="Padding thickness" />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
              </Field>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { label: "Top (px)", val: padTop, set: setPadTop },
                    { label: "Bottom (px)", val: padBottom, set: setPadBottom },
                    { label: "Left (px)", val: padLeft, set: setPadLeft },
                    { label: "Right (px)", val: padRight, set: setPadRight },
                  ] as const
                ).map(side => (
                  <Field key={side.label} className="space-y-1">
                    <FieldLabel className="text-[11px] font-medium text-muted-foreground">
                      {side.label}
                    </FieldLabel>
                    <Input
                      type="number"
                      min={0}
                      max={600}
                      value={String(side.val)}
                      onChange={e =>
                        side.set(Math.max(0, Math.min(600, Number(e.target.value) || 0)))
                      }
                      className="num h-8 text-xs"
                    />
                  </Field>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-border pt-4">
            <span className="block text-xs font-semibold text-muted-foreground">
              Background / border color
            </span>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Padding color">
              {FILL_SWATCHES.map(sw => (
                <button
                  key={sw.id}
                  type="button"
                  aria-label={sw.label}
                  aria-pressed={fillKind === sw.id}
                  onClick={() => {
                    setFillKind(sw.id);
                    if (sw.id === "transparent") setFormat("png");
                  }}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    fillKind === sw.id
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  }`}
                  data-testid={`pad-fill-${sw.id}`}
                >
                  <span
                    aria-hidden="true"
                    className="inline-block h-3.5 w-3.5 rounded-full border border-zinc-300 dark:border-zinc-600"
                    style={{
                      background:
                        sw.id === "transparent"
                          ? "repeating-conic-gradient(#a1a1aa 0% 25%, #ffffff 0% 50%) 50% / 6px 6px"
                          : sw.id === "custom"
                            ? customHex
                            : sw.hex,
                    }}
                  />
                  <span>{sw.label}</span>
                </button>
              ))}
            </div>

            {fillKind === "custom" && (
              <Field className="space-y-1">
                <FieldLabel className="text-xs font-medium text-muted-foreground">
                  Custom Hex Color
                </FieldLabel>
                <Input
                  value={customHexInput}
                  onChange={e => {
                    const val = e.target.value;
                    setCustomHexInput(val);
                    const valid = parseValidHexColor(val);
                    if (valid) setCustomHex(valid);
                  }}
                  placeholder="#DBEAFE"
                  className="num h-8 text-xs"
                />
              </Field>
            )}

            <Field>
              <div className="mb-1 flex items-center justify-between text-xs">
                <FieldLabel className="font-medium text-foreground">Inner corner radius</FieldLabel>
                <span className="num text-muted-foreground">{photoRadius} px</span>
              </div>
              <Slider min={0} max={64} step={2} value={photoRadius} onValueChange={setPhotoRadius}>
                <SliderControl>
                  <SliderTrack>
                    <SliderIndicator />
                    <SliderThumb aria-label="Inner corner radius" />
                  </SliderTrack>
                </SliderControl>
              </Slider>
            </Field>

            <Field>
              <div className="mb-1 flex items-center justify-between text-xs">
                <FieldLabel className="font-medium text-foreground">Photo elevation shadow</FieldLabel>
                <span className="num text-muted-foreground">{photoShadow}%</span>
              </div>
              <Slider min={0} max={80} step={5} value={photoShadow} onValueChange={setPhotoShadow}>
                <SliderControl>
                  <SliderTrack>
                    <SliderIndicator />
                    <SliderThumb aria-label="Photo elevation shadow" />
                  </SliderTrack>
                </SliderControl>
              </Slider>
            </Field>
          </div>

          <div className="space-y-2.5 border-t border-border pt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Export canvas</span>
              <span className="num font-semibold text-foreground">
                {scene.outW} × {scene.outH} px
              </span>
            </div>

            <SegmentedControl
              aria-label="Export file format"
              value={format}
              onValueChange={v => {
                if (v === "png" || v === "jpeg") setFormat(v);
              }}
              className="v2-seg v2-seg--sm w-full"
            >
              <SegmentedControlIndicator className="v2-seg-indicator" />
              <SegmentedControlItem value="png" className="v2-seg-item flex-1">
                PNG (Alpha)
              </SegmentedControlItem>
              <SegmentedControlItem value="jpeg" className="v2-seg-item flex-1">
                JPG (Compact)
              </SegmentedControlItem>
            </SegmentedControl>

            <div className="flex gap-2">
              {imageCopySupported && (
                <Button
                  disabled={!loaded || reading || batchExporting}
                  focusableWhenDisabled
                  onClick={() => void handleCopy()}
                  title={`Copy as PNG (${formatComboInline({ key: "c", mod: true, shift: true }, isMac)})`}
                  className="v2-btn text-xs"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  <span>{copied ? "Copied" : "Copy PNG"}</span>
                </Button>
              )}
              <Button
                disabled={!loaded || reading || batchExporting}
                focusableWhenDisabled
                onClick={() => void handleDownload()}
                title={`Download (${formatComboInline({ key: "s", mod: true }, isMac)})`}
                className="v2-btn v2-btn--primary flex-1 justify-center text-xs"
                data-testid="padding-download-btn"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download {format.toUpperCase()}</span>
              </Button>
            </div>
          </div>

          {(showBatch || batchNotice || batchError || batchExporting) && (
            <div className="space-y-2 border-t border-border pt-4" data-testid="padding-batch-panel">
              {showBatch && (
                <Button
                  disabled={!loaded || reading || batchExporting || canvasTarget === "expand"}
                  focusableWhenDisabled
                  onClick={() => void handleDownloadBatchZip()}
                  className="v2-btn v2-btn--primary h-auto min-h-10 w-full justify-center py-2 text-center text-xs leading-snug whitespace-normal"
                  data-testid="padding-batch-zip-btn"
                >
                  <FolderArchive className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {batchExporting && batchProgress
                      ? `Encoding ${batchProgress.current} / ${batchProgress.total}…`
                      : `Download All ${queue.length} Photos (.zip)`}
                  </span>
                </Button>
              )}
              {showBatch && canvasTarget === "expand" && (
                <p className="text-xs text-muted-foreground" data-testid="padding-batch-auto-hint">
                  Batch ZIP requires a locked aspect ratio (4:5, 3:4, 1:1, or 16:9). Single Download
                  still works.
                </p>
              )}
              <p
                aria-live="polite"
                className="text-xs text-muted-foreground"
                data-testid="padding-batch-status"
              >
                {batchStatus}
              </p>
              {batchError && (
                <p
                  role="alert"
                  className="text-xs font-medium text-destructive"
                  data-testid="padding-batch-error"
                >
                  {batchError}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
