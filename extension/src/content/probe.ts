// Natural-size probe (spec §3.4). Uses `new Image()` only: no fetch, no XHR, and no crossOrigin
// attribute (reading naturalWidth needs no CORS, and setting it would force a new request). The
// probe normally resolves from the document's image cache. On a cache miss it requests the image
// from its original host, as the page itself would. Successful sizes are cached by URL for the
// life of the document and concurrent probes of one URL share a single request. A failure or
// timeout is evicted, so a later deliberate inspection can retry. Probes run only on lock, never
// on hover.

export interface ProbeSize {
  w: number;
  h: number;
}

const PROBE_TIMEOUT_MS = 1500;
const sizes = new Map<string, ProbeSize>();
const inFlight = new Map<string, Promise<ProbeSize | null>>();

/** Probes the file pixel size of an image URL. Resolves null on error or timeout. */
export function probeNaturalSize(url: string): Promise<ProbeSize | null> {
  const known = sizes.get(url);
  if (known !== undefined) return Promise.resolve(known);
  const pending = inFlight.get(url);
  if (pending !== undefined) return pending;

  const result = new Promise<ProbeSize | null>((resolve) => {
    const image = new Image();
    image.decoding = "async";
    let settled = false;

    const finish = (value: ProbeSize | null): void => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      resolve(value);
    };

    const timer = window.setTimeout(() => finish(null), PROBE_TIMEOUT_MS);

    image.onload = () => {
      finish(image.naturalWidth > 0 ? { w: image.naturalWidth, h: image.naturalHeight } : null);
    };
    image.onerror = () => finish(null);
    image.src = url;
  });

  inFlight.set(url, result);
  void result.then((size) => {
    inFlight.delete(url);
    if (size) sizes.set(url, size);
  });
  return result;
}

/** Clears the per-document probe cache. Used by teardown and tests. */
export function clearProbeCache(): void {
  sizes.clear();
  inFlight.clear();
}
