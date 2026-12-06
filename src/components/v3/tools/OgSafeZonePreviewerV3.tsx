"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { AlertTriangle, CheckCircle2, Download } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import { useShortcutToast, useToolShortcuts } from "@/components/v3/ShortcutShell";
import {
  formatComboInline,
  useIsMac,
  type ShortcutDisplayItem,
  type ToolShortcutDef,
} from "@/lib/keyboard-shortcuts";
import {
  OG_HEIGHT,
  OG_PNG_FILENAME,
  OG_WIDTH,
  canPanOgPlacement,
  clampOgPlacement,
  drawOgCleanCanvas,
  encodeBudgetedOgJpg,
  isOgPlacementCentered,
  moveOgPlacement,
  ogInitialPlacement,
  type OgBudgetEncodeResult,
  type OgFitMode,
} from "@/lib/og-export";
import { FIT, type Placement } from "@/lib/placement";
import { formatByteSize } from "@/lib/social-pack";
import { useToolTracking } from "@/lib/tool-analytics";
import { V3StageEmptyDropzone, V3ToolFileBar } from "./V3ToolFileBar";
import {
  createSyntheticSampleFile,
  triggerBlobDownload,
  useLocalToolImage,
} from "./useLocalToolImage";

type OgSource = { img: CanvasImageSource; width: number; height: number };

type ExportProbe = {
  status: "idle" | "measuring" | "ready" | "unavailable";
  key: string;
  result: OgBudgetEncodeResult | null;
};

type DragState = {
  id: number;
  x: number;
  y: number;
  startPlacement: Placement;
  cssW: number;
  cssH: number;
  moved: boolean;
};

const IDLE_PROBE: ExportProbe = { status: "idle", key: "", result: null };
const PROBE_DEBOUNCE_MS = 250;
const KEY_STEP_PX = 24;
const KEY_STEP_SHIFT_PX = 80;

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise(resolve => {
    try {
      canvas.toBlob(resolve, type, quality);
    } catch {
      resolve(null);
    }
  });
}

/** Draw the clean card into a throwaway 1200×630 canvas, run `fn`, and always release the backing store. */
async function withCleanCanvas<T>(
  source: OgSource,
  fitMode: OgFitMode,
  placement: Placement,
  fn: (canvas: HTMLCanvasElement) => Promise<T>,
): Promise<T | null> {
  const off = document.createElement("canvas");
  try {
    off.width = OG_WIDTH;
    off.height = OG_HEIGHT;
    const ctx = off.getContext("2d");
    if (!ctx) return null;
    drawOgCleanCanvas(ctx, source, fitMode, placement);
    return await fn(off);
  } finally {
    off.width = 0;
    off.height = 0;
  }
}

function encodeCleanBudgetedJpg(
  source: OgSource,
  fitMode: OgFitMode,
  placement: Placement,
  isAborted: () => boolean,
): Promise<OgBudgetEncodeResult | null> {
  return withCleanCanvas(source, fitMode, placement, off =>
    encodeBudgetedOgJpg(q => canvasToBlob(off, "image/jpeg", q), { isAborted }),
  );
}

const samePlacement = (a: Placement, b: Placement) =>
  Math.abs(a.zoom - b.zoom) <= 1e-9 && Math.abs(a.cx - b.cx) <= 1e-9 && Math.abs(a.cy - b.cy) <= 1e-9;

export function OgSafeZonePreviewerV3() {
  const isMac = useIsMac();
  const { showToast, dismissToast } = useShortcutToast();
  const sampleLoadingRef = useRef(false);
  const autoDemoLoadingRef = useRef(false);
  const [isDemoSample, setIsDemoSample] = useState<boolean>(false);
  const undoClearRef = useRef<{
    file: File;
    isDemoSample: boolean;
    timer: ReturnType<typeof setTimeout> | null;
  } | null>(null);
  const tracking = useToolTracking("og_safe_zone", "frame", null);
  const trackingRef = useRef(tracking);
  trackingRef.current = tracking;

  const [coverPlacement, setCoverPlacement] = useState<Placement>(FIT);
  const [exportProbe, setExportProbe] = useState<ExportProbe>(IDLE_PROBE);
  const [exporting, setExporting] = useState(false);
  const exportProbeRef = useRef<ExportProbe>(IDLE_PROBE);
  const generationRef = useRef(0);
  const probeSeqRef = useRef(0);
  const encodeLockRef = useRef<Promise<unknown> | null>(null);
  const exportPriorityRef = useRef(0);
  const dragRef = useRef<DragState | null>(null);
  const dragRafRef = useRef<number | null>(null);
  const pendingDragPlacementRef = useRef<Placement | null>(null);
  const focalPannedForImageRef = useRef(false);

  const setProbe = (next: ExportProbe) => {
    exportProbeRef.current = next;
    setExportProbe(next);
  };

  const cancelDrag = () => {
    if (dragRafRef.current !== null) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
    dragRef.current = null;
    pendingDragPlacementRef.current = null;
  };

  /** New image or cleared image: invalidate in-flight encodes and reset the focal point. */
  const resetForImage = (img: { width: number; height: number } | null) => {
    generationRef.current++;
    cancelDrag();
    focalPannedForImageRef.current = false;
    setCoverPlacement(img ? ogInitialPlacement(img.width, img.height, "cover") : FIT);
  };

  const { loaded, reading, inputError, readFile, clearImage } = useLocalToolImage(img => {
    const isAutoDemo = autoDemoLoadingRef.current;
    autoDemoLoadingRef.current = false;
    setIsDemoSample(sampleLoadingRef.current);
    sampleLoadingRef.current = false;
    resetForImage(img);
    if (!isAutoDemo) {
      trackingRef.current.imageRead(`${img.width}x${img.height}`);
    }
    if (undoClearRef.current) {
      if (undoClearRef.current.timer !== null) clearTimeout(undoClearRef.current.timer);
      undoClearRef.current = null;
    }
    dismissToast();
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const masterCanvasRef = useRef<HTMLCanvasElement>(null);
  const autoDemoRef = useRef(false);

  const [siteDomain, setSiteDomain] = useState<string>("travelnotes.co");
  const [cardTitle, setCardTitle] = useState<string>(
    "Amalfi Coast 7-Day Itinerary & Best Beaches",
  );
  const [cardDesc, setCardDesc] = useState<string>(
    "Plan a week from Positano to Ravello with ferry schedules, cliffside cafes, and photo spots.",
  );
  const [fitMode, setFitMode] = useState<OgFitMode>("cover");
  const [showSafeGuides, setShowSafeGuides] = useState<boolean>(true);
  const [previewDataUrl, setPreviewDataUrl] = useState<string>("");

  const loadSample = (fromAutoDemo = false) => {
    void createSyntheticSampleFile("og-1200x630").then(f => {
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

  const activePlacement = useMemo<Placement>(
    () => (loaded ? clampOgPlacement(loaded.width, loaded.height, fitMode, coverPlacement) : FIT),
    [loaded, fitMode, coverPlacement],
  );
  const canPan = Boolean(loaded && canPanOgPlacement(loaded.width, loaded.height, fitMode));
  const isCentered =
    !loaded || isOgPlacementCentered(loaded.width, loaded.height, fitMode, activePlacement);
  const probeKey = loaded
    ? [loaded.url, fitMode, activePlacement.cx.toFixed(6), activePlacement.cy.toFixed(6)].join("|")
    : "";
  const probeKeyRef = useRef(probeKey);
  probeKeyRef.current = probeKey;
  const { zoom: activeZoom, cx: activeCx, cy: activeCy } = activePlacement;

  // Unmount: invalidate in-flight encodes and drop any scheduled drag frame.
  useEffect(() => {
    return () => {
      generationRef.current++;
      if (undoClearRef.current?.timer !== null && undoClearRef.current?.timer !== undefined) {
        clearTimeout(undoClearRef.current.timer);
        undoClearRef.current = null;
      }
      if (dragRafRef.current !== null) cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
      dragRef.current = null;
      pendingDragPlacementRef.current = null;
    };
  }, []);

  // Serialize canvas encodes across size probes and explicit exports so two encodes never run concurrently.
  // Explicit user exports always take priority over queued size probes.
  async function runLockedEncode<T>(
    fn: () => Promise<T>,
    priority: "probe" | "export",
    isCancelled: () => boolean,
  ): Promise<T | null> {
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
  }

  // Clean card for the four platform previews. Guides and domain text are not part of this image,
  // so toggling guides or typing never re-encodes it; a drag re-encodes at most once per frame.
  useEffect(() => {
    if (!loaded) {
      setPreviewDataUrl("");
      return;
    }
    const clean = document.createElement("canvas");
    clean.width = OG_WIDTH;
    clean.height = OG_HEIGHT;
    try {
      const cctx = clean.getContext("2d");
      if (!cctx) return;
      drawOgCleanCanvas(cctx, loaded, fitMode, { zoom: activeZoom, cx: activeCx, cy: activeCy });
      setPreviewDataUrl(clean.toDataURL("image/jpeg", 0.88));
    } finally {
      clean.width = 0;
      clean.height = 0;
    }
  }, [loaded, fitMode, activeZoom, activeCx, activeCy]);

  // Master inspector canvas: the same clean draw plus optional crop guides.
  useEffect(() => {
    const master = masterCanvasRef.current;
    if (master) {
      master.width = OG_WIDTH;
      master.height = OG_HEIGHT;
      const mctx = master.getContext("2d");
      if (mctx) {
        drawOgCleanCanvas(mctx, loaded, fitMode, { zoom: activeZoom, cx: activeCx, cy: activeCy });
        if (showSafeGuides) {
          // Left & right wings outside center 630×630 square (285 px on each side!) cropped by WhatsApp 1:1 thumbnail!
          mctx.save();
          mctx.fillStyle = "rgba(239, 68, 68, 0.32)";
          mctx.fillRect(0, 0, 285, 630);
          mctx.fillRect(1200 - 285, 0, 285, 630);

          // Center 630×630 WhatsApp 1:1 Safe Box + inner 48px title margin
          mctx.strokeStyle = "#34D399";
          mctx.lineWidth = 4;
          mctx.setLineDash([14, 10]);
          mctx.strokeRect(285, 4, 630, 622);
          mctx.setLineDash([]);

          // Label pills
          mctx.fillStyle = "rgba(6, 78, 59, 0.92)";
          mctx.beginPath();
          mctx.roundRect(305, 18, 430, 38, 8);
          mctx.fill();
          mctx.fillStyle = "#6EE7B7";
          mctx.font = "700 20px ui-monospace, monospace";
          mctx.textBaseline = "middle";
          mctx.fillText("WHATSAPP 1:1 SAFE SQUARE (630×630)", 320, 37);

          // X / Twitter bottom-left domain badge exclusion zone
          mctx.fillStyle = "rgba(24, 24, 27, 0.82)";
          mctx.beginPath();
          mctx.roundRect(24, 566, 220, 40, 8);
          mctx.fill();
          mctx.fillStyle = "#E4E4E7";
          mctx.font = "600 18px system-ui, sans-serif";
          mctx.fillText(`X badge: ${siteDomain || "domain.com"}`, 38, 586);
          mctx.restore();
        }
      }
    }
  }, [loaded, fitMode, activeZoom, activeCx, activeCy, showSafeGuides, siteDomain]);

  // Real encoded size of the exact JPG the export button produces, measured after a short debounce.
  // The key ties a result to the inputs it measured, so a stale size is never shown. No analytics here.
  useEffect(() => {
    const seq = ++probeSeqRef.current;
    if (!loaded || reading) {
      setProbe(IDLE_PROBE);
      return undefined;
    }
    const key = probeKey;
    const gen = generationRef.current;
    const stale = () => seq !== probeSeqRef.current || gen !== generationRef.current;
    setProbe({ status: "measuring", key, result: null });
    const source = loaded;
    const mode = fitMode;
    const placement: Placement = { zoom: activeZoom, cx: activeCx, cy: activeCy };
    const timer = window.setTimeout(() => {
      void (async () => {
        for (let attempt = 0; attempt < 40 && !stale(); attempt++) {
          let outcome: { result: OgBudgetEncodeResult | null } | null;
          try {
            outcome = await runLockedEncode(
              async () => ({ result: await encodeCleanBudgetedJpg(source, mode, placement, stale) }),
              "probe",
              stale,
            );
          } catch {
            outcome = { result: null };
          }
          if (stale()) return;
          if (outcome) {
            setProbe(
              outcome.result
                ? { status: "ready", key, result: outcome.result }
                : { status: "unavailable", key, result: null },
            );
            return;
          }
          // An explicit export took priority; it may already have measured this exact key.
          const current = exportProbeRef.current;
          if (current.key === key && current.status !== "measuring") return;
          await new Promise(resolve => window.setTimeout(resolve, 50));
        }
        if (!stale() && exportProbeRef.current.key === key && exportProbeRef.current.status === "measuring") {
          setProbe({ status: "unavailable", key, result: null });
        }
      })();
    }, PROBE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [probeKey, loaded, fitMode, activePlacement.cx, activePlacement.cy, reading]);

  async function handleExportWhatsappSafeJpg() {
    if (!loaded || exporting) return;
    const source = loaded;
    const mode = fitMode;
    const placement: Placement = { ...activePlacement };
    const key = probeKey;
    const gen = generationRef.current;
    const probe = exportProbe;
    if (probe.status === "ready" && probe.key === key && probe.result) {
      // Download the exact blob the readout measured: identical bytes, no second encode.
      triggerBlobDownload(probe.result.blob, probe.result.filename);
      trackingRef.current.imageExport("jpg");
      return;
    }
    const cancelled = () => gen !== generationRef.current || probeKeyRef.current !== key;
    setExporting(true);
    try {
      const result = await runLockedEncode(
        () => encodeCleanBudgetedJpg(source, mode, placement, cancelled),
        "export",
        cancelled,
      );
      if (!result || cancelled()) return;
      if (exportProbeRef.current.key === key) setProbe({ status: "ready", key, result });
      triggerBlobDownload(result.blob, result.filename);
      trackingRef.current.imageExport("jpg");
    } catch {
      // Encoding failed; the readout keeps its own status.
    } finally {
      setExporting(false);
    }
  }

  async function handleExportLosslessPng() {
    if (!loaded || exporting) return;
    const source = loaded;
    const mode = fitMode;
    const placement: Placement = { ...activePlacement };
    const key = probeKey;
    const gen = generationRef.current;
    const cancelled = () => gen !== generationRef.current || probeKeyRef.current !== key;
    setExporting(true);
    try {
      const blob = await runLockedEncode(
        () => withCleanCanvas(source, mode, placement, off => canvasToBlob(off, "image/png")),
        "export",
        cancelled,
      );
      if (!blob || blob.size <= 0 || cancelled()) return;
      triggerBlobDownload(blob, OG_PNG_FILENAME);
      trackingRef.current.imageExport("png");
    } catch {
      // Encoding failed; nothing to download.
    } finally {
      setExporting(false);
    }
  }

  const markFocalPanned = () => {
    if (focalPannedForImageRef.current) return;
    focalPannedForImageRef.current = true;
    trackingRef.current.preset("focal_pan");
  };

  const panEnabled = Boolean(loaded && fitMode === "cover" && canPan);

  function handleCanvasPointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!panEnabled || event.button !== 0) return;
    const el = event.currentTarget;
    el.focus({ preventScroll: true });
    try {
      el.setPointerCapture?.(event.pointerId);
    } catch {
      // Capture is optional; dragging still works while the pointer stays over the canvas.
    }
    const rect = el.getBoundingClientRect();
    if (dragRafRef.current !== null) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
    pendingDragPlacementRef.current = null;
    dragRef.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startPlacement: activePlacement,
      cssW: rect.width > 0 ? rect.width : OG_WIDTH,
      cssH: rect.height > 0 ? rect.height : OG_HEIGHT,
      moved: false,
    };
  }

  function handleCanvasPointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId || !loaded || !panEnabled) return;
    const dx = ((event.clientX - drag.x) * OG_WIDTH) / drag.cssW;
    const dy = ((event.clientY - drag.y) * OG_HEIGHT) / drag.cssH;
    const next = moveOgPlacement(loaded.width, loaded.height, "cover", drag.startPlacement, dx, dy);
    pendingDragPlacementRef.current = next;
    if (!samePlacement(next, drag.startPlacement)) drag.moved = true;
    if (dragRafRef.current === null) {
      dragRafRef.current = requestAnimationFrame(() => {
        dragRafRef.current = null;
        const pending = pendingDragPlacementRef.current;
        pendingDragPlacementRef.current = null;
        if (pending) setCoverPlacement(pending);
      });
    }
  }

  function endCanvasDrag(event: ReactPointerEvent<HTMLCanvasElement>, commit: boolean) {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const pending = pendingDragPlacementRef.current;
    dragRef.current = null;
    pendingDragPlacementRef.current = null;
    const el = event.currentTarget;
    try {
      if (el.hasPointerCapture?.(drag.id)) el.releasePointerCapture(drag.id);
    } catch {
      // The pointer may already be released.
    }
    if (dragRafRef.current !== null) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
    if (!commit) return;
    if (pending) setCoverPlacement(pending);
    if (drag.moved) markFocalPanned();
  }

  function handleCanvasKeyDown(event: ReactKeyboardEvent<HTMLCanvasElement>) {
    if (!panEnabled || !loaded) return;
    if (document.activeElement !== event.currentTarget) return;
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const step = event.shiftKey ? KEY_STEP_SHIFT_PX : KEY_STEP_PX;
    let dx = 0;
    let dy = 0;
    if (event.key === "ArrowLeft") dx = -step;
    else if (event.key === "ArrowRight") dx = step;
    else if (event.key === "ArrowUp") dy = -step;
    else if (event.key === "ArrowDown") dy = step;
    else return;
    event.preventDefault();
    const next = moveOgPlacement(loaded.width, loaded.height, "cover", activePlacement, dx, dy);
    if (samePlacement(next, activePlacement)) return;
    setCoverPlacement(next);
    markFocalPanned();
  }

  function handleResetFocal() {
    if (!loaded) return;
    cancelDrag();
    setCoverPlacement(ogInitialPlacement(loaded.width, loaded.height, "cover"));
    trackingRef.current.preset("focal_reset");
  }

  const exactSizeOk = loaded ? loaded.width === OG_WIDTH && loaded.height === OG_HEIGHT : false;
  const probeFresh = exportProbe.key === probeKey;
  const probeResult = probeFresh && exportProbe.status === "ready" ? exportProbe.result : null;
  const probeMeasuring = !probeFresh || exportProbe.status === "measuring" || exportProbe.status === "idle";
  const exportJpgLabel =
    probeResult && !probeResult.underBudget
      ? `Export 1200×630 JPG (${formatByteSize(probeResult.bytes)})`
      : "Export WhatsApp-Safe JPG (<280 KB)";

  function restoreCleared() {
    const snap = undoClearRef.current;
    if (!snap) return;
    if (snap.timer !== null) clearTimeout(snap.timer);
    undoClearRef.current = null;
    dismissToast();
    sampleLoadingRef.current = snap.isDemoSample;
    autoDemoLoadingRef.current = true;
    void readFile(snap.file);
  }

  const restoreClearedRef = useRef(restoreCleared);
  restoreClearedRef.current = restoreCleared;

  function handleClear() {
    const currentFile = loaded?.file ?? null;
    const wasDemo = isDemoSample;
    setIsDemoSample(false);
    resetForImage(null);
    clearImage();
    if (currentFile) {
      if (undoClearRef.current?.timer !== null && undoClearRef.current?.timer !== undefined) {
        clearTimeout(undoClearRef.current.timer);
      }
      const timer = setTimeout(() => {
        undoClearRef.current = null;
      }, 10_000);
      undoClearRef.current = { file: currentFile, isDemoSample: wasDemo, timer };
      showToast({
        message: "Image removed",
        actionLabel: "Undo",
        shortcutHint: formatComboInline({ key: "z", mod: true }, isMac),
        onAction: () => restoreClearedRef.current(),
        durationMs: 8000,
      });
    }
  }

  const ogShortcuts: ToolShortcutDef[] = [
    {
      id: "open-image",
      group: "file",
      label: "Choose or replace image",
      combo: { key: "o", mod: true },
      aliases: [{ key: "k", mod: true, shift: true }],
      extraCombos: [{ key: "k", mod: true, shift: true }],
      allowInInput: true,
      when: () => !reading && !exporting,
      handler: () => {
        fileInputRef.current?.click();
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
      when: () => Boolean(loaded && !reading),
      handler: () => {
        handleClear();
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
      id: "toggle-fit",
      group: "canvas",
      label: "Toggle Fill / Fit",
      combo: { key: "f" },
      handler: () => {
        setFitMode(prev => (prev === "cover" ? "contain" : "cover"));
      },
    },
    {
      id: "toggle-guides",
      group: "canvas",
      label: "Toggle safe-zone crop guides",
      combo: { key: "g" },
      aliases: [{ key: ";", mod: true }],
      extraCombos: [{ key: ";", mod: true }],
      handler: () => {
        setShowSafeGuides(prev => {
          const next = !prev;
          showToast({ message: next ? "Safe-zone guides shown" : "Safe-zone guides hidden" });
          return next;
        });
      },
    },
    {
      id: "reset-focal",
      group: "canvas",
      label: "Reset focal point",
      combo: { key: "0" },
      aliases: [{ key: "1", shift: true }],
      extraCombos: [{ key: "1", shift: true }],
      when: () => Boolean(loaded && fitMode === "cover" && !isCentered),
      handler: () => {
        handleResetFocal();
        showToast({ message: "Focal point centered" });
      },
    },
    {
      id: "export-jpg",
      group: "export",
      label: "Export WhatsApp-Safe JPG",
      combo: { key: "s", mod: true },
      aliases: [{ key: "e", mod: true, shift: true }],
      extraCombos: [{ key: "e", mod: true, shift: true }],
      allowInInput: true,
      when: () => Boolean(loaded && !exporting),
      handler: () => {
        void handleExportWhatsappSafeJpg();
        showToast({ message: "Exporting 1200×630 JPG…" });
      },
    },
    {
      id: "export-png",
      group: "export",
      label: "Export lossless 1200×630 PNG",
      combo: { key: "s", mod: true, shift: true },
      allowInInput: true,
      when: () => Boolean(loaded && !exporting),
      handler: () => {
        void handleExportLosslessPng();
        showToast({ message: "Exporting 1200×630 PNG…" });
      },
    },
  ];

  const ogDisplayExtras = useMemo<ShortcutDisplayItem[]>(
    () => [
      {
        id: "paste-image",
        group: "file",
        label: "Paste image from clipboard",
        combo: { key: "v", mod: true },
      },
      {
        id: "pan-focal",
        group: "canvas",
        label: "Move Fill focal point",
        customTokens: ["←", "↑", "↓", "→"],
        note: "Focus preview · Shift for 80 px",
      },
    ],
    [],
  );

  useToolShortcuts({
    scopeTitle: "OG Image Safe Zone Previewer",
    shortcuts: ogShortcuts,
    displayExtras: ogDisplayExtras,
  });

  return (
    <section
      aria-label="Open Graph Image Safe Zone and Platform Crop Previewer"
      className="mt-8 space-y-4"
      onDragOver={e => e.preventDefault()}
      onDrop={e => {
        e.preventDefault();
        const f = e.dataTransfer.files?.[0];
        if (f) {
          sampleLoadingRef.current = false;
          void readFile(f);
        }
      }}
      data-testid="og-safe-zone-previewer"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        className="sr-only"
        aria-label="Upload local Open Graph image"
        onChange={e => {
          const f = e.target.files?.[0];
          if (f) {
            sampleLoadingRef.current = false;
            void readFile(f);
          }
          e.currentTarget.value = "";
        }}
      />

      <V3ToolFileBar
        loaded={loaded}
        isDemoSample={isDemoSample}
        reading={reading}
        onChooseFile={() => fileInputRef.current?.click()}
        onTrySample={() => loadSample(false)}
        onClear={handleClear}
        uploadTestId="og-upload-btn"
        sampleTestId="og-try-sample"
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22.5rem]">
        {/* Left Master Safe-Zone Canvas + Live 4-Platform Feed Previews */}
        <div className="min-w-0 space-y-5">
          {!loaded ? (
            <div className="v2-stage-card min-h-[24rem] sm:min-h-[29rem]">
              <V3StageEmptyDropzone
                reading={reading}
                inputError={inputError}
                prompt="Drop or paste your local og:image here"
                hint="Preview WhatsApp 1:1 square crops, X domain badges, LinkedIn cards & <300 KB weight"
                onChooseFile={() => fileInputRef.current?.click()}
                onTrySample={() => loadSample(false)}
                uploadTestId="og-upload-btn"
                sampleTestId="og-try-sample"
              />
            </div>
          ) : (
            <>
              <div className="v2-stage-card items-stretch justify-start gap-2.5 p-4 sm:p-5">
                <p className="text-xs font-semibold text-foreground">
                  Master Safe-Zone Overlay (1200 × 630 px · 1.91:1 vs. Center 630 × 630 Square)
                </p>
                <canvas
                  ref={masterCanvasRef}
                  tabIndex={loaded ? 0 : undefined}
                  aria-label={
                    canPan
                      ? "1200 × 630 Open Graph preview. Drag or use the arrow keys to move the Fill focal point; hold Shift for larger steps."
                      : "1200 × 630 Open Graph preview"
                  }
                  className={
                    "block h-auto w-full rounded-lg border border-border shadow-sm sq-canvas" +
                    (canPan ? " sq-canvas--crop" : "")
                  }
                  style={{
                    aspectRatio: "1200 / 630",
                    height: "auto",
                    touchAction: canPan ? "none" : undefined,
                  }}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={e => endCanvasDrag(e, true)}
                  onPointerCancel={e => endCanvasDrag(e, false)}
                  onLostPointerCapture={e => endCanvasDrag(e, false)}
                  onKeyDown={handleCanvasKeyDown}
                  data-testid="og-master-canvas"
                />
                {inputError && (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    {inputError}
                  </p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {/* 1. WhatsApp Chat Square Thumbnail */}
                <div className="rounded-xl border border-border bg-card p-3.5">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    WhatsApp Compact Bubble (1:1 Crop)
                  </p>
                  <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/40 p-2.5">
                    {previewDataUrl && (
                      <img
                        src={previewDataUrl}
                        alt="WhatsApp 1:1 square crop preview"
                        className="h-20 w-20 shrink-0 rounded-md object-cover object-center"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-xs font-semibold text-foreground">{cardTitle}</p>
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">{cardDesc}</p>
                      <p className="mt-1 truncate text-[10px] text-muted-foreground">{siteDomain}</p>
                    </div>
                  </div>
                </div>

                {/* 2. X / Twitter Large Card */}
                <div className="rounded-xl border border-border bg-card p-3.5">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    X (Twitter) Large Summary Card (1.91:1)
                  </p>
                  <div className="relative overflow-hidden rounded-xl border border-border">
                    {previewDataUrl && (
                      <img
                        src={previewDataUrl}
                        alt="X large summary card preview"
                        className="aspect-[1200/630] w-full object-cover"
                      />
                    )}
                    <span className="absolute bottom-2 left-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-white">
                      {siteDomain}
                    </span>
                  </div>
                </div>

                {/* 3. LinkedIn Feed Post */}
                <div className="rounded-xl border border-border bg-card p-3.5">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    LinkedIn Feed Link Card (1.91:1)
                  </p>
                  <div className="overflow-hidden rounded-lg border border-border">
                    {previewDataUrl && (
                      <img
                        src={previewDataUrl}
                        alt="LinkedIn card preview"
                        className="aspect-[1200/630] w-full object-cover"
                      />
                    )}
                    <div className="bg-muted/40 px-3 py-2">
                      <p className="line-clamp-1 text-xs font-semibold text-foreground">{cardTitle}</p>
                      <p className="text-[10px] text-muted-foreground">{siteDomain}</p>
                    </div>
                  </div>
                </div>

                {/* 4. Slack / Discord Unfurl */}
                <div className="rounded-xl border border-border bg-card p-3.5">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Discord / Slack Unfurl Embed
                  </p>
                  <div className="rounded-r-lg border-l-4 border-primary bg-muted/30 py-2 pl-3 pr-2">
                    <p className="text-[10px] font-medium text-muted-foreground">{siteDomain}</p>
                    <p className="line-clamp-1 text-xs font-semibold text-primary">{cardTitle}</p>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">{cardDesc}</p>
                    {previewDataUrl && (
                      <img
                        src={previewDataUrl}
                        alt="Slack and Discord embed preview"
                        className="mt-2 aspect-[1200/630] w-full rounded object-cover"
                      />
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right Controls & Metadata Panel */}
        <div className="v2-panel space-y-4">
          {loaded && (
            <div className="space-y-1.5 rounded-xl border border-border bg-muted/40 p-3 text-xs">
              <div className="flex items-center gap-2">
                {exactSizeOk ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                )}
                <span className="num font-medium text-foreground">
                  {loaded.width} × {loaded.height} px{" "}
                  {exactSizeOk ? "(Exact 1200×630)" : "(Resized to 1200×630)"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="num text-muted-foreground">
                  Source file:{" "}
                  <strong className="text-foreground">{formatByteSize(loaded.byteSize)}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2" data-testid="og-export-readout">
                {probeMeasuring ? (
                  <>
                    <span className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="num text-muted-foreground">Exported JPG: Measuring…</span>
                  </>
                ) : probeResult ? (
                  <>
                    {probeResult.underBudget ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                    )}
                    <span
                      className="num text-muted-foreground"
                      data-export-bytes={String(probeResult.bytes)}
                      title={`${probeResult.bytes.toLocaleString("en-US")} bytes`}
                    >
                      Exported JPG:{" "}
                      <strong className="text-foreground">{formatByteSize(probeResult.bytes)}</strong>
                      {` · Q${Math.round(probeResult.quality * 100)} `}
                      {probeResult.underBudget
                        ? "(Under 280 KB)"
                        : "(Over 280 KB — exports as plain JPG)"}
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                    <span className="num text-muted-foreground">Exported JPG: Unavailable</span>
                  </>
                )}
              </div>
            </div>
          )}

          <div className="space-y-3">
            <span className="block text-xs font-semibold text-muted-foreground">
              Link preview details
            </span>
            <Field>
              <div className="flex items-center justify-between text-xs">
                <FieldLabel className="font-medium text-foreground">Website</FieldLabel>
                <span className="text-[11px] text-muted-foreground">Domain badge</span>
              </div>
              <Input
                value={siteDomain}
                placeholder="yourdomain.com"
                onChange={e => setSiteDomain(e.target.value)}
                data-testid="og-domain-input"
              />
            </Field>
            <Field>
              <div className="flex items-center justify-between text-xs">
                <FieldLabel className="font-medium text-foreground">Page title</FieldLabel>
                <span className="num text-[11px] text-muted-foreground">{cardTitle.length}/60</span>
              </div>
              <Input
                value={cardTitle}
                placeholder="Enter page title…"
                onChange={e => setCardTitle(e.target.value)}
                data-testid="og-title-input"
              />
            </Field>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="og-desc-textarea" className="font-medium text-foreground">
                  Description
                </label>
                <span className="num text-[11px] text-muted-foreground">{cardDesc.length}/155</span>
              </div>
              <textarea
                id="og-desc-textarea"
                rows={2}
                value={cardDesc}
                placeholder="Enter meta description…"
                onChange={e => setCardDesc(e.target.value)}
                className="v3-textarea"
                data-testid="og-desc-input"
              />
            </div>
          </div>

          <div className="space-y-3 border-t border-border pt-4">
            <span className="block text-xs font-semibold text-muted-foreground">
              Framing &amp; crop guides
            </span>
            <SegmentedControl
              aria-label="1200x630 fit mode"
              value={fitMode}
              onValueChange={v => {
                if (v === "cover" || v === "contain") setFitMode(v);
              }}
              className="v2-seg v2-seg--sm w-full"
            >
              <SegmentedControlIndicator className="v2-seg-indicator" />
              <SegmentedControlItem value="cover" className="v2-seg-item flex-1" data-testid="og-fit-cover">
                Fill frame
              </SegmentedControlItem>
              <SegmentedControlItem value="contain" className="v2-seg-item flex-1" data-testid="og-fit-contain">
                Fit whole image
              </SegmentedControlItem>
            </SegmentedControl>

            <Field className="flex items-center justify-between gap-2">
              <FieldLabel className="text-xs font-medium text-foreground">
                Show WhatsApp 1:1 &amp; X crop guides
              </FieldLabel>
              <Switch checked={showSafeGuides} onCheckedChange={setShowSafeGuides}>
                <SwitchThumb />
              </Switch>
            </Field>

            {loaded && fitMode === "cover" && (
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] text-muted-foreground">
                  {canPan
                    ? "Drag the preview or use arrow keys to choose what Fill keeps."
                    : "This image already matches 1.91:1, so Fill keeps all of it."}
                </p>
                <Button
                  type="button"
                  disabled={isCentered}
                  focusableWhenDisabled
                  onClick={handleResetFocal}
                  className="v2-btn text-xs"
                  data-testid="og-reset-focal"
                >
                  Reset focal point
                </Button>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-border pt-4">
            <Button
              disabled={!loaded || exporting}
              focusableWhenDisabled
              onClick={() => void handleExportWhatsappSafeJpg()}
              title={`Export JPG (${formatComboInline({ key: "s", mod: true }, isMac)})`}
              className="v2-btn v2-btn--primary h-auto min-h-10 w-full justify-center px-3 py-2 text-center text-xs leading-snug whitespace-normal"
              data-testid="og-export-whatsapp-jpg"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{exportJpgLabel}</span>
            </Button>
            <Button
              disabled={!loaded || exporting}
              focusableWhenDisabled
              onClick={() => void handleExportLosslessPng()}
              title={`Export PNG (${formatComboInline({ key: "s", mod: true, shift: true }, isMac)})`}
              className="v2-btn h-auto min-h-10 w-full justify-center py-2 text-center text-xs leading-snug whitespace-normal"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Export Crisp 1200×630 PNG</span>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
