import "../../packages/testing/src/refuse-live-zoonk.mjs";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: { include: ["src/**/*.test.ts"], server: { deps: { inline: ["next-intl", "use-intl"] } } },
});
