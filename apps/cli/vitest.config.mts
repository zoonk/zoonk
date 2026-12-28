import { defineConfig } from "vitest/config";
import { refuseLiveZoonk } from "../../packages/testing/src/live-zoonk.ts";

export default defineConfig({
  test: {
    env: refuseLiveZoonk(),
    environment: "node",
    globalSetup: ["../../scripts/test-temp-folder.mts"],
  },
});
