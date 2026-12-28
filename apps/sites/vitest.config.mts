import { defineConfig } from "vitest/config";
import { refuseLiveZoonk } from "../../packages/testing/src/live-zoonk.ts";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    env: refuseLiveZoonk(),
    include: ["src/**/*.test.ts"],
    server: { deps: { inline: ["next-intl", "use-intl"] } },
  },
});
