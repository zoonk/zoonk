import { defineConfig } from "vitest/config";
import { refuseLiveZoonk } from "../testing/src/live-zoonk.ts";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: { env: refuseLiveZoonk(), environment: "node" },
});
