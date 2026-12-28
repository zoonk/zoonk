import { defineConfig } from "vitest/config";
import { refuseLiveZoonk } from "../testing/src/live-zoonk";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  // No test mocks a module, and each restores the clock, globals and env it changes.
  test: { env: refuseLiveZoonk(), environment: "node", isolate: false },
});
