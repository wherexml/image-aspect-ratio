// Content script entry, injected on demand with scripting.executeScript({ files }).
// It defines globalThis.__arcInspector once; a second injection reuses the existing object.
// Scaffold only: the picker, resolver and card are added in a later commit.

interface ArcInspector {
  run(request: unknown): { ok: boolean };
}

const scope = globalThis as typeof globalThis & { __arcInspector?: ArcInspector };

if (scope.__arcInspector === undefined) {
  scope.__arcInspector = {
    run: () => ({ ok: false }),
  };
}

export {};
