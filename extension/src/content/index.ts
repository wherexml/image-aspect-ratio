// Content script entry, injected on demand with scripting.executeScript({ files }). It defines
// globalThis.__arcInspector exactly once; a second injection reuses the existing controller so
// re-injection is idempotent.

import { createController } from "./controller";
import type { CaptureResult } from "./capture";
import type { LaunchRequest } from "../shared/types";

interface ArcInspector {
  run(request: LaunchRequest): { ok: boolean };
  teardown(): void;
  captureLast(expectedTs?: number): Promise<CaptureResult>;
}

const scope = globalThis as typeof globalThis & { __arcInspector?: ArcInspector };

if (scope.__arcInspector === undefined) {
  scope.__arcInspector = createController();
}

export {};
