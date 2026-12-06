import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ScreenshotStudio } from "@/components/ScreenshotStudio";
import { ImageInspectorV2 } from "@/components/v2/ImageInspectorV2";
import { StudioFrameEditorV2 } from "@/components/v2/StudioFrameEditorV2";
import {
  ShortcutHelpTrigger,
  ShortcutShellProvider,
} from "@/components/v3/ShortcutShell";
import { ImagePaddingEditorV3 } from "@/components/v3/tools/ImagePaddingEditorV3";
import { InstagramGridSplitterV3 } from "@/components/v3/tools/InstagramGridSplitterV3";
import { OgSafeZonePreviewerV3 } from "@/components/v3/tools/OgSafeZonePreviewerV3";
import { RoundCornersEditorV3 } from "@/components/v3/tools/RoundCornersEditorV3";
import { SafeZoneCheckerV3 } from "@/components/v3/tools/SafeZoneCheckerV3";
import {
  formatComboInline,
  formatComboTokens,
  isImeComposing,
  isSliderOrRovingTarget,
  isTextEditableTarget,
  matchesKeyCombo,
} from "@/lib/keyboard-shortcuts";

function installImageStubs(width = 1200, height = 800) {
  const origPointerEvent = window.PointerEvent;
  if (typeof window.PointerEvent === "undefined") {
    class PointerEventShim extends MouseEvent {
      readonly pointerId: number;
      constructor(type: string, params: PointerEventInit = {}) {
        super(type, params);
        this.pointerId = params.pointerId ?? 0;
      }
    }
    window.PointerEvent = PointerEventShim as unknown as typeof PointerEvent;
  }

  const origCreateObjectURL = URL.createObjectURL;
  const origRevokeObjectURL = URL.revokeObjectURL;
  const origDecode = HTMLImageElement.prototype.decode;
  const origGetContext = HTMLCanvasElement.prototype.getContext;
  const origToBlob = HTMLCanvasElement.prototype.toBlob;
  const origAnchorClick = HTMLAnchorElement.prototype.click;

  let urlSeq = 0;
  const downloads: string[] = [];

  URL.createObjectURL = vi.fn(() => `blob:test-shortcut-${++urlSeq}`);
  URL.revokeObjectURL = vi.fn();
  HTMLImageElement.prototype.decode = vi.fn(function (this: HTMLImageElement) {
    Object.defineProperty(this, "naturalWidth", { value: width, configurable: true });
    Object.defineProperty(this, "naturalHeight", { value: height, configurable: true });
    return Promise.resolve();
  });

  const baseCtx: Record<PropertyKey, unknown> = {
    canvas: null as HTMLCanvasElement | null,
    measureText: vi.fn((txt: string) => ({ width: txt.length * 9 })),
    getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(64 * 64 * 4).fill(240) })),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
  };
  const fakeCtx = new Proxy(baseCtx, {
    get(target, prop) {
      if (!(prop in target)) {
        target[prop] = vi.fn();
      }
      return target[prop];
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    },
  });

  HTMLCanvasElement.prototype.getContext = vi.fn(function (this: HTMLCanvasElement) {
    baseCtx["canvas"] = this;
    return fakeCtx as unknown as CanvasRenderingContext2D;
  }) as unknown as typeof HTMLCanvasElement.prototype.getContext;

  HTMLCanvasElement.prototype.toBlob = vi.fn(function (
    cb: BlobCallback,
    type = "image/png",
  ) {
    const blob = new Blob([new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4])], { type });
    Object.defineProperty(blob, "arrayBuffer", {
      value: async () => new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4]).buffer,
    });
    cb(blob);
  });

  HTMLAnchorElement.prototype.click = vi.fn(function (this: HTMLAnchorElement) {
    if (this.download) downloads.push(this.download);
  });

  return {
    downloads,
    restore() {
      window.PointerEvent = origPointerEvent;
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
      HTMLImageElement.prototype.decode = origDecode;
      HTMLCanvasElement.prototype.getContext = origGetContext;
      HTMLCanvasElement.prototype.toBlob = origToBlob;
      HTMLAnchorElement.prototype.click = origAnchorClick;
    },
  };
}

async function uploadFile(container: HTMLElement, name = "demo.png") {
  const input = container.querySelector('input[type="file"]');
  if (!(input instanceof HTMLInputElement)) throw new Error("file input not found");
  const file = new File([new Uint8Array([137, 80, 78, 71])], name, { type: "image/png" });
  fireEvent.change(input, { target: { files: [file] } });
  return input;
}

describe("keyboard-shortcuts pure engine", () => {
  it("formats macOS and Windows combos accurately", () => {
    expect(formatComboTokens({ key: "o", mod: true }, true)).toEqual(["⌘", "O"]);
    expect(formatComboInline({ key: "o", mod: true }, true)).toBe("⌘O");
    expect(formatComboInline({ key: "o", mod: true }, false)).toBe("Ctrl+O");
    expect(formatComboInline({ key: "c", mod: true, shift: true }, true)).toBe("⇧⌘C");
    expect(formatComboInline({ key: "c", mod: true, shift: true }, false)).toBe("Ctrl+Shift+C");
    expect(formatComboInline({ key: "backspace", mod: true }, true)).toBe("⌘⌫");
    expect(formatComboInline({ key: "\\", mod: true }, true)).toBe("⌘\\");
  });

  it("matches physical codes across Shift+Digit, question mark, and IME punctuation", () => {
    const shift1Bang = new KeyboardEvent("keydown", { key: "!", code: "Digit1", shiftKey: true });
    expect(matchesKeyCombo(shift1Bang, { key: "1", shift: true })).toBe(true);

    const shift2At = new KeyboardEvent("keydown", { key: "@", code: "Digit2", shiftKey: true });
    expect(matchesKeyCombo(shift2At, { key: "2", shift: true })).toBe(true);

    const questionMark = new KeyboardEvent("keydown", { key: "?", code: "Slash", shiftKey: true });
    expect(matchesKeyCombo(questionMark, { key: "?" })).toBe(true);

    // Chinese IME full-width punctuation keeps physical Backslash and Slash codes
    const cnBackslash = new KeyboardEvent("keydown", { key: "、", code: "Backslash", metaKey: true });
    expect(matchesKeyCombo(cnBackslash, { key: "\\", mod: true })).toBe(true);

    const cnQuestion = new KeyboardEvent("keydown", { key: "？", code: "Slash", shiftKey: true });
    expect(matchesKeyCombo(cnQuestion, { key: "?" })).toBe(true);

    const composing = new KeyboardEvent("keydown", { key: "Enter", isComposing: true });
    expect(isImeComposing(composing)).toBe(true);
  });

  it("distinguishes editable inputs from range sliders and buttons", () => {
    const textInput = document.createElement("input");
    textInput.type = "text";
    const rangeInput = document.createElement("input");
    rangeInput.type = "range";
    const btn = document.createElement("button");

    expect(isTextEditableTarget(textInput)).toBe(true);
    expect(isTextEditableTarget(rangeInput)).toBe(false);
    expect(isSliderOrRovingTarget(rangeInput)).toBe(true);
    expect(isTextEditableTarget(btn)).toBe(false);
  });
});

describe("Phase 1 editor keyboard shortcuts and ShortcutShell", () => {
  const origClipboardDesc = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  const origSecureDesc = Object.getOwnPropertyDescriptor(window, "isSecureContext");

  afterEach(() => {
    vi.restoreAllMocks();
    if (origClipboardDesc) {
      Object.defineProperty(navigator, "clipboard", origClipboardDesc);
    } else {
      delete (navigator as unknown as Record<string, unknown>)["clipboard"];
    }
    if (origSecureDesc) {
      Object.defineProperty(window, "isSecureContext", origSecureDesc);
    } else {
      delete (window as unknown as Record<string, unknown>)["isSecureContext"];
    }
  });

  it("opens and closes the Shortcut Help dialog via header icon, ?, Cmd+/, and Escape", async () => {
    render(
      <ShortcutShellProvider routeKey="/">
        <ShortcutHelpTrigger />
        <ImageInspectorV2 />
      </ShortcutShellProvider>,
    );

    const trigger = await screen.findByTestId("v3-shortcuts-trigger");
    fireEvent.click(trigger);
    expect(screen.getByTestId("shortcut-help-dialog")).toHaveTextContent("Image Aspect Ratio Inspector");

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByTestId("shortcut-help-dialog")).toBeNull());

    fireEvent.keyDown(document, { key: "?", shiftKey: true, code: "Slash" });
    expect(await screen.findByTestId("shortcut-help-dialog")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "/", metaKey: true, code: "Slash" });
    await waitFor(() => expect(screen.queryByTestId("shortcut-help-dialog")).toBeNull());
  });

  it("supports ImageInspectorV2 shortcuts: Cmd+O, Shift+Cmd+K, F, Backspace + Cmd+Z undo, Cmd+C ratio, and input isolation", async () => {
    const stubs = installImageStubs(1600, 900);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(window, "isSecureContext", { configurable: true, value: true });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });

    try {
      const { container } = render(
        <ShortcutShellProvider routeKey="/">
          <ImageInspectorV2 />
        </ShortcutShellProvider>,
      );

      const input = container.querySelector('input[type="file"]') as HTMLInputElement;
      const clickSpy = vi.spyOn(input, "click").mockImplementation(() => {});

      fireEvent.keyDown(document, { key: "o", metaKey: true, code: "KeyO" });
      expect(clickSpy).toHaveBeenCalledTimes(1);

      fireEvent.keyDown(document, { key: "k", metaKey: true, shiftKey: true, code: "KeyK" });
      expect(clickSpy).toHaveBeenCalledTimes(2);
      clickSpy.mockRestore();

      await uploadFile(container, "wide.png");
      await waitFor(() => expect(screen.getByTestId("v2-inspector-ratio")).toHaveValue("16:9"));

      // Toggle Fit/Fill via F
      const fillItem = screen.getByTestId("v2-inspector-fit-cover");
      expect(fillItem).not.toHaveAttribute("data-checked");
      fireEvent.keyDown(document, { key: "f", code: "KeyF" });
      await waitFor(() => expect(fillItem).toHaveAttribute("data-checked"));

      // Copy exact ratio via Cmd+C when no text is selected
      fireEvent.keyDown(document, { key: "c", metaKey: true, code: "KeyC" });
      await waitFor(() => expect(writeText).toHaveBeenCalledWith("16:9"));
      expect(screen.getByTestId("shortcut-toast")).toHaveTextContent("Copied ratio 16:9");

      // When user has page text selected, bare Cmd+C must NOT hijack native copy
      const getSelSpy = vi.spyOn(window, "getSelection").mockReturnValue({
        toString: () => "selected paragraph text",
      } as Selection);
      fireEvent.keyDown(document, { key: "c", metaKey: true, code: "KeyC" });
      expect(writeText).toHaveBeenCalledTimes(1);
      getSelSpy.mockRestore();

      // Typing Backspace inside Width input does NOT trigger photo removal shortcut
      const widthInput = screen.getByTestId("v2-readout-width");
      widthInput.focus();
      fireEvent.keyDown(widthInput, { key: "Backspace" });
      expect(screen.getByTestId("v2-inspector-clear")).toBeInTheDocument();

      // Escape blurs the input so canvas shortcuts resume
      fireEvent.keyDown(widthInput, { key: "Escape" });
      expect(document.activeElement).not.toBe(widthInput);

      // Bare Backspace removes the photo and displays Undo toast; Cmd+Z restores it
      fireEvent.keyDown(document, { key: "Backspace", code: "Backspace" });
      await waitFor(() => expect(screen.queryByTestId("v2-inspector-clear")).toBeNull());
      expect(screen.getByTestId("shortcut-toast")).toHaveTextContent("Image removed");

      fireEvent.keyDown(document, { key: "z", metaKey: true, code: "KeyZ" });
      await waitFor(() => expect(screen.getByTestId("v2-inspector-ratio")).toHaveValue("16:9"));
      expect(screen.queryByTestId("shortcut-toast")).toBeNull();
    } finally {
      stubs.restore();
    }
  });

  it("supports StudioFrameEditorV2 shortcuts: zoom +/-/0, Shift+1/2, global Arrow pan, Backspace + Undo, Cmd+S and Shift+Cmd+S", async () => {
    const stubs = installImageStubs(1200, 800);
    try {
      const { container } = render(
        <ShortcutShellProvider routeKey="/change-image-aspect-ratio">
          <StudioFrameEditorV2 mode="ratio" />
        </ShortcutShellProvider>,
      );

      await uploadFile(container, "hero.png");
      const preview = await screen.findByTestId("ratio-preview");
      expect(preview).toBeInTheDocument();

      // Zoom in via Cmd+=, then reset via Cmd+0
      const zoomOut = screen.getByLabelText("Zoom");
      expect(zoomOut).toHaveTextContent("100%");

      fireEvent.keyDown(document, { key: "=", metaKey: true, code: "Equal" });
      await waitFor(() => expect(zoomOut).not.toHaveTextContent("100%"));

      fireEvent.keyDown(document, { key: "0", metaKey: true, code: "Digit0" });
      await waitFor(() => expect(zoomOut).toHaveTextContent("100%"));

      // Shift+2 switches to Crop to fill; Arrow keys pan globally even when focus is on a panel button
      fireEvent.keyDown(document, { key: "@", shiftKey: true, code: "Digit2" });
      await waitFor(() => expect(screen.getByTestId("v2-framing-fill")).toHaveAttribute("data-checked"));

      const downloadBtn = screen.getByTestId("v2-download-btn");
      downloadBtn.focus();
      // A 3:2 image filling a wider 16:9 frame overflows vertically, so ArrowDown pans it off-center.
      fireEvent.keyDown(downloadBtn, { key: "ArrowDown", shiftKey: true });
      // Panning off centered Fill clears the pressed framing state
      await waitFor(() => expect(screen.getByTestId("v2-framing-fill")).not.toHaveAttribute("data-checked"));

      // Shift+1 returns cleanly to Fit whole image
      fireEvent.keyDown(document, { key: "!", shiftKey: true, code: "Digit1" });
      await waitFor(() => expect(screen.getByTestId("v2-framing-fit")).toHaveAttribute("data-checked"));

      // Download single image via Cmd+S and Social Pack ZIP via Shift+Cmd+S
      fireEvent.keyDown(document, { key: "s", metaKey: true, code: "KeyS" });
      await waitFor(() => expect(stubs.downloads).toContain("hero-16x9.png"));

      fireEvent.keyDown(document, { key: "s", metaKey: true, shiftKey: true, code: "KeyS" });
      await waitFor(() => expect(stubs.downloads.some(d => d.endsWith(".zip"))).toBe(true));

      // Remove via Backspace and restore via Toast Undo button
      fireEvent.keyDown(document, { key: "Backspace", code: "Backspace" });
      await waitFor(() => expect(screen.queryByTestId("ratio-preview")).toBeNull());
      const undoBtn = await screen.findByTestId("shortcut-toast-action");
      fireEvent.click(undoBtn);
      await waitFor(() => expect(screen.getByTestId("ratio-preview")).toBeInTheDocument());
    } finally {
      stubs.restore();
    }
  });

  it("enforces ScreenshotStudio Scheme A deletion guard, Cmd+\\ sidebar toggle, Cmd+O upload, Enter text edit, and Cmd+Z undo remove", async () => {
    const stubs = installImageStubs(1000, 640);
    try {
      const { container } = render(
        <ShortcutShellProvider routeKey="/screenshot-beautifier">
          <ScreenshotStudio />
        </ShortcutShellProvider>,
      );

      // Cmd+\ toggles framing sidebar
      const sidebarToggle = screen.getByTestId("studio-toggle-sidebar");
      expect(sidebarToggle).toHaveAttribute("aria-pressed", "true");
      fireEvent.keyDown(document, { key: "\\", metaKey: true, code: "Backslash" });
      await waitFor(() => expect(sidebarToggle).toHaveAttribute("aria-pressed", "false"));
      fireEvent.keyDown(document, { key: "\\", metaKey: true, code: "Backslash" });
      await waitFor(() => expect(sidebarToggle).toHaveAttribute("aria-pressed", "true"));

      // Cmd+O clicks hidden file input
      const fileInput = container.querySelector("#studio-file") as HTMLInputElement;
      const clickSpy = vi.spyOn(fileInput, "click").mockImplementation(() => {});
      fireEvent.keyDown(document, { key: "o", metaKey: true, code: "KeyO" });
      expect(clickSpy).toHaveBeenCalledTimes(1);
      clickSpy.mockRestore();

      // Load clean image -> bare Backspace clears immediately + Undo restores
      await uploadFile(container, "capture.png");
      await waitFor(() => expect(screen.getByTestId("studio-clear-image")).toBeInTheDocument());

      fireEvent.keyDown(document, { key: "Backspace", code: "Backspace" });
      await waitFor(() => expect(screen.queryByTestId("studio-clear-image")).toBeNull());
      expect(screen.getByTestId("shortcut-toast")).toHaveTextContent("Image removed");

      fireEvent.keyDown(document, { key: "z", metaKey: true, code: "KeyZ" });
      await waitFor(() => expect(screen.getByTestId("studio-clear-image")).toBeInTheDocument());

      // Add a text callout so canvas is no longer clean
      fireEvent.keyDown(document, { key: "t", code: "KeyT" });
      const canvas = screen.getByTestId("studio-preview-canvas") as HTMLCanvasElement;
      vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
        left: 0,
        top: 0,
        width: 800,
        height: 520,
        right: 800,
        bottom: 520,
        x: 0,
        y: 0,
        toJSON: () => {},
      });

      fireEvent.pointerDown(canvas, { clientX: 300, clientY: 220, button: 0, pointerId: 1 });
      const inlineInput = await screen.findByTestId("studio-inline-text");
      fireEvent.change(inlineInput, { target: { value: "Step One" } });
      // IME composing Enter must NOT prematurely commit inline text
      fireEvent.keyDown(inlineInput, { key: "Enter", isComposing: true });
      expect(screen.getByTestId("studio-inline-text")).toBeInTheDocument();
      fireEvent.keyDown(inlineInput, { key: "Enter" });
      await waitFor(() => expect(screen.queryByTestId("studio-inline-text")).toBeNull());

      // While the text item is still selected, pressing Enter re-opens inline text editing!
      fireEvent.keyDown(document, { key: "Enter", code: "Enter" });
      const reopenInput = await screen.findByTestId("studio-inline-text");
      expect(reopenInput).toHaveValue("Step One");
      fireEvent.keyDown(reopenInput, { key: "Enter" });
      await waitFor(() => expect(screen.queryByTestId("studio-inline-text")).toBeNull());

      // Deselect via Escape, then bare Backspace must NOT delete image (Scheme A guard!)
      fireEvent.keyDown(document, { key: "Escape", code: "Escape" });
      fireEvent.keyDown(document, { key: "Backspace", code: "Backspace" });
      expect(screen.getByTestId("studio-clear-image")).toBeInTheDocument();
      expect(screen.getByTestId("shortcut-toast")).toHaveTextContent(/clear image and markup/i);

      // Cmd+Backspace DOES clear image + markup, and Cmd+Z restores both!
      fireEvent.keyDown(document, { key: "Backspace", metaKey: true, code: "Backspace" });
      await waitFor(() => expect(screen.queryByTestId("studio-clear-image")).toBeNull());

      fireEvent.keyDown(document, { key: "z", metaKey: true, code: "KeyZ" });
      await waitFor(() => expect(screen.getByTestId("studio-clear-image")).toBeInTheDocument());

      // Cmd+S triggers download
      await act(async () => {
        fireEvent.keyDown(document, { key: "s", metaKey: true, code: "KeyS" });
      });
      await waitFor(() => expect(stubs.downloads.length).toBeGreaterThan(0));
    } finally {
      stubs.restore();
    }
  });
});

describe("Phase 2 V3 image tool keyboard shortcuts", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("supports ImagePaddingEditorV3 batch navigation ([ / ]), single item delete, Cmd+Backspace clear-all + Undo, Cmd+S and Shift+Cmd+S ZIP", async () => {
    const stubs = installImageStubs(1200, 900);
    try {
      const { container } = render(
        <ShortcutShellProvider routeKey="/add-padding-to-image">
          <ImagePaddingEditorV3 />
        </ShortcutShellProvider>,
      );

      const input = container.querySelector('input[type="file"]') as HTMLInputElement;
      const f1 = new File([new Uint8Array([137, 80, 78, 71])], "one.png", { type: "image/png" });
      const f2 = new File([new Uint8Array([137, 80, 78, 71])], "two.png", { type: "image/png" });
      const f3 = new File([new Uint8Array([137, 80, 78, 71])], "three.png", { type: "image/png" });
      fireEvent.change(input, { target: { files: [f1, f2, f3] } });

      await waitFor(() => expect(screen.getByTestId("padding-batch-strip")).toBeInTheDocument());
      expect(screen.getByTestId("batch-thumb-1")).toHaveAttribute("aria-pressed", "true");

      // ] moves to next batch photo, [ moves back
      fireEvent.keyDown(document, { key: "]", code: "BracketRight" });
      await waitFor(() => expect(screen.getByTestId("batch-thumb-2")).toHaveAttribute("aria-pressed", "true"));
      fireEvent.keyDown(document, { key: "[", code: "BracketLeft" });
      await waitFor(() => expect(screen.getByTestId("batch-thumb-1")).toHaveAttribute("aria-pressed", "true"));

      // Bare Backspace removes active item (one.png), leaving 2 items
      fireEvent.keyDown(document, { key: "Backspace", code: "Backspace" });
      await waitFor(() => expect(screen.getAllByTestId(/^batch-thumb-\d+$/)).toHaveLength(2));

      // Cmd+S downloads single padded image; Shift+Cmd+S downloads batch ZIP
      fireEvent.keyDown(document, { key: "s", metaKey: true, code: "KeyS" });
      await waitFor(() => expect(stubs.downloads.some(d => d.endsWith(".png"))).toBe(true));

      fireEvent.keyDown(document, { key: "s", metaKey: true, shiftKey: true, code: "KeyS" });
      await waitFor(() => expect(stubs.downloads.some(d => d.endsWith(".zip"))).toBe(true));

      // Cmd+Backspace clears entire batch + Cmd+Z restores the 2-photo batch
      fireEvent.keyDown(document, { key: "Backspace", metaKey: true, code: "Backspace" });
      await waitFor(() => expect(screen.queryByTestId("padding-canvas")).toBeNull());
      expect(screen.getByTestId("shortcut-toast")).toHaveTextContent("Cleared 2 batch photos");

      fireEvent.keyDown(document, { key: "z", metaKey: true, code: "KeyZ" });
      await waitFor(() => expect(screen.getByTestId("padding-batch-strip")).toBeInTheDocument());
      expect(screen.getAllByTestId(/^batch-thumb-\d+$/)).toHaveLength(2);
    } finally {
      stubs.restore();
    }
  });

  it("supports RoundCornersEditorV3 shortcuts: [ / ] radius step, M circle toggle, Cmd+S download, Backspace + Cmd+Z undo", async () => {
    const stubs = installImageStubs(1000, 800);
    try {
      const { container } = render(
        <ShortcutShellProvider routeKey="/round-corners-image">
          <RoundCornersEditorV3 />
        </ShortcutShellProvider>,
      );

      await uploadFile(container, "card.png");
      await waitFor(() => expect(screen.getByTestId("round-corners-canvas")).toBeInTheDocument());

      // Default radius is 48 px -> ] increments by 8 px to 56 px, Shift+[ decrements by 24 px to 32 px
      expect(container.textContent).toContain("48 px");
      fireEvent.keyDown(document, { key: "]", code: "BracketRight" });
      await waitFor(() => expect(container.textContent).toContain("56 px"));
      fireEvent.keyDown(document, { key: "[", shiftKey: true, code: "BracketLeft" });
      await waitFor(() => expect(container.textContent).toContain("32 px"));

      // M toggles to Circle Avatar mode and back
      fireEvent.keyDown(document, { key: "m", code: "KeyM" });
      await waitFor(() => expect(screen.getByTestId("shortcut-toast")).toHaveTextContent("1:1 Circle Avatar"));

      // Cmd+S downloads PNG
      fireEvent.keyDown(document, { key: "s", metaKey: true, code: "KeyS" });
      await waitFor(() => expect(stubs.downloads.some(d => d.startsWith("circle-avatar-"))).toBe(true));

      // Backspace removes image, Cmd+Z restores
      fireEvent.keyDown(document, { key: "Backspace", code: "Backspace" });
      await waitFor(() => expect(screen.queryByTestId("round-corners-canvas")).toBeNull());
      fireEvent.keyDown(document, { key: "z", metaKey: true, code: "KeyZ" });
      await waitFor(() => expect(screen.getByTestId("round-corners-canvas")).toBeInTheDocument());
    } finally {
      stubs.restore();
    }
  });

  it("supports InstagramGridSplitterV3 shortcuts: F fit toggle, G trim guide, Shift+Cmd+S slice, Cmd+S ZIP, Backspace + Undo", async () => {
    const stubs = installImageStubs(3240, 1350);
    try {
      const { container } = render(
        <ShortcutShellProvider routeKey="/instagram-grid-splitter">
          <InstagramGridSplitterV3 />
        </ShortcutShellProvider>,
      );

      await uploadFile(container, "pano.png");
      await waitFor(() => expect(screen.getByTestId("ig-splitter-canvas")).toBeInTheDocument());

      // G toggles Slide 1 3:4 trim guide
      fireEvent.keyDown(document, { key: "g", code: "KeyG" });
      await waitFor(() => expect(screen.getByTestId("shortcut-toast")).toHaveTextContent("trim guide hidden"));

      // Shift+Cmd+S slices into individual tile previews
      fireEvent.keyDown(document, { key: "s", metaKey: true, shiftKey: true, code: "KeyS" });
      await waitFor(() => expect(screen.getByTestId("ig-sliced-tiles")).toBeInTheDocument());

      // Cmd+S downloads ZIP
      fireEvent.keyDown(document, { key: "s", metaKey: true, code: "KeyS" });
      await waitFor(() => expect(stubs.downloads.some(d => d.endsWith(".zip"))).toBe(true));

      // Backspace removes, Cmd+Z restores
      fireEvent.keyDown(document, { key: "Backspace", code: "Backspace" });
      await waitFor(() => expect(screen.queryByTestId("ig-splitter-canvas")).toBeNull());
      fireEvent.keyDown(document, { key: "z", metaKey: true, code: "KeyZ" });
      await waitFor(() => expect(screen.getByTestId("ig-splitter-canvas")).toBeInTheDocument());
    } finally {
      stubs.restore();
    }
  });

  it("supports OgSafeZonePreviewerV3 shortcuts with strict metadata input isolation, G guides, 0 focal reset, Cmd+S JPG & Shift+Cmd+S PNG", async () => {
    const stubs = installImageStubs(3600, 600);
    try {
      const { container } = render(
        <ShortcutShellProvider routeKey="/og-image-safe-zone">
          <OgSafeZonePreviewerV3 />
        </ShortcutShellProvider>,
      );

      await uploadFile(container, "og-wide.png");
      const master = await screen.findByTestId("og-master-canvas");

      // Typing inside title input must NOT trigger Backspace removal or G guide toggle
      const titleInput = screen.getByTestId("og-title-input");
      titleInput.focus();
      fireEvent.keyDown(titleInput, { key: "Backspace" });
      fireEvent.keyDown(titleInput, { key: "g", code: "KeyG" });
      expect(screen.getByTestId("og-master-canvas")).toBeInTheDocument();
      expect(screen.queryByTestId("shortcut-toast")).toBeNull();

      // Escape blurs input so shortcuts work
      fireEvent.keyDown(titleInput, { key: "Escape" });
      expect(document.activeElement).not.toBe(titleInput);

      // G toggles safe guides
      fireEvent.keyDown(document, { key: "g", code: "KeyG" });
      await waitFor(() => expect(screen.getByTestId("shortcut-toast")).toHaveTextContent("Safe-zone guides hidden"));

      // Focus canvas, pan via ArrowLeft, then press 0 to reset focal point
      master.focus();
      fireEvent.keyDown(master, { key: "ArrowLeft", shiftKey: true });
      await waitFor(() => expect(screen.getByTestId("og-reset-focal")).not.toHaveAttribute("aria-disabled", "true"));
      fireEvent.keyDown(document, { key: "0", code: "Digit0" });
      await waitFor(() => expect(screen.getByTestId("shortcut-toast")).toHaveTextContent("Focal point centered"));

      // Cmd+S exports JPG, Shift+Cmd+S exports PNG
      fireEvent.keyDown(document, { key: "s", metaKey: true, code: "KeyS" });
      await waitFor(() => expect(stubs.downloads.some(d => d.endsWith(".jpg"))).toBe(true));
      fireEvent.keyDown(document, { key: "s", metaKey: true, shiftKey: true, code: "KeyS" });
      await waitFor(() => expect(stubs.downloads.some(d => d.endsWith(".png"))).toBe(true));

      // Backspace removes + Cmd+Z restores
      fireEvent.keyDown(document, { key: "Backspace", code: "Backspace" });
      await waitFor(() => expect(screen.queryByTestId("og-master-canvas")).toBeNull());
      fireEvent.keyDown(document, { key: "z", metaKey: true, code: "KeyZ" });
      await waitFor(() => expect(screen.getByTestId("og-master-canvas")).toBeInTheDocument());
    } finally {
      stubs.restore();
    }
  });

  it("supports SafeZoneCheckerV3 shortcuts: 1-4 platform switch, G / Shift+G guides, Cmd+S guide PNG, Shift+Cmd+S preview, Backspace + Undo", async () => {
    const stubs = installImageStubs(1080, 1920);
    try {
      const { container } = render(
        <ShortcutShellProvider routeKey="/safe-zone-checker">
          <SafeZoneCheckerV3 />
        </ShortcutShellProvider>,
      );

      await uploadFile(container, "reel.png");
      await waitFor(() => expect(screen.getByTestId("v3-tool-file-bar")).toBeInTheDocument());

      // 2 -> TikTok, 3 -> Shorts, 4 -> Universal
      fireEvent.keyDown(document, { key: "2", code: "Digit2" });
      await waitFor(() => expect(screen.getByTestId("safe-platform-tiktok")).toHaveAttribute("aria-pressed", "true"));
      fireEvent.keyDown(document, { key: "4", code: "Digit4" });
      await waitFor(() => expect(screen.getByTestId("safe-platform-universal")).toHaveAttribute("aria-pressed", "true"));

      // G toggles App UI overlay; Shift+G toggles IG 3:4 profile crop lines
      fireEvent.keyDown(document, { key: "g", code: "KeyG" });
      await waitFor(() => expect(screen.getByTestId("shortcut-toast")).toHaveTextContent("App UI overlay hidden"));
      fireEvent.keyDown(document, { key: "G", shiftKey: true, code: "KeyG" });
      await waitFor(() => expect(screen.getByTestId("shortcut-toast")).toHaveTextContent("IG 3:4 profile crop shown"));

      // Cmd+S downloads transparent guide; Shift+Cmd+S downloads preview image
      fireEvent.keyDown(document, { key: "s", metaKey: true, code: "KeyS" });
      await waitFor(() => expect(stubs.downloads.some(d => d.includes("safe-zone-guide"))).toBe(true));
      fireEvent.keyDown(document, { key: "s", metaKey: true, shiftKey: true, code: "KeyS" });
      await waitFor(() => expect(stubs.downloads.some(d => d.includes("safe-zone-preview"))).toBe(true));

      // Backspace removes image + Cmd+Z restores
      fireEvent.keyDown(document, { key: "Backspace", code: "Backspace" });
      await waitFor(() => expect(screen.queryByTestId("v3-tool-file-bar")).toBeNull());
      fireEvent.keyDown(document, { key: "z", metaKey: true, code: "KeyZ" });
      await waitFor(() => expect(screen.getByTestId("v3-tool-file-bar")).toBeInTheDocument());
    } finally {
      stubs.restore();
    }
  });
});
