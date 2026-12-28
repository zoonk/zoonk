import { defineConfig } from "vitest/config";
import { refuseLiveZoonk } from "../testing/src/live-zoonk";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: { env: refuseLiveZoonk(), environment: "jsdom", exclude: ["**/node_modules/**"] },
});
