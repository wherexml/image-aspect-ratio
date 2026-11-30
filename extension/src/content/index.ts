// Content script entry, injected on demand with scripting.executeScript({ files }). It defines
// globalThis.__arcInspector exactly once; a second injection reuses the existing controller so
// re-injection is idempotent (spec §3.7).

import { createController } from "./controller";
import type { LaunchRequest } from "../shared/types";

interface ArcInspector {
  run(request: LaunchRequest): { ok: boolean };
  teardown(): void;
}

const scope = globalThis as typeof globalThis & { __arcInspector?: ArcInspector };

if (scope.__arcInspector === undefined) {
  scope.__arcInspector = createController();
}

export {};
