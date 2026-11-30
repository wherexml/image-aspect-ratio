import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Root is pinned to this directory so the config also works when run from the repo root:
// npx vitest run --config extension/vitest.config.ts
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.ts"],
  },
});
