// Fixture runtime. No inline markup: this file is loaded with <script src>, and it only uses the
// DOM API and classes defined in fixture.css, so the strict `script-src 'self'` / `style-src 'self'`
// policy reports nothing. It wires the synthetic media (f08, f09, f13, f15) and, with ?harness=1,
// loads the built content script and exposes a picker/resolver toolbar for automated checks.

(() => {
  "use strict";

  const absolute = (path) => new URL(path, location.href).href;

  // f08 / f09: one 1280x720 canvas stream shared by both videos.
  function startStream() {
    const source = document.createElement("canvas");
    source.width = 1280;
    source.height = 720;
    const ctx = source.getContext("2d");
    if (!ctx) return;

    let tick = 0;
    const paint = () => {
      tick += 1;
      ctx.fillStyle = "#0e3a53";
      ctx.fillRect(0, 0, 1280, 720);
      ctx.fillStyle = "#d96a1b";
      ctx.fillRect(40, 40, 1200, 640);
      ctx.fillStyle = "#ffffff";
      const x = 60 + ((tick * 6) % 1080);
      ctx.fillRect(x, 300, 120, 120);
      requestAnimationFrame(paint);
    };
    paint();

    const stream = typeof source.captureStream === "function" ? source.captureStream(30) : null;
    if (!stream) return;

    for (const id of ["f08video", "f09video"]) {
      const video = document.getElementById(id);
      if (video instanceof HTMLVideoElement) {
        video.srcObject = stream;
        void video.play().catch(() => {
          /* autoplay may be blocked; the first frame still carries the stream size. */
        });
      }
    }
  }

  // f13: a 600x400 bitmap drawn into the canvas.
  function drawCanvas() {
    const canvas = document.getElementById("f13canvas");
    if (!(canvas instanceof HTMLCanvasElement)) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#123a2b";
    ctx.fillRect(0, 0, 600, 400);
    ctx.strokeStyle = "#d96a1b";
    ctx.lineWidth = 12;
    ctx.strokeRect(20, 20, 560, 360);
    ctx.beginPath();
    ctx.moveTo(20, 20);
    ctx.lineTo(580, 380);
    ctx.stroke();
  }

  // f15: an image inside an open shadow root.
  function attachShadowImage() {
    const host = document.getElementById("f15host");
    if (!host) return;
    const root = host.attachShadow({ mode: "open" });
    // Document stylesheets do not reach into the shadow root: size with attributes instead.
    const image = document.createElement("img");
    image.width = 320;
    image.height = 180;
    image.src = absolute("assets/hero-1600x900.png?case=f15");
    image.alt = "f15 shadow";
    root.appendChild(image);
  }

  // ---- Harness (only with ?harness=1) ----

  // Each resolver request is built from the element it targets, so the URL always matches the
  // intended case. f06 has two buttons: one for its src attribute, one for its currentSrc.
  const RESOLVE_ITEMS = [
    { label: "f01", id: "f01", selector: "#f01 img", field: "src" },
    { label: "f05", id: "f05", selector: "#f05 img", field: "src" },
    { label: "f06 src", id: "f06", selector: "#f06 img", field: "src" },
    { label: "f06 currentSrc", id: "f06", selector: "#f06 img", field: "currentSrc" },
    { label: "f07", id: "f07", selector: "#f07 img", field: "src" },
    { label: "f19", id: "f19", selector: "#f19 img", field: "src" },
  ];

  function inspector() {
    return window.__arcInspector;
  }

  function requestUrl(item) {
    const image = document.querySelector(item.selector);
    if (!(image instanceof HTMLImageElement)) return "";
    return item.field === "currentSrc" ? image.currentSrc || image.src : image.src;
  }

  function buildToolbar(status) {
    const root = document.getElementById("harness-root");
    if (!root) return;
    const bar = document.createElement("div");
    bar.className = "harness";

    const pick = document.createElement("button");
    pick.className = "primary";
    pick.textContent = "Start picker";
    pick.addEventListener("click", () => {
      inspector()?.run({ mode: "pick" });
    });
    bar.appendChild(pick);

    for (const item of RESOLVE_ITEMS) {
      const button = document.createElement("button");
      button.textContent = `Resolve ${item.label}`;
      button.addEventListener("click", () => {
        // Bring the requested case into view first: the resolver prefers on-screen candidates.
        document.getElementById(item.id)?.scrollIntoView({ block: "center" });
        requestAnimationFrame(() => {
          inspector()?.run({
            mode: "resolve",
            mediaType: "image",
            srcUrl: requestUrl(item),
          });
        });
      });
      bar.appendChild(button);
    }

    root.appendChild(bar);
    root.appendChild(status);
  }

  function installHarness() {
    const status = document.createElement("p");
    status.className = "note";
    status.id = "harness-status";
    status.textContent = "Harness: loading content script…";

    // Minimal chrome stub. The inspector sends its record through chrome.runtime.sendMessage;
    // here that captures it on window.__arcLast and shows a one-line summary. storage is stubbed
    // so the content script's platform adapter initialises without throwing.
    const noop = () => Promise.resolve({});
    window.chrome = {
      runtime: {
        id: "arc-harness",
        sendMessage: (message) => {
          const record = message && message.record ? message.record : null;
          window.__arcLast = record;
          if (record) {
            status.textContent = `__arcLast: ${record.kind} ${record.naturalW ?? "?"}×${
              record.naturalH ?? "?"
            } · ${record.fitState}`;
          }
          return Promise.resolve();
        },
      },
      storage: {
        session: { get: noop, set: noop, remove: noop },
        local: { get: noop, set: noop, remove: noop },
      },
    };

    const script = document.createElement("script");
    script.src = "../dist/chrome/content.js";
    script.addEventListener("load", () => {
      status.textContent = inspector()
        ? "Harness ready. Use Start picker or a Resolve button."
        : "Harness: content script loaded but __arcInspector is missing.";
    });
    script.addEventListener("error", () => {
      status.textContent = "Harness: content.js not found. Run `npm run build` first.";
    });
    document.body.appendChild(script);

    buildToolbar(status);
  }

  function init() {
    startStream();
    drawCanvas();
    attachShadowImage();
    if (new URLSearchParams(location.search).get("harness") === "1") {
      installHarness();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
